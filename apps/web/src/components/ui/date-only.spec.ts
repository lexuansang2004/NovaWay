import { describe, expect, it } from 'vitest';
import { calendarCells, calendarDate, displayCalendarDate, moveCalendarDate, moveCalendarMonth } from './date-only';

describe('profile calendar date boundaries', () => {
  it('accepts a leap day and rejects rolled-over or malformed dates', () => {
    expect(calendarDate('2000-02-29')).not.toBeNull();
    for (const value of ['1900-02-29', '2025-02-29', '2024-04-31', '2024-2-01', 'not-a-date']) expect(calendarDate(value)).toBeNull();
    expect(displayCalendarDate('2000-02-29')).toBe('29/02/2000');
  });
  it('clamps month/year movement without skipping February or creating a nonexistent day', () => {
    expect(moveCalendarMonth('2024-01-31', 1)).toBe('2024-02-29');
    expect(moveCalendarMonth('2024-02-29', 12)).toBe('2025-02-28');
    expect(moveCalendarMonth('2000-03-31', -1)).toBe('2000-02-29');
  });
  it('keeps calendar-only dates stable across DST transitions', () => {
    expect(moveCalendarDate('2024-03-10', 1)).toBe('2024-03-11');
    expect(moveCalendarDate('2024-11-03', -1)).toBe('2024-11-02');
  });
  it('clamps year and future boundaries in both directions', () => {
    expect(moveCalendarDate('1900-01-01', -1)).toBe('1900-01-01');
    expect(moveCalendarMonth('1900-01-01', -12)).toBe('1900-01-01');
    expect(moveCalendarDate('9999-12-31', 1)).toBe('9999-12-31');
    expect(moveCalendarMonth('9999-12-31', 1)).toBe('9999-12-31');
    expect(moveCalendarDate('2026-11-12', 1, '2026-11-12')).toBe('2026-11-12');
  });
  it('lays out Monday-first full weeks including adjacent-month cells', () => {
    const feb = calendarCells('2000-02');
    expect(feb[0]).toBe('2000-01-31'); expect(feb.at(-1)).toBe('2000-03-05'); expect(feb).toHaveLength(35);
    expect(feb.filter(d => d.startsWith('2000-02'))).toHaveLength(29);
    expect(calendarCells('2026-03')).toHaveLength(42);
    expect(calendarCells('9999-12').some(d => d.startsWith('+'))).toBe(false);
  });
});
