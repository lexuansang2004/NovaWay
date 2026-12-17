"""Synthetic RAM images/fake models: quality reasons, not recognition accuracy."""
import base64
import unittest
import numpy as np
import cv2
from worker import CaptureError, extract


class Detector:
    def __init__(self, faces):
        self.faces = faces
        self.seen = []

    def setInputSize(self, _size):
        pass

    def detect(self, img):
        self.seen.append(img)
        return None, self.faces


class Recognizer:
    def __init__(self, brightness=120, blurred=False, inconsistent=False):
        self.brightness = brightness
        self.blurred = blurred
        self.inconsistent = inconsistent
        self.buffers = []
        self.calls = 0

    def alignCrop(self, _img, _face):
        pattern = np.indices((112, 112)).sum(axis=0) % 2
        values = np.full((112, 112), self.brightness) if self.blurred else self.brightness + (pattern * 2 - 1) * 10
        crop = np.repeat(values[:, :, None], 3, axis=2).astype(np.uint8)
        self.buffers.append(crop)
        return crop

    def feature(self, _crop):
        result = np.zeros((1, 128), np.float32)
        result[0, self.calls if self.inconsistent else 0] = 1
        self.calls += 1
        self.buffers.append(result)
        return result


def face(x=10, y=10, width=100, height=100):
    return np.array([[x, y, width, height, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]], np.float32)


class QualityReasons(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        ok, jpeg = cv2.imencode('.jpg', np.full((128, 128, 3), 120, np.uint8))
        assert ok
        cls.frame = base64.b64encode(jpeg.tobytes()).decode('ascii')
        jpeg.fill(0)

    def check_reason(self, expected, faces=None, **options):
        detector, recognizer = Detector(faces), Recognizer(**options)
        with self.assertRaises(CaptureError) as result:
            extract([self.frame] * 3, detector, recognizer)
        self.assertEqual(result.exception.reason, expected)
        self.assertTrue(all(not arr.any() for arr in detector.seen + recognizer.buffers))

    def test_no_face(self):
        self.check_reason('NO_FACE')

    def test_multiple_faces(self):
        self.check_reason('MULTIPLE_FACES', np.concatenate([face(), face()]))

    def test_small(self):
        self.check_reason('FACE_TOO_SMALL', face(width=79))

    def test_clipped(self):
        self.check_reason('FACE_CLIPPED', face(x=-1))

    def test_dark(self):
        self.check_reason('TOO_DARK', face(), brightness=39)

    def test_bright(self):
        self.check_reason('TOO_BRIGHT', face(), brightness=221)

    def test_blur(self):
        self.check_reason('BLURRED', face(), blurred=True)

    def test_inconsistent(self):
        self.check_reason('INCONSISTENT', face(), inconsistent=True)

    def test_invalid_count(self):
        with self.assertRaises(CaptureError) as result:
            extract([], Detector(face()), Recognizer())
        self.assertEqual(result.exception.reason, 'INVALID_CAPTURE')

    def test_valid_and_original_equality_boundaries(self):
        for brightness in (40, 120, 220):
            with self.subTest(brightness=brightness):
                detector, recognizer = Detector(face(width=80, height=80)), Recognizer(brightness=brightness)
                value = base64.b64decode(extract([self.frame] * 3, detector, recognizer))
                self.assertEqual(len(value), 512)
                self.assertAlmostEqual(float(np.linalg.norm(np.frombuffer(value, '<f4'))), 1)
                self.assertTrue(all(not arr.any() for arr in detector.seen + recognizer.buffers))


if __name__ == '__main__':
    unittest.main()
