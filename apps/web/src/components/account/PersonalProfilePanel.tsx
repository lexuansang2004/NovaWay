import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getToken } from '@/services/authService';
import { ApiError } from '@/lib/apiClient';
import { ProfileDatePicker } from '@/components/ui/profile-date-picker';
import { displayCalendarDate } from '@/components/ui/date-only';
import { readPersonalProfile, removePersonalProfile, savePersonalProfile, type PersonalProfile, type PersonalProfileSnapshot } from '@/services/personalProfileService';
import { documentFields, draftFromProfile, fieldLabels, fieldLimits, personalFields, profileFromDraft, sameProfile, validateProfileDraft, type ProfileDraft, type ProfileField } from './personalProfileForm';

const button = 'inline-flex min-h-11 max-w-full items-center justify-center rounded-xl border border-cyan-300/30 px-4 py-2 text-sm font-medium text-cyan-100 [overflow-wrap:anywhere] hover:bg-cyan-300/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' bg-cyan-400 text-slate-950 hover:bg-cyan-300';
const inputStyle = 'min-h-11 w-full min-w-0 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-white focus-visible:outline-cyan-300';
type Uncertain = { kind: 'save' | 'delete'; target: PersonalProfile | null };
const errorText = (e: unknown) => e instanceof ApiError ? e.message : 'Chưa kết nối được hồ sơ. Hãy kiểm tra kết nối rồi thử lại.';

