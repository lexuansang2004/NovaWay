import { Body, Controller, Get, Header, HttpCode, HttpStatus, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateOnboardingDto } from './dto/update-onboarding.dto';

interface AuthenticatedRequest extends Request {
  user: { id: string; email: string };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // R6-1 (docs/roadmap/SPRINT_R6_SECURITY_HARDENING.md) — unauthenticated,
  // same abuse profile as login below (no legitimate reason to call this
  // more than a few times/min from one IP). Same AppModule 'default'
  // throttler (5 attempts/min) — was measured to have zero protection
  // before this: 8 back-to-back real requests, all 201, never a 429.
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password);
  }

  // NFR-API-01 / OPEN_ITEMS_AFTER_MVP.md §5 — brute-force guard, keyed by
  // ThrottlerGuard's default IP tracker. Uses AppModule's ThrottlerModule
  // 'default' throttler (5 attempts/min) — not applied globally, only here.
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    return this.authService.me(req.user.id);
  }

  @Put('onboarding') @Header('Cache-Control', 'no-store')
  @UseGuards(JwtAuthGuard)
  updateOnboarding(@Req() req: AuthenticatedRequest, @Body() dto: UpdateOnboardingDto) {
    return this.authService.updateOnboarding(req.user.id, dto);
  }

  @Post('password') @HttpCode(HttpStatus.NO_CONTENT) @Header('Cache-Control', 'no-store')
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  changePassword(@Req() req: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.user.id, dto.current_password, dto.new_password);
  }
}
