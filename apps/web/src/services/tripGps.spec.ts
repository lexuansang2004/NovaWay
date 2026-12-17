import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTripGps, verifyGpsTrip, type GpsSocket } from './tripGps';

const epoch = 1800000000000;
const trip = { id: '00000000-0000-4000-8000-000000000971', vehicle_id: '00000000-0000-4000-8000-000000000972', started_at: new Date(epoch - 5000).toISOString() };
let token: string | null;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(epoch); token = 'gps-session-a'; vi.stubGlobal('sessionStorage', { getItem: () => token }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
function setup({ syncError = false } = {}) {
  let success!: PositionCallback, error!: PositionErrorCallback, valid = true, id = 0;
  const handlers: Record<string, (value?: unknown) => void> = {};
  const socket: GpsSocket = { connected: true, on: (name, fn) => { handlers[name] = fn; }, volatile: { emit: vi.fn() }, disconnect: vi.fn() };
  const geo = { watchPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback | null, _options?: PositionOptions) => { success = s; error = e!; if (syncError) e?.({ code: 1 } as GeolocationPositionError); return 81; }), clearWatch: vi.fn() };
  const onState = vi.fn(), onMotion = vi.fn();
  const stop = startTripGps({ trip, geo, socket, current: () => valid, onState, onMotion, uuid: () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}` });
  return { socket, geo, onState, onMotion, stop, handlers, invalidate: () => { valid = false; }, ready: () => handlers['connection:ready']({ authenticated: true }),
    emit: ({ speed = 2 as number | null, accuracy = 5, age = 0, lat = 10, lng = 106 } = {}) => success({ timestamp: Date.now() - age, coords: { latitude: lat, longitude: lng, accuracy, speed } } as GeolocationPosition),
    error: (code: number) => error({ code } as GeolocationPositionError),
  };
}
describe('foreground trip GPS transport', () => {
  it('local navigation collects positions without a publisher, even when native speed is absent', () => {
    let emit!: PositionCallback; const onMotion = vi.fn(), onState = vi.fn();
    const geo = { watchPosition: vi.fn((s: PositionCallback) => { emit = s; return 91; }), clearWatch: vi.fn() };
    const stop = startTripGps({ trip, geo, socket: null, current: () => true, onMotion, onState });
    emit({ timestamp: Date.now(), coords: { latitude: 10, longitude: 106, accuracy: 8, speed: null } } as GeolocationPosition);
    expect(onMotion.mock.lastCall?.[0]).toMatchObject({ speedKmh: null, fix: { accuracy: 8 } });
    expect(onState.mock.lastCall?.[0]).toMatchObject({ phase: 'ready', attempted: 0 });
    stop(); expect(geo.clearWatch).toHaveBeenCalledExactlyOnceWith(91);
    emit({ timestamp: Date.now() + 2000, coords: { latitude: 10.01, longitude: 106, accuracy: 5, speed: 2 } } as GeolocationPosition);
    expect(onMotion.mock.lastCall?.[0]).toBeNull();
  });
  it('waits for authenticated ready, then emits exact current sample via volatile only', () => {
    const p = setup(); p.emit(); expect(p.socket.volatile.emit).not.toHaveBeenCalled();
    vi.setSystemTime(epoch + 2000); p.handlers['connection:ready']({ authenticated: 'true' }); p.emit(); expect(p.socket.volatile.emit).not.toHaveBeenCalled();
    vi.setSystemTime(epoch + 4000); p.ready(); p.emit({ speed: 2.5 });
    expect(p.geo.watchPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
    expect(p.socket.volatile.emit).toHaveBeenCalledExactlyOnceWith('location:update', { trip_id: trip.id, client_event_id: '00000000-0000-4000-8000-000000000001', latitude: 10, longitude: 106, speed_kmh: 9, accuracy_m: 5, timestamp: new Date(epoch + 4000).toISOString() });
    expect(p.onState.mock.lastCall?.[0]).toMatchObject({ phase: 'sent', attempted: 1 });
  });
  it.each([null, -1, NaN, Infinity, 101])('unknown native speed %s is never fabricated as zero', speed => {
    const p = setup(); p.ready(); p.emit({ speed }); expect(p.socket.volatile.emit).not.toHaveBeenCalled(); expect(p.onMotion.mock.lastCall?.[0].speedKmh).toBeNull();
  });
  it('a measured zero and equality at50m/15seconds are valid; older and poorer fixes are not', () => {
    vi.setSystemTime(epoch + 20000); const p = setup(); p.ready(); p.emit({ speed: 0, accuracy: 50, age: 15000 });
    expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
    vi.setSystemTime(epoch + 22000); p.emit({ speed: 0, accuracy: 50.01 });
    vi.setSystemTime(epoch + 24000); p.emit({ speed: 0, age: 15001 });
    expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
  });
  it('rejects pre-start measurements, repeated/out-of-order times and malformed/future coordinates', () => {
    const p = setup(); p.ready(); p.emit({ age: 6000 }); p.emit({ lat: 91 }); p.emit({ age: -1001 }); expect(p.socket.volatile.emit).not.toHaveBeenCalled();
    p.emit(); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1); p.emit(); p.emit({ age: 1000 }); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
  });
  it('limits attempts to2seconds and never schedules a delayed replay', async () => {
    const p = setup(); p.ready(); p.emit(); vi.setSystemTime(epoch + 1999); p.emit(); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
    vi.setSystemTime(epoch + 2000); p.emit(); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60000); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(2);
  });
  it('drops disconnected fixes and requires new authentication plus a new fix after reconnect', () => {
    const p = setup(); p.ready(); p.emit(); p.socket.connected = false; p.handlers.disconnect();
    vi.setSystemTime(epoch + 3000); p.emit(); p.socket.connected = true; p.handlers.connect(); vi.setSystemTime(epoch + 6000); p.emit();
    expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1); p.ready(); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
    vi.setSystemTime(epoch + 9000); p.emit(); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(2);
  });
  it('a jump discards its speed even if the device reports one', () => {
    const p = setup(); p.ready(); p.emit(); vi.setSystemTime(epoch + 3000); p.emit({ lat: 11 }); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
  });
  it('stop is idempotent; late geo/socket/error callbacks cannot send or notify', () => {
    const p = setup(); p.ready(); p.emit(); p.stop(); const notifications = p.onState.mock.calls.length, motion = p.onMotion.mock.calls.length;
    p.stop(); vi.setSystemTime(epoch + 5000); p.emit(); p.ready(); p.handlers.disconnect(); p.error(1);
    expect(p.geo.clearWatch).toHaveBeenCalledExactlyOnceWith(81); expect(p.socket.disconnect).toHaveBeenCalledTimes(1);
    expect(p.onState).toHaveBeenCalledTimes(notifications); expect(p.onMotion).toHaveBeenCalledTimes(motion); expect(p.socket.volatile.emit).toHaveBeenCalledTimes(1);
  });
  it('an obsolete account/lifetime cannot publish even without an abort-aware transport', () => {
    const p = setup(); p.ready(); p.invalidate(); p.emit(); p.ready(); expect(p.socket.volatile.emit).not.toHaveBeenCalled(); expect(p.geo.clearWatch).toHaveBeenCalledWith(81);
  });
  it('unrelated rejections are ignored; rejection of own event stops all transport', () => {
    const p = setup(); p.ready(); p.emit(); p.handlers['location:rejected']({ client_event_id: 'another', error_code: 'TRIP_NOT_ACTIVE' }); expect(p.socket.disconnect).not.toHaveBeenCalled();
    p.handlers['location:rejected']({ client_event_id: '00000000-0000-4000-8000-000000000001', error_code: 'TRIP_NOT_ACTIVE' });
    expect(p.socket.disconnect).toHaveBeenCalledTimes(1); expect(p.onState.mock.lastCall?.[0]).toMatchObject({ phase: 'stopped' });
  });
  it('server authentication rejection and synchronous permission failure release the watch', () => {
    const a = setup(); a.handlers['connection:rejected'](); expect(a.geo.clearWatch).toHaveBeenCalledWith(81);
    const b = setup({ syncError: true }); expect(b.geo.clearWatch).toHaveBeenCalledWith(81); expect(b.socket.disconnect).toHaveBeenCalledTimes(1);
  });
});
describe('exact active-trip revalidation', () => {
  it('validates the same active trip with current Bearer, no writes', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ ...trip, status: 'active' }))); vi.stubGlobal('fetch', fetcher);
    await verifyGpsTrip(trip, new AbortController().signal);
    expect(fetcher).toHaveBeenCalledTimes(1); expect(fetcher.mock.calls[0]).toMatchObject([expect.stringContaining('/trips/' + trip.id), { method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer gps-session-a' }) }]);
  });
  it.each([{ status: 'ended' }, { id: 'wrong' }, { vehicle_id: 'wrong' }, { started_at: 'broken' }, { started_at: new Date(epoch).toISOString() }])('rejects an incorrect detail %j', async patch => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...trip, status: 'active', ...patch }))));
    await expect(verifyGpsTrip(trip, new AbortController().signal)).rejects.toThrow();
  });
  it('rejects late success after account switch or cancellation', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { token = 'b'; return new Response(JSON.stringify({ ...trip, status: 'active' })); }));
    await expect(verifyGpsTrip(trip, new AbortController().signal)).rejects.toThrow();
    const c = new AbortController(); c.abort(); await expect(verifyGpsTrip(trip, c.signal)).rejects.toThrow();
  });
});
