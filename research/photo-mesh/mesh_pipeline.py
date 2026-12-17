"""Local, unscaled RGB reconstruction experiment. No camera, network or app API."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import time

TYPES = {'char': ('b', int), 'uchar': ('B', int), 'int8': ('b', int), 'uint8': ('B', int),
         'short': ('h', int), 'ushort': ('H', int), 'int16': ('h', int), 'uint16': ('H', int),
         'int': ('i', int), 'uint': ('I', int), 'int32': ('i', int), 'uint32': ('I', int),
         'float': ('f', float), 'float32': ('f', float), 'double': ('d', float), 'float64': ('d', float)}


def sha256(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda: f.read(1048576), b''):
            h.update(block)
    return h.hexdigest()


def sparse_gate(registered, total, points, error):
    if any(type(v) is not int or v < 0 for v in (registered, total, points)):
        return False
    return (total >= 3 and 3 <= registered <= total and registered >= math.ceil(total * .8)
            and points >= 100 and type(error) in (int, float) and math.isfinite(error) and 0 <= error <= 2)


def read_ply(path, require_faces=True, discard_degenerate=False):
    """Bounded strict parser for COLMAP ASCII/little-endian PLY, no external parser."""
    path = Path(path)
    if not 0 < path.stat().st_size <= 512 * 1024 * 1024:
        raise ValueError('PLY file size outside experiment bounds')
    with path.open('rb') as f:
        header = []
        while True:
            raw = f.readline(4097)
            if not raw or len(raw) > 4096 or len(header) > 100:
                raise ValueError('invalid PLY header')
            line = raw.decode('ascii').strip(); header.append(line)
            if line == 'end_header':
                break
        if header[0] != 'ply' or len(header) < 3 or header[1] not in ('format ascii 1.0', 'format binary_little_endian 1.0'):
            raise ValueError('unsupported PLY format')
        binary = 'binary_' in header[1]
        elements = []
        for line in header[2:-1]:
            p = line.split()
            if not p or p[0] in ('comment', 'obj_info'):
                continue
            if p[0] == 'element' and len(p) == 3:
                count = int(p[2])
                if p[1] not in ('vertex', 'face') or count < 0 or count > (2000000 if p[1] == 'vertex' else 4000000):
                    raise ValueError('unsupported element/count')
                if any(e[0] == p[1] for e in elements):
                    raise ValueError('duplicate element')
                elements.append((p[1], count, []))
            elif p[0] == 'property' and elements:
                if len(p) == 3 and p[1] in TYPES:
                    prop = ('scalar', p[2], p[1])
                elif len(p) == 5 and p[1] == 'list' and p[2] in TYPES and p[3] in TYPES and TYPES[p[2]][1] is int and TYPES[p[3]][1] is int:
                    prop = ('list', p[4], p[2], p[3])
                else:
                    raise ValueError('unsupported property')
                if any(v[1] == prop[1] for v in elements[-1][2]):
                    raise ValueError('duplicate property')
                elements[-1][2].append(prop)
            else:
                raise ValueError('invalid header statement')
        if not elements or elements[0][0] != 'vertex' or elements[0][1] == 0:
            raise ValueError('empty/missing vertices')
        if any(name not in [p[1] for p in elements[0][2] if p[0] == 'scalar'] for name in ('x', 'y', 'z')):
            raise ValueError('missing position')
        vertices, colors, faces, removed = [], [], [], 0
        def scalar(kind, tokens):
            if binary:
                fmt = '<' + TYPES[kind][0]; size = struct.calcsize(fmt); data = f.read(size)
                if len(data) != size:
                    raise ValueError('truncated PLY')
                value = struct.unpack(fmt, data)[0]
            else:
                value = TYPES[kind][1](next(tokens))
                if TYPES[kind][1] is int:
                    struct.pack('<' + TYPES[kind][0], value)
            if not math.isfinite(value):
                raise ValueError('nonfinite scalar')
            return value
        for name, count, props in elements:
            for _ in range(count):
                row = {}; tokens = None if binary else iter(f.readline(65537).decode('ascii').split())
                try:
                    for prop in props:
                        if prop[0] == 'scalar':
                            row[prop[1]] = scalar(prop[2], tokens)
                        else:
                            n = scalar(prop[2], tokens)
                            if not 0 <= n <= 32:
                                raise ValueError('invalid list size')
                            row[prop[1]] = [scalar(prop[3], tokens) for _ in range(n)]
                    if not binary and next(tokens, None) is not None:
                        raise ValueError('extra row data')
                except (StopIteration, struct.error) as error:
                    raise ValueError('invalid/truncated row') from error
                if name == 'vertex':
                    vertices.append(tuple(row[k] for k in ('x', 'y', 'z')))
                    rgb = tuple(row.get(k, 180) for k in ('red', 'green', 'blue'))
                    if any(not 0 <= c <= 255 for c in rgb):
                        raise ValueError('invalid color')
                    colors.append(rgb)
                else:
                    indices = row.get('vertex_indices')
                    if not isinstance(indices, list) or len(indices) != 3 or any(not 0 <= i < len(vertices) for i in indices):
                        raise ValueError('invalid triangular face')
                    a, b, c = (vertices[i] for i in indices)
                    u = [b[i]-a[i] for i in range(3)]; v = [c[i]-a[i] for i in range(3)]
                    cross = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
                    if not all(math.isfinite(x) for x in cross):
                        raise ValueError('nonfinite triangle area')
                    if len(set(indices)) != 3 or sum(x*x for x in cross) == 0:
                        if discard_degenerate:
                            removed += 1
                            continue
                        raise ValueError('degenerate triangular face')
                    faces.append(tuple(indices))
        if require_faces and not faces:
            raise ValueError('empty/missing triangular faces')
        if f.read().strip():
            raise ValueError('trailing PLY data')
    bounds = [[min(v[i] for v in vertices), max(v[i] for v in vertices)] for i in range(3)]
    return {'vertices': vertices, 'colors': colors, 'faces': faces, 'bounds': bounds, 'removed_degenerate': removed}


def summary(model):
    return {'vertices': len(model['vertices']), 'faces': len(model['faces']), 'bounds_unscaled': model['bounds'], 'result': 'PASS'}


def clean_mesh(source, output):
    """Remove exactly zero-area faces only; preserve source, coordinates and indices."""
    model = read_ply(source, discard_degenerate=True)
    output = Path(output)
    header = ('ply\nformat binary_little_endian 1.0\nelement vertex '+str(len(model['vertices']))
              +'\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face '
              +str(len(model['faces']))+'\nproperty list uchar int vertex_indices\nend_header\n')
    with output.open('xb') as f:
        f.write(header.encode('ascii'))
        for xyz, color in zip(model['vertices'], model['colors']):
            f.write(struct.pack('<3f3B', *xyz, *(int(c) for c in color)))
        for face in model['faces']:
            f.write(struct.pack('<B3i', 3, *face))
    result=summary(read_ply(output))
    result.update(removed_degenerate=model['removed_degenerate'], source_sha256=sha256(source), cleaned_sha256=sha256(output))
    return result


def run_pipeline(tool, images, output, expected_tool_hash):
    tool = Path(tool).resolve(strict=True); images = Path(images).resolve(strict=True); output = Path(output).resolve()
    repo = Path(__file__).resolve().parents[2]
    if not images.is_dir() or output.exists() or output == repo or repo in output.parents or output in images.parents or images in output.parents:
        raise ValueError('output must be fresh, outside Git and disjoint from inputs')
    if sha256(tool) != expected_tool_hash:
        raise ValueError('tool hash mismatch')
    inputs = sorted(p for p in images.iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png'))
    if not 3 <= len(inputs) <= 100 or any(not p.is_file() or p.is_symlink() or p.stat().st_size > 32*1024*1024 for p in inputs) or sum(p.stat().st_size for p in inputs) > 512*1024*1024:
        raise ValueError('requires3..100 direct image files')
    output.mkdir(parents=True, exist_ok=False)
    source=Path(__file__).read_bytes(); (output/'pipeline-source.py').write_bytes(source)
    manifest = {'scope': 'local unscaled RGB experiment; no metric/device/road-safety certification',
                'pipeline_sha256':hashlib.sha256(source).hexdigest(), 'python':sys.version.split()[0],
                'tool_sha256': expected_tool_hash, 'inputs': [{'name':p.name,'bytes':p.stat().st_size,'sha256':sha256(p)} for p in inputs],
                'stages': [], 'sparse_gate': None, 'dense_gate': 'NOT_RUN', 'mesh_gate': 'NOT_RUN', 'state': 'RUNNING',
                'settings': {'max_feature_image':1600,'max_dense_image':800,'max_features':4096,'depth':9,'trim':5,'threads':4,'gpu':0,'inferred_intrinsics':True}}
    def save(): (output/'RUN_MANIFEST.json').write_text(json.dumps(manifest, indent=2, allow_nan=False), encoding='utf-8')
    save()
    def stage(command, args, timeout=600):
        argv = [str(tool), command, '--log_target', 'stderr'] + [str(a) for a in args]
        entry = {'name':command,'arguments':argv[2:],'status':'RUNNING'}; manifest['stages'].append(entry); save(); start=time.monotonic()
        try:
            with (output/(command+'.log')).open('wb') as log:
                r=subprocess.run(argv, stdout=log, stderr=subprocess.STDOUT, timeout=timeout,
                                 creationflags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0,
                                 env={**os.environ,'QT_QPA_PLATFORM':'offscreen','QT_PLUGIN_PATH':str(tool.parent.parent/'plugins')})
            entry.update(exit_code=r.returncode, seconds=round(time.monotonic()-start,3),status='EXIT_OK' if r.returncode==0 else 'FAIL'); save()
            if r.returncode: raise RuntimeError('tool stage failed: '+command)
            return (output/(command+'.log')).read_text(errors='replace')
        except subprocess.TimeoutExpired:
            entry.update(status='TIMEOUT', seconds=round(time.monotonic()-start,3)); save(); raise
    try:
        version=stage('help', [])
        if 'COLMAP 4.2.1' not in version: raise ValueError('requires pinned COLMAP4.2.1')
        (output/'sparse').mkdir(); db=output/'database.db'
        stage('feature_extractor',['--database_path',db,'--image_path',images,'--ImageReader.single_camera','1','--ImageReader.camera_model','SIMPLE_RADIAL','--FeatureExtraction.type','SIFT','--FeatureExtraction.use_gpu','1','--FeatureExtraction.gpu_index','0','--FeatureExtraction.num_threads','4','--FeatureExtraction.max_image_size','1600','--SiftExtraction.max_num_features','4096'])
        stage('exhaustive_matcher',['--database_path',db,'--FeatureMatching.type','SIFT_BRUTEFORCE','--FeatureMatching.use_gpu','1','--FeatureMatching.gpu_index','0','--FeatureMatching.num_threads','4'])
        stage('mapper',['--database_path',db,'--image_path',images,'--output_path',output/'sparse','--Mapper.min_model_size','3','--Mapper.num_threads','4'])
        models=sorted(p for p in (output/'sparse').iterdir() if p.is_dir())
        if not models:
            manifest.update(state='REJECTED',sparse_gate={'result':'REJECTED','reason':'no registered model'}); save(); return manifest
        stats=[]
        for model in models:
            text=stage('model_analyzer',['--path',model])
            def metric(label):
                m=re.search(re.escape(label)+r':\s*([0-9.eE+-]+)',text)
                if not m: raise ValueError('missing sparse metric')
                return float(m.group(1))
            stats.append((int(metric('Registered images')),int(metric('Points')),metric('Mean reprojection error'),model))
        registered,points,error,model=max(stats,key=lambda s:(s[0],s[1],-s[2]))
        passed=sparse_gate(registered,len(inputs),points,error)
        manifest['sparse_gate']={'registered_images':registered,'total_images':len(inputs),'points':points,'mean_reprojection_error_px':error,'result':'PASS' if passed else 'REJECTED'}; save()
        if not passed:
            manifest['state']='REJECTED'; save(); return manifest
        dense=output/'dense'; dense.mkdir()
        stage('image_undistorter',['--image_path',images,'--input_path',model,'--output_path',dense,'--output_type','COLMAP','--max_image_size','800','--num_threads','4'])
        stage('patch_match_stereo',['--workspace_path',dense,'--workspace_format','COLMAP','--PatchMatchStereo.max_image_size','800','--PatchMatchStereo.gpu_index','0','--PatchMatchStereo.num_threads','1','--PatchMatchStereo.geom_consistency','true'],1200)
        stage('stereo_fusion',['--workspace_path',dense,'--workspace_format','COLMAP','--input_type','geometric','--output_path',dense/'fused.ply','--StereoFusion.num_threads','4','--StereoFusion.max_image_size','800'])
        manifest['dense_gate']=summary(read_ply(dense/'fused.ply',False)); save()
        stage('poisson_mesher',['--input_path',dense/'fused.ply','--output_path',dense/'mesh.ply','--PoissonMeshing.depth','9','--PoissonMeshing.trim','5','--PoissonMeshing.num_threads','4'])
        manifest['mesh_gate']=clean_mesh(dense/'mesh.ply',dense/'mesh-clean.ply'); manifest['state']='TOOLCHAIN_PASS'; save(); return manifest
    except Exception as error:
        manifest.update(state='INCONCLUSIVE',failure=type(error).__name__+': '+str(error)); save(); raise


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--colmap',required=True);parser.add_argument('--tool-sha256',required=True)
    parser.add_argument('--images',required=True);parser.add_argument('--output',required=True)
    a=parser.parse_args()
    result=run_pipeline(a.colmap,a.images,a.output,a.tool_sha256)
    print(json.dumps({k:result[k] for k in ('state','sparse_gate','dense_gate','mesh_gate')},allow_nan=False))