export function PersonalProfilePanel() {
  const token = getToken() ?? '';
  const [loaded, setLoaded] = useState<{ token: string; value: PersonalProfileSnapshot } | null>(null);
  const [busy, setBusy] = useState<'load' | 'save' | 'delete' | null>('load');
  const [error, setError] = useState<string | null>(null), [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState(false), [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromProfile(null));
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [consent, setConsent] = useState(false), [showNumbers, setShowNumbers] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false), [conflict, setConflict] = useState(false);
  const [uncertain, setUncertain] = useState<Uncertain | null>(null);
  const life = useRef({ controller: null as AbortController | null, sequence: 0, busy: false }).current;
  const snapshot = loaded?.token === token ? loaded.value : null;
  const heading = useRef<HTMLHeadingElement>(null);

  async function load(check?: Uncertain) {
    if (life.busy) return;
    life.busy = true; const n = ++life.sequence, controller = new AbortController(); life.controller = controller;
    const timer = setTimeout(() => controller.abort(), 15_000), valid = () => n === life.sequence && getToken() === token;
    setBusy('load'); setError(null);
    try {
      const value = await readPersonalProfile(token, controller.signal);
      if (!valid()) return;
      setLoaded({ token, value });
      if (check) {
        setUncertain(null);
        if (sameProfile(value.profile, check.target)) {
          setEditing(false); setConflict(false); setConfirmDelete(false); setConsent(false); setDraft(draftFromProfile(null));
          setMessage(check.kind === 'save' ? 'Đã đối chiếu: máy chủ đã lưu hồ sơ.' : 'Đã đối chiếu: thông tin hồ sơ đã được xóa.');
        } else {
          setConflict(true); setMessage('Bản trên máy chủ khác yêu cầu vừa gửi. Bản nháp được giữ; hãy tải bản mới trước khi sửa tiếp.');
        }
      }
    } catch (e) { if (valid()) setError(errorText(e)); }
    finally { clearTimeout(timer); if (valid()) { life.busy = false; setBusy(null); } }
  }
  useEffect(() => {
    life.busy = false; setLoaded(null); setEditing(false); setUncertain(null); setError(null); setMessage(null);
    setDraft(draftFromProfile(null)); setConsent(false); setShowNumbers(false); setConflict(false); setConfirmDelete(false);
    void load();
    return () => { life.sequence++; life.controller?.abort(); life.busy = false; };
    // Only a session change restarts loading; editing must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function edit() {
    if (!snapshot || busy || uncertain) return;
    setDraft(draftFromProfile(snapshot.profile)); setStep(0); setErrors({}); setConsent(false);
    setConflict(false); setEditing(true); setError(null); setMessage(null); setConfirmDelete(false);
  }
  function next() {
    const found = validateProfileDraft(draft), fields = step === 0 ? personalFields : documentFields;
    const first = fields.find(key => found[key]); setErrors(found);
    if (first) { document.getElementById('profile-' + first)?.focus(); return; }
    setStep(s => Math.min(2, s + 1));
  }
  useEffect(() => { if (editing) heading.current?.focus(); }, [step, editing]);
  function cancel() { setEditing(false); setDraft(draftFromProfile(null)); setConsent(false); setErrors({}); setError(null); }
  async function mutate(kind: 'save' | 'delete') {
    if (!snapshot || life.busy || conflict || uncertain) return;
    const target = kind === 'save' ? profileFromDraft(draft) : null;
    if (kind === 'save') {
      const found = validateProfileDraft(draft); setErrors(found);
      const first = [...personalFields, ...documentFields].find(key => found[key]);
      if (first) { setStep(personalFields.includes(first) ? 0 : 1); return; }
      if (!consent) { setError('Hãy đánh dấu đồng ý lưu thông tin hồ sơ.'); return; }
    }
    life.busy = true; const n = ++life.sequence, controller = new AbortController(); life.controller = controller;
    const timer = setTimeout(() => controller.abort(), 25_000), valid = () => n === life.sequence && getToken() === token;
    setBusy(kind); setError(null); setMessage(null);
    try {
      if (kind === 'save') {
        const value = await savePersonalProfile(token, snapshot.revision, target!, controller.signal);
        if (valid()) { setLoaded({ token, value }); setMessage('Đã lưu thông tin hồ sơ tự khai.'); }
      } else {
        await removePersonalProfile(token, snapshot.revision, controller.signal);
        if (valid()) { setLoaded({ token, value: { revision: snapshot.revision + 1, profile: null, verification_status: 'not_submitted', updated_at: null } }); setMessage('Đã xóa thông tin hồ sơ. Tài khoản và mẫu nhận diện vẫn được giữ.'); }
      }
      if (valid()) { setEditing(false); setDraft(draftFromProfile(null)); setConsent(false); setConfirmDelete(false); setShowNumbers(false); }
    } catch (e) {
      if (!valid()) return;
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setError(errorText(e)); if (e.status === 409) setConflict(true);
      } else { setUncertain({ kind, target }); setError('Chưa xác nhận được kết quả. Kiểm tra lại máy chủ trước khi thao tác tiếp; bản nháp được giữ.'); }
    } finally { clearTimeout(timer); if (valid()) { life.busy = false; setBusy(null); } }
  }
  function submit(event: FormEvent) { event.preventDefault(); if (step < 2) next(); else void mutate('save'); }
  const fields = step === 0 ? personalFields : documentFields;
  const blocked = !!busy || conflict || !!uncertain;
  const expired = snapshot?.profile && [snapshot.profile.identity_expires_on, snapshot.profile.license_expires_on].some(d => d && d < new Date().toISOString().slice(0, 10));
  return <section className="min-w-0 rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4 sm:p-6" aria-label="Thông tin hồ sơ" aria-busy={busy !== null}>
    {message && <p role="status" className="mb-4 text-sm text-emerald-200 [overflow-wrap:anywhere]">{message}</p>}
    {error && <div role="alert" className="mb-4 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-amber-100 [overflow-wrap:anywhere]">{error}</div>}
    {busy === 'load' && <p role="status" className="mb-4 text-cyan-200">Đang tải hồ sơ…</p>}
    {(!snapshot || uncertain) && !busy && <button type="button" className={button} onClick={() => void load(uncertain ?? undefined)}>{uncertain ? 'Kiểm tra kết quả' : 'Thử tải hồ sơ lại'}</button>}
    {conflict && !busy && <button type="button" className={button} onClick={() => { setConflict(false); setEditing(false); setDraft(draftFromProfile(null)); void load(); }}>Tải bản mới và bỏ bản nháp</button>}
    {snapshot && !editing && <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><h2 className="text-lg font-semibold text-white">Thông tin cá nhân</h2><span className="rounded-full border border-amber-300/20 px-3 py-1 text-xs text-amber-200">{snapshot.profile ? 'Thông tin tự khai · Chưa đối chiếu' : 'Chưa bổ sung hồ sơ'}</span></div>
      {snapshot.profile ? <>
        <ProfileValues profile={snapshot.profile} fields={personalFields} showNumbers={showNumbers} />
        <details className="my-4 rounded-xl border border-slate-700 p-3"><summary className="min-h-11 cursor-pointer text-cyan-200">Giấy tờ đã khai báo</summary>
          <ProfileValues profile={snapshot.profile} fields={documentFields} showNumbers={showNumbers} />
          <button type="button" className={button} onClick={() => setShowNumbers(s => !s)}>{showNumbers ? 'Ẩn số giấy tờ' : 'Hiện số giấy tờ của tôi'}</button>
        </details>
        {expired && <p className="mb-4 text-sm text-amber-200">Có ngày hết hạn giấy tờ đã qua. Hãy kiểm tra và cập nhật; hồ sơ này chưa được xác minh.</p>}
      </> : <p className="mb-5 text-slate-300">Bổ sung thông tin cá nhân và giấy tờ theo từng bước. Việc khai báo chưa xác minh danh tính hoặc quyền sở hữu xe.</p>}
      <div className="flex flex-wrap gap-3"><button type="button" className={primary} onClick={edit} disabled={blocked}>{snapshot.profile ? 'Chỉnh sửa hồ sơ' : 'Bổ sung thông tin'}</button>
        {snapshot.profile && <button type="button" className={button} disabled={blocked} onClick={() => setConfirmDelete(true)}>Xóa thông tin hồ sơ</button>}
      </div>
    </>}
    {snapshot && editing && <form onSubmit={submit} autoComplete="off" noValidate>
      <ol aria-label="Các bước hồ sơ" className="mb-5 flex flex-wrap gap-2 text-sm">{['Cá nhân', 'Giấy tờ', 'Kiểm tra'].map((label, i) => <li key={label} aria-current={step === i ? 'step' : undefined} className={'rounded-full border px-3 py-2 ' + (step === i ? 'border-cyan-300 bg-cyan-400/10 text-cyan-100' : 'border-slate-700 text-slate-400')}>{i + 1} · {label}</li>)}</ol>
      <h2 ref={heading} tabIndex={-1} className="mb-4 text-lg font-semibold text-white">{['Thông tin cá nhân', 'Thông tin giấy tờ', 'Kiểm tra trước khi lưu'][step]}</h2>
      {step < 2 ? <div className="grid min-w-0 gap-4 sm:grid-cols-2">{fields.map(key => <div key={key} className={key === 'residence' ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
        <label htmlFor={'profile-' + key} className="mb-1 block text-sm text-slate-300">{fieldLabels[key]}{key === 'full_name' ? ' *' : ''}</label>
        {key === 'gender' ? <select id={'profile-' + key} value={draft[key]} disabled={blocked} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} className={inputStyle}><option value="unspecified">Không khai báo</option><option value="male">Nam</option><option value="female">Nữ</option></select> : key.endsWith('_on') || key === 'birth_date' ?
          <ProfileDatePicker id={'profile-' + key} label={fieldLabels[key]} value={draft[key]} disabled={blocked} invalid={!!errors[key]} describedBy={errors[key] ? 'error-' + key : undefined} max={['birth_date', 'identity_issued_on'].includes(key) ? new Date().toISOString().slice(0, 10) : undefined} onChange={value => { setDraft(d => ({ ...d, [key]: value })); setErrors(v => ({ ...v, [key]: undefined })); }} /> :
          <input id={'profile-' + key} name={key} type="text" value={draft[key]} inputMode={key === 'identity_number' ? 'numeric' : key === 'phone' ? 'tel' : undefined} maxLength={fieldLimits[key]} autoComplete="off" disabled={blocked} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? 'error-' + key : undefined} onChange={e => { setDraft(d => ({ ...d, [key]: e.target.value })); setErrors(v => ({ ...v, [key]: undefined })); }} className={inputStyle} />}
        {errors[key] && <p id={'error-' + key} className="mt-1 text-sm text-amber-200">{errors[key]}</p>}
      </div>)}</div> : <>
        <ProfileValues profile={profileFromDraft(draft)} fields={[...personalFields, ...documentFields]} showNumbers />
        <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-cyan-300/20 p-3 text-sm text-slate-200"><input type="checkbox" checked={consent} disabled={blocked} onChange={e => setConsent(e.target.checked)} className="mt-1 size-5 shrink-0" />Tôi đồng ý lưu thông tin hồ sơ mã hóa cho tài khoản này đến khi tôi xóa hồ sơ. Đây là thông tin tự khai, chưa được đối chiếu giấy tờ.</label>
        <p className="mt-2 text-sm text-slate-400">Không lưu ảnh căn cước. Xóa trên app không bảo đảm xóa tức thì backup/WAL.</p>
      </>}
      {step === 1 && <p className="mt-4 text-sm text-slate-400">Điền thông tin ghi trên giấy tờ, không chụp hoặc tải ảnh giấy tờ. Trường chưa có có thể để trống.</p>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><button type="button" className={button} disabled={!!busy || !!uncertain} onClick={step === 0 ? cancel : () => { setStep(s => s - 1); setError(null); }}>{step === 0 ? 'Hủy chỉnh sửa' : 'Quay lại'}</button><button type="submit" className={primary} disabled={blocked || (step === 2 && !consent)}>{busy === 'save' ? 'Đang lưu…' : step === 2 ? 'Lưu hồ sơ' : 'Tiếp tục'}</button></div>
    </form>}
    {confirmDelete && snapshot && <div role="group" aria-labelledby="profile-delete-title" className="mt-5 rounded-xl border border-rose-300/30 p-4">
      <h3 id="profile-delete-title" className="font-semibold text-rose-100">Xóa thông tin hồ sơ này?</h3><p className="my-3 text-sm text-slate-300">Xóa các trường cá nhân và giấy tờ đã khai báo; giữ tài khoản, chuyến đi và mẫu nhận diện riêng.</p>
      <div className="flex flex-wrap gap-3"><button type="button" className={button} disabled={!!busy} onClick={() => setConfirmDelete(false)}>Giữ hồ sơ</button><button type="button" className={button + ' border-rose-300/50 text-rose-100'} disabled={blocked} onClick={() => void mutate('delete')}>{busy === 'delete' ? 'Đang xóa…' : 'Xác nhận xóa hồ sơ'}</button></div>
    </div>}
  </section>;
}

function ProfileValues({ profile, fields, showNumbers }: { profile: PersonalProfile; fields: ProfileField[]; showNumbers: boolean }) {
  return <dl className="grid min-w-0 gap-x-5 gap-y-3 sm:grid-cols-2">{fields.map(key => {
    let value = profile[key] || 'Chưa bổ sung';
    if (key === 'gender') value = { male: 'Nam', female: 'Nữ', unspecified: 'Không khai báo' }[profile.gender];
    if ((key.endsWith('_on') || key === 'birth_date') && profile[key]) value = displayCalendarDate(profile[key]!);
    if (['identity_number', 'license_number'].includes(key) && profile[key] && !showNumbers) value = '••••••••' + profile[key]!.slice(-4);
    return <div key={key} className="min-w-0"><dt className="text-sm text-slate-400">{fieldLabels[key]}</dt><dd className="mt-1 text-white [overflow-wrap:anywhere]">{value}</dd></div>;
  })}</dl>;
}
