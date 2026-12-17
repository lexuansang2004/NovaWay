import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import type { QrPayload } from '@/services/vehicleAccess';
export function NovaWayQr({payload}:{payload:QrPayload}){
  const qr=useMemo(()=>{const result=qrcode(0,'M');result.addData(JSON.stringify(payload));result.make();return result;},[payload]);
  const count=qr.getModuleCount();
  return <svg role="img" aria-label={payload.kind==='novaway-account'?'QR tài khoản NovaWay':'QR phương tiện NovaWay'} viewBox={`-4 -4 ${count+8} ${count+8}`} className="mx-auto h-auto w-full max-w-64 rounded-xl bg-white p-3" shapeRendering="crispEdges"><rect x="-4" y="-4" width={count+8} height={count+8} fill="white" />{Array.from({length:count*count},(_,i)=>qr.isDark(Math.floor(i/count),i%count)?<rect key={i} x={i%count} y={Math.floor(i/count)} width="1" height="1" fill="#020617"/>:null)}</svg>;
}
