import { useState } from 'react';
import { coverage, ownSigns, readSigns } from './signCoverage';
import { end, type Marker } from './signLedger';

export function SignCoveragePanel({ markers }: { markers: Marker[] }) {
  const [sample, demo] = useState(false);
  const [ref, changeRef] = useState(''), [base, changeBase] = useState('');
  const [empty, confirmEmpty] = useState(false);
  function results() {
    try {
      const truth = readSigns(sample ? '12 STOP\n37 40\n63 STOP\n80 50' : ref, true);
      const before = readSigns(sample ? '13 STOP\n15 STOP\n36 40' : base);
      if (!before.length && !empty) return <p>Xác nhận nguồn nền trống để so sánh.</p>;
      const additional = sample ? readSigns('64 STOP\n79 50') : ownSigns(markers, Date.now());
      const a = coverage(truth, before), b = coverage(truth, [...before,...additional]);
      return <><p>{truth.length} biển kiểm kê · Thêm {additional.length} biển tại chỗ</p>
        <table><thead><tr><th>Chỉ số</th><th>Nền</th><th>+ NovaWay</th></tr></thead>
        <tbody>{[['Độ phủ',a.percent+'%',b.percent+'%'],['Khớp',a.hits,b.hits],['Bỏ sót',a.missed,b.missed],['Trùng',a.duplicates,b.duplicates],['Ngoài kiểm kê',a.extra,b.extra]].map(row =>
          <tr key={row[0]}>{row.map((v,i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table></>;
    } catch (e) { return <p>{e instanceof Error ? e.message : 'Kiểm tra dữ liệu'}</p>; }
  }
  return <details className="coverage"><summary>Đo độ phủ biển báo</summary>
    <button type="button" onClick={() => demo(!sample)}>{sample ? 'Trở về khảo sát' : 'Xem ví dụ mô phỏng'}</button>
    {sample ? <p>Mô phỏng riêng · Kiểm kê 4 biển ở 12, 37, 63 và 80 m. Nguồn nền ghi lặp biển STOP đầu tiên. NovaWay bổ sung hai biển cuối.</p> :
      <><small>Cùng chiều, tầng và loại xe đang chọn. Mỗi dòng ghi mét từ đầu tuyến (0–{Math.floor(end)}) và STOP hoặc tốc độ. Ví dụ 12 STOP hoặc 37 40.</small>
      <label>Kiểm kê độc lập<textarea rows={3} value={ref} onChange={e=>changeRef(e.target.value)}/></label>
      <label>OSM / Mapillary đã rà soát<textarea rows={3} value={base} onChange={e=>{changeBase(e.target.value);confirmEmpty(false)}}/></label>
      {!base.trim() && <button type="button" disabled={empty} onClick={()=>confirmEmpty(true)}>Xác nhận nền không có biển</button>}</>}
    {results()}
    <small>Ghép từng biển cùng nội dung trong phạm vi 8 m. Chỉ bổ sung biển tại chỗ còn hạn, không trộn mốc đã gắn nguồn ngoài.</small>
  </details>;
}
