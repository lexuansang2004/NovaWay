import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '@/lib/apiClient';
import { getToken } from '@/services/authService';
import { endExistingTrip, StaleTripEndError } from './tripsService';
vi.mock('@/services/authService', () => ({ getToken: vi.fn() }));
const END = { id: 'trip-A', status: 'ended', ended_at: '2026-11-02T01:00:00Z' };
beforeEach(() => { vi.mocked(getToken).mockReturnValue('token-A'); });
afterEach(() => vi.restoreAllMocks());
describe('end trip result and ownership', () => {
  it('posts once with no body and resolves only a valid ended response for the same id', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(END);
    const get = vi.spyOn(apiClient, 'get');
    expect(await endExistingTrip('trip-A')).toEqual({ ...END, reconciled: false });
    expect(post).toHaveBeenCalledWith('/trips/trip-A/end', undefined, 'token-A', { signal: expect.any(AbortSignal) }); expect(get).not.toHaveBeenCalled();
  });
  it.each([new TypeError('network'), new ApiError(400, 'TRIP_NOT_ACTIVE', 'ended'), new ApiError(500, 'UNKNOWN', 'server')])('reconciles an uncertain/failed POST with the exact trip detail', async error => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(error);
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(END);
    expect(await endExistingTrip('trip-A')).toEqual({ ...END, reconciled: true });
    expect(get).toHaveBeenCalledWith('/trips/trip-A', 'token-A', { signal: expect.any(AbortSignal) });
  });
  it('does not invent success when reconciliation still reports active', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('lost'));
    vi.spyOn(apiClient, 'get').mockResolvedValue({ id: 'trip-A', status: 'active' });
    await expect(endExistingTrip('trip-A')).rejects.toThrow('vẫn đang hoạt động');
  });
  it.each([{ ...END, id: 'trip-B' }, { ...END, ended_at: 'invalid' }, { ...END, status: 'active' }, null])('does not accept malformed or other-trip ended data: %j', async value => {
    vi.spyOn(apiClient, 'post').mockResolvedValue(value);
    vi.spyOn(apiClient, 'get').mockResolvedValue(value);
    await expect(endExistingTrip('trip-A')).rejects.toThrow();
  });
  it('leaves an expired token untouched when both calls are unauthorized', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'expired'));
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'expired'));
    await expect(endExistingTrip('trip-A')).rejects.toThrow('Chưa xác nhận');
    expect(getToken()).toBe('token-A');
  });
  it('a late POST response for A cannot reconcile or return success in session B', async () => {
    let complete!: (v: unknown) => void;
    vi.spyOn(apiClient, 'post').mockReturnValue(new Promise(resolve => { complete = resolve; }));
    const get = vi.spyOn(apiClient, 'get'); const pending = endExistingTrip('trip-A');
    vi.mocked(getToken).mockReturnValue('token-B'); complete(END);
    await expect(pending).rejects.toBeInstanceOf(StaleTripEndError); expect(get).not.toHaveBeenCalled(); expect(getToken()).toBe('token-B');
  });
  it('an unmounted owner ignores late success even if transport ignores abort', async () => {
    let complete!: (v: unknown) => void;
    vi.spyOn(apiClient, 'post').mockReturnValue(new Promise(resolve => { complete = resolve; }));
    const get = vi.spyOn(apiClient, 'get'); const owner = new AbortController(); const pending = endExistingTrip('trip-A', owner.signal);
    owner.abort(); complete(END);
    await expect(pending).rejects.toBeInstanceOf(StaleTripEndError); expect(get).not.toHaveBeenCalled();
  });
  it('session replacement during reconciliation cannot return the old trip', async () => {
    let complete!: (v: unknown) => void;
    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('lost'));
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(resolve => { complete = resolve; }));
    const pending = endExistingTrip('trip-A'); await vi.waitFor(() => expect(complete).toBeTypeOf('function'));
    vi.mocked(getToken).mockReturnValue('token-B'); complete(END);
    await expect(pending).rejects.toBeInstanceOf(StaleTripEndError);
  });
});
