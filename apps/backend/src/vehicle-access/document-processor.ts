import { BadRequestException, Injectable, ServiceUnavailableException, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'child_process';
export abstract class DocumentProcessor{abstract process(image:string):Promise<Buffer>;}
const unavailable=()=>new ServiceUnavailableException({error_code:'DOCUMENT_PROCESSOR_UNAVAILABLE',message:'Bộ kiểm tra tài liệu chưa sẵn sàng. Chưa lưu ảnh. Hãy thử lại sau.'});
@Injectable()
export class LocalDocumentProcessor extends DocumentProcessor{
  private busy=false;
  constructor(readonly config:ConfigService){super();}
  async process(image:string):Promise<Buffer>{
    if(!/^[A-Za-z0-9+/]+={0,2}$/.test(image)||image.length>699052)throw new BadRequestException({error_code:'DOCUMENT_INVALID',message:'Chỉ nhận bản đã che, PNG/JPEG tối đa 512 KiB, không có chân dung.'});
    const python=this.config.get<string>('VEHICLE_DOCUMENT_PYTHON'),worker=this.config.get<string>('VEHICLE_DOCUMENT_WORKER'),models=this.config.get<string>('LOCAL_FACE_MODELS_DIR');
    if(!python||!worker||!models)throw unavailable();
    if(this.busy)throw new HttpException({error_code:'DOCUMENT_PROCESSOR_BUSY',message:'Đang kiểm tra một tài liệu. Hãy thử lại.'},429);
    this.busy=true;
    try{return await new Promise<Buffer>((resolve,reject)=>{
      const env:NodeJS.ProcessEnv={PYTHONDONTWRITEBYTECODE:'1',OPENBLAS_NUM_THREADS:'1'};
      for(const k of ['SystemRoot','WINDIR','PATH','TEMP','TMP','HOME','USERPROFILE'])if(process.env[k])env[k]=process.env[k];
      const child=spawn(python,['-B',worker,models],{shell:false,windowsHide:true,env,stdio:['pipe','pipe','ignore']});
      let out=Buffer.alloc(0),settled=false;
      const done=(error?:Error,result?:Buffer)=>{if(settled){result?.fill(0);return;}settled=true;clearTimeout(timer);out.fill(0);child.stdin.destroy();child.kill();if(error)reject(error);else resolve(result!);};
      const timer=setTimeout(()=>done(unavailable()),20000);
      child.on('error',()=>done(unavailable()));child.stdin.on('error',()=>done(unavailable()));
      child.stdout.on('data',(b:Buffer)=>{if(settled)return;if(out.length+b.length>710000){done(unavailable());return;}const next=Buffer.concat([out,b]);out.fill(0);out=next;});
      child.on('close',code=>{if(settled)return;try{
        if(code!==0)throw Error();const result=JSON.parse(out.toString('utf8'));
        if(result.error==='portrait'){done(new BadRequestException({error_code:'DOCUMENT_PORTRAIT_DETECTED',message:'Tài liệu còn vùng giống chân dung. Hãy che kín và chọn lại; ảnh chưa được lưu.'}));return;}
        if(result.error==='invalid'){done(new BadRequestException({error_code:'DOCUMENT_INVALID',message:'Ảnh cần PNG/JPEG tối đa 512 KiB, kích thước không quá 1600 × 1600.'}));return;}
        if(typeof result.png!=='string'||result.png.length>699052)throw Error();const png=Buffer.from(result.png,'base64');
        if(png.length>524288||!png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error();done(undefined,png);
      }catch{done(unavailable());}});
      const input=Buffer.from(JSON.stringify({image}));child.stdin.end(input,()=>input.fill(0));
    });}finally{this.busy=false;}
  }
}
