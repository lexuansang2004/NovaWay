import base64
import hashlib
import importlib.util
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import cv2
import numpy as np
import guard


class GuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='novaway-guard-test-');self.root=Path(self.tmp.name).resolve()
        self.assertEqual(self.root.parent,Path(tempfile.gettempdir()).resolve());self.assertTrue(self.root.name.startswith('novaway-guard-test-'))
        self.model=self.root/'model.onnx';self.model.write_bytes(b'synthetic detector fixture')
        self.expected=hashlib.sha256(self.model.read_bytes()).hexdigest()
        image=np.full((480,640,3),100,np.uint8);image[50:150,80:200]=150
        _,encoded=cv2.imencode('.jpg',image);self.jpeg=base64.b64encode(encoded).decode();image.fill(0);encoded.fill(0)
    def tearDown(self):self.tmp.cleanup()
    def detectors(self,faces):
        detector=SimpleNamespace(detect=lambda image:(None,faces))
        haar=SimpleNamespace(empty=lambda:False,detectMultiScale=lambda *args,**kwargs:np.empty((0,4)))
        return patch.object(guard,'EXPECTED',self.expected),patch.object(guard.cv2,'FaceDetectorYN',SimpleNamespace(create=lambda *args:detector)),patch.object(guard.cv2,'CascadeClassifier',return_value=haar)
    def test_detected_face_outputs_fixed_reason_only(self):
        a,b,c=self.detectors(np.ones((1,15)))
        with a,b,c:result=guard.screen(self.jpeg,self.model)
        self.assertEqual(result,{'safe':False,'reason':'FACE_SCREEN_BLOCKED'})
        self.assertEqual(list(self.root.iterdir()),[self.model])
    def test_harmless_synthetic_image_returns_only_metadata(self):
        a,b,c=self.detectors(None)
        with a,b,c:result=guard.screen(self.jpeg,self.model)
        self.assertTrue(result['safe']);self.assertEqual(result['width'],640)
        self.assertEqual(set(result),{'safe','reason','width','height','luminance','laplacianVariance','siftKeypoints','sha256'})
        self.assertEqual(list(self.root.iterdir()),[self.model])
    def test_integrity_failure_before_detection(self):
        with self.assertRaises(ValueError):guard.screen(self.jpeg,self.model)
    def test_malformed_frame_rejected(self):
        for frame in [None,'bad','!'*128]:
            with self.subTest(frame_type=type(frame).__name__),self.assertRaises((ValueError,TypeError)):
                guard.screen(frame,self.model)
    def test_existing_native_output_refuses_before_camera_or_gui(self):
        spec=importlib.util.spec_from_file_location('native_camera',Path(__file__).with_name('native-camera.py'));module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        with self.assertRaises(ValueError):module.capture(self.root,self.model)


if __name__=='__main__':unittest.main()
