import { Body, Controller, Delete, Get, Header, HttpCode, ParseIntPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AccountProfileService } from './account-profile.service';
import { SaveAccountProfileDto } from './account-profile.dto';

type AccountRequest = Request & { user: { id: string } };

@Controller('account/profile')
@UseGuards(JwtAuthGuard)
export class AccountProfileController {
  constructor(private readonly profiles: AccountProfileService) {}
  @Get() @Header('Cache-Control', 'no-store')
  get(@Req() req: AccountRequest) { return this.profiles.get(req.user.id); }
  @Put() @Header('Cache-Control', 'no-store')
  save(@Req() req: AccountRequest, @Body() body: SaveAccountProfileDto) { return this.profiles.save(req.user.id, body); }
  @Delete() @HttpCode(204) @Header('Cache-Control', 'no-store')
  remove(@Req() req: AccountRequest, @Query('revision', ParseIntPipe) revision: number) { return this.profiles.remove(req.user.id, revision); }
}
