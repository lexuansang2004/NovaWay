import { MicrophonePermission } from '@/components/MicrophonePermission';
import { connectionsApi, vehicleAccessEnabled, type SafetyFriend } from '@/services/vehicleAccess';
import { PresencePreference } from '@/components/PresencePreference';
import { friendAlias } from '@/services/friendAlias';
import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, MapPin, Pencil, ShieldCheck, Siren, Trash2, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { LOCATION_SETTINGS_HELP } from '@/services/devicePermissions';
import { useLocale } from '@/contexts/locale';
import { field, panel, primary, secondary } from '@/components/vehicle-access/access-ui';
import { readSafetyContacts, readSafetyVCard, safetyContactPicker, safetyEmail, safetyFix, writeSafetyContacts,
  type SafetyContact, type SafetyPurpose } from '@/services/safetyContacts';

const empty = () => ({ id: '', name: '', email: '', phone: '', location: false, sos: false, checkIn: false });
const phoneValid = (phone: string) => /^\+?\d{6,15}$/.test(phone);

function PrivacySettings({ owner }: { owner: string }) {
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const { t, language } = useLocale();
  const [initial] = useState(() => {
    try { return { contacts: readSafetyContacts(owner), failed: false }; }
    catch { return { contacts: [], failed: true }; }
  });
  const [contacts, setContacts] = useState(initial.contacts);
  const [edit, setEdit] = useState<SafetyContact | null>(null);
  const [friends, setFriends] = useState<SafetyFriend[] | null>(null);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ subject: string; body: string; email: string } | null>(null);
  const [attach, setAttach] = useState(false);
  const [remove, setRemove] = useState('');
  const revision = useRef(0);
  const vcardInput = useRef<HTMLInputElement>(null);
  const contact = contacts.find(item => item.id === recipient);
  const picker = safetyContactPicker();
  const purposes = [
    { key: 'location', title: t('Chia sẻ vị trí một lần', 'Share a one-time location'), Icon: MapPin },
    { key: 'sos', title: t('SOS thủ công', 'Manual SOS'), Icon: Siren },
    { key: 'checkIn', title: t('Báo đã đến an toàn', 'Let them know I arrived'), Icon: CheckCircle2 },
  ] as const;

  function resetDraft() {
    revision.current++;
    setDraft(null);
    setBusy(false);
    setNotice('');
    setError('');
  }

  function save(next: SafetyContact[]) {
    if (initial.failed) return false;
    try {
      writeSafetyContacts(owner, next);
      setContacts(next);
      resetDraft();
      return true;
    } catch {
      setError(t('Trình duyệt chưa lưu được thay đổi.', 'The browser could not save your changes.'));
      return false;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    const name = edit.name.trim(), email = edit.email.trim(), phone = edit.phone.replace(/[\s().-]/g, '');
    if (!name || (!edit.friendId && !email && !phone) || (phone && !phoneValid(phone))) {
      setError(t('Nhập tên và email hoặc số điện thoại hợp lệ.', 'Enter a name and a valid email address or phone number.'));
      return;
    }
    const record = { ...edit, id: edit.id || crypto.randomUUID(), name, email, phone };
    const next = edit.id ? contacts.map(item => item.id === edit.id ? record : item) : [...contacts, record];
    if (save(next)) {
      setEdit(null);
      setRecipient(record.id);
      setAttach(false);
      setNotice(t('Đã lưu người liên hệ và quyền chia sẻ.', 'Contact and permissions saved.'));
    }
  }

  async function chooseContact() {
    if (!picker) return;
    resetDraft();
    const current = revision.current;
    try {
      const [entry] = await picker.select(['name', 'email', 'tel'], { multiple: false });
      if (current === revision.current && entry) setEdit({ ...empty(), name: entry.name?.[0] ?? '',
        email: entry.email?.[0] ?? '', phone: entry.tel?.[0] ?? '' });
    } catch (error) {
      if (current === revision.current && !(error instanceof DOMException && error.name === 'AbortError')) {
        setError(t('Chưa lấy được danh bạ. Bạn có thể thêm người liên hệ thủ công.', 'The contact picker could not open. You can add a contact manually.'));
      }
    }
  }

  async function importContact(file: File) {
    resetDraft();
    const current = revision.current;
    try {
      const values = await readSafetyVCard(file);
      if (current === revision.current) setEdit({ ...empty(), ...values });
    } catch {
      if (current === revision.current) setError(t('Chọn tệp .vcf của một người có tên và số điện thoại hoặc email.', 'Choose a .vcf file for one person with a name and phone number or email.'));
    }
  }

  async function openFriends() {
    if (loadingFriends) return;
    resetDraft();
    setEdit(null);
    const current = revision.current;
    setLoadingFriends(true);
    try {
      const result = await connectionsApi.get<SafetyFriend[]>('/safety-contacts');
      if (current === revision.current) setFriends(result);
    } catch {
      if (current === revision.current) setError(t('Chưa tải được bạn bè NovaWay. Hãy thử lại.', 'Could not load NovaWay friends. Please try again.'));
    } finally {
      setLoadingFriends(false);
    }
  }

  async function compose(purpose: SafetyPurpose) {
    if (!contact?.[purpose] || busy) return;
    resetDraft();
    const current = revision.current;
    const subject = purposes.find(item => item.key === purpose)!.title;
    let email = contact.email;
    if (contact.friendId) {
      setBusy(true);
      try {
        const available = (await connectionsApi.get<SafetyFriend[]>('/safety-contacts')).find(friend => friend.account_id === contact.friendId);
        if (current !== revision.current) return;
        if (!available) {
          setBusy(false);
          setError(t('Bạn bè này hiện không còn trong danh bạ kết nối.', 'This person is no longer in your connected friends.'));
          return;
        }
        email ||= available.safety_email ?? '';
        if (!email && !contact.phone) {
          setBusy(false);
          setError(t('Người này chưa chia sẻ email. Sửa liên hệ để thêm địa chỉ hoặc số điện thoại mà bạn đã biết.', 'This friend has not shared their email. Edit the contact to add an address or phone number you already know.'));
          return;
        }
      } catch {
        if (current !== revision.current) return;
        setBusy(false);
        setError(t('Chưa kiểm tra được quyền liên lạc của bạn bè. Hãy thử lại.', 'Could not check this friend’s contact permissions. Try again.'));
        return;
      }
    }
    let body = purpose === 'sos'
      ? t('Tôi cần trợ giúp. Vui lòng liên hệ với tôi ngay.', 'I need help. Please contact me now.')
      : purpose === 'checkIn' ? t('Tôi đã đến nơi an toàn.', 'I arrived safely.')
        : t('Đây là vị trí của tôi lúc chia sẻ.', 'This was my location at the time of sharing.');
    if (!acceptedTerms && purpose === 'location') {
      setBusy(false);
      setError('Cần đồng ý điều khoản sử dụng NovaWay trước khi lấy vị trí.');
      return;
    }
    if (acceptedTerms && (purpose === 'location' || (attach && contact.location))) {
      setBusy(true);
      try {
        const fix = await safetyFix();
        const time = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' }).format(fix.timestamp);
        body += '\n' + fix.url + '\n' + t('Thời điểm và sai số', 'Time and accuracy') + ': ' + time + ' · ±' + Math.ceil(fix.accuracy) + ' m';
      } catch (error) {
        if (current !== revision.current) return;
        setError(error instanceof Error && error.message === LOCATION_SETTINGS_HELP ? LOCATION_SETTINGS_HELP
          : t('Chưa lấy được vị trí mới. Hãy kiểm tra quyền vị trí rồi thử lại.', 'Could not get a fresh location. Check location permission and try again.'));
        if (purpose === 'location') { setBusy(false); return; }
      }
    }
    if (current !== revision.current) return;
    setBusy(false);
    setDraft({ subject, body, email });
  }

  async function copy() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.body);
      setNotice(t('Đã sao chép. Dán nội dung vào ứng dụng Tin nhắn trước khi gửi.', 'Copied. Paste the text into Messages before sending.'));
    } catch {
      setError(t('Hãy chọn và sao chép nội dung trong ô xem trước.', 'Select and copy the text in the preview.'));
    }
  }

  return <div className="mx-auto w-full max-w-4xl space-y-5 p-4 text-slate-200 sm:p-8">
    <header className="space-y-2">
      <ShieldCheck aria-hidden="true" className="size-8 text-cyan-300" />
      <h1 className="text-2xl font-semibold text-white sm:text-3xl">{t('Quyền riêng tư và an toàn', 'Privacy and safety')}</h1>
      <p className="text-sm text-slate-300">{t('Chọn từng người và thông tin bạn muốn chia sẻ với họ. Danh bạ lưu cho tài khoản này trên trình duyệt này.', 'Choose who to contact and what to share. Contacts are saved for this account in this browser.')}</p>
      <MicrophonePermission />
      <Link to="/setup?privacy=1" className="inline-flex min-h-11 w-fit max-w-full items-center rounded-xl border border-cyan-400/30 px-4 py-2 text-cyan-100 focus-visible:outline-2">{t('Quyền thiết bị và chia sẻ GPS', 'Device permissions and GPS sharing')}</Link>
      {!acceptedTerms && <TermsLink from="privacy" />}
    </header>
    {vehicleAccessEnabled && <PresencePreference />}
    {initial.failed && <p role="alert">{t('Chưa đọc được danh bạ đã lưu trên trình duyệt này.', 'Stored contacts could not be read in this browser.')}</p>}
    {error && <p role="alert" className="rounded-lg bg-amber-300/10 p-3 text-sm text-amber-100">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-cyan-300/10 p-3 text-sm text-cyan-100">{notice}</p>}
    <section className={panel+' space-y-4'}>
      <h2 className="text-lg font-semibold text-white">{t('Người liên hệ an toàn', 'Safety contacts')}</h2>
      <div className="flex flex-wrap gap-2">
        {vehicleAccessEnabled && <button type="button" className={primary} disabled={loadingFriends || initial.failed} onClick={() => void openFriends()}>{loadingFriends ? t('Đang tải bạn bè…', 'Loading friends…') : t('Thêm từ bạn bè NovaWay', 'Add from NovaWay friends')}</button>}
        <button type="button" className={secondary} disabled={initial.failed} onClick={() => { resetDraft(); setFriends(null); setEdit(empty()); }}><UserPlus className="size-4" />{t('Thêm thủ công', 'Add manually')}</button>
        <button type="button" className={secondary} disabled={initial.failed} onClick={() => vcardInput.current?.click()}>{t('Nhập tệp liên hệ (.vcf)', 'Import contact file (.vcf)')}</button>
        <input ref={vcardInput} type="file" hidden accept=".vcf,text/vcard,text/x-vcard"
          aria-label={t('Tệp liên hệ', 'Contact file')} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importContact(file);
          }} />
        {picker && <button type="button" className={secondary} disabled={initial.failed} onClick={() => void chooseContact()}>{t('Chọn từ danh bạ', 'Choose from contacts')}</button>}
      </div>
      {!picker && <p className="text-sm text-slate-400">{t('Trên iPhone, mở người cần thêm trong Danh bạ, chọn Chia sẻ liên hệ rồi lưu tệp để nhập vào NovaWay.', 'On iPhone, open a person in Contacts, tap Share Contact, then save the file to import it into NovaWay.')}</p>}
      {friends && <div className="space-y-2 rounded-xl border border-cyan-200/20 p-3">
        <h3 className="font-semibold">{t('Chọn bạn đã kết nối', 'Choose a connected friend')}</h3>
        {friends.length === 0 && <p className="text-sm">{t('Danh bạ chưa có bạn đã kết nối.', 'You have no connected friends yet.')}</p>}
        {friends.map(friend => {
          const alias = friendAlias(owner, friend.account_id);
          const added = contacts.some(contact => contact.friendId === friend.account_id);
          return <div key={friend.account_id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div><p>{alias || friend.public_name}</p>{alias && <p className="text-xs text-slate-400">{friend.public_name}</p>}</div>
            <button type="button" className={secondary} disabled={added} onClick={() => {
              resetDraft(); setFriends(null); setEdit({ ...empty(), name: alias || friend.public_name, friendId: friend.account_id });
            }}>{added ? t('Đã thêm', 'Added') : t('Chọn', 'Choose')}</button>
          </div>;
        })}
        <button type="button" className={secondary} onClick={() => setFriends(null)}>{t('Đóng danh sách', 'Close list')}</button>
      </div>}
      {edit && <form onSubmit={submit} className="space-y-3 rounded-xl border border-cyan-200/20 p-3">
        <label className="block">{t('Tên người liên hệ', 'Contact name')}<input required maxLength={100} className={field} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></label>
        {edit.friendId && <p className="text-sm text-slate-300">{t('NovaWay dùng email của bạn bè nếu họ cho phép. Bạn cũng có thể nhập địa chỉ liên hệ mà bạn đã biết.', 'NovaWay uses your friend’s email if they allow it. You can also enter an address you already know.')}</p>}
        <label className="block">Email<input type="email" maxLength={200} className={field} value={edit.email} onChange={e => setEdit({ ...edit, email: e.target.value })} /></label>
        <label className="block">{t('Số điện thoại', 'Phone number')}<input type="tel" maxLength={25} className={field} value={edit.phone} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></label>
        <fieldset className="space-y-1">
          <legend className="font-medium text-white">{t('Cho phép người này nhận', 'Allow this person to receive')}</legend>
          {purposes.map(({ key, title }) => <label key={key} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-cyan-400" checked={edit[key]} onChange={e => setEdit({ ...edit, [key]: e.target.checked })} />{title}</label>)}
        </fieldset>
        <div className="flex flex-wrap gap-2"><button className={primary}>{t('Lưu người liên hệ', 'Save contact')}</button><button type="button" className={secondary} onClick={() => setEdit(null)}>{t('Hủy', 'Cancel')}</button></div>
      </form>}
      {contacts.length === 0 && !edit && <p className="text-sm text-slate-400">{t('Thêm một người bạn tin cậy để chuẩn bị chia sẻ hoặc gửi SOS.', 'Add someone you trust to prepare a share or an SOS.')}</p>}
      {contacts.map(item => <div key={item.id} className="flex flex-wrap items-center gap-2 border-t border-white/10 py-2">
        <button className={recipient === item.id ? primary : secondary} type="button" aria-pressed={recipient === item.id} onClick={() => { resetDraft(); setRecipient(item.id); setAttach(false); }}><span className="break-all">{item.name}</span></button>
        <button className={secondary} type="button" aria-label={t('Sửa ', 'Edit ') + item.name} onClick={() => { resetDraft(); setEdit(item); }}><Pencil className="size-4" /></button>
        <button className={secondary} type="button" aria-label={t('Xóa ', 'Remove ') + item.name} onClick={() => setRemove(item.id)}><Trash2 className="size-4" /></button>
        {remove === item.id && <div className="flex w-full flex-wrap gap-2">
          <button className={secondary} type="button" onClick={() => { if (save(contacts.filter(person => person.id !== item.id))) { setRemove(''); if (edit?.id === item.id) setEdit(null); } }}>{t('Xác nhận xóa', 'Confirm removal')}</button>
          <button className={secondary} type="button" onClick={() => setRemove('')}>{t('Hủy', 'Cancel')}</button>
        </div>}
      </div>)}
    </section>
    {contact && !edit && <section className={panel+' space-y-3'} aria-label={t('Soạn chia sẻ', 'Prepare a message')}>
      <h2 className="break-words text-lg font-semibold text-white">{t('Gửi cho ', 'Send to ') + contact.name}</h2>
      {contact.location && (contact.sos || contact.checkIn) && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-cyan-400" checked={attach} onChange={e => { resetDraft(); setAttach(e.target.checked); }} />{t('Kèm vị trí hiện tại trong SOS hoặc báo đã đến', 'Include my current location in the SOS or check-in')}</label>}
      <div className="flex flex-wrap gap-2">{purposes.filter(item => contact[item.key]).map(({ key, title, Icon }) =>
        <button key={key} className={secondary} type="button" disabled={busy} onClick={() => void compose(key)}><Icon className="size-4" />{title}</button>)}</div>
      {!purposes.some(item => contact[item.key]) && <p className="text-sm">{t('Sửa người liên hệ để chọn quyền chia sẻ.', 'Edit this contact to choose sharing permissions.')}</p>}
      {busy && <p role="status">{t('Đang lấy vị trí mới…', 'Getting a fresh location…')}</p>}
      {draft && <div className="space-y-3">
        <label className="block">{t('Xem trước nội dung', 'Message preview')}<textarea className={field+' h-32'} readOnly value={draft.body} /></label>
        <p className="text-sm text-slate-300">{t('Kiểm tra người nhận và bấm gửi trong ứng dụng email hoặc Tin nhắn. Liên kết vị trí mở điểm tại thời điểm chia sẻ.', 'Check the recipient and send from your email or messaging app. A location link opens the point at the time of sharing.')}</p>
        <div className="flex flex-wrap gap-2">
          {draft.email && <a className={primary} href={safetyEmail(draft.email, 'NovaWay · ' + draft.subject, draft.body)}>{t('Mở Email', 'Open email')}</a>}
          <button type="button" className={secondary} onClick={() => void copy()}>{t('Sao chép nội dung', 'Copy message')}</button>
          {contact.phone && <a className={secondary} href={'sms:' + contact.phone}>{t('Mở Tin nhắn', 'Open Messages')}</a>}
        </div>
      </div>}
    </section>}
  </div>;
}

export default function PrivacyPage() {
  const { user } = useAuth();
  return user ? <PrivacySettings key={user.id} owner={user.id} /> : null;
}
