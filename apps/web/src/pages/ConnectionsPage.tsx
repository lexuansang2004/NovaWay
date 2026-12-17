import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/locale';
import { friendAlias, normalizedAlias, saveFriendAlias } from '@/services/friendAlias';
import { useEffect,useState } from 'react';
import { io } from 'socket.io-client';
import { QrCode,Search,Users,UserPlus,ShieldBan,Pencil } from 'lucide-react';
import { connectionsApi,accessError,type AccountCard,type ContactList,type SearchResult,type Connection } from '@/services/vehicleAccess';
import { primary,secondary,field,panel } from '@/components/vehicle-access/access-ui';
import { NovaWayQr } from '@/components/vehicle-access/NovaWayQr';
import { QrReader } from '@/components/vehicle-access/QrReader';
import { parseNovaWayCode } from '@/components/vehicle-access/qr-policy';
import { REALTIME_URL } from '@/lib/endpoints';
import { getToken } from '@/services/authService';
export default function ConnectionsPage(){
  const owner = useAuth().user?.id ?? '';
  const { t } = useLocale();
  const [aliasEdit, setAliasEdit] = useState<{ friend: string; name: string } | null>(null);
  const [shareSafetyEmail, setShareSafetyEmail] = useState(false);
  const [tab,setTab]=useState('friends'),[list,setList]=useState<ContactList|null>(null),[card,setCard]=useState<AccountCard|null>(null),[query,setQuery]=useState(''),[result,setResult]=useState<SearchResult|null>(null);
  const [name,setName]=useState(''),[discoverable,setDiscoverable]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[scan,setScan]=useState(false),[retry,setRetry]=useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let request = false;
    let refreshQueued = false;
    let loaded = false;
    const clearPresence = () => setList(current => current && {
      ...current, friends: current.friends.map(friend => ({ ...friend, online: null, offline_minutes: null })),
    });
    const refresh = (force = false) => {
      if (controller.signal.aborted || !navigator.onLine || (!force && document.hidden)) return;
      if (request) {
        if (force) refreshQueued = true;
        return;
      }
      request = true;
      void connectionsApi.get<ContactList>('', controller.signal).then(next => {
        if (controller.signal.aborted || !navigator.onLine || refreshQueued) return;
        if (!loaded) setError('');
        loaded = true;
        setList(next);
      }).catch(reason => {
        if (controller.signal.aborted || refreshQueued) return;
        clearPresence();
        if (!loaded) setError(accessError(reason));
      }).finally(() => {
        request = false;
        if (refreshQueued) {
          refreshQueued = false;
          refresh(true);
        }
      });
    };
    refresh(true);
    if (tab !== 'friends') return () => controller.abort();

    const token = getToken();
    const socket = token ? io(REALTIME_URL, { auth: { token }, transports: ['websocket'], autoConnect: false }) : null;
    const refreshVisible = () => refresh();
    const refreshFromEvent = () => refresh(true);
    socket?.on('connection:ready', () => socket.emit('presence:watch'));
    socket?.on('presence:ready', refreshFromEvent);
    socket?.on('presence:changed', refreshFromEvent);
    socket?.connect();
    const timer = window.setInterval(refreshVisible, 6_000);
    window.addEventListener('focus', refreshVisible);
    window.addEventListener('online', refreshFromEvent);
    window.addEventListener('offline', clearPresence);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      controller.abort(); window.clearInterval(timer);
      socket?.disconnect();
      window.removeEventListener('focus', refreshVisible); window.removeEventListener('online', refreshFromEvent);
      window.removeEventListener('offline', clearPresence);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [owner, tab, retry]);
  const [blocks,setBlocks]=useState<AccountCard[]>([]);
  useEffect(()=>{const c=new AbortController();void connectionsApi.get<AccountCard[]>('/blocks',c.signal).then(r=>{if(!c.signal.aborted)setBlocks(r);}).catch(()=>{});return()=>c.abort();},[message,retry]);
  useEffect(()=>{const c=new AbortController();void connectionsApi.get<AccountCard>('/me',c.signal).then(m=>{if(!c.signal.aborted){setCard(m);setName(m.public_name_set === false ? '' : m.public_name);setDiscoverable(m.discoverable);setShareSafetyEmail(m.safety_email_visible === true);}}).catch(e=>{if(!c.signal.aborted)setError(accessError(e));});return()=>c.abort();},[owner,retry]);
  async function action(work:()=>Promise<unknown>,success:string){if(busy)return;setBusy(true);setError('');setMessage('');try{await work();setList(await connectionsApi.get<ContactList>(''));setResult(null);setMessage(success);}catch(e){setError(accessError(e));}finally{setBusy(false);}}
  async function search(value=query){if(busy)return;setBusy(true);setResult(null);setError('');try{setResult(await connectionsApi.post<SearchResult>('/search',{query:value}));}catch(e){setError(accessError(e));}finally{setBusy(false);}}
  function qr(value:string){setScan(false);try{const code=parseNovaWayCode(value,'novaway-account',location.origin);setQuery(code);void search(code);}catch(e){setError((e as Error).message);}}
  function person(c: Connection, mode: 'friend'|'incoming'|'outgoing') {
    const alias = mode === 'friend' ? friendAlias(owner, c.account_id) : '';
    let presenceLabel = '';
    if (mode === 'friend' && c.online === true) presenceLabel = 'Online';
    if (mode === 'friend' && c.online === false) {
      const minutes = c.offline_minutes;
      presenceLabel = 'Offline';
      if (minutes === 0) presenceLabel = t('Offline dưới 1 phút', 'Offline less than 1 min ago');
      if (typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes > 0) {
        presenceLabel = t(`Offline cách đây ${minutes} phút`, `Offline ${minutes} min ago`);
      }
    }
    return <article key={c.id} className={panel + (mode === 'friend' ? ' grid gap-4' : ' flex flex-wrap items-center justify-between gap-4')}>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 flex-1 font-semibold text-white [overflow-wrap:anywhere]">{alias || c.public_name}</p>
          {presenceLabel && <span data-testid="friend-presence" data-state={c.online ? 'online' : 'offline'}
            className={'inline-flex max-w-[52%] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors duration-200 motion-reduce:transition-none ' +
              (c.online ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-slate-500/40 bg-slate-500/10 text-slate-200')}>
            <span aria-hidden="true" className={'size-1.5 shrink-0 rounded-full ' + (c.online ? 'bg-emerald-400' : 'bg-slate-400')} />
            <span className="min-w-0">{presenceLabel}</span>
          </span>}
        </div>
        {alias && <p className="text-sm text-slate-400">Tên công khai · {c.public_name}</p>}
        <p className="mt-1 text-sm text-slate-400">{mode==='friend'?'Bạn bè NovaWay':mode==='incoming'?'Đã gửi lời mời kết bạn đến bạn':'Đang chờ phản hồi'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {mode==='incoming'&&<><button disabled={busy} className={primary} onClick={()=>void action(()=>connectionsApi.post('/requests/'+c.id+'/reply',{decision:'accept'}),'Hai bên đã kết bạn.')}>Chấp nhận</button><button disabled={busy} className={secondary} onClick={()=>void action(()=>connectionsApi.post('/requests/'+c.id+'/reply',{decision:'reject'}),'Đã từ chối lời mời.')}>Từ chối</button></>}
        {mode==='friend'&&<>
          <button type="button" className={secondary} onClick={() => setAliasEdit({ friend: c.account_id, name: alias })}><Pencil className="size-4" aria-hidden="true" />Chỉnh tên gợi nhớ</button>
          <button type="button" disabled={busy} className={secondary} onClick={()=>void action(()=>connectionsApi.post('/blocks',{account_id:c.account_id}),'Đã chặn tài khoản. Thỏa thuận đang có không bị tự hủy.')}><ShieldBan className="size-4"/>Chặn</button>
        </>}
      </div>
      {aliasEdit?.friend === c.account_id && <form className="w-full space-y-3" onSubmit={event => {
        event.preventDefault();
        const next = normalizedAlias(aliasEdit.name);
        if (next === null) { setError('Tên gợi nhớ tối đa 80 ký tự, dùng chữ, số và dấu phân cách thông thường.'); return; }
        try { saveFriendAlias(owner, c.account_id, next); setAliasEdit(null); setError(''); setMessage('Đã lưu tên gợi nhớ trên trình duyệt này.'); }
        catch { setError('Trình duyệt chưa lưu được tên gợi nhớ.'); }
      }}>
        <label className="block">Tên gợi nhớ<input className={field} value={aliasEdit.name} maxLength={80} placeholder={c.public_name} onChange={event => setAliasEdit({ friend: c.account_id, name: event.target.value })} /></label>
        <p className="text-sm text-slate-400">Chỉ bạn thấy trên trình duyệt này. Xóa nội dung để dùng lại tên công khai.</p>
        <div className="flex gap-2"><button className={primary}>Lưu tên</button><button type="button" className={secondary} onClick={() => setAliasEdit(null)}>Hủy</button></div>
      </form>}
    </article>;
  }
  return <div className="mx-auto w-full max-w-5xl space-y-6 p-4 text-slate-200 sm:p-8 [overflow-wrap:anywhere]">
    <header><p className="text-xs tracking-widest text-cyan-300">KẾT NỐI ĐÚNG NGƯỜI</p><h1 className="mt-2 text-3xl font-semibold text-white">Danh bạ NovaWay</h1><p className="mt-2 text-slate-400">Tìm tài khoản bằng email đã đăng ký hoặc QR riêng. Kết bạn không cấp quyền dùng xe.</p></header>
    <div role="tablist" aria-label="Danh bạ" className="flex flex-wrap gap-2">{[['friends','Bạn bè',Users],['requests','Lời mời',UserPlus],['qr','QR của tôi',QrCode]].map(([id,label,Icon])=><button key={String(id)} role="tab" aria-selected={tab===id} className={tab===id?primary:secondary} onClick={()=>setTab(String(id))}>{typeof Icon!=='string'&&<Icon className="size-4"/>}{String(label)}</button>)}</div>
    <div aria-live="polite">{message&&<p role="status" className="rounded-xl bg-teal-400/10 p-3 text-teal-100">{message}</p>}{error&&<p role="alert" className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-amber-100">{error} <button className={secondary+' ml-2'} onClick={()=>setRetry(x=>x+1)}>Tải lại</button></p>}</div>
    {tab!=='qr'?<>
      <form className={panel+' space-y-4'} onSubmit={e=>{e.preventDefault();void search();}}><label className="block font-medium">Email hoặc mã tài khoản<input className={field} value={query} onChange={e=>setQuery(e.target.value)} maxLength={255} autoComplete="off" placeholder="Email đầy đủ của người bạn muốn kết nối" /></label><div className="flex flex-wrap gap-2"><button disabled={busy||!query.trim()} className={primary}><Search className="size-4"/>Tìm tài khoản</button><button type="button" className={secondary} onClick={()=>setScan(true)}><QrCode className="size-4"/>Quét QR tài khoản</button></div><p className="text-sm text-slate-400">Tìm theo số điện thoại chưa được hỗ trợ; NovaWay chưa có bước xác minh số đăng ký.</p>
      {result&&<div className="rounded-xl border border-cyan-300/30 p-4"><p className="font-semibold text-white">{result.public_name}</p><p className="my-2 text-sm">{result.is_friend?'Đã là bạn bè':result.connection?'Đang có lời mời giữa hai bên':'Kiểm tra đúng người trước khi gửi lời mời.'}</p>{!result.is_friend&&!result.connection&&<button disabled={busy} type="button" className={primary} onClick={()=>void action(()=>connectionsApi.post('/requests',{account_id:result.account_id}),'Đã gửi lời mời. Bên kia cần chấp thuận riêng.')}>Gửi lời mời kết bạn</button>}</div>}</form>
      {!list?<p role="status">Đang tải danh bạ…</p>:tab==='friends'?<section aria-label="Bạn bè" className="space-y-3">{list.friends.length?list.friends.map(c=>person(c,'friend')):<div className={panel}><h2 className="text-xl font-semibold text-white">Chưa có bạn bè</h2><p className="mt-2 text-slate-400">Tìm email đầy đủ hoặc quét QR của người bạn muốn kết nối.</p></div>}</section>:<section className="space-y-3"><h2 className="text-lg font-semibold">Lời mời nhận</h2>{list.incoming.length?list.incoming.map(c=>person(c,'incoming')):<p className="text-slate-400">Không có lời mời mới.</p>}<h2 className="pt-4 text-lg font-semibold">Đã gửi</h2>{list.outgoing.length?list.outgoing.map(c=>person(c,'outgoing')):<p className="text-slate-400">Chưa có lời mời đang chờ.</p>}</section>}
    </>:card&&<section className={panel+' grid gap-6 md:grid-cols-2'}><div className="space-y-4"><NovaWayQr payload={card.qr_payload}/><p className="text-center font-semibold">{card.public_name}</p><p className="text-sm text-slate-400">QR này chỉ giới thiệu tài khoản, không chứa giấy tờ hoặc quyền xe.</p><button className={secondary+' w-full'} onClick={()=>void navigator.clipboard.writeText(JSON.stringify(card.qr_payload)).then(()=>setMessage('Đã sao chép QR tài khoản.')).catch(()=>setError('Chưa sao chép được. Bạn có thể quét QR trên màn hình.'))}>Sao chép mã tài khoản</button></div><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action(async()=>{const updated=await connectionsApi.update({public_name:name,discoverable,safety_email_visible:shareSafetyEmail});setCard({...card,...updated});},'Đã lưu tùy chọn kết nối.');}}><label className="block">Tên công khai<input className={field} value={name} onChange={e=>setName(e.target.value)} maxLength={80}/></label><label className="flex items-start gap-3 rounded-xl border border-slate-700 p-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-cyan-300" checked={discoverable} onChange={e=>setDiscoverable(e.target.checked)}/><span>Cho người biết đúng email tìm thấy tài khoản này.</span></label><label className="flex items-start gap-3 rounded-xl border border-slate-700 p-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-cyan-300" checked={shareSafetyEmail} onChange={e=>setShareSafetyEmail(e.target.checked)}/><span>Cho bạn bè đã kết nối dùng email của tôi để gửi vị trí, SOS và báo đã đến.</span></label><p className="text-sm text-slate-400">Tên công khai chỉ dùng trong Danh bạ. Thông tin căn cước thuộc hồ sơ riêng.</p><button disabled={busy} className={primary}>Lưu tùy chọn</button></form></section>}
    {tab==='requests'&&blocks.length>0&&<section className={panel+' space-y-3'}><h2 className="font-semibold">Tài khoản bạn đã chặn</h2>{blocks.map(c=><div className="flex flex-wrap items-center justify-between gap-3" key={c.account_id}><span>{c.public_name}</span><button className={secondary} disabled={busy} onClick={()=>void action(()=>connectionsApi.unblock(c.account_id),'Đã gỡ chặn. Hai bên cần kết bạn lại nếu muốn kết nối.')}>Gỡ chặn</button></div>)}</section>}
    {scan&&<QrReader onCode={qr} onClose={()=>setScan(false)}/>}
  </div>;
}
