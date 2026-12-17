import math
from pathlib import Path
import struct
import tempfile
import unittest
from mesh_pipeline import read_ply, sparse_gate, run_pipeline, sha256, clean_mesh


class MeshChecks(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.root = Path(self.tmp.name)
    def tearDown(self):
        self.tmp.cleanup()
    def ply(self, xyz='0 0 0\n1 0 0\n0 1 0\n', face='3 0 1 2\n', fmt='ascii'):
        p=self.root/'mesh.ply'
        header=f'ply\nformat {fmt} 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list int int vertex_indices\nend_header\n'
        p.write_bytes(header.encode()+((xyz+face).encode() if fmt=='ascii' else xyz))
        return p
    def test_ascii_triangle(self):
        m=read_ply(self.ply()); self.assertEqual(m['faces'],[(0,1,2)]); self.assertEqual(m['bounds'],[[0,1],[0,1],[0,0]])
    def test_binary_triangle_and_truncation(self):
        body=struct.pack('<9f4i',0,0,0,1,0,0,0,1,0,3,0,1,2)
        p=self.ply(body,fmt='binary_little_endian');self.assertEqual(len(read_ply(p)['faces']),1)
        p.write_bytes(p.read_bytes()[:-1])
        with self.assertRaises(ValueError): read_ply(p)
    def test_nonfinite_position(self):
        for value in ['nan','inf','-inf']:
            with self.subTest(value=value), self.assertRaises(ValueError): read_ply(self.ply(xyz=f'{value} 0 0\n1 0 0\n0 1 0\n'))
    def test_invalid_faces(self):
        for face in ['0\n','2 0 1\n','3 0 1 3\n','3 -1 1 2\n','3 0 0 2\n','4 0 1 2 0\n','-1\n','33\n']:
            with self.subTest(face=face), self.assertRaises(ValueError): read_ply(self.ply(face=face))
    def test_degenerate_triangle(self):
        with self.assertRaises(ValueError): read_ply(self.ply(xyz='0 0 0\n1 1 1\n2 2 2\n'))
    def test_cleanup_preserves_coordinates_and_records_exact_removal(self):
        p=self.ply();data=p.read_text().replace('element face 1','element face 2')+'3 0 0 2\n';p.write_text(data)
        before=sha256(p);out=self.root/'clean.ply';result=clean_mesh(p,out)
        self.assertEqual(result['removed_degenerate'],1);self.assertEqual(result['faces'],1)
        self.assertEqual(sha256(p),before);self.assertEqual(read_ply(out)['vertices'],[(0,0,0),(1,0,0),(0,1,0)])
        self.assertEqual(read_ply(out)['faces'],[(0,1,2)])
    def test_cleanup_cannot_rescue_invalid_or_empty_mesh(self):
        for face in ['3 0 1 9\n','3 0 0 0\n']:
            with self.subTest(face=face),self.assertRaises(ValueError):clean_mesh(self.ply(face=face),self.root/'never.ply')
        self.assertFalse((self.root/'never.ply').exists())
    def test_sparse_only_is_not_mesh(self):
        p=self.root/'points.ply';p.write_text('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n')
        self.assertEqual(len(read_ply(p,False)['vertices']),1)
        with self.assertRaises(ValueError):read_ply(p)
    def test_empty_vertex_and_format(self):
        for text in ['','not a PLY\n','ply\nformat ascii 1.0\nelement vertex 0\nend_header\n','ply\nformat binary_big_endian 1.0\nend_header\n']:
            p=self.root/'bad.ply';p.write_text(text)
            with self.subTest(text=text),self.assertRaises(ValueError):read_ply(p)
    def test_extra_tokens_and_trailing_data(self):
        for face in ['3 0 1 2 extra\n','3 0 1 2\nextra']:
            with self.subTest(face=face),self.assertRaises(ValueError):read_ply(self.ply(face=face))
    def test_oversized_count_rejected_before_allocation(self):
        p=self.root/'huge.ply';p.write_text('ply\nformat ascii 1.0\nelement vertex 2000001\nend_header\n')
        with self.assertRaises(ValueError):read_ply(p)
    def test_sparse_gate_boundaries(self):
        self.assertTrue(sparse_gate(3,3,100,2));self.assertTrue(sparse_gate(8,10,100,0))
        for args in [(2,3,100,1),(3,4,100,1),(8,11,100,1),(3,3,99,1),(3,3,100,2.0001),(3,3,100,math.nan),(3,3,100,-1),(4,3,100,1),(True,3,100,1)]:
            with self.subTest(args=args):self.assertFalse(sparse_gate(*args))
    def test_protect_inputs_and_existing_output(self):
        tool=self.root/'tool';tool.write_bytes(b'synthetic tool, never executed')
        images=self.root/'input';images.mkdir()
        with self.assertRaises(ValueError):run_pipeline(tool,images,images,sha256(tool))
        with self.assertRaises(ValueError):run_pipeline(tool,images,self.root/'new','wrong hash')
        self.assertFalse((self.root/'new').exists())


if __name__=='__main__':unittest.main()
