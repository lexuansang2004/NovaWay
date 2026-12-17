import { Body, Controller, Header, Post, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsUUID } from 'class-validator';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CaptureFramesDto } from './driver-profile.controller';
import { LocalTripStartService } from './local-trip-start.service';

export class LocalTripStartDto extends CaptureFramesDto {
  @IsUUID() request_id!: string;
  @IsUUID() vehicle_id!: string;
  @IsBoolean() consent!: boolean;
  @IsBoolean() presentation_consent!: boolean;
}

@Controller('driver-identity/trips')
@UseGuards(JwtAuthGuard)
export class LocalTripStartController {
  constructor(private readonly startService: LocalTripStartService) {}
  @Post('start') @UseGuards(ThrottlerGuard) @Header('Cache-Control', 'no-store')
  async start(@Req() req: { user: { id: string } }, @Body() dto: LocalTripStartDto) {
    const trip = await this.startService.start(req.user.id, dto);
    return { id: trip.id, vehicle_id: trip.vehicleId, status: trip.status, started_at: trip.startedAt, presentation_only: true };
  }
}
