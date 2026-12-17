import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/apiClient';
import { reconcileLocalStart, startLocalTrip, StaleDriverStartError, UncertainLocalStartError } from './localTripStart';

const id = '00000000-0000-4000-8000-000000000901', vehicle = '00000000-0000-4000-8000-000000000902';
const started = { id, vehicle_id: vehicle, status: 'active', started_at: '2026-11-02T01:00:00.000Z', presentation_only: true };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let token: string | null;
beforeEach(() => { token = 'local-start-a'; vi.stubGlobal('sessionStorage', { getItem: () => token }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('atomic local start client and exact reconciliation', () => {
  it.each(['ThrottlerException: Too Many Requests', '<html>Too many requests</html>'])('429 without a contract code remains readable, without reconciliation or retry', async body => {
    const f = vi.fn(async () => new Response(body, { status: 429, headers: { 'Retry-After': '12' } })); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toMatchObject({ status: 429, errorCode: 'RATE_LIMITED', retryAfterSeconds: 12, message: expect.stringContaining('Vui lòng chờ') });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('one POST uses exact request/vehicle/consents/frames and current Bearer', async () => {
    const fetcher = vi.fn(async () => reply(started, 201)); vi.stubGlobal('fetch', fetcher);
    expect(await startLocalTrip(id, vehicle, ['ram1', 'ram2', 'ram3'])).toEqual(started);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/driver-identity\/trips\/start$/); expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer local-start-a' });
    expect(JSON.parse(init.body as string)).toEqual({ request_id: id, vehicle_id: vehicle, consent: true, presentation_consent: true, frames: ['ram1', 'ram2', 'ram3'] });
  });
  it('missing token never fetches', async () => {
    token = null; const f = vi.fn(); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toBeInstanceOf(StaleDriverStartError); expect(f).not.toHaveBeenCalled();
  });
  it.each([[403, 'DRIVER_NOT_MATCHED'], [400, 'DRIVER_PROFILE_REQUIRED'], [429, 'RATE_LIMITED'], [409, 'TRIP_ALREADY_ACTIVE']])('known %s rejection has no fake success or retry', async (status, code) => {
    const f = vi.fn(async () => reply({ error_code: code, message: 'expected rejection' }, status as number)); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toBeInstanceOf(ApiError); expect(f).toHaveBeenCalledTimes(1);
  });
  it('lost POST response can reconcile the exact active command, never another POST', async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(reply(started)); vi.stubGlobal('fetch', f);
    expect(await startLocalTrip(id, vehicle, [])).toEqual(started);
    expect(f.mock.calls.map(c => c[1].method)).toEqual(['POST', 'GET']); expect(f.mock.calls[1][0]).toMatch(new RegExp('/trips/' + id + '$'));
  });
  it('malformed ACK reconciles ended without inventing an active trip', async () => {
    const ended = { ...started, status: 'ended' };
    const f = vi.fn().mockResolvedValueOnce(reply({ wrong: true }, 201)).mockResolvedValueOnce(reply(ended)); vi.stubGlobal('fetch', f);
    expect((await startLocalTrip(id, vehicle, [])).status).toBe('ended');
  });
  it('404 after uncertain POST stays uncertain, not safe to create a new id', async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError('lost')).mockResolvedValueOnce(reply({ error_code: 'NOT_FOUND' }, 404)); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toBeInstanceOf(UncertainLocalStartError); expect(f).toHaveBeenCalledTimes(2);
  });
  it('wrong trip/vehicle ACK and GET cannot pass', async () => {
    const f = vi.fn(async () => reply({ ...started, vehicle_id: 'another' })); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toBeInstanceOf(UncertainLocalStartError);
  });
  it('old account completion cannot trigger a lookup with the new token', async () => {
    const f = vi.fn(async () => { token = 'local-start-b'; return reply(started); }); vi.stubGlobal('fetch', f);
    await expect(startLocalTrip(id, vehicle, [])).rejects.toBeInstanceOf(StaleDriverStartError); expect(f).toHaveBeenCalledTimes(1);
  });
  it('abort does not issue a lookup even when transport resolves late', async () => {
    let release!: (r: Response) => void; const f = vi.fn(() => new Promise<Response>(r => { release = r; })); vi.stubGlobal('fetch', f);
    const c = new AbortController(), request = startLocalTrip(id, vehicle, [], c.signal);
    const assertion = expect(request).rejects.toBeInstanceOf(StaleDriverStartError); c.abort(); release(reply(started)); await assertion; expect(f).toHaveBeenCalledTimes(1);
  });
  it('real deadline also works for a transport that ignores abort', async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(reply(started)); vi.stubGlobal('fetch', f);
    const request = startLocalTrip(id, vehicle, []); await vi.advanceTimersByTimeAsync(35000);
    expect(await request).toEqual(started); expect(f).toHaveBeenCalledTimes(2);
  });
  it('manual reconciliation validates exact identity without a POST', async () => {
    const f = vi.fn(async () => reply({ ...started, id: 'wrong' })); vi.stubGlobal('fetch', f);
    await expect(reconcileLocalStart(id, vehicle)).rejects.toBeInstanceOf(UncertainLocalStartError); expect(f).toHaveBeenCalledTimes(1);
  });
});
