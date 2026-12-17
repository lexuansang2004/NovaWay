import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDriverVehicles } from './driverProfile';

let token = 'profile-account-a';
beforeEach(() => {
  token = 'profile-account-a';
  vi.stubGlobal('sessionStorage', { getItem: () => token });
});
afterEach(() => vi.unstubAllGlobals());
const reply = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

describe('driver profile actual vehicle contract', () => {
  it('unwraps GET /vehicles, sends current Bearer and propagates the signal', async () => {
    const fetcher = vi.fn(async () => reply({ vehicles: [{ id: 'owned-vehicle' }] })); vi.stubGlobal('fetch', fetcher);
    expect(await getDriverVehicles()).toEqual([{ id: 'owned-vehicle' }]);
    expect(fetcher.mock.calls[0]).toEqual([expect.stringMatching(/\/api\/vehicles$/), expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer profile-account-a' }), signal: expect.any(AbortSignal) })]);
  });
  it('accepts an empty wrapped list', async () => {
    vi.stubGlobal('fetch', async () => reply({ vehicles: [] })); expect(await getDriverVehicles()).toEqual([]);
  });
  it.each([null, [], [{ id: 'old-bare-array' }], {}, { vehicles: null }, { vehicles: [null] }, { vehicles: [{}] }])('rejects malformed payload %j', async value => {
    vi.stubGlobal('fetch', async () => reply(value)); await expect(getDriverVehicles()).rejects.toThrow();
  });
  it('never applies an old account response after token replacement', async () => {
    let release!: (r: Response) => void;
    vi.stubGlobal('fetch', () => new Promise<Response>(r => { release = r; }));
    const request = getDriverVehicles(); token = 'profile-account-b'; release(reply({ vehicles: [{ id: 'owned-by-a' }] }));
    await expect(request).rejects.toThrow('Phiên hiện tại');
  });
  it('aborted request cannot succeed even when transport ignores abort', async () => {
    let release!: (r: Response) => void;
    vi.stubGlobal('fetch', () => new Promise<Response>(r => { release = r; }));
    const c = new AbortController(); const request = getDriverVehicles(c.signal);
    const assertion = expect(request).rejects.toThrow(); c.abort(); release(reply({ vehicles: [{ id: 'late' }] })); await assertion;
  });
});
