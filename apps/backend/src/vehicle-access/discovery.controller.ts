import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DiscoveryService } from './discovery.service';
class VehicleDto{@IsUUID() vehicle_id!:string;}
class ResolveDto{@IsString() @MaxLength(120) code!:string;}
type UserRequest={user:{id:string}};
@Controller('vehicle-access') @UseGuards(JwtAuthGuard,ThrottlerGuard) @Throttle({default:{limit:30,ttl:60000}})
export class DiscoveryController{
  constructor(readonly service:DiscoveryService){}
  @Post('introductions') @Header('Cache-Control','no-store') create(@Req() r:UserRequest,@Body() d:VehicleDto){return this.service.create(r.user.id,d.vehicle_id);}
  @Post('introductions/rotate') @Header('Cache-Control','no-store') rotate(@Req() r:UserRequest,@Body() d:VehicleDto){return this.service.create(r.user.id,d.vehicle_id,true);}
  @Get('introductions') @Header('Cache-Control','no-store') list(@Req() r:UserRequest,@Query() q:VehicleDto){return this.service.list(r.user.id,q.vehicle_id);}
  @Post('introductions/:id/revoke') @HttpCode(200) @Header('Cache-Control','no-store') revoke(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string){return this.service.revoke(r.user.id,id);}
  @Post('resolve') @HttpCode(200) @Header('Cache-Control','no-store') resolve(@Req() r:UserRequest,@Body() d:ResolveDto){return this.service.resolve(r.user.id,d.code);}
}
