import { end, type Marker } from './signLedger';

type Sign = { at: number; value: string };

export function readSigns(input: string, reference = false): Sign[] {
  const rows = input.trim() ? input.trim().split(/\r?\n/) : [];
  if (reference && !rows.length) throw Error('Cần danh sách kiểm kê độc lập.');
  if (rows.length > 200) throw Error('Tối đa 200 dòng mỗi danh sách.');
  const seen = new Set<string>();
  return rows.map((line, i) => {
    const m = /^(\d+(?:[.,]\d+)?)\s+(STOP|[1-9]\d{0,2})$/i.exec(line.trim());
    if (!m || Number(m[2]) > 200 || Number(m[1].replace(',', '.')) > end)
      throw Error('Kiểm tra dòng ' + (i+1) + ' trong ' + (reference ? 'kiểm kê.' : 'nguồn nền.'));
    const at = Number(m[1].replace(',', '.')), value = m[2].toUpperCase();
    const key = at + '/' + value;
    if (reference && seen.has(key)) throw Error('Kiểm kê có biển trùng vị trí và nội dung.');
    seen.add(key);
    return { at, value };
  });
}

export function ownSigns(markers: Marker[], now: number): Sign[] {
  return markers.filter(m => m.time <= now && m.until > now &&
    (m.kind === 'stop' || m.kind === 'speed') && m.sources.length &&
    m.sources.every(s => ['Khảo sát thủ công','Camera · STOP','Camera · thủ công'].includes(s)))
    .map(m => ({ at: m.at, value: m.kind === 'stop' ? 'STOP' : String(m.speed) }));
}

export function coverage(reference: Sign[], input: Sign[]) {
  if (!reference.length) throw Error('Thiếu kiểm kê.');
  const sorted = [...reference].sort((a,b) => a.at-b.at);
  const used = new Set<Sign>();
  let duplicates = 0, extra = 0;
  // Equal tolerance intervals: consume the earliest feasible reference first.
  for (const s of [...input].sort((a,b) => a.at-b.at)) {
    const candidates = sorted.filter(r => r.value === s.value && Math.abs(r.at-s.at) <= 8);
    const hit = candidates.find(r => !used.has(r));
    if (hit) used.add(hit);
    else if (candidates.length) duplicates++;
    else extra++;
  }
  return { hits: used.size, missed: sorted.length-used.size, duplicates, extra,
    percent: Math.round(1000*used.size/sorted.length)/10 };
}
