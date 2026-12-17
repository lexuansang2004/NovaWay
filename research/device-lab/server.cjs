'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),cp=require('node:child_process');
function permit(req,port){
 const hosts=['127.0.0.1:'+port,'localhost:'+port];
 return hosts.includes(req.headers.host)&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host)
  &&(!req.headers['sec-fetch-site']||['same-origin','none'].includes(req.headers['sec-fetch-site']));
}
function safeReport(data){
 const numeric=['samples','rejected','goodAccuracySamples','accuracyMin','accuracyMax','knownSpeedSamples','unknownSpeedSamples','nativeSpeedMinKmh','nativeSpeedMaxKmh','maxRelativeJitterM','latestAgeMs','elapsedMs','error1','error2','error3'];
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!numeric.includes(k)&&!['mode','permission','result'].includes(k)))throw Error('Invalid report');
 for(const k of numeric)if(!(data[k]===null||typeof data[k]==='number'&&Number.isFinite(data[k])&&data[k]>=0&&data[k]<=1e12))throw Error('Invalid metric');
 if(!['once','watch'].includes(data.mode)||!['granted','denied','prompt','unknown'].includes(data.permission)||!['DATA_RECEIVED','NO_DATA','CANCELLED'].includes(data.result))throw Error('Invalid enum');
 return {...data,scope:'stationary browser-provider diagnostic, not travel/speed calibration'};
}
function makeServer({runtime,python,model,port=5196,guard:injected}){
 const repo=path.resolve(__dirname,'../..');runtime=path.resolve(runtime);
 if(runtime===repo||runtime.startsWith(repo+path.sep)||fs.existsSync(runtime))throw Error('Fresh external runtime required');
 const assets=Object.fromEntries(['server.cjs','guard.py','index.html','lab.js','quality.mjs','lab.css'].map(name=>[name,fs.readFileSync(path.join(__dirname,name))]));
 fs.mkdirSync(runtime,{recursive:true});fs.writeFileSync(path.join(runtime,'MANIFEST.json'),JSON.stringify({scope:'local actual sensor diagnostics, no product API',port,host:'127.0.0.1',createdAt:new Date().toISOString(),maxImages:3,location:'RAM only; aggregate metadata export',sources:Object.fromEntries(Object.entries(assets).map(([name,bytes])=>[name,crypto.createHash('sha256').update(bytes).digest('hex')]))},null,2),{flag:'wx'});
 fs.mkdirSync(path.join(runtime,'source'));for(const [name,bytes]of Object.entries(assets))fs.writeFileSync(path.join(runtime,'source',name),bytes,{flag:'wx'});
 let candidate=null,busy=false,images=0,reports=0,epoch=0;
 const clear=()=>{if(candidate){candidate.bytes.fill(0);clearTimeout(candidate.timer);candidate=null;}};
 const guard=injected??(frame=>new Promise(resolve=>{
  const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,PYTHONNOUSERSITE:'1'};
  const child=cp.spawn(python,[path.join(runtime,'source','guard.py'),model],{env,windowsHide:true,stdio:['pipe','pipe','ignore']});let output='';
  const timer=setTimeout(()=>{child.kill();},10000);child.stdout.on('data',chunk=>{output+=chunk;if(output.length>4096)child.kill();});child.on('error',()=>resolve({safe:false,reason:'SCREEN_UNAVAILABLE'}));
  child.on('close',code=>{clearTimeout(timer);try{const result=JSON.parse(output);resolve(code===0&&result.safe===true?result:{safe:false,reason:['FACE_SCREEN_BLOCKED','UNINFORMATIVE_FRAME'].includes(result.reason)?result.reason:'SCREEN_UNAVAILABLE'});}catch{resolve({safe:false,reason:'SCREEN_UNAVAILABLE'});}});
  child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify({frame}));
 }));
 const server=http.createServer(async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'",'Permissions-Policy':'camera=(self), microphone=(), geolocation=(self)'};
  const send=(code,data,type='application/json')=>{if(!res.headersSent)res.writeHead(code,{...headers,'Content-Type':type});res.end(type==='application/json'?JSON.stringify(data):data);};
  if(!permit(req,server.address()?.port??port))return send(403,{error:'ORIGIN_REJECTED'});
  if(req.method==='GET'){
   const files={'/':['index.html','text/html; charset=utf-8'],'/lab.js':['lab.js','text/javascript'],'/quality.mjs':['quality.mjs','text/javascript'],'/lab.css':['lab.css','text/css']};
   if(req.url==='/health')return send(200,{ready:true,scope:'local diagnostics'});
   if(!Object.hasOwn(files,req.url))return send(404,{error:'NOT_FOUND'});
   const [file,type]=files[req.url];return send(200,assets[file],type);
  }
  if(req.method!=='POST'||!['/check','/save','/report','/discard'].includes(req.url))return send(405,{error:'METHOD_REJECTED'});
  if(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return send(403,{error:'POST_REJECTED'});
  if(Number(req.headers['content-length'])>1048576)return send(413,{error:'BODY_TOO_LARGE'});
  let chunks=[],size=0;
  try{
   for await(const chunk of req){size+=chunk.length;if(size>1048576){chunks.forEach(b=>b.fill(0));chunks=[];return send(413,{error:'BODY_TOO_LARGE'});}chunks.push(chunk);}
   const body=Buffer.concat(chunks);let data;try{data=JSON.parse(body.toString('utf8'));}finally{body.fill(0);chunks.forEach(b=>b.fill(0));}
   if(req.url==='/discard'){epoch++;clear();return send(200,{discarded:true});}
   if(req.url==='/report'){if(reports>=10)return send(429,{error:'REPORT_LIMIT'});const report=safeReport(data);fs.writeFileSync(path.join(runtime,'gps-report-'+(++reports)+'.json'),JSON.stringify(report,null,2),{flag:'wx'});return send(200,{saved:true});}
   if(req.url==='/save'){
    if(busy||!candidate||data.id!==candidate.id||images>=3)return send(409,{error:'NO_VALID_CANDIDATE'});
    const name='rgb-'+String(++images).padStart(2,'0')+'.jpg';fs.writeFileSync(path.join(runtime,name),candidate.bytes,{flag:'wx'});
    fs.appendFileSync(path.join(runtime,'CAMERA_EVIDENCE.jsonl'),JSON.stringify({file:name,...candidate.metadata})+'\n');clear();return send(201,{saved:true,count:images,file:name});
   }
   if(busy||images>=3)return send(409,{error:'CAPTURE_LIMIT_OR_BUSY'});
   if(Object.keys(data).join()!=='frame'||typeof data.frame!=='string'||data.frame.length<128||data.frame.length>262144||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.frame))return send(400,{error:'FRAME_INVALID'});
   clear();busy=true;const own=++epoch;
   try{
    const metadata=await guard(data.frame);
    if(own!==epoch||req.aborted||res.destroyed)return send(409,{safe:false,reason:'CAPTURE_CANCELLED'});
    if(metadata.safe!==true)return send(422,{safe:false,reason:metadata.reason});
    const bytes=Buffer.from(data.frame,'base64');if(crypto.createHash('sha256').update(bytes).digest('hex')!==metadata.sha256){bytes.fill(0);return send(422,{safe:false,reason:'SCREEN_UNAVAILABLE'});}
    candidate={id:crypto.randomUUID(),bytes,metadata,timer:setTimeout(clear,30000)};candidate.timer.unref();return send(200,{...metadata,id:candidate.id});
   }finally{busy=false;data.frame='';}
  }catch{chunks.forEach(b=>b.fill(0));return send(400,{error:'REQUEST_FAILED'});}
 });
 server.on('close',clear);return server;
}
module.exports={makeServer,permit,safeReport};
if(require.main===module){
 try{const server=makeServer({runtime:process.argv[2],python:process.argv[3],model:process.argv[4]});server.listen(5196,'127.0.0.1',()=>console.log('NovaWay device lab: http://127.0.0.1:5196'));for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));}
 catch{console.error('Device lab startup failed. No secret output.');process.exitCode=1;}
}
