import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { SessionAuthority } from './session-authority.service';

interface JwtPayload {
  sub: string;
  email: string;
  ver?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService, private readonly sessions: SessionAuthority) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      // getOrThrow, not get: envValidationSchema marks JWT_SECRET .required(),
      // and passport-jwt's v11-era typings reject `string | undefined`.
      // Failing at boot is the right outcome if it is ever missing.
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: JwtPayload) {
    return this.sessions.authenticate(payload);
  }
}
