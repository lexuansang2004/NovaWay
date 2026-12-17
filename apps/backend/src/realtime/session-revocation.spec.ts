import { RealtimeGateway } from './realtime.gateway';
import { SessionAuthority } from '../auth/session-authority.service';
import { UsersService } from '../users/users.service';
import { FriendPresenceUpdates } from '../connections/friend-presence-updates';

describe('single-process realtime password revocation', () => {
  const id = '00000000-0000-4000-8000-000000000811', other = '00000000-0000-4000-8000-000000000812';
  let gateway: RealtimeGateway, sessions: SessionAuthority;
  const users = { findById: jest.fn() }, trips = { findById: jest.fn() }, metrics = { gaugeIncrement: jest.fn(), increment: jest.fn() };
  function socket(token = 'a') {
    const s = { id: 'synthetic-socket', connected: true, data: {}, handshake: { auth: { token } }, emit: jest.fn(), join: jest.fn().mockResolvedValue(undefined), disconnect: jest.fn() };
    s.disconnect.mockImplementation(() => { s.connected = false; }); return s;
  }
  beforeEach(() => {
    jest.clearAllMocks(); users.findById.mockImplementation(async userId => ({ id: userId, email: 'synthetic@example.com', authVersion: 0 }));
    sessions = new SessionAuthority(users as unknown as UsersService);
    gateway = new RealtimeGateway({ verify: (token: string) => ({ sub: token === 'b' ? other : id, ver: 0 }) } as never,
      trips as never, {} as never, {} as never, {} as never, {} as never, metrics as never, sessions, new FriendPresenceUpdates());
    gateway.onModuleInit();
  });
  afterEach(() => gateway.onModuleDestroy());
  it('disconnects every old socket for this user while keeping another account connected', async () => {
    const a = socket(), a2 = socket(), b = socket('b');
    await Promise.all([gateway.handleConnection(a as never), gateway.handleConnection(a2 as never), gateway.handleConnection(b as never)]);
    sessions.revoke(id); expect(a.disconnect).toHaveBeenCalledWith(true); expect(a2.disconnect).toHaveBeenCalledWith(true); expect(b.connected).toBe(true);
  });
  it('rejects reconnect using a token with the revoked version', async () => {
    users.findById.mockResolvedValue({ id, email: 'synthetic@example.com', authVersion: 1 });
    const a = socket(); await gateway.handleConnection(a as never); expect(a.connected).toBe(false); expect(a.data).toEqual({});
  });
  it('early join waits for authorization and then joins the owned trip', async () => {
    let release!: (u: unknown) => void; users.findById.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const a = socket(); const connecting = gateway.handleConnection(a as never);
    trips.findById.mockResolvedValue({ id: 'trip-a', userId: id }); const joining = gateway.handleJoinTrip(a as never, { trip_id: 'trip-a' });
    expect(trips.findById).not.toHaveBeenCalled(); release({ id, email: 'synthetic@example.com', authVersion: 0 });
    await connecting; await joining; expect(a.join).toHaveBeenCalledWith('trip:trip-a');
  });
  it('revocation while initial DB read is pending cannot leave an authorized socket', async () => {
    let release!: (u: unknown) => void; users.findById.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const a = socket(); const connecting = gateway.handleConnection(a as never);
    users.findById.mockResolvedValue({ id, email: 'synthetic@example.com', authVersion: 1 }); sessions.revoke(id);
    release({ id, email: 'synthetic@example.com', authVersion: 0 }); await connecting;
    expect(a.connected).toBe(false); await gateway.handleJoinTrip(a as never, { trip_id: 'trip-a' }); expect(trips.findById).not.toHaveBeenCalled();
  });
  it('disconnect before authorization cannot create a counted connection or join later', async () => {
    let release!: (u: unknown) => void; users.findById.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const a = socket(); const connecting = gateway.handleConnection(a as never); a.connected = false; gateway.handleDisconnect(a as never);
    release({ id, email: 'synthetic@example.com', authVersion: 0 }); await connecting;
    expect(metrics.gaugeIncrement).not.toHaveBeenCalled(); expect(a.data).toEqual({});
  });
});
