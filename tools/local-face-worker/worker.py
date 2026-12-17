"""ID-B01 stateless CPU adapter. Images are RAM-only; never write inputs/log them."""
import base64
import hashlib
import json
import sys
from pathlib import Path

import cv2
import numpy as np

MODELS = {
    'face_detection_yunet_2023mar.onnx': '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
    'face_recognition_sface_2021dec.onnx': '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79',
}


class CaptureError(Exception):
    def __init__(self, reason='INVALID_CAPTURE'):
        super().__init__('capture')
        self.reason = reason


def jpeg_dimensions(data):
    if data[:2] != b'\xff\xd8':
        raise CaptureError()
    i = 2
    while i + 4 <= len(data):
        if data[i] != 255:
            raise CaptureError()
        while i < len(data) and data[i] == 255:
            i += 1
        if i >= len(data):
            break
        marker = data[i]
        i += 1
        if marker in (0xDA, 0xD9):
            break
        size = int.from_bytes(data[i:i+2], 'big')
        if size < 2 or i + size > len(data):
            raise CaptureError()
        if marker in (0xC0, 0xC1, 0xC2):
            if size < 8:
                raise CaptureError()
            h = int.from_bytes(data[i+3:i+5], 'big')
            w = int.from_bytes(data[i+5:i+7], 'big')
            if not (128 <= w <= 1280 and 128 <= h <= 1280):
                raise CaptureError()
            return w, h
        i += size
    raise CaptureError()


def load_models(directory):
    paths = []
    for name, expected in MODELS.items():
        path = Path(directory) / name
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise RuntimeError('Model integrity')
        paths.append(str(path))
    cv2.setNumThreads(1)
    return (cv2.FaceDetectorYN.create(paths[0], '', (320, 320), 0.9, 0.3, 5000),
            cv2.FaceRecognizerSF.create(paths[1], ''))


def extract(frames, detector, recognizer):
    if not isinstance(frames, list) or len(frames) != 3:
        raise CaptureError()
    features = []
    try:
        for frame in frames:
            if not isinstance(frame, str) or not 128 <= len(frame) <= 262144:
                raise CaptureError()
            raw = bytearray(base64.b64decode(frame, validate=True))
            img = crop = gray = feature = None
            try:
                w, h = jpeg_dimensions(raw)
                img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
                if img is None or img.shape[:2] != (h, w):
                    raise CaptureError()
                detector.setInputSize((w, h))
                _, faces = detector.detect(img)
                if faces is None or len(faces) == 0:
                    raise CaptureError('NO_FACE')
                if len(faces) != 1:
                    raise CaptureError('MULTIPLE_FACES')
                x, y, fw, fh = faces[0, :4]
                if min(fw, fh) < 80:
                    raise CaptureError('FACE_TOO_SMALL')
                if x < 0 or y < 0 or x + fw > w or y + fh > h:
                    raise CaptureError('FACE_CLIPPED')
                crop = recognizer.alignCrop(img, faces[0])
                gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
                if float(gray.mean()) < 40:
                    raise CaptureError('TOO_DARK')
                if float(gray.mean()) > 220:
                    raise CaptureError('TOO_BRIGHT')
                if cv2.Laplacian(gray, cv2.CV_64F).var() < 25:
                    raise CaptureError('BLURRED')
                feature = recognizer.feature(crop).reshape(-1).astype(np.float32, copy=False)
                norm = np.linalg.norm(feature)
                if len(feature) != 128 or not np.isfinite(feature).all() or norm < 1e-6:
                    raise CaptureError()
                features.append(feature / norm)
            finally:
                raw[:] = b'\x00' * len(raw)
                for arr in (img, crop, gray, feature):
                    if arr is not None:
                        arr.fill(0)
        if any(float(features[a] @ features[b]) < 0.55 for a, b in ((0, 1), (1, 2), (0, 2))):
            raise CaptureError('INCONSISTENT')
        mean = np.mean(features, axis=0)
        mean /= np.linalg.norm(mean)
        try:
            return base64.b64encode(mean.astype('<f4').tobytes()).decode('ascii')
        finally:
            mean.fill(0)
    finally:
        for arr in features:
            arr.fill(0)


def main():
    # One bounded private message. stderr/tracebacks are intentionally not emitted.
    payload = sys.stdin.buffer.read(800001)
    try:
        if len(payload) > 800000:
            raise CaptureError()
        data = json.loads(payload)
        detector, recognizer = load_models(sys.argv[1])
        result = extract(data.get('frames'), detector, recognizer)
        print(json.dumps({'descriptor': result}), flush=True)
    except CaptureError as error:
        print(json.dumps({'error': 'capture', 'reason': error.reason}), flush=True)
    except (ValueError, TypeError, KeyError):
        print('{"error":"capture","reason":"INVALID_CAPTURE"}', flush=True)
    except Exception:
        print('{"error":"unavailable"}', flush=True)


if __name__ == '__main__':
    main()
