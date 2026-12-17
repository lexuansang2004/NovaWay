import { useId, useState } from 'react';
import { useMotionPreference } from '@/contexts/motionPreferenceContext';
import { useLocale } from '@/contexts/locale';
import type { MotionChoice } from '@/services/motionPreference';
import { version } from '../../package.json';

const OPTIONS: { value: MotionChoice; label: string; description: string; english: string; englishDescription: string }[] = [
  { value: 'system', label: 'Theo hệ thống', description: 'Dùng thiết lập giảm chuyển động của hệ điều hành.', english: 'System', englishDescription: 'Use your operating system’s reduced motion setting.' },
  {
    value: 'reduced',
    label: 'Giảm chuyển động', english: 'Reduce motion',
    englishDescription: 'Turn off decorative animations and unnecessary transitions. Map data and alerts continue updating.',
    description: 'Tắt hiệu ứng trang trí và chuyển cảnh không cần thiết trên NovaWay. Dữ liệu bản đồ và cảnh báo vẫn cập nhật bình thường.',
  },
];

// WEB-12 (docs/web/WEB_ACCOUNT_RWD_SPEC.md §4.4, FR-WEBSETTINGS-01…05).
// One setting, two native radios: a change (click, tap, arrow keys, Space)
// applies and saves at once — there is no Save button and no third option.
// Storage problems are shown by the shared status region in AppLayout's main
// content, not by a second region here.
export default function SettingsPage() {
  const { choice, osReduced, setChoice } = useMotionPreference();
  const id = useId();
  const { t, language, setLanguage } = useLocale();
  const [languageError, setLanguageError] = useState(false);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold text-white [overflow-wrap:anywhere]">{t('Cài đặt', 'Settings')}</h1>
      <fieldset className="min-w-0 space-y-2 rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4 sm:p-6">
        <legend className="px-2 text-lg font-semibold text-white">{t('Ngôn ngữ hiển thị', 'Display language')}</legend>
        {(['vi', 'en'] as const).map(value => <label key={value} className="flex min-h-11 items-center gap-3 text-white">
          <input name={id+'-language'} type="radio" checked={language === value} onChange={() => setLanguageError(!setLanguage(value))} className="size-5 accent-cyan-400" />
          <span lang={value}>{value === 'vi' ? 'Tiếng Việt' : 'English'}</span>
        </label>)}
        {languageError && <p role="alert">{t('Chưa lưu được ngôn ngữ.', 'Could not save your language.')}</p>}
      </fieldset>

      <div className="min-w-0 rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4 sm:p-6">
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="text-lg font-semibold text-white [overflow-wrap:anywhere]">{t('Hiệu ứng giao diện', 'Interface motion')}</legend>
          <div className="mt-2 flex min-w-0 flex-col gap-4">
            <p className="text-sm text-slate-300 [overflow-wrap:anywhere]">{t('Chỉ áp dụng cho tài khoản này trên trình duyệt này.', 'Applies to this account in this browser only.')}</p>
            {OPTIONS.map((option) => {
              const descriptionId = `${id}-${option.value}`;
              return (
                <div key={option.value} className="flex min-w-0 flex-col gap-1">
                  <label className="flex min-h-11 w-fit max-w-full cursor-pointer items-center gap-3 text-base text-white [overflow-wrap:anywhere]">
                    <input
                      type="radio"
                      name={`${id}-motion`}
                      value={option.value}
                      checked={choice === option.value}
                      onChange={() => setChoice(option.value)}
                      aria-describedby={descriptionId}
                      className="h-5 w-5 shrink-0 accent-cyan-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                    />
                    <span className="min-w-0">{t(option.label, option.english)}</span>
                  </label>
                  <p id={descriptionId} className="pl-8 text-sm text-slate-400 [overflow-wrap:anywhere]">{t(option.description, option.englishDescription)}</p>
                </div>
              );
            })}
            {osReduced && (
              <p className="text-sm text-cyan-100 [overflow-wrap:anywhere]">{t('Hệ điều hành đang bật giảm chuyển động, nên hiệu ứng luôn được giảm.', 'Your operating system is set to reduce motion. Animation is reduced.')}</p>
            )}
          </div>
        </fieldset>
      </div>
      <p className="text-sm text-slate-400">NovaWay {version}</p>
    </div>
  );
}
