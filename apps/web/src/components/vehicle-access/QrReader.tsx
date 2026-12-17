import { useEffect,useRef,useState } from 'react';
import jsQR from 'jsqr';
import { AccessDialog } from './AccessDialog';
import { field,primary,secondary } from './access-ui';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { CAMERA_SETTINGS_HELP, DeviceCameraDenied, observeDevicePermissionLoss, openDeviceCamera } from '@/services/devicePermissions';
export function QrReader({onCode,onClose}:{onCode:(code:string)=>void;onClose:()=>void}){
  const acceptedTerms=acceptedCurrentTerms(useAuth().user);
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),generation=useRef(0),frame=useRef(0);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[running,setRunning]=useState(false);
  function stop(){generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;}
  useEffect(()=>()=>stop(),[]);
  useEffect(()=>{
    if(!running)return;
    return observeDevicePermissionLoss('camera',()=>{stop();setRunning(false);setBusy(false);setError(CAMERA_SETTINGS_HELP);});
  },[running]);
  function found(text:string){stop();onCode(text);}
  async function start(){if(!acceptedTerms)return;stop();const current=++generation.current;setBusy(true);setError('');try{
    const media=await openDeviceCamera({video:{facingMode:{ideal:'environment'}},audio:false},()=>current===generation.current);
    if(current!==generation.current){media.getTracks().forEach(t=>t.stop());return;}stream.current=media;video.current!.srcObject=media;await video.current!.play();
    if(current!==generation.current)return;setRunning(true);const canvas=document.createElement('canvas');const context=canvas.getContext('2d',{willReadFrequently:true});
    const tick=()=>{if(current!==generation.current)return;const element=video.current;
      if(element&&element.readyState>=2&&context){canvas.width=Math.min(element.videoWidth,960);canvas.height=Math.round(canvas.width*element.videoHeight/element.videoWidth);context.drawImage(element,0,0,canvas.width,canvas.height);const image=context.getImageData(0,0,canvas.width,canvas.height);const code=jsQR(image.data,image.width,image.height);if(code){found(code.data);return;}}
      frame.current=requestAnimationFrame(tick);};tick();
  }catch(error){if(current===generation.current){stop();setRunning(false);setBusy(false);setError(error instanceof DeviceCameraDenied ? CAMERA_SETTINGS_HELP : 'Chưa mở được camera. Bạn có thể chọn ảnh QR hoặc nhập mã.');}}finally{if(current===generation.current)setBusy(false);}}
  async function image(file?:File){if(!file)return;stop();setRunning(false);setError('');if(file.size>4*1024*1024){setError('Ảnh QR cần nhỏ hơn 4 MiB.');return;}const current=++generation.current;
    try{const bitmap=await createImageBitmap(file);try{if(current!==generation.current)return;const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);const context=canvas.getContext('2d')!;context.drawImage(bitmap,0,0,canvas.width,canvas.height);const data=context.getImageData(0,0,canvas.width,canvas.height),code=jsQR(data.data,data.width,data.height);if(!code)throw Error();found(code.data);}finally{bitmap.close();}}catch{if(current===generation.current)setError('Chưa đọc được QR trong ảnh. Hãy chọn ảnh rõ hơn hoặc nhập mã.');}}
  return <AccessDialog title="Quét QR NovaWay" description="Ảnh QR chỉ được đọc trên thiết bị; không tải lên máy chủ." onClose={()=>{stop();onClose();}}><div className="space-y-4">
    <video ref={video} playsInline muted className={'w-full rounded-2xl bg-black '+(running?'':'hidden')} />
    {!running&&(acceptedTerms ? <button className={primary} disabled={busy} onClick={()=>void start()}>{busy?'Đang mở camera…':'Mở camera quét QR'}</button> : <TermsLink from="access" />)}
    {running&&<button className={secondary} onClick={()=>{stop();setRunning(false);}}>Dừng camera</button>}
    <label className="block text-sm">Hoặc chọn ảnh QR<input type="file" accept="image/png,image/jpeg" className={field} onChange={e=>{void image(e.target.files?.[0]);e.target.value='';}} /></label>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
  </div></AccessDialog>;
}
