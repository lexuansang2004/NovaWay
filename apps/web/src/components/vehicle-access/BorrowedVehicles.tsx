import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { listAvailableVehicles,selectAvailableVehicle,accessError,type AvailableVehicle } from '@/services/vehicleAccess';
import { primary,secondary,panel } from './access-ui';
export function BorrowedVehicles({selectionKey,onSelected}:{selectionKey:string;onSelected:()=>void}){
  const [vehicles,setVehicles]=useState<AvailableVehicle[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{let alive=true;void listAvailableVehicles().then(r=>{if(alive){setVehicles(r.filter(v=>v.relationship!=='owned'));setError('');}}).catch(e=>{if(alive)setError(accessError(e));});return()=>{alive=false;};},[retry,selectionKey]);
  async function select(id:string){setBusy(true);setError('');try{await selectAvailableVehicle(id);setRetry(r=>r+1);onSelected();}catch(e){setError(accessError(e));}finally{setBusy(false);}}
  return <section aria-label="Xe mượn và thuê đủ quyền" className="space-y-3 border-t border-slate-700 pt-6"><h2 className="text-xl font-semibold text-white">Xe mượn & thuê</h2>{error&&<p role="alert" className="text-amber-200">{error}<button className={secondary+' ml-2'} onClick={()=>setRetry(x=>x+1)}>Tải lại</button></p>}{vehicles?.length===0&&<div className={panel}><p>Chưa có xe mượn/thuê đủ quyền trong kỳ hạn.</p><Link className={secondary+' mt-4'} to="/vehicle-access">Mở Mượn & Thuê</Link></div>}{vehicles?.map(v=><article className={panel+' flex flex-wrap items-center justify-between gap-4'} key={v.id}><div><h3 className="font-semibold text-white">{v.license_plate} · {v.brand_model}</h3><p className="mt-1 text-sm text-cyan-200">{v.relationship==='rent'?'Xe thuê':'Xe mượn'} · Đủ quyền sử dụng</p></div>{v.is_active?<span className="text-teal-200">Đang chọn cho tài khoản này</span>:<button disabled={busy} className={primary} onClick={()=>void select(v.id)}>Chọn xe này</button>}</article>)}</section>;
}
