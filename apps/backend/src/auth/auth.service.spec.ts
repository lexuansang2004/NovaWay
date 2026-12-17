import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { SessionAuthority } from './session-authority.service';
import { NOVAWAY_TERMS_VERSION } from '@novaway/shared-types';

const onboarding = { onboarding_seen_at: null, terms_version: null, terms_accepted_at: null };

// `bcrypt` is a CJS native binding whose exports are non-configurable, so
// jest.spyOn cannot wrap them — mock the module but delegate to the real
// implementation so every other test keeps exercising real hashing.
jest.mock('bcrypt', () => {
  const actual = jest.requireActual('bcrypt');
  return { ...actual, compare: jest.fn(actual.compare) };
});

describe('AuthService', () => {
  let authService: AuthService;
  let usersService: jest.Mocked<UsersService>;
  let jwtService: jest.Mocked<JwtService>;

  const buildUser = (overrides: Partial<User> = {}): User => ({
    id: 'user-id',
    email: 'driver@example.com',
    passwordHash: '',
    createdAt: new Date('2026-07-18T13:00:00.000Z'),
    ...overrides,
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: { findByEmail: jest.fn(), findById: jest.fn(), create: jest.fn(), replacePassword: jest.fn(), recordOnboarding: jest.fn() },
        },
        { provide: JwtService, useValue: { sign: jest.fn() } },
        { provide: SessionAuthority, useValue: { revoke: jest.fn() } },
      ],
    }).compile();

    authService = module.get(AuthService);
    usersService = module.get(UsersService);
    jwtService = module.get(JwtService);
  });

  it('rejects out-of-date terms before writing onboarding state', async () => {
    await expect(authService.updateOnboarding('user-id', { action: 'accept', terms_version: 'old' })).rejects.toThrow(ConflictException);
    expect(usersService.recordOnboarding).not.toHaveBeenCalled();
  });

  it('records the current terms on the authenticated user and returns the persisted timestamp', async () => {
    const now = new Date('2026-12-06T12:00:00.000Z');
    usersService.findById.mockResolvedValue(buildUser({ onboardingSeenAt: now, termsVersion: NOVAWAY_TERMS_VERSION, termsAcceptedAt: now }));
    await expect(authService.updateOnboarding('user-id', { action: 'accept', terms_version: NOVAWAY_TERMS_VERSION })).resolves.toEqual({
      onboarding_seen_at: now.toISOString(), terms_version: NOVAWAY_TERMS_VERSION, terms_accepted_at: now.toISOString(),
    });
    expect(usersService.recordOnboarding).toHaveBeenCalledWith('user-id', NOVAWAY_TERMS_VERSION);
  });

  describe('register', () => {
    it('creates a user with a hashed password when the email is new', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue(buildUser({ passwordHash: 'hashed' }));

      const result = await authService.register('driver@example.com', 'password123');

      expect(usersService.create).toHaveBeenCalledWith(
        'driver@example.com',
        expect.any(String),
      );
      const [, passwordHashArg] = usersService.create.mock.calls[0];
      expect(passwordHashArg).not.toBe('password123');
      expect(await bcrypt.compare('password123', passwordHashArg)).toBe(true);
      expect(result).toEqual({
        id: 'user-id',
        email: 'driver@example.com',
        created_at: '2026-07-18T13:00:00.000Z',
      });
    });

    it('rejects registration when the email already exists', async () => {
      usersService.findByEmail.mockResolvedValue(buildUser());

      await expect(authService.register('driver@example.com', 'password123')).rejects.toThrow(
        ConflictException,
      );
      expect(usersService.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('returns an access token and user info for correct credentials', async () => {
      const passwordHash = await bcrypt.hash('password123', 10);
      usersService.findByEmail.mockResolvedValue(buildUser({ passwordHash }));
      jwtService.sign.mockReturnValue('signed-jwt');

      const result = await authService.login('driver@example.com', 'password123');

      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'user-id', email: 'driver@example.com', ver: 0 });
      expect(result).toEqual({
        access_token: 'signed-jwt',
        user: { id: 'user-id', email: 'driver@example.com', onboarding },
      });
    });

    it('rejects login when the password is wrong', async () => {
      const passwordHash = await bcrypt.hash('password123', 10);
      usersService.findByEmail.mockResolvedValue(buildUser({ passwordHash }));

      await expect(authService.login('driver@example.com', 'wrong-password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects login when the user does not exist', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(authService.login('nobody@example.com', 'password123')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    // R5-2: bcrypt was upgraded 5.1.1 -> 6.0.0 to drop the vulnerable
    // @mapbox/node-pre-gyp -> tar chain. Users registered before that upgrade
    // still have their original hash in the database, so this pins the thing
    // that would actually lock them out if it ever regressed. The hash below
    // is a real one generated by bcrypt 5.1.1 for 'password123' — do not
    // regenerate it, the whole point is that it predates the current version.
    it('accepts a password hash generated by the previous bcrypt major (5.1.1)', async () => {
      const hashFromBcrypt5 = '$2b$10$LGqenVbokq/LWgbpTVkzTOKD4hWH0MK6vS8glqBGppbvY.o9n8lUq';
      usersService.findByEmail.mockResolvedValue(buildUser({ passwordHash: hashFromBcrypt5 }));
      jwtService.sign.mockReturnValue('signed-jwt');

      await expect(authService.login('driver@example.com', 'password123')).resolves.toEqual({
        access_token: 'signed-jwt',
        user: { id: 'user-id', email: 'driver@example.com', onboarding },
      });

      await expect(authService.login('driver@example.com', 'wrong-password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('still runs a bcrypt comparison for an unknown email so response time does not leak it', async () => {
      const compareMock = bcrypt.compare as unknown as jest.Mock;
      compareMock.mockClear();
      usersService.findByEmail.mockResolvedValue(null);

      await expect(authService.login('nobody@example.com', 'password123')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(compareMock).toHaveBeenCalledTimes(1);
      const [, hashArg] = compareMock.mock.calls[0];
      // A real cost-10 bcrypt hash, so the unknown-email path costs the same
      // work as comparing against a registered user's hash.
      expect(hashArg).toMatch(/^\$2[aby]\$10\$/);
    });
  });

  describe('me', () => {
    it('returns id and email for a known user', async () => {
      usersService.findById.mockResolvedValue(buildUser());

      const result = await authService.me('user-id');

      expect(result).toEqual({ id: 'user-id', email: 'driver@example.com', onboarding });
    });

    it('rejects when the user no longer exists', async () => {
      usersService.findById.mockResolvedValue(null);

      await expect(authService.me('missing-id')).rejects.toThrow(UnauthorizedException);
    });
  });
});
