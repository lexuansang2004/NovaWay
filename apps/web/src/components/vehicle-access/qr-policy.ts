import type { QrPayload } from '@/services/vehicleAccess';
export function parseNovaWayCode(raw:string,kind:QrPayload['kind'],origin:string):string{
  const value=raw.trim(),pattern=kind==='novaway-account'?/^nwu_[a-f0-9]{36}$/:/^nwv_[a-f0-9]{48}$/;
  if(pattern.test(value))return value;
  if(value.startsWith('{')){try{const p=JSON.parse(value);if(p&&Object.keys(p).sort().join(',')==='code,kind,v'&&p.v===1&&p.kind===kind&&typeof p.code==='string'&&pattern.test(p.code))return p.code;}catch{/* No navigation or logging of QR contents. */}}
  if(kind==='novaway-vehicle'){try{const url=new URL(value);const hash=new URLSearchParams(url.hash.slice(1));const code=hash.get('vehicle');if(url.origin===origin&&url.pathname==='/vehicle-access'&&!url.search&&[...hash].length===1&&code&&pattern.test(code))return code;}catch{/* Invalid input remains in the dialog. */}}
  throw new Error(kind==='novaway-account'?'Cần QR tài khoản NovaWay; QR xe dùng ở Mượn & Thuê.':'Cần QR phương tiện hoặc mã/liên kết do người quản lý xe cung cấp.');
}
