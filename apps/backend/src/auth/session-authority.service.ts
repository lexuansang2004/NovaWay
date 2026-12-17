import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';

export interface SessionClaims { sub?: unknown; ver?: unknown; email?: unknown }
@Injectable()
export class SessionAuthority {
  private readonly listeners = new Set<(userId: string) => void>();
  private readonly logger = new Logger('SessionRevocation');
  constructor(private readonly users: UsersService) {}
  async authenticate(payload: SessionClaims): Promise<{ id: string; email: string }> {
    const version = payload.ver === undefined ? 0 : payload.ver;
    if (typeof payload.sub !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(payload.sub)
      || !Number.isSafeInteger(version) || (version as number) < 0) throw new UnauthorizedException();
    let user;
    try { user = await this.users.findById(payload.sub); }
    catch { throw new ServiceUnavailableException({ error_code: 'AUTH_SERVICE_UNAVAILABLE', message: 'Chưa kiểm tra được phiên đăng nhập. Hãy thử lại.' }); }
    if (!user || (user.authVersion ?? 0) !== version) throw new UnauthorizedException();
    return { id: user.id, email: user.email };
  }
  subscribe(listener: (userId: string) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  revoke(userId: string): void {
    for (const listener of this.listeners) {
      try { listener(userId); } catch { this.logger.error('Local session disconnect incomplete; version checks still reject revoked credentials.'); }
    }
  }
}
