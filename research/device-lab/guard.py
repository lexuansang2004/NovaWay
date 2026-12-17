"""Environment JPEG screen: stdin RAM only, metadata only, no file writes."""
import base64
import hashlib
import json
from pathlib import Path
import sys
import cv2
import numpy as np

EXPECTED='8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4'


def screen(encoded, model_path):
    if not isinstance(encoded,str) or not 128 <= len(encoded) <= 262144:
        raise ValueError('invalid frame')
    model=Path(model_path)
    if hashlib.sha256(model.read_bytes()).hexdigest()!=EXPECTED:
        raise ValueError('model integrity')
    raw=bytearray(base64.b64decode(encoded,validate=True));image=gray=None
    try:
        if not raw.startswith(b'\xff\xd8'):
            raise ValueError('JPEG required')
        image=cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_COLOR)
        if image is None or not (128<=image.shape[0]<=720 and 128<=image.shape[1]<=1280):
            raise ValueError('invalid dimensions')
        cv2.setNumThreads(1);h,w=image.shape[:2]
        detector=cv2.FaceDetectorYN.create(str(model),'',(w,h),0.6,0.3,5000)
        _,faces=detector.detect(image)
        gray=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY)
        haar=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')
        if haar.empty():raise ValueError('screen unavailable')
        suspect=(faces is not None and len(faces)>0) or len(haar.detectMultiScale(gray,1.1,5,minSize=(30,30)))>0
        if suspect:return {'safe':False,'reason':'FACE_SCREEN_BLOCKED'}
        if int(gray.max())<=2 or int(gray.min())>=253:return {'safe':False,'reason':'UNINFORMATIVE_FRAME'}
        return {'safe':True,'reason':'SCREENS_CLEAR','width':w,'height':h,
                'luminance':round(float(gray.mean()),2),'laplacianVariance':round(float(cv2.Laplacian(gray,cv2.CV_64F).var()),2),
                'siftKeypoints':len(cv2.SIFT_create(nfeatures=1500).detect(gray,None)),
                'sha256':hashlib.sha256(raw).hexdigest()}
    finally:
        raw[:]=b'\0'*len(raw)
        for array in (image,gray):
            if array is not None:array.fill(0)


if __name__=='__main__':
    try:
        data=sys.stdin.buffer.read(300001)
        if len(data)>300000:raise ValueError('size')
        result=screen(json.loads(data)['frame'],sys.argv[1])
        print(json.dumps(result,allow_nan=False))
    except Exception:print(json.dumps({'safe':False,'reason':'SCREEN_UNAVAILABLE'}));sys.exit(1)
