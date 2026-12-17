import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/apiClient';
import { changeAccountPassword, registerAccount, UncertainAccountChangeError, validNewPassword } from './accountService';

const reply = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
let token = 'synthetic-account-a';
beforeEach(() => { token = 'synthetic-account-a'; vi.stubGlobal('sessionStorage', { getItem: () => token }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('account credential transport', () => {
  it('validates Unicode character and bcrypt UTF8 byte boundaries', () => {
    expect(validNewPassword('a'.repeat(72))).toBe(true); expect(validNewPassword('a'.repeat(73))).toBe(false);
    expect(validNewPassword('🔑'.repeat(4))).toBe(false); expect(validNewPassword('ấ'.repeat(24))).toBe(true); expect(validNewPassword('ấ'.repeat(25))).toBe(false);
  });
  it('registration uses existing unauthenticated contract and checks metadata', async () => {
    const f = vi.fn(async () => reply({ id: 'new', email: 'local@example.com', created_at: '2026-11-03T00:00:00Z' }, 201)); vi.stubGlobal('fetch', f);
    await registerAccount('local@example.com', 'SyntheticNew2026!'); expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]; expect(url).toMatch(/\/auth\/register$/);
    expect(init.headers).not.toHaveProperty('Authorization'); expect(JSON.parse(init.body as string)).toEqual({ email: 'local@example.com', password: 'SyntheticNew2026!' });
  });
  it('duplicate registration stays an explicit409 with no retry', async () => {
    const f = vi.fn(async () => reply({ error_code: 'EMAIL_ALREADY_EXISTS', message: 'duplicate' }, 409)); vi.stubGlobal('fetch', f);
    await expect(registerAccount('local@example.com', 'SyntheticNew2026!')).rejects.toBeInstanceOf(ApiError); expect(f).toHaveBeenCalledTimes(1);
  });
  it('lost or malformed registration response is uncertain, not confirmed failure', async () => {
    const f = vi.fn(async () => reply({ wrong: true })); vi.stubGlobal('fetch', f);
    await expect(registerAccount('local@example.com', 'SyntheticNew2026!')).rejects.toBeInstanceOf(UncertainAccountChangeError); expect(f).toHaveBeenCalledTimes(1);
  });
  it('registration deadline works even when fetch ignores abort', async () => {
    vi.useFakeTimers(); const f = vi.fn(() => new Promise<Response>(() => {})); vi.stubGlobal('fetch', f);
    const assertion = expect(registerAccount('local@example.com', 'SyntheticNew2026!')).rejects.toBeInstanceOf(UncertainAccountChangeError);
    await vi.advanceTimersByTimeAsync(15000); await assertion; expect(f).toHaveBeenCalledTimes(1);
  });
  it('password change expects204, current Bearer and only two password fields', async () => {
    const f = vi.fn(async () => reply(null, 204)); vi.stubGlobal('fetch', f);
    await changeAccountPassword('SyntheticOld2026!', 'SyntheticNew2026!');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]; expect(url).toMatch(/\/auth\/password$/); expect(init.headers).toHaveProperty('Authorization', 'Bearer synthetic-account-a');
    expect(JSON.parse(init.body as string)).toEqual({ current_password: 'SyntheticOld2026!', new_password: 'SyntheticNew2026!' }); expect(token).toBe('synthetic-account-a');
  });
  it('a200 JSON reply cannot be mistaken for the required204', async () => {
    vi.stubGlobal('fetch', async () => reply({ ok: true })); await expect(changeAccountPassword('SyntheticOld2026!', 'SyntheticNew2026!')).rejects.toBeInstanceOf(UncertainAccountChangeError);
  });
  it('wrong current password403 never becomes success or automatic retry', async () => {
    const f = vi.fn(async () => reply({ error_code: 'CURRENT_PASSWORD_INVALID', message: 'wrong' }, 403)); vi.stubGlobal('fetch', f);
    await expect(changeAccountPassword('wrong', 'SyntheticNew2026!')).rejects.toBeInstanceOf(ApiError); expect(f).toHaveBeenCalledTimes(1);
  });
  it('late old-account completion is uncertain and cannot alter the new token', async () => {
    vi.stubGlobal('fetch', async () => { token = 'synthetic-account-b'; return reply(null, 204); });
    await expect(changeAccountPassword('SyntheticOld2026!', 'SyntheticNew2026!')).rejects.toBeInstanceOf(UncertainAccountChangeError); expect(token).toBe('synthetic-account-b');
  });
  it('invalid password or already-aborted registration does not fetch', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f); const c = new AbortController(); c.abort();
    await expect(registerAccount('local@example.com', 'short')).rejects.toThrow(); await expect(registerAccount('local@example.com', 'SyntheticNew2026!', c.signal)).rejects.toThrow(); expect(f).not.toHaveBeenCalled();
  });
});
