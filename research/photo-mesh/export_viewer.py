"""Export a validated public mesh to a standalone local WebGL2 viewer (no CDN)."""
import argparse
import json
from pathlib import Path
import struct
from mesh_pipeline import read_ply, sha256, summary


def export(mesh, output):
    model=read_ply(mesh)
    output=Path(output).resolve(); repo=Path(__file__).resolve().parents[2]
    if output.exists() or output==repo or repo in output.parents:
        raise ValueError('fresh output outside Git required')
    output.mkdir(parents=True,exist_ok=False)
    metadata={**summary(model),'sha256':sha256(mesh),'scope':'Public OpenMVG Sceaux Castle,11 images, Pierre Moulon2012. Unscaled inferred geometry; no metric/road/private-room claim.'}
    (output/'mesh.json').write_text(json.dumps(metadata,indent=2),encoding='utf-8')
    bounds=model['bounds'];center=[(lo+hi)/2 for lo,hi in bounds];scale=2/max(hi-lo for lo,hi in bounds)
    with (output/'mesh.bin').open('xb') as f:
        for xyz,rgb in zip(model['vertices'],model['colors']):
            f.write(struct.pack('<6f',*((xyz[i]-center[i])*scale for i in range(3)),*(v/255 for v in rgb)))
        for face in model['faces']:f.write(struct.pack('<3I',*face))
    (output/'index.html').write_text(HTML,encoding='utf-8')
    return metadata


