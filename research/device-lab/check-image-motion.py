"""2D image correspondence only; it cannot establish metric depth, baseline or speed."""
import hashlib
import json
from pathlib import Path
import sys
import cv2
import numpy as np

folder=Path(sys.argv[1]).resolve();output=Path(sys.argv[2]).resolve()
if output.exists():raise ValueError('Fresh evidence required')
images=[folder/name for name in ('rgb-01.jpg','rgb-02.jpg','rgb-03.jpg')]
frames=[cv2.imread(str(p),cv2.IMREAD_GRAYSCALE) for p in images]
if any(f is None for f in frames):raise ValueError('Three captures required')
sift=cv2.SIFT_create(nfeatures=1500);features=[sift.detectAndCompute(f,None) for f in frames];pairs=[]
for a,b in ((0,1),(0,2),(1,2)):
 ka,da=features[a];kb,db=features[b]
 matches=[] if da is None or db is None else [x for pair in cv2.BFMatcher().knnMatch(da,db,k=2) if len(pair)==2 for x,y in [pair] if x.distance<.75*y.distance]
 displacements=[float(np.linalg.norm(np.array(ka[m.queryIdx].pt)-np.array(kb[m.trainIdx].pt))) for m in matches]
 pairs.append({'pair':[a+1,b+1],'matches':len(matches),'median2DDisplacementPx':float(np.median(displacements)) if displacements else None})
result={'scope':'actual stationary RGB captures; image displacement is not baseline/depth/speed','sha256':[hashlib.sha256(p.read_bytes()).hexdigest() for p in images],'pairs':pairs,'metricDepth':'NOT_VERIFIED','mesh':'NOT_RECONSTRUCTED','knownStationary':True}
output.write_text(json.dumps(result,indent=2,allow_nan=False),encoding='utf-8');print(json.dumps(result))
for f in frames:f.fill(0)
