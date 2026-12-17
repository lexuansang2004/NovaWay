import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { SessionAuthority } from './session-authority.service';
import { NOVAWAY_TERMS_VERSION, type AccountOnboarding } from '@novaway/shared-types';
import type { User } from '../users/user.entity';
import type { UpdateOnboardingDto } from './dto/update-onboarding.dto';

function accountOnboarding(user: User): AccountOnboarding {
  return {
    onboarding_seen_at: user.onboardingSeenAt?.toISOString() ?? null,
    terms_version: user.termsVersion ?? null,
    terms_accepted_at: user.termsAcceptedAt?.toISOString() ?? null,
  };
}

export function assertNewPassword(password: string): void {
  if (typeof password !== 'string' || [...password].length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new BadRequestException({ error_code: 'PASSWORD_INVALID', message: 'Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.' });
  }
}

const PASSWORD_HASH_ROUNDS = 10;

// Compared against when the email is unknown so an unknown email costs the same
// bcrypt work as a wrong password — otherwise response time leaks which emails
// are registered. Not a credential: it never authenticates anything.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  'novaway-timing-equalizer',
  PASSWORD_HASH_ROUNDS,
);

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly sessions: SessionAuthority,
  ) {}

  async register(email: string, password: string) {
    assertNewPassword(password);
    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      throw new ConflictException({
        error_code: 'EMAIL_ALREADY_EXISTS',
        message: 'Email đã được sử dụng.',
      });
    }

    const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_ROUNDS);
    let user;
    try { user = await this.usersService.create(email, passwordHash); }
    catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ error_code: 'EMAIL_ALREADY_EXISTS', message: 'Email đã được sử dụng.' });
      throw error;
    }

    return {
      id: user.id,
      email: user.email,
      created_at: user.createdAt.toISOString(),
    };
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    const passwordMatches = await bcrypt.compare(
      password,
      user ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );

    if (!user || !passwordMatches) {
      throw new UnauthorizedException({
        error_code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không đúng.',
      });
    }

    const access_token = this.jwtService.sign({ sub: user.id, email: user.email, ver: user.authVersion ?? 0 });

    return {
      access_token,
      user: { id: user.id, email: user.email, onboarding: accountOnboarding(user) },
    };
  }

  async me(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException({
        error_code: 'UNAUTHORIZED',
        message: 'Người dùng không tồn tại.',
      });
    }

    return { id: user.id, email: user.email, onboarding: accountOnboarding(user) };
  }

  async updateOnboarding(userId: string, dto: UpdateOnboardingDto): Promise<AccountOnboarding> {
    if (dto.action === 'accept' && dto.terms_version !== NOVAWAY_TERMS_VERSION) {
      throw new ConflictException({ error_code: 'TERMS_VERSION_CHANGED', message: 'Điều khoản đã thay đổi. Hãy tải lại và đọc phiên bản hiện hành.' });
    }
    await this.usersService.recordOnboarding(userId, dto.action === 'accept' ? NOVAWAY_TERMS_VERSION : undefined);
    return (await this.me(userId)).onboarding;
  }

  async changePassword(userId: string, current: string, next: string): Promise<void> {
    assertNewPassword(next);
    const user = await this.usersService.findById(userId);
    if (!user || !(await bcrypt.compare(current, user.passwordHash))) {
      throw new ForbiddenException({ error_code: 'CURRENT_PASSWORD_INVALID', message: 'Mật khẩu hiện tại chưa đúng.' });
    }
    if (await bcrypt.compare(next, user.passwordHash)) throw new BadRequestException({ error_code: 'PASSWORD_UNCHANGED', message: 'Mật khẩu mới cần khác mật khẩu hiện tại.' });
    const version = user.authVersion ?? 0;
    if (version >= 2147483647 || !(await this.usersService.replacePassword(userId, user.passwordHash, version, await bcrypt.hash(next, PASSWORD_HASH_ROUNDS)))) {
      throw new ConflictException({ error_code: 'PASSWORD_CHANGE_CONFLICT', message: 'Thông tin tài khoản vừa thay đổi. Hãy đăng nhập lại trước khi thử.' });
    }
    this.sessions.revoke(userId);
  }
}