HTML='''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NovaWay · Bề mặt 3D từ ảnh</title><style>
*{box-sizing:border-box}body{margin:0;background:#07111f;color:#e2eefb;font:16px system-ui}main{max-width:1500px;margin:auto;padding:24px}h1{margin:0 0 8px;font-size:28px}p{line-height:1.6;color:#a9bed2}canvas{display:block;width:100%;height:65vh;min-height:280px;background:#0c1c30;border:1px solid #204660;border-radius:16px}section{display:flex;gap:20px;flex-wrap:wrap;margin:18px 0}label{display:flex;align-items:center;gap:10px;min-height:44px}input{max-width:160px;accent-color:#25d4bd}a{color:#39ddc7}:focus-visible{outline:3px solid #60e4d2}#status{min-height:28px;color:#5ce0c8}.pill{background:#12354a;padding:8px 14px;border-radius:20px}small{color:#a9bed2}button{min-height:44px;background:#14394b;color:white;border:1px solid #3fa9a0;border-radius:10px;padding:0 16px}
</style><main><h1>NovaWay · Dựng bề mặt 3D từ ảnh RGB</h1><p>OpenMVG Sceaux Castle · 11 ảnh công khai · Pierre Moulon, 2012. Đây là kết quả dựng hình thực từ nhiều góc chụp.</p>
<section><span class="pill" id="counts">Đang đọc lưới…</span><span class="pill">Tọa độ chưa có tỷ lệ mét</span></section>
<canvas aria-label="Lưới tam giác 3D tái dựng, điều chỉnh góc bằng các thanh bên dưới"></canvas>
<section aria-label="Điều khiển mô hình"><label>Xoay ngang<input id="yaw" type="range" min="-180" max="180" value="0"></label><label>Nghiêng<input id="pitch" type="range" min="-180" max="180" value="0"></label><label>Thu phóng<input id="zoom" type="range" min="25" max="180" value="85"></label><label><input type="checkbox" id="wire">Lưới tam giác</label><button id="reset">Đặt lại góc nhìn</button></section>
<p role="status" id="status">Đang tải dữ liệu cục bộ…</p><p>Poisson nội suy bề mặt từ đám mây điểm. Có thể có lỗ, bề mặt nối hoặc vùng ngoại suy; chưa chứng minh đúng kích thước hay độ sâu. Kết quả này không phải mô hình căn phòng, đường đi hoặc dữ liệu LiDAR của người dùng.</p>
<small>Không gọi HERE, camera hoặc dịch vụ đám mây. Toàn bộ dữ liệu hiển thị nằm trên máy này.</small> · <a href="mesh.json">Thông số và SHA-256</a>
</main><script type="module">
const canvas=document.querySelector('canvas'),status=document.querySelector('#status');
try {
const meta=await (await fetch('mesh.json')).json(),buf=await (await fetch('mesh.bin')).arrayBuffer();
if(buf.byteLength!==meta.vertices*24+meta.faces*12)throw Error('Độ dài dữ liệu không đúng');
const gl=canvas.getContext('webgl2');if(!gl)throw Error('Trình duyệt chưa có WebGL2');
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Không biên dịch được shader');return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,`#version 300 es
in vec3 position;in vec3 color;out vec3 rgb;uniform float yaw;uniform float pitch;uniform float zoom;uniform float aspect;
void main(){float c=cos(yaw),s=sin(yaw);vec3 p=vec3(c*position.x+s*position.z,position.y,-s*position.x+c*position.z);c=cos(pitch);s=sin(pitch);p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);gl_Position=vec4(p.x*zoom/aspect,-p.y*zoom,p.z*.15,1.);rgb=color;}`));
gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`#version 300 es
precision mediump float;in vec3 rgb;out vec4 outColor;uniform bool wire;void main(){outColor=vec4(wire?vec3(.12,.86,.78):rgb,1.);}`));
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Không liên kết được shader');gl.useProgram(program);
const vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(buf,0,meta.vertices*6),gl.STATIC_DRAW);
for(const [name,offset] of [['position',0],['color',12]]){const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,offset)}
const indices=new Uint32Array(buf,meta.vertices*24,meta.faces*3),tri=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tri);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
const edges=new Uint32Array(meta.faces*6);for(let f=0;f<meta.faces;f++){const a=indices[f*3],b=indices[f*3+1],c=indices[f*3+2];edges.set([a,b,b,c,c,a],f*6)}
const line=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,line);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
const yaw=document.querySelector('#yaw'),pitch=document.querySelector('#pitch'),zoom=document.querySelector('#zoom'),wire=document.querySelector('#wire');
function draw(){canvas.width=Math.max(1,Math.round(canvas.clientWidth*devicePixelRatio));canvas.height=Math.max(1,Math.round(canvas.clientHeight*devicePixelRatio));gl.viewport(0,0,canvas.width,canvas.height);gl.enable(gl.DEPTH_TEST);gl.clearColor(.035,.075,.13,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);for(const [k,v] of Object.entries({yaw:+yaw.value*Math.PI/180,pitch:+pitch.value*Math.PI/180,zoom:+zoom.value/100,aspect:canvas.width/canvas.height}))gl.uniform1f(gl.getUniformLocation(program,k),v);gl.uniform1i(gl.getUniformLocation(program,'wire'),wire.checked);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire.checked?line:tri);gl.drawElements(wire.checked?gl.LINES:gl.TRIANGLES,meta.faces*(wire.checked?6:3),gl.UNSIGNED_INT,0);if(gl.getError()!==gl.NO_ERROR)throw Error('Lỗi vẽ WebGL');}
for(const input of [yaw,pitch,zoom,wire])input.addEventListener('input',draw);document.querySelector('#reset').onclick=()=>{yaw.value=0;pitch.value=0;zoom.value=85;wire.checked=false;draw()};new ResizeObserver(draw).observe(canvas);draw();
document.querySelector('#counts').textContent=meta.vertices.toLocaleString('vi-VN')+' đỉnh · '+meta.faces.toLocaleString('vi-VN')+' tam giác';status.textContent='Đã tải lưới đã kiểm tra · WebGL2';
}catch(error){status.textContent='Không hiển thị được: '+error.message;}
</script></html>'''


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--mesh',required=True);parser.add_argument('--output',required=True)
    a=parser.parse_args(); print(json.dumps(export(a.mesh,a.output)))
