import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VehicleUseService } from './vehicle-use.service';
class SelectionDto{@IsUUID() vehicle_id!:string;}
@Controller('vehicle-access') @UseGuards(JwtAuthGuard,ThrottlerGuard) @Throttle({default:{limit:30,ttl:60000}})
export class VehicleUseController{
  constructor(readonly service:VehicleUseService){}
  @Get('available') @Header('Cache-Control','no-store') list(@Req() r:{user:{id:string}}){return this.service.available(r.user.id);}
  @Post('selection') @HttpCode(200) @Header('Cache-Control','no-store') select(@Req() r:{user:{id:string}},@Body() d:SelectionDto){return this.service.select(r.user.id,d.vehicle_id);}
}
