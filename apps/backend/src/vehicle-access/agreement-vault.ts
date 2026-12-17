import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { accessUnavailable } from './access-database';
import { aad,CipherRecord,seal,unseal } from './agreement-policy';
@Injectable()
export class AgreementVault implements OnModuleDestroy{
  private readonly key:Buffer|null;
  constructor(readonly config:ConfigService){const hex=config.get<string>('VEHICLE_ACCESS_ENCRYPTION_KEY');this.key=hex&&/^[a-f0-9]{64}$/i.test(hex)?Buffer.from(hex,'hex'):null;}
  onModuleDestroy(){this.key?.fill(0);}
  seal(data:Buffer,kind:string,id:string,rev:number,item=''):CipherRecord{if(!this.key)throw accessUnavailable();return seal(data,this.key,aad(kind,id,rev,item));}
  open(row:CipherRecord,kind:string,id:string,rev:number,item=''):Buffer{if(!this.key||row.key_id!=='local-access-v1')throw accessUnavailable();try{return unseal(row,this.key,aad(kind,id,rev,item));}catch{throw accessUnavailable();}}
  json(data:unknown,kind:string,id:string,rev:number,item=''):CipherRecord{const bytes=Buffer.from(JSON.stringify(data));try{return this.seal(bytes,kind,id,rev,item);}finally{bytes.fill(0);}}
  read(row:CipherRecord,kind:string,id:string,rev:number):Record<string,any>{const bytes=this.open(row,kind,id,rev);try{return JSON.parse(bytes.toString('utf8'));}finally{bytes.fill(0);}}
}
