import voice from './voice-v13.json';
import { Body, Controller, ForbiddenException, Get, Header, HttpCode, HttpException, Inject,
  Injectable, Module, Post, Put, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArrayMaxSize, Equals, IsArray, IsIn, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { provider, tools, type NanoProvider, type Tool } from './provider';

class TripDto { @IsUUID() tripId!: string; }
class TurnDto extends TripDto {
  @IsString() @MaxLength(120) @Matches(/\S/) query!: string;
  @IsArray() @ArrayMaxSize(4) @IsIn(tools,{each:true}) history!: Tool[];
  @Equals(true) consent!: true;
  @IsIn(['gemini','openai']) provider!: string;
}
class PreferenceDto extends TripDto {
  @IsIn(['brief','normal','major','clear']) preference!: string;
  @Equals(true) confirmed!: true;
}
const adapter = Symbol('nano');
type Request = {user:{id:string}};
type Settings = {brief:boolean;major:boolean};
const noStore = () => Header('Cache-Control','no-store');

@Injectable()
export class NanoService {
  constructor(private db: DataSource, @Inject(adapter) readonly model:NanoProvider|null) {}
  private async active(uid:string, tripId:string) {
    const rows = await this.db.query<unknown[]>(
      "SELECT 1 FROM trips WHERE id=$1 AND user_id=$2 AND status='active'",[tripId,uid]);
    if (!rows.length) throw new ForbiddenException();
  }
  async turn(uid:string, dto:TurnDto) {
    if (!dto.consent || this.model?.name !== dto.provider) throw new ForbiddenException();
    if (!this.model) throw new ServiceUnavailableException();
    await this.active(uid,dto.tripId);
    if (/@|\d{4,}|\d+[.,]\d{3}|https?:|[A-Za-z0-9_-]{24,}/i.test(dto.query)) return {tool:'unknown'};
    const quota = await this.db.query<unknown[]>(`INSERT INTO nano_usage AS u VALUES ($1,(now() at time zone 'UTC')::date,1)
      ON CONFLICT (user_id) DO UPDATE SET day=excluded.day,
        calls=CASE WHEN u.day=excluded.day THEN u.calls+1 ELSE 1 END
      WHERE u.day<>excluded.day OR u.calls<30 RETURNING calls`,[uid]);
    if (!quota.length) throw new HttpException('Nano daily limit',429);
    try { return {tool:await this.model.choose(dto.query,dto.history)}; }
    catch { throw new ServiceUnavailableException(); }
  }
  async preferences(uid:string, dto:TripDto, write?:PreferenceDto):Promise<Settings> {
    await this.active(uid,dto.tripId);
    if (write) {
      if (!write.confirmed) throw new ForbiddenException();
      if (write.preference==='clear') {
        await this.db.query('DELETE FROM nano_preferences WHERE user_id=$1',[uid]);
      } else {
        await this.db.query(`INSERT INTO nano_preferences AS p (user_id,brief,major) VALUES ($1,$2='brief',$2='major')
          ON CONFLICT (user_id) DO UPDATE SET confirmed_at=now(),
          brief=CASE WHEN $2='major' THEN p.brief ELSE excluded.brief END,major=p.major OR excluded.major`,[uid,write.preference]);
      }
    }
    const rows=await this.db.query<Settings[]>('SELECT brief,major FROM nano_preferences WHERE user_id=$1',[uid]);
    return rows[0] ?? {brief:false,major:false};
  }
}

// Public, fixed vocabulary. No driver data enters the voice endpoint.
@Controller('nano')
export class NanoVoiceController {
  @Get('voice-v13')
  @Header('Cache-Control','public, max-age=604800, immutable')
  pack() { return voice; }
}

@Controller('nano') @UseGuards(JwtAuthGuard)
export class NanoController {
  constructor(private service:NanoService) {}
  @Get('status') @noStore() status(){return {provider:this.service.model?.name??null};}
  @Post('turn') @HttpCode(200) @noStore()
  turn(@Req() req:Request,@Body() dto:TurnDto){return this.service.turn(req.user.id,dto);}
  @Post('preferences') @HttpCode(200) @noStore()
  preferences(@Req() req:Request,@Body() dto:TripDto){return this.service.preferences(req.user.id,dto);}
  @Put('preferences') @noStore()
  save(@Req() req:Request,@Body() dto:PreferenceDto){return this.service.preferences(req.user.id,dto,dto);}
}
@Module({controllers:[NanoController,NanoVoiceController],providers:[NanoService,{provide:adapter,inject:[ConfigService],useFactory:(config:ConfigService)=>{
  const name=config.get<string>('NANO_PROVIDER');
  return provider(name,config.get<string>(name==='gemini'?'GEMINI_API_KEY':'OPENAI_API_KEY'));
}}]})
export class NanoModule {}
