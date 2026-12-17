import { useEffect,useState } from 'react';
import { connectionsApi,accessError,type Contact,type ContactList,type SearchResult } from '@/services/vehicleAccess';
import { field,primary,secondary } from './access-ui';
import { QrReader } from './QrReader';
import { parseNovaWayCode } from './qr-policy';
export function PartnerPicker({value,onChange}:{value:Contact|null;onChange:(value:Contact)=>void}){
  const [friends,setFriends]=useState<ContactList['friends']>([]),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[scan,setScan]=useState(false);
  useEffect(()=>{const c=new AbortController();void connectionsApi.get<ContactList>('',c.signal).then(r=>{if(!c.signal.aborted)setFriends(r.friends);}).catch(e=>{if(!c.signal.aborted)setError(accessError(e));});return()=>c.abort();},[]);
  async function find(raw=query){setBusy(true);setError('');try{const person=await connectionsApi.post<SearchResult>('/search',{query:raw});onChange(person);}catch(e){setError(accessError(e));}finally{setBusy(false);}}
  return <div className="space-y-4"><label className="block">Chọn bạn trong danh bạ<select className={field} value={value?.account_id||''} onChange={e=>{const friend=friends.find(c=>c.account_id===e.target.value);if(friend)onChange(friend);}}><option value="">Chọn bạn bè NovaWay</option>{friends.map(p=><option key={p.account_id} value={p.account_id}>{p.public_name}</option>)}</select></label>
    <div className="rounded-xl border border-slate-700 p-4"><label className="block">Hoặc email / mã tài khoản<input className={field} value={query} onChange={e=>setQuery(e.target.value)} maxLength={255} autoComplete="off"/></label><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={secondary} disabled={busy||!query.trim()} onClick={()=>void find()}>Tìm đối tác</button><button type="button" className={secondary} onClick={()=>setScan(true)}>Quét QR tài khoản</button></div></div>
    {value&&<div className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 p-4"><p className="text-xs text-slate-400">ĐỐI TÁC ĐÃ CHỌN</p><p className="mt-1 font-semibold text-white">{value.public_name}</p><p className="mt-2 text-sm">Kiểm tra đúng người. Đề nghị không cấp quyền cho đến khi hoàn tất hồ sơ.</p></div>}
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
    {scan&&<QrReader onClose={()=>setScan(false)} onCode={raw=>{setScan(false);try{void find(parseNovaWayCode(raw,'novaway-account',location.origin));}catch(e){setError((e as Error).message);}}}/>}
    {busy&&<p role="status" className={primary}>Đang tìm đối tác…</p>}
  </div>;
}
