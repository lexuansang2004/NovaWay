import { BadRequestException, ConflictException } from '@nestjs/common';
import { createCipheriv,createDecipheriv,createHash,randomBytes } from 'crypto';
export const invalidAgreement=()=>new BadRequestException({error_code:'AGREEMENT_REQUIREMENTS_MISSING',message:'Hãy kiểm tra ngày, điều khoản, tài liệu và phần xác nhận.'});
export const changedAgreement=()=>new ConflictException({error_code:'AGREEMENT_CHANGED',message:'Hồ sơ đã thay đổi. Hãy tải lại và đọc đúng phiên bản trước khi xác nhận.'});
export const invalidState=()=>new ConflictException({error_code:'AGREEMENT_STATE_INVALID',message:'Không thể thực hiện thao tác ở trạng thái hiện tại.'});
export type Terms={starts_on:string;ends_on:string|null;open_ended:boolean;terms:string;document_ready:boolean;eligibility_declared:boolean};
export function vnToday(date=new Date()):string{return new Date(date.getTime()+7*3600000).toISOString().slice(0,10);}
function validDate(s:string):boolean{const date=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&s<='9998-12-31'&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s;}
export function agreementTerms(d:Terms,today:string):Terms{
  if(!validDate(d.starts_on)||d.starts_on<today||typeof d.open_ended!=='boolean'||d.open_ended!==(d.ends_on===null)||
    (d.ends_on!==null&&(!validDate(d.ends_on)||d.ends_on<d.starts_on))||d.document_ready!==true||d.eligibility_declared!==true)throw invalidAgreement();
  const terms=typeof d.terms==='string'?d.terms.normalize('NFC').trim():'';
  if(terms.length<20||terms.length>4000||[...terms].some(c=>(c.charCodeAt(0)<32&&!['\n','\r','\t'].includes(c))||c.charCodeAt(0)===127))throw invalidAgreement();
  return {...d,terms};
}
export function publicText(value:string,min:number,max:number):string{const s=typeof value==='string'?value.normalize('NFC').trim():'';if(s.length<min||s.length>max||[...s].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))throw invalidAgreement();return s;}
export function digest(value:Buffer|string):string{return createHash('sha256').update(value).digest('hex');}
export type CipherRecord={ciphertext:Buffer;iv:Buffer;tag:Buffer;key_id:string};
export function seal(data:Buffer,key:Buffer,aad:string,keyId='local-access-v1'):CipherRecord{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(aad));return {iv,ciphertext:Buffer.concat([c.update(data),c.final()]),tag:c.getAuthTag(),key_id:keyId};}
export function unseal(row:CipherRecord,key:Buffer,aad:string):Buffer{const c=createDecipheriv('aes-256-gcm',key,row.iv);c.setAAD(Buffer.from(aad));c.setAuthTag(row.tag);return Buffer.concat([c.update(row.ciphertext),c.final()]);}
export function aad(kind:string,id:string,rev:number,item=''):string{return JSON.stringify(['novaway-vehicle-access-v1',kind,id,rev,item]);}
