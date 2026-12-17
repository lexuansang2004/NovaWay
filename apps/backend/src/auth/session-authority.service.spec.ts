import { SessionAuthority } from './session-authority.service';
import { UsersService } from '../users/users.service';

describe('authoritative current account version', () => {
  const id = '00000000-0000-4000-8000-000000000801';
  const users = { findById: jest.fn() }; let sessions: SessionAuthority;
  beforeEach(() => { jest.clearAllMocks(); users.findById.mockResolvedValue({ id, email: 'version@example.com', authVersion: 0 }); sessions = new SessionAuthority(users as unknown as UsersService); });
  it('accepts legacy missing version only at account version0', async () => {
    expect(await sessions.authenticate({ sub: id })).toEqual({ id, email: 'version@example.com' });
    users.findById.mockResolvedValue({ id, email: 'version@example.com', authVersion: 1 });
    await expect(sessions.authenticate({ sub: id })).rejects.toMatchObject({ status: 401 });
  });
  it('accepts the matching new version and rejects the previous one', async () => {
    users.findById.mockResolvedValue({ id, email: 'version@example.com', authVersion: 4 });
    await expect(sessions.authenticate({ sub: id, ver: 4 })).resolves.toEqual({ id, email: 'version@example.com' });
    await expect(sessions.authenticate({ sub: id, ver: 3 })).rejects.toMatchObject({ status: 401 });
  });
  it.each([null, -1, 0.5, '0', NaN, Infinity])('invalid version %s never queries DB', async ver => {
    await expect(sessions.authenticate({ sub: id, ver })).rejects.toMatchObject({ status: 401 }); expect(users.findById).not.toHaveBeenCalled();
  });
  it('malformed subject and deleted account fail closed', async () => {
    await expect(sessions.authenticate({ sub: 'not-uuid' })).rejects.toMatchObject({ status: 401 }); expect(users.findById).not.toHaveBeenCalled();
    users.findById.mockResolvedValue(null); await expect(sessions.authenticate({ sub: id })).rejects.toMatchObject({ status: 401 });
  });
  it('DB outage is503 instead of falsely revoking a valid token with401', async () => {
    users.findById.mockRejectedValue(new Error('synthetic outage'));
    await expect(sessions.authenticate({ sub: id })).rejects.toMatchObject({ status: 503 });
  });
  it('notifies current local listeners and respects unsubscription', () => {
    const a = jest.fn(), b = jest.fn(); const off = sessions.subscribe(a); sessions.subscribe(b);
    sessions.revoke(id); off(); sessions.revoke(id); expect(a).toHaveBeenCalledTimes(1); expect(b).toHaveBeenCalledTimes(2);
  });
});
