import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { SessionAuthority } from './session-authority.service';

describe('password replacement and versioned login', () => {
  const users = { findById: jest.fn(), findByEmail: jest.fn(), replacePassword: jest.fn(), create: jest.fn() };
  const jwt = { sign: jest.fn() }, sessions = { revoke: jest.fn() };
  let auth: AuthService, user: { id: string; email: string; passwordHash: string; authVersion: number };
  beforeEach(async () => {
    jest.clearAllMocks(); user = { id: 'account-a', email: 'synthetic@example.com', passwordHash: await bcrypt.hash('OldSynthetic2026!', 4), authVersion: 5 };
    users.findById.mockResolvedValue(user); users.findByEmail.mockResolvedValue(user); users.replacePassword.mockResolvedValue(true);
    auth = new AuthService(users as unknown as UsersService, jwt as unknown as JwtService, sessions as unknown as SessionAuthority);
  });
  it('requires the actual current password and does not notify or update on mismatch', async () => {
    await expect(auth.changePassword(user.id, 'wrong', 'NewSynthetic2026!')).rejects.toMatchObject({ response: { error_code: 'CURRENT_PASSWORD_INVALID' } });
    expect(users.replacePassword).not.toHaveBeenCalled(); expect(sessions.revoke).not.toHaveBeenCalled();
  });
  it.each(['short', 'a'.repeat(73), 'ấ'.repeat(25), '🔑'.repeat(4)])('rejects invalid new-password length/UTF8 bound before lookup', async password => {
    await expect(auth.changePassword(user.id, 'OldSynthetic2026!', password)).rejects.toThrow(); expect(users.findById).not.toHaveBeenCalled();
  });
  it('rejects unchanged secret without an update', async () => {
    await expect(auth.changePassword(user.id, 'OldSynthetic2026!', 'OldSynthetic2026!')).rejects.toMatchObject({ response: { error_code: 'PASSWORD_UNCHANGED' } }); expect(users.replacePassword).not.toHaveBeenCalled();
  });
  it('hashes the new secret, uses expected hash/version and notifies only after atomic success', async () => {
    let resolve!: (ok: boolean) => void;
    users.replacePassword.mockImplementation(() => new Promise<boolean>(r => { resolve = r; }));
    const work = auth.changePassword(user.id, 'OldSynthetic2026!', 'NewSynthetic2026!');
    const deadline = Date.now() + 2500;
    while (!users.replacePassword.mock.calls.length && Date.now() < deadline) await new Promise(r => setTimeout(r, 1));
    expect(users.replacePassword).toHaveBeenCalledTimes(1);
    expect(sessions.revoke).not.toHaveBeenCalled();
    const [id, oldHash, ver, nextHash] = users.replacePassword.mock.calls[0];
    expect([id, oldHash, ver]).toEqual([user.id, user.passwordHash, 5]); expect(await bcrypt.compare('NewSynthetic2026!', nextHash)).toBe(true);
    resolve(true); await work; expect(sessions.revoke).toHaveBeenCalledWith(user.id);
  });
  it('losing a concurrent expected-version replacement fails and cannot revoke the winner', async () => {
    users.replacePassword.mockResolvedValue(false);
    await expect(auth.changePassword(user.id, 'OldSynthetic2026!', 'NewSynthetic2026!')).rejects.toMatchObject({ response: { error_code: 'PASSWORD_CHANGE_CONFLICT' } }); expect(sessions.revoke).not.toHaveBeenCalled();
  });
  it('issues the actual version in new login JWTs without exposing it in user metadata', async () => {
    jwt.sign.mockReturnValue('synthetic-token'); const result = await auth.login(user.email, 'OldSynthetic2026!');
    expect(jwt.sign).toHaveBeenCalledWith({ sub: user.id, email: user.email, ver: 5 });
    expect(result.user).toEqual({ id: user.id, email: user.email, onboarding: {
      onboarding_seen_at: null, terms_version: null, terms_accepted_at: null,
    } });
  });
  it('maps a concurrent duplicate registration constraint to the documented409', async () => {
    users.findByEmail.mockResolvedValue(null); users.create.mockRejectedValue({ code: '23505' });
    await expect(auth.register(user.email, 'NewSynthetic2026!')).rejects.toMatchObject({ response: { error_code: 'EMAIL_ALREADY_EXISTS' } });
  });
});
