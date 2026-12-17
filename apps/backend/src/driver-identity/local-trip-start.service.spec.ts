import { EntityManager } from 'typeorm';
import { DriverProfileService } from './driver-profile.service';
import { LocalTripStartService, LOCAL_TRIP_PROVIDER } from './local-trip-start.service';
import { Trip } from '../trips/trip.entity';
import { Vehicle } from '../vehicles/vehicle.entity';
import { BiometricVerification } from '../biometric/biometric-verification.entity';

describe('atomic local presentation trip command', () => {
  const m = { findOne: jest.fn(), save: jest.fn() };
  const profiles = { enabled: jest.fn(), withProfileLock: jest.fn(), assertMatch: jest.fn() };
  const command = { request_id: 'command-a', vehicle_id: 'vehicle-a', consent: true, presentation_consent: true, frames: ['a', 'b', 'c'] };
  const vehicle = { id: 'vehicle-a', userId: 'a', isActive: true };
  let service: LocalTripStartService;
  beforeEach(() => {
    jest.clearAllMocks(); service = new LocalTripStartService(profiles as unknown as DriverProfileService);
    profiles.enabled.mockReturnValue(true); profiles.withProfileLock.mockImplementation((_u, f) => f(m as unknown as EntityManager));
    profiles.assertMatch.mockResolvedValue(undefined);
    m.findOne.mockImplementation(async (type) => type === Vehicle ? vehicle : null);
    m.save.mockImplementation(async (_type, item) => ({ ...item, id: item.id ?? 'proof-a', startedAt: new Date() }));
  });
  it('checks account/vehicle/active state then matches, saves proof and trip in the lock', async () => {
    const result = await service.start('a', command);
    expect(result.id).toBe('command-a'); expect(result.userId).toBe('a'); expect(result.biometricVerificationId).toBe('proof-a');
    expect(profiles.withProfileLock).toHaveBeenCalledWith('a', expect.any(Function));
    expect(profiles.assertMatch).toHaveBeenCalledWith(m, 'a', command.frames);
    expect(m.save.mock.calls[0]).toEqual([BiometricVerification, expect.objectContaining({ provider: LOCAL_TRIP_PROVIDER, userId: 'a', vehicleId: 'vehicle-a', result: 'success' })]);
    expect(m.findOne.mock.calls.find(c => c[0] === Vehicle)?.[1].lock).toEqual({ mode: 'pessimistic_write' });
  });
  it.each(['disabled', 'consent', 'presentation'])('rejects %s before taking a lock', async failure => {
    profiles.enabled.mockReturnValue(failure !== 'disabled');
    await expect(service.start('a', { ...command, consent: failure !== 'consent', presentation_consent: failure !== 'presentation' })).rejects.toThrow();
    expect(profiles.withProfileLock).not.toHaveBeenCalled();
  });
  it.each([null, { ...vehicle, userId: 'b' }, { ...vehicle, isActive: false }])('ineligible vehicle never extracts/saves: %j', async item => {
    m.findOne.mockImplementation(async type => type === Vehicle ? item : null);
    await expect(service.start('a', command)).rejects.toThrow(); expect(profiles.assertMatch).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });
  it('active account/vehicle conflict never matches or saves', async () => {
    m.findOne.mockImplementation(async (type, o) => type === Vehicle ? vehicle : Array.isArray(o.where) ? { id: 'active' } : null);
    await expect(service.start('a', command)).rejects.toThrow(); expect(profiles.assertMatch).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });
  it('failed matching never persists proof/trip', async () => {
    profiles.assertMatch.mockRejectedValue(new Error('not-matched'));
    await expect(service.start('a', command)).rejects.toThrow(); expect(m.save).not.toHaveBeenCalled();
  });
  it('idempotent exact duplicate returns the existing trip without matching or save', async () => {
    const trip = { id: 'command-a', userId: 'a', vehicleId: 'vehicle-a', biometricVerificationId: 'proof-a', status: 'ended' };
    m.findOne.mockImplementation(async type => type === Trip ? trip : type === BiometricVerification ? { provider: LOCAL_TRIP_PROVIDER } : null);
    expect(await service.start('a', command)).toBe(trip); expect(m.save).not.toHaveBeenCalled(); expect(profiles.assertMatch).not.toHaveBeenCalled();
  });
  it.each(['user', 'vehicle', 'provider'])('request collision by %s is opaque and cannot match/save', async field => {
    const trip = { userId: field === 'user' ? 'b' : 'a', vehicleId: field === 'vehicle' ? 'b' : 'vehicle-a', biometricVerificationId: 'proof-a' };
    m.findOne.mockImplementation(async type => type === Trip ? trip : { provider: field === 'provider' ? 'mock' : LOCAL_TRIP_PROVIDER });
    await expect(service.start('a', command)).rejects.toMatchObject({ response: { error_code: 'TRIP_REQUEST_CONFLICT' } });
    expect(m.save).not.toHaveBeenCalled(); expect(profiles.assertMatch).not.toHaveBeenCalled();
  });
  it('maps a database uniqueness race to a conflict', async () => {
    m.save.mockRejectedValue({ code: '23505' });
    await expect(service.start('a', command)).rejects.toMatchObject({ response: { error_code: 'TRIP_ALREADY_ACTIVE' } });
  });
});
