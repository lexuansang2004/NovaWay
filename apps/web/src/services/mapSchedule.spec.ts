import { describe, expect, it } from 'vitest';
import { roadSchemeAt } from './mapSchedule';
describe('Vietnam fixed map schedule', () => {
  it.each([
    ['2026-11-01T05:59:59+07:00', 'night'], ['2026-11-01T06:00:00+07:00', 'street'],
    ['2026-11-01T17:29:59+07:00', 'street'], ['2026-11-01T17:30:00+07:00', 'night'],
    ['2026-11-01T23:59:59+07:00', 'night'], ['2026-11-02T00:00:00+07:00', 'night'],
    ['2026-11-01T23:00:00Z', 'street'],
  ])('%s resolves to %s independently of the host timezone', (date, mode) => expect(roadSchemeAt(new Date(date))).toBe(mode));
});
