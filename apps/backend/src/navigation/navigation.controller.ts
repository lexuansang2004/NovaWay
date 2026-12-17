import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DestinationSearchDto, NavigationRouteDto } from './navigation.dto';
import { NavigationService } from './navigation.service';
@Controller('navigation') @UseGuards(JwtAuthGuard)
export class NavigationController {
  constructor(private readonly navigation: NavigationService) {}
  @Get('status') @Header('Cache-Control', 'no-store') status() { const enabled = this.navigation.enabled(); return { enabled, provider: enabled ? 'here' : null }; }
  @Post('destinations') @HttpCode(200) @Header('Cache-Control', 'no-store') @UseGuards(ThrottlerGuard)
  destinations(@Req() req: { user: { id: string } }, @Body() dto: DestinationSearchDto) { return this.navigation.destinations(req.user.id, dto); }
  @Post('routes') @HttpCode(200) @Header('Cache-Control', 'no-store') @UseGuards(ThrottlerGuard)
  routes(@Req() req: { user: { id: string } }, @Body() dto: NavigationRouteDto) { return this.navigation.routes(req.user.id, dto); }
}
