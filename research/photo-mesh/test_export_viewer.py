import json
from pathlib import Path
import struct
import tempfile
import unittest
from export_viewer import export


class ViewerExport(unittest.TestCase):
    def test_real_indices_and_source_preserved(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);mesh=root/'mesh.ply'
            source='ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n'
            mesh.write_text(source);out=root/'view';result=export(mesh,out)
            data=(out/'mesh.bin').read_bytes();self.assertEqual(len(data),3*24+12)
            self.assertEqual(struct.unpack_from('<3I',data,3*24),(0,1,2))
            self.assertEqual(result['faces'],1);self.assertEqual(mesh.read_text(),source)
            self.assertEqual(json.loads((out/'mesh.json').read_text())['sha256'],result['sha256'])
            with self.assertRaises(ValueError):export(mesh,out)
    def test_invalid_mesh_does_not_create_viewer(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);mesh=root/'bad.ply';mesh.write_text('not mesh')
            with self.assertRaises(ValueError):export(mesh,root/'view')
            self.assertFalse((root/'view').exists())


if __name__=='__main__':unittest.main()
