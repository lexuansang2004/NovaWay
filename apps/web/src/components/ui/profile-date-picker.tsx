import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog } from 'radix-ui';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { calendarCells, calendarDate, clampCalendarDate, dateLabel, displayCalendarDate, MAX_CALENDAR_DATE, MIN_CALENDAR_DATE, moveCalendarDate, moveCalendarMonth } from './date-only';

type Props = {
  id: string; label: string; value: string; onChange: (date: string) => void;
  disabled?: boolean; invalid?: boolean; describedBy?: string; max?: string; min?: string;
};
const focusStyle = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300';
const smallButton = 'inline-flex min-h-11 min-w-0 items-center justify-center rounded-xl border border-slate-700 px-[8px] text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-35 ' + focusStyle;
const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];

export function ProfileDatePicker({ id, label, value, onChange, disabled, invalid, describedBy, max = MAX_CALENDAR_DATE, min = MIN_CALENDAR_DATE }: Props) {
  const today = new Date().toISOString().slice(0, 10);
  const bound = (date:string) => { const upper=clampCalendarDate(date,max);return upper<min?min:upper; };
  const initial = bound(calendarDate(value) ? value : today);
  const [open, setOpen] = useState(false), [focused, setFocused] = useState(initial);
  const [month, setMonth] = useState(initial.slice(0, 7));
  const [years, setYears] = useState(false), [yearStart, setYearStart] = useState(1900);
  const content = useRef<HTMLDivElement>(null);
  const year = Number(month.slice(0, 4)), monthNumber = Number(month.slice(5, 7));
  const cells = calendarCells(month), maxYear = Number(max.slice(0, 4)), minYear=Number(min.slice(0,4));

  function showDate(date: string) { const bounded=bound(date);setFocused(bounded); setMonth(bounded.slice(0, 7)); }
  function changeOpen(next: boolean) {
    if (next) { showDate(clampCalendarDate(calendarDate(value) ? value : today, max)); setYears(false); }
    setOpen(next);
  }
  // Focus only within this transient calendar, never a profile field or document value.
  useLayoutEffect(() => {
    if (open) content.current?.querySelector<HTMLButtonElement>(years ? '[data-calendar-year-focus="true"]' : '[data-calendar-focus="true"]')?.focus();
  }, [open, focused, years]);
  function choose(date: string) { onChange(date); setOpen(false); }
  function keyboard(event: KeyboardEvent<HTMLTableElement>) {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const day = calendarDate(focused)!;
    let next: string | undefined;
    switch (event.key) {
      case 'ArrowLeft': next = moveCalendarDate(focused, -1, max); break;
      case 'ArrowRight': next = moveCalendarDate(focused, 1, max); break;
      case 'ArrowUp': next = moveCalendarDate(focused, -7, max); break;
      case 'ArrowDown': next = moveCalendarDate(focused, 7, max); break;
      case 'Home': next = moveCalendarDate(focused, -(day.getUTCDay() + 6) % 7, max); break;
      case 'End': next = moveCalendarDate(focused, 6 - (day.getUTCDay() + 6) % 7, max); break;
      case 'PageUp': next = moveCalendarMonth(focused, event.shiftKey ? -12 : -1, max); break;
      case 'PageDown': next = moveCalendarMonth(focused, event.shiftKey ? 12 : 1, max); break;
    }
    if (next) { event.preventDefault(); showDate(next); }
  }
  function changeMonth(amount: number) { showDate(moveCalendarMonth(focused, amount, max)); }

  return <Dialog.Root open={open} onOpenChange={changeOpen}>
    <Dialog.Trigger asChild>
      <button id={id} type="button" disabled={disabled} aria-invalid={invalid} aria-describedby={describedBy}
        aria-label={label + (value ? ': ' + displayCalendarDate(value) : ': Chọn ngày')}
        className={'flex min-h-12 w-full min-w-0 items-center gap-3 rounded-xl border bg-slate-950 px-3 py-2 text-left text-sm disabled:opacity-50 ' + focusStyle + (invalid ? ' border-amber-300' : ' border-slate-600 hover:border-cyan-300/60')}>
        <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-cyan-300" />
        <span className={'min-w-0 flex-1 [overflow-wrap:anywhere] ' + (value ? 'text-white' : 'text-slate-400')}>{value ? displayCalendarDate(value) : 'Chọn ngày'}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm" />
      <Dialog.Content ref={content} aria-label={'Chọn ' + label.toLocaleLowerCase('vi-VN')}
        onOpenAutoFocus={event => { event.preventDefault(); content.current?.querySelector<HTMLButtonElement>('[data-calendar-focus="true"]')?.focus(); }}
        className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-16px)] w-[min(360px,calc(100vw-16px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-cyan-300/25 bg-slate-900 p-3 text-white shadow-2xl shadow-black/60 outline-none">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Dialog.Title className="min-w-0 text-sm font-medium text-slate-300 [overflow-wrap:anywhere]">{label}</Dialog.Title>
          <Dialog.Close asChild><button type="button" aria-label="Đóng lịch" className={'inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 ' + focusStyle}><X aria-hidden="true" className="size-5" /></button></Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">Chọn ngày bằng lịch. Dùng phím mũi tên đổi ngày, Page Up hoặc Page Down đổi tháng, Escape để đóng.</Dialog.Description>
        <h3 id={id + '-month'} aria-live="polite" className="sr-only">Tháng {monthNumber}, {year}</h3>
        <div className="mb-3 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1">
          <button type="button" aria-label={years ? 'Nhóm năm trước' : 'Tháng trước'} className={smallButton + ' px-0'} disabled={years ? yearStart <= minYear : month <= min.slice(0, 7)} onClick={() => years ? setYearStart(s => Math.max(minYear, s - 12)) : changeMonth(-1)}><ChevronLeft aria-hidden="true" className="size-5" /></button>
          {years ? <span className="min-w-0 text-center text-sm font-medium [overflow-wrap:anywhere]" aria-live="polite">{yearStart}–{Math.min(maxYear, yearStart + 11)}</span> : <div className="flex min-w-0 flex-wrap items-center justify-center gap-1">
            <select aria-label="Tháng" value={monthNumber} className={'min-h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2 text-sm ' + focusStyle}
              onChange={e => showDate(moveCalendarMonth(focused, Number(e.target.value) - monthNumber, max))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1} disabled={(year === maxYear && i + 1 > Number(max.slice(5, 7))) || (year===minYear&&i+1<Number(min.slice(5,7)))}>Tháng {i + 1}</option>)}
            </select>
            <button type="button" aria-label={'Chọn năm, ' + year} className={smallButton + ' gap-1'} onClick={() => { setYearStart(minYear + Math.floor((year - minYear) / 12) * 12); setYears(true); }}>{year}<ChevronDown aria-hidden="true" className="size-3" /></button>
          </div>}
          <button type="button" aria-label={years ? 'Nhóm năm sau' : 'Tháng sau'} className={smallButton + ' px-0'} disabled={years ? yearStart + 12 > maxYear : month >= max.slice(0, 7)} onClick={() => years ? setYearStart(s => s + 12) : changeMonth(1)}><ChevronRight aria-hidden="true" className="size-5" /></button>
        </div>
        {years ? <div aria-label="Chọn năm" className="grid grid-cols-3 gap-2">
          {Array.from({ length: Math.min(12, maxYear - yearStart + 1) }, (_, i) => yearStart + i).map(n => <button key={n} type="button" aria-pressed={n === year} data-calendar-year-focus={n === year} className={smallButton + (n === year ? ' border-cyan-300 bg-cyan-400/15 text-cyan-100' : '')}
            onClick={() => { showDate(moveCalendarMonth(focused, (n - year) * 12, max)); setYears(false); }}>{n}</button>)}
          <button type="button" className={smallButton + ' col-span-3'} onClick={() => setYears(false)}>Về lịch tháng</button>
        </div> : <table role="grid" aria-labelledby={id + '-month'} onKeyDown={keyboard} className="w-full table-fixed border-separate border-spacing-y-1 text-center text-sm">
          <thead><tr>{weekdays.map((name, i) => <th key={name} scope="col" aria-label={name} className="h-8 font-normal text-slate-400">{i === 6 ? 'CN' : 'T' + (i + 2)}</th>)}</tr></thead>
          <tbody>{Array.from({ length: cells.length / 7 }, (_, row) => <tr key={row}>{cells.slice(row * 7, row * 7 + 7).map((date, col) => <td key={col} role="gridcell" aria-selected={!!date && date === value} className="p-0">
            {date && <button type="button" tabIndex={date === focused ? 0 : -1} data-calendar-focus={date === focused} aria-label={dateLabel(date)} aria-current={date === today ? 'date' : undefined}
              disabled={date < min || date > max} onFocus={() => setFocused(date)} onClick={() => choose(date)}
              className={'mx-auto flex aspect-square min-h-9 w-full max-w-11 items-center justify-center rounded-xl border text-sm tabular-nums disabled:opacity-25 ' + focusStyle + (date === value ? ' border-cyan-300 bg-cyan-300 font-semibold text-slate-950' : date === today ? ' border-cyan-300/70 text-cyan-200 hover:bg-cyan-400/15' : ' border-transparent hover:bg-slate-700 ' + (date.startsWith(month) ? 'text-slate-100' : 'text-slate-500'))}>
              {Number(date.slice(8, 10))}
            </button>}
          </td>)}</tr>)}</tbody>
        </table>}
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-700 pt-3">
          <button type="button" className={smallButton} disabled={today<min||today>max} onClick={() => choose(today)}>Hôm nay</button>
          <button type="button" className={smallButton} disabled={!value} onClick={() => choose('')}>Bỏ chọn ngày</button>
        </div>
        <p className="mt-3 flex items-center gap-1 text-xs text-slate-400"><Check aria-hidden="true" className="size-3 shrink-0" />Ngày/tháng/năm · Chỉ cập nhật bản nháp</p>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
