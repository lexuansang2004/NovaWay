"""Authorized object-only native camera QA. Screen, inspect, S=save, N=next, Q=stop."""
import base64
import hashlib
import json
import sys
import time
import tkinter as tk
from pathlib import Path
import cv2
import numpy as np
from guard import screen


def capture(output, model):
    output=Path(output).resolve();repo=Path(__file__).resolve().parents[2]
    if output.exists() or output==repo or repo in output.parents:raise ValueError('Fresh external output required')
    output.mkdir(parents=True,exist_ok=False)
    evidence={'scope':'native stationary environment camera only, not browser/mesh/depth/motion proof',
              'source_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              'guard_sha256':hashlib.sha256(Path(__file__).with_name('guard.py').read_bytes()).hexdigest(),
              'backend':'DirectShow','frames':[],'result':'RUNNING','camera_released':False}
    def save(): (output/'MANIFEST.json').write_text(json.dumps(evidence,indent=2,allow_nan=False),encoding='utf-8')
    save();cap=None;image=None;encoded=None;start=time.monotonic();window=None
    try:
        window=tk.Tk();window.withdraw();window.title('NovaWay Environment QA - screened preview')
        text=tk.Label(window,text='S: save inspected image | N: next frame | Q: close',font=('Arial',14));text.pack(padx=12,pady=10)
        picture=tk.Label(window);picture.pack()
        cap=cv2.VideoCapture(0,cv2.CAP_DSHOW)
        if not cap.isOpened():raise RuntimeError('CAMERA_UNAVAILABLE')
        cap.set(cv2.CAP_PROP_FRAME_WIDTH,640);cap.set(cv2.CAP_PROP_FRAME_HEIGHT,480)
        for _ in range(20):
            ok,image=cap.read()
            if not ok:raise RuntimeError('CAMERA_READ_FAILED')
            image.fill(0);image=None
        while len(evidence['frames'])<3 and time.monotonic()-start<90:
            ok,image=cap.read()
            if not ok:raise RuntimeError('CAMERA_READ_FAILED')
            ok,encoded=cv2.imencode('.jpg',image,[cv2.IMWRITE_JPEG_QUALITY,80])
            if not ok:raise RuntimeError('JPEG_FAILED')
            metadata=screen(base64.b64encode(encoded).decode(),model)
            if metadata.get('safe') is not True:
                evidence.update(result='BLOCKED_NO_IMAGE',reason=metadata.get('reason','SCREEN_UNAVAILABLE'));save();break
            rgb=cv2.cvtColor(image,cv2.COLOR_BGR2RGB);h,w=rgb.shape[:2]
            preview=tk.PhotoImage(data=('P6\n'+str(w)+' '+str(h)+'\n255\n').encode()+rgb.tobytes(),format='PPM');rgb.fill(0)
            picture.configure(image=preview);picture.image=preview;window.deiconify()
            text.configure(text='Screened frame | saved '+str(len(evidence['frames']))+'/3 | S save | N next | Q close')
            print(json.dumps({'state':'SCREENED_PREVIEW','saved':len(evidence['frames']),'width':metadata['width'],'height':metadata['height'],'keys':'S save exact screened frame, N discard/next, Q close'}),flush=True)
            action={'key':'timeout'}
            def choose(key):action['key']=key;window.quit()
            window.bind('<KeyPress>',lambda event:choose(event.keysym.lower()) if event.keysym.lower() in ('s','n','q','escape') else None)
            window.protocol('WM_DELETE_WINDOW',lambda:choose('q'))
            timer=window.after(max(1,int((90-time.monotonic()+start)*1000)),window.quit)
            window.mainloop()
            try:window.after_cancel(timer)
            except tk.TclError:pass
            picture.configure(image='');picture.image=None;preview=None
            if action['key'] in ('q','escape'):evidence['result']='CANCELLED';return evidence
            if action['key']=='timeout':evidence['result']='DEADLINE_STOPPED';return evidence
            if action['key']=='s':
                name='rgb-'+str(len(evidence['frames'])+1).zfill(2)+'.jpg'
                with (output/name).open('xb') as f:f.write(encoded.tobytes())
                evidence['frames'].append({'file':name,**metadata,'operator_inspected':True});save()
            image.fill(0);image=None;encoded.fill(0);encoded=None
        if evidence['result']=='RUNNING':evidence['result']='ENVIRONMENT_CAPTURED' if len(evidence['frames'])==3 else 'DEADLINE_STOPPED'
        return evidence
    except Exception as error:
        evidence.update(result='INCONCLUSIVE',reason=type(error).__name__)
        return evidence
    finally:
        for value in (image,encoded):
            if value is not None:value.fill(0)
        if cap is not None:cap.release();evidence['camera_released']=not cap.isOpened()
        if window is not None:
            try:window.destroy()
            except tk.TclError:pass
        save();print(json.dumps({'result':evidence['result'],'images':len(evidence['frames']),'camera_released':evidence['camera_released'],'reason':evidence.get('reason')}),flush=True)


if __name__=='__main__':capture(sys.argv[1],sys.argv[2])
