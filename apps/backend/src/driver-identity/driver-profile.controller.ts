import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Body, Controller, Delete, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DriverProfileService } from './driver-profile.service';

export class CaptureFramesDto {
  @IsArray() @ArrayMinSize(3) @ArrayMaxSize(3)
  @IsString({ each: true }) @MaxLength(262144, { each: true })
  @Matches(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, { each: true })
  @MinLength(128, { each: true }) frames!: string[];
}
export class EnrollDriverProfileDto extends CaptureFramesDto {
  @IsString() @MinLength(1) @MaxLength(128) current_password!: string;
  @IsBoolean() consent!: boolean;
}

@Controller('driver-identity/profile')
@UseGuards(JwtAuthGuard)
export class DriverProfileController {
  constructor(private readonly profiles: DriverProfileService) {}
  @Get() @Header('Cache-Control', 'no-store')
  status(@Req() req: { user: { id: string } }) { return this.profiles.status(req.user.id); }
  @Post() @UseGuards(ThrottlerGuard) @Header('Cache-Control', 'no-store')
  enroll(@Req() req: { user: { id: string } }, @Body() dto: EnrollDriverProfileDto) {
    return this.profiles.enroll(req.user.id, dto.current_password, dto.consent, dto.frames);
  }
  @Delete() @HttpCode(204) @Header('Cache-Control', 'no-store')
  remove(@Req() req: { user: { id: string } }) { return this.profiles.remove(req.user.id); }
}
