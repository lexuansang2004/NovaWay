import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ConnectionsService, type PresenceMode } from './connections.service';

class SearchDto { @IsString() @MaxLength(255) query!:string; }
class TargetDto { @IsString() @MaxLength(48) account_id!:string; }
class CardDto { @IsString() @MaxLength(80) public_name!:string; @IsBoolean() discoverable!:boolean; @IsOptional() @IsBoolean() safety_email_visible?:boolean; }
class PresenceChoiceDto {
  @IsOptional() @IsBoolean() visible?: boolean;
  @IsOptional() @IsIn(['automatic', 'offline', 'hidden']) mode?: PresenceMode;
}
class ReplyDto { @IsIn(['accept','reject']) decision!:'accept'|'reject'; }
type UserRequest={user:{id:string}};

@Controller('connections')
@UseGuards(JwtAuthGuard,ThrottlerGuard)
@Throttle({default:{limit:30,ttl:60000}})
export class ConnectionsController {
  constructor(private readonly service:ConnectionsService){}
  @Get('presence-preference') @Header('Cache-Control','private, no-store')
  presencePreference(@Req() r: UserRequest) { return this.service.presencePreference(r.user.id); }
  @Patch('presence-preference') @Header('Cache-Control','private, no-store')
  updatePresencePreference(@Req() r: UserRequest, @Body() dto: PresenceChoiceDto) {
    if (dto.mode == null && typeof dto.visible !== 'boolean') throw new BadRequestException('Chọn chế độ hiển thị trạng thái.');
    return this.service.updatePresencePreference(r.user.id, dto.mode ?? (dto.visible ? 'automatic' : 'hidden'));
  }
  @Post('presence/:session') @HttpCode(204)
  heartbeat(@Req() r: UserRequest, @Param('session', ParseUUIDPipe) session: string) {
    return this.service.heartbeat(r.user.id, session);
  }
  @Delete('presence/:session') @HttpCode(204)
  leave(@Req() r: UserRequest, @Param('session', ParseUUIDPipe) session: string) {
    return this.service.leave(r.user.id, session);
  }
  @Get('blocks') @Header('Cache-Control','no-store') blocks(@Req() r:UserRequest){return this.service.blocks(r.user.id);}
  @Get('me') @Header('Cache-Control','no-store') me(@Req() r:UserRequest){return this.service.me(r.user.id);}
  @Header('Cache-Control','no-store') @Patch('me') update(@Req() r:UserRequest,@Body() d:CardDto){return this.service.update(r.user.id,d.public_name,d.discoverable,d.safety_email_visible);}
  @Header('Cache-Control','no-store') @Post('search') @HttpCode(200) search(@Req() r:UserRequest,@Body() d:SearchDto){return this.service.search(r.user.id,d.query);}
  @Get('safety-contacts') @Header('Cache-Control','private, no-store') safetyContacts(@Req() r:UserRequest){return this.service.safetyContacts(r.user.id);}
  @Header('Cache-Control','no-store') @Get() list(@Req() r:UserRequest){return this.service.list(r.user.id);}
  @Header('Cache-Control','no-store') @Post('requests') request(@Req() r:UserRequest,@Body() d:TargetDto){return this.service.request(r.user.id,d.account_id);}
  @Header('Cache-Control','no-store') @Post('requests/:id/reply') @HttpCode(200) reply(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReplyDto){return this.service.reply(r.user.id,id,d.decision);}
  @Header('Cache-Control','no-store') @Post('blocks') @HttpCode(204) block(@Req() r:UserRequest,@Body() d:TargetDto){return this.service.block(r.user.id,d.account_id);}
  @Header('Cache-Control','no-store') @Delete('blocks/:handle') @HttpCode(204) unblock(@Req() r:UserRequest,@Param('handle') handle:string){return this.service.unblock(r.user.id,handle);}
}
