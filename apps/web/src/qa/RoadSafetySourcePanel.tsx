import { useEffect, useState } from 'react';
import { importSafetyCandidates, type SafetyCandidateBatch } from '../services/roadSafetyImport';
const button = 'min-h-11 rounded-xl border border-cyan-300/30 px-4 py-2 text-cyan-100 disabled:opacity-40';
export function RoadSafetySourcePanel() {
  const [batch, setBatch] = useState<SafetyCandidateBatch | null>(null), [error, setError] = useState(''), [version, setVersion] = useState(0), [index, setIndex] = useState(0);
  useEffect(() => {
    const c = new AbortController(); setBatch(null); setError(''); setIndex(0);
    const deadline = window.setTimeout(()=>{setError('Đọc snapshot quá 10 giây. Vui lòng thử lại khi kết nối cục bộ sẵn sàng.');c.abort();},10000);
    void (async () => {
      try {
        const [m, r] = await Promise.all(['/qa-data/source-manifest.json', '/qa-data/osm-pilot.json'].map(url => fetch(url, { signal: c.signal, cache: 'no-store', credentials: 'omit' })));
        if (!m.ok || !r.ok) throw Error();
        const [manifest, raw] = await Promise.all([m.json(), r.text()]);
        if (manifest.source !== 'osm' || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.sha256) || raw.length > 10485760) throw Error();
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))).map(b=>b.toString(16).padStart(2,'0')).join('');
        if (digest !== manifest.sha256) throw Error();
        const data = importSafetyCandidates('osm', JSON.parse(raw), manifest.fetchedAt);
        if (!c.signal.aborted) setBatch(data);
      } catch { if (!c.signal.aborted) setError('Chưa đọc được snapshot nguồn hợp lệ. Không dùng dữ liệu mẫu thay cho kết quả nguồn thật.'); }
      finally { clearTimeout(deadline); }
    })();
    return () => { clearTimeout(deadline); c.abort(); };
  }, [version]);
  const item = batch?.candidates[index];
  return <section aria-label="Kiểm dữ liệu nguồn" className="mx-auto max-w-6xl rounded-3xl border border-cyan-300/25 bg-slate-900 p-5 text-slate-100">
    <h2 className="text-xl font-bold">Ứng viên biển từ nguồn OSM</h2>
    <p className="mt-2 text-sm text-amber-100">Chỉ nghiên cứu nguồn; chưa có ứng viên nào được duyệt để cảnh báo trong chuyến đi.</p>
    {!batch && !error && <p role="status" className="mt-6 animate-pulse">Đang kiểm snapshot và dấu kiểm tra dữ liệu…</p>}
    {error && <div role="alert" className="mt-5"><p>{error}</p><button type="button" onClick={()=>setVersion(v=>v+1)} className={button+' mt-4'}>Thử đọc snapshot lại</button></div>}
    {batch && <><div aria-label="Thống kê nguồn" className="my-5 grid gap-3 sm:grid-cols-3"><p className="rounded-2xl bg-slate-950 p-4"><strong className="text-3xl text-cyan-200">{batch.candidates.length}</strong><br/>ứng viên · chưa kiểm chứng</p><p className="rounded-2xl bg-slate-950 p-4"><strong className="text-3xl">0</strong><br/>được phép cảnh báo live</p><p className="rounded-2xl bg-slate-950 p-4">Bỏ dữ liệu lỗi: {batch.rejected}<br/>{batch.truncated ? 'Đã chạm giới hạn nhập' : 'Không cắt bớt bởi giới hạn nhập'}</p></div>
      <p className="text-sm">Tải snapshot: {new Date(batch.fetchedAt).toLocaleString('vi-VN')} · đây không phải ngày khảo sát biển.</p>
      {item ? <article aria-label="Ứng viên đang xem" className="mt-4 rounded-2xl border border-white/15 p-4"><p className="text-xs text-cyan-200">{index+1} / {batch.candidates.length} · {item.sourceId}</p><h3 className="mt-2 text-lg font-semibold break-words">{item.description}</h3><p className="mt-2">Giới hạn được gắn trong dữ liệu: {item.limitKmh === null ? 'Chưa giải nghĩa được' : Number(item.limitKmh.toFixed(1))+' km/h'}</p><p>Chiều xe ứng viên: {item.travelHeading === null ? 'Chưa xác định' : item.travelHeading.toFixed(0)+'°'}</p><p>Geometry: {item.geometry.length} điểm · ngày quan sát: {item.observedAt ? new Date(item.observedAt).toLocaleDateString('vi-VN') : 'Chưa xác nhận'}</p><ul className="mt-3 space-y-1 text-sm text-amber-100">{item.issues.map(issue=><li key={issue}>• {issue}</li>)}</ul><div className="mt-4 flex gap-3"><button type="button" disabled={index===0} onClick={()=>setIndex(i=>i-1)} className={button}>Ứng viên trước</button><button type="button" disabled={index===batch.candidates.length-1} onClick={()=>setIndex(i=>i+1)} className={button}>Ứng viên tiếp</button></div></article> : <p className="my-6">Snapshot không có ứng viên hỗ trợ. Chưa thể kết luận ngoài đường không có biển.</p>}
      <p className="mt-5 text-sm text-slate-400">{batch.attribution} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="text-cyan-200">Nguồn và giấy phép ODbL</a></p>
    </>}
  </section>;
}
