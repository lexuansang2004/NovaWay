"""Masked copies only. RAM decode/detect/reencode; no inputs, files or logs retained."""
import base64
import hashlib
import json
import struct
import sys
from pathlib import Path
import cv2
import numpy as np


def dimensions(raw):
    if raw[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', raw[16:24])
    if raw[:2] != b'\xff\xd8':
        raise ValueError()
    i = 2
    while i + 4 <= len(raw):
        if raw[i] != 255:
            raise ValueError()
        while i < len(raw) and raw[i] == 255:
            i += 1
        marker = raw[i]
        i += 1
        if marker in (0xDA, 0xD9):
            break
        size = int.from_bytes(raw[i:i+2], 'big')
        if size < 2 or i + size > len(raw):
            break
        if marker in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(raw[i+5:i+7], 'big'), int.from_bytes(raw[i+3:i+5], 'big')
        i += size
    raise ValueError()


def main():
    raw = img = encoded = None
    try:
        data = json.loads(sys.stdin.buffer.read(710001))
        raw = bytearray(base64.b64decode(data['image'], validate=True))
        w, h = dimensions(raw)
        if len(raw) > 524288 or not (64 <= w <= 1600 and 64 <= h <= 1600):
            raise ValueError()
        model = Path(sys.argv[1]) / 'face_detection_yunet_2023mar.onnx'
        if hashlib.sha256(model.read_bytes()).hexdigest() != '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4':
            raise RuntimeError()
        cv2.setNumThreads(1)
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        if img is None or img.shape[:2] != (h, w):
            raise ValueError()
        detector = cv2.FaceDetectorYN.create(str(model), '', (w, h), 0.6, 0.3, 5000)
        _, faces = detector.detect(img)
        if faces is not None and len(faces):
            print('{"error":"portrait"}', flush=True)
            return
        ok, encoded = cv2.imencode('.png', img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
        if not ok or len(encoded) > 524288:
            raise ValueError()
        print(json.dumps({'png': base64.b64encode(encoded).decode('ascii')}), flush=True)
    except (ValueError, TypeError, KeyError, IndexError, struct.error):
        print('{"error":"invalid"}', flush=True)
    except Exception:
        print('{"error":"unavailable"}', flush=True)
    finally:
        if raw is not None:
            raw[:] = b'\x00' * len(raw)
        for value in (img, encoded):
            if value is not None:
                value.fill(0)


if __name__ == '__main__':
    main()
