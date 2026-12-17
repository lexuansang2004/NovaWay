import { describe,it,expect } from 'vitest';
import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';
import { parseNovaWayCode } from './qr-policy';
describe('NovaWay QR transport and namespace policy',()=>{
  const origin='http://localhost:5173',account='nwu_'+'ab'.repeat(18),vehicle='nwv_'+'cd'.repeat(24);
  it('roundtrips actual account and vehicle QR matrices through the decoder',()=>{
    for(const [kind,code]of [['novaway-account',account],['novaway-vehicle',vehicle]] as const){
      const payload=JSON.stringify({v:1,kind,code}),qr=qrcode(0,'M');qr.addData(payload);qr.make();const size=(qr.getModuleCount()+8)*5,pixels=new Uint8ClampedArray(size*size*4).fill(255);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.floor(y/5)-4,c=Math.floor(x/5)-4;if(r>=0&&c>=0&&r<qr.getModuleCount()&&c<qr.getModuleCount()&&qr.isDark(r,c)){const p=(y*size+x)*4;pixels[p]=pixels[p+1]=pixels[p+2]=0;}}
      const decoded=jsQR(pixels,size,size);expect(decoded?.data).toBe(payload);expect(parseNovaWayCode(decoded!.data,kind,origin)).toBe(code);
    }
  });
  it('never resolves account QR as vehicle or vehicle QR as account',()=>{
    expect(()=>parseNovaWayCode(JSON.stringify({v:1,kind:'novaway-account',code:account}),'novaway-vehicle',origin)).toThrow();
    expect(()=>parseNovaWayCode(vehicle,'novaway-account',origin)).toThrow();
    expect(()=>parseNovaWayCode(JSON.stringify({v:2,kind:'novaway-vehicle',code:vehicle}),'novaway-vehicle',origin)).toThrow();
  });
  it('accepts only own-origin exact-path fragment links; never external navigation or extra fields',()=>{
    expect(parseNovaWayCode(origin+'/vehicle-access#vehicle='+vehicle,'novaway-vehicle',origin)).toBe(vehicle);
    for(const link of ['https://outside.example/vehicle-access#vehicle='+vehicle,origin+'/vehicles#vehicle='+vehicle,origin+'/vehicle-access?vehicle='+vehicle,origin+'/vehicle-access#vehicle='+vehicle+'&extra=1','javascript:alert(1)',JSON.stringify({v:1,kind:'novaway-vehicle',code:vehicle,owner_id:'forged'})])expect(()=>parseNovaWayCode(link,'novaway-vehicle',origin)).toThrow();
  });
});
