import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, Min, ValidateIf } from 'class-validator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgreementsService } from './agreements.service';
class TermsDto{
  @IsString() @Length(10,10) starts_on!:string;
  @ValidateIf((_o,v)=>v!==null) @IsString() @Length(10,10) ends_on!:string|null;
  @IsBoolean() open_ended!:boolean;
  @IsString() @MaxLength(4000) terms!:string;
  @IsBoolean() document_ready!:boolean;
  @IsBoolean() eligibility_declared!:boolean;
}
class CreateDto extends TermsDto{
  @IsIn(['borrow','rent']) kind!:'borrow'|'rent';
  @IsOptional() @IsUUID() vehicle_id?:string;
  @IsOptional() @IsString() @MaxLength(48) account_id?:string;
  @IsOptional() @IsUUID() receipt_id?:string;
}
class RevisionDto{@IsInt() @Min(1) expected_revision!:number;}
class EditDto extends TermsDto{@IsInt() @Min(1) expected_revision!:number;}
class EvidenceDto extends RevisionDto{@IsString() @MaxLength(699052) image!:string;@IsBoolean() masked_copy!:boolean;}
class SignDto extends RevisionDto{
  @IsString() @Length(64,64) expected_hash!:string;
  @IsString() @MaxLength(72) current_password!:string;
  @IsString() @MaxLength(120) signature_name!:string;
  @IsBoolean() consent!:boolean;
  @IsBoolean() eligibility_declared!:boolean;
}
class ReviewDto extends RevisionDto{@IsIn(['approve','reject']) decision!:'approve'|'reject';@IsBoolean() eligibility_checked!:boolean;@IsString() @MaxLength(1000) note!:string;}
class ReasonDto extends RevisionDto{@IsString() @MaxLength(1000) reason!:string;}
class HandoverDto extends RevisionDto{@IsIn(['returned','dispute']) decision!:'returned'|'dispute';@IsString() @MaxLength(1000) note!:string;}
type UserRequest={user:{id:string};ip?:string};
@Controller('vehicle-access') @UseGuards(JwtAuthGuard,ThrottlerGuard) @Throttle({default:{limit:30,ttl:60000}})
export class AgreementsController{
  constructor(readonly service:AgreementsService){}
  @Get('capabilities') @Header('Cache-Control','no-store') capabilities(@Req() r:UserRequest){return {enabled:this.service.db.enabled(),can_review:this.service.reviewer(r.user.id)};}
  @Get('agreements') @Header('Cache-Control','no-store') list(@Req() r:UserRequest){return this.service.list(r.user.id);}
  @Get('agreements/:id') @Header('Cache-Control','no-store') get(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string){return this.service.get(r.user.id,id);}
  @Post('agreements') @Header('Cache-Control','no-store') create(@Req() r:UserRequest,@Body() d:CreateDto){return this.service.create(r.user.id,d,r.ip);}
  @Put('agreements/:id') @Header('Cache-Control','no-store') edit(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:EditDto){return this.service.edit(r.user.id,id,d,r.ip);}
  @Post('agreements/:id/evidence') @Header('Cache-Control','no-store') evidence(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:EvidenceDto){return this.service.evidence(r.user.id,id,d,r.ip);}
  @Get('agreements/:id/evidence/:doc') @Header('Cache-Control','no-store') async document(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Param('doc',ParseUUIDPipe) doc:string,@Res() res:Response){
    const bytes=await this.service.document(r.user.id,id,doc);res.setHeader('Content-Type','image/png');res.setHeader('Content-Disposition','attachment; filename="NovaWay-document.png"');res.setHeader('X-Content-Type-Options','nosniff');res.end(bytes,()=>bytes.fill(0));
  }
  @Post('agreements/:id/sign') @HttpCode(200) @Header('Cache-Control','no-store') sign(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:SignDto){return this.service.sign(r.user.id,id,d,r.ip);}
  @Post('agreements/:id/reject') @HttpCode(200) @Header('Cache-Control','no-store') reject(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:RevisionDto){return this.service.dismiss(r.user.id,id,d.expected_revision,'reject',r.ip);}
  @Post('agreements/:id/withdraw') @HttpCode(200) @Header('Cache-Control','no-store') withdraw(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:RevisionDto){return this.service.dismiss(r.user.id,id,d.expected_revision,'withdraw',r.ip);}
  @Get('review/queue') @Header('Cache-Control','no-store') queue(@Req() r:UserRequest){return this.service.queue(r.user.id);}
  @Post('review/:id/claim') @HttpCode(200) @Header('Cache-Control','no-store') claim(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string){return this.service.claim(r.user.id,id);}
  @Post('review/:id/decision') @HttpCode(200) @Header('Cache-Control','no-store') review(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReviewDto){return this.service.review(r.user.id,id,d,r.ip);}
  @Post('agreements/:id/end') @HttpCode(200) @Header('Cache-Control','no-store') end(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.service.end(r.user.id,id,d.expected_revision,d.reason,r.ip);}
  @Post('agreements/:id/handover') @HttpCode(200) @Header('Cache-Control','no-store') handover(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:HandoverDto){return this.service.handover(r.user.id,id,d,r.ip);}
  @Post('agreements/:id/revoke') @HttpCode(200) @Header('Cache-Control','no-store') revoke(@Req() r:UserRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:ReasonDto){return this.service.revoke(r.user.id,id,d.expected_revision,d.reason,r.ip);}
}
