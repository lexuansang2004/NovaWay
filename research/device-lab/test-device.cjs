const {test}=require('node:test'),assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {makeServer,permit,safeReport}=require('./server.cjs');
test('loopback and exact origin only',()=>{
 for(const headers of [{host:'127.0.0.1:5196'},{host:'localhost:5196',origin:'http://localhost:5196','sec-fetch-site':'same-origin'}])assert.equal(permit({headers},5196),true);
 for(const headers of [{host:'evil:5196'},{host:'localhost:5196',origin:'https://evil.example'},{host:'localhost:5196','sec-fetch-site':'cross-site'}])assert.equal(permit({headers},5196),false);
});
const report={samples:0,rejected:0,goodAccuracySamples:0,accuracyMin:null,accuracyMax:null,knownSpeedSamples:0,unknownSpeedSamples:0,nativeSpeedMinKmh:null,nativeSpeedMaxKmh:null,maxRelativeJitterM:null,latestAgeMs:null,elapsedMs:60000,error1:0,error2:0,error3:1,mode:'watch',permission:'granted',result:'NO_DATA'};
test('report rejects raw coordinates and unknown fields',()=>{
 assert.equal(safeReport(report).result,'NO_DATA');
 for(const bad of [{...report,latitude:10},{...report,token:'secret'},{...report,accuracyMin:Infinity},{...report,mode:'anything'},{...report,samples:-1}])assert.throws(()=>safeReport(bad));
});
test('null speed, poor accuracy and stale coordinates remain unknown',async()=>{
 const {aggregate,validFix}=await import('./quality.mjs');const now=100000;
 const p={latitude:10,longitude:100,accuracy:5,speed:null,timestamp:now,observedAt:now};
 const r=aggregate([p,{...p,timestamp:now+1,observedAt:now+1,accuracy:51,speed:1}],now+2);
 assert.equal(r.knownSpeedSamples,0);assert.equal(r.nativeSpeedMinKmh,null);assert.equal(r.maxRelativeJitterM,0);
 assert.equal(validFix({...p,timestamp:now-15001},now),false);assert.equal(validFix({...p,latitude:91},now),false);
 assert.equal(aggregate([{...p,speed:0}],now).nativeSpeedMaxKmh,0);
 assert.equal(aggregate([{...p,speed:2}],now).nativeSpeedMaxKmh,7.2);
 for(const value of [NaN,Infinity,-1,101])assert.equal(aggregate([{...p,speed:value}],now).nativeSpeedMaxKmh,null);
});
test('fresh external runtime cannot overwrite or enter repository',()=>{
 assert.throws(()=>makeServer({runtime:__dirname}));
});
async function fixture(t,guard){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'novaway-device-test-')),runtime=path.join(base,'run');
 const server=makeServer({runtime,port:0,guard});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 t.after(async()=>{await new Promise(r=>server.close(r));const target=fs.realpathSync(base);assert.equal(path.dirname(target),fs.realpathSync(os.tmpdir()));assert.ok(path.basename(target).startsWith('novaway-device-test-'));fs.rmSync(target,{recursive:true,force:true});});
 return {server,runtime,origin,post:(url,body,override={})=>fetch(origin+url,{method:'POST',headers:{origin,'content-type':'application/json',...override},body:JSON.stringify(body)})};
}
test('face rejection cannot create candidate or image',async t=>{
 const f=await fixture(t,async()=>({safe:false,reason:'FACE_SCREEN_BLOCKED'}));
 const r=await f.post('/check',{frame:Buffer.alloc(120,10).toString('base64')});assert.equal(r.status,422);
 assert.equal((await f.post('/save',{id:'forged'})).status,409);
 assert.deepEqual(fs.readdirSync(f.runtime),['MANIFEST.json','source']);
 assert.equal((await fetch(f.origin+'/secrets.dpapi')).status,404);
 assert.equal((await f.post('/report',{...report,longitude:100})).status,400);
 assert.equal((await f.post('/report',report, {origin:'https://evil.example'})).status,403);
});
test('exact checked bytes saved once, limited to three',async t=>{
 const bytes=Buffer.alloc(120,10),sha=crypto.createHash('sha256').update(bytes).digest('hex');
 const f=await fixture(t,async()=>({safe:true,sha256:sha,width:640,height:480}));
 for(let i=1;i<=3;i++){
  const check=await (await f.post('/check',{frame:bytes.toString('base64')})).json();
  assert.equal((await f.post('/save',{id:check.id})).status,201);assert.deepEqual(fs.readFileSync(path.join(f.runtime,'rgb-0'+i+'.jpg')),bytes);
  assert.equal((await f.post('/save',{id:check.id})).status,409);
 }
 assert.equal((await f.post('/check',{frame:bytes.toString('base64')})).status,409);
 assert.equal((await f.post('/report',report)).status,200);
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.runtime,'gps-report-1.json'))).nativeSpeedMinKmh,null);
});
test('late guard response after discard cannot retain an image',async t=>{
 let release,started;const waiting=new Promise(r=>started=r),deferred=new Promise(r=>release=r);
 const bytes=Buffer.alloc(120,10),sha=crypto.createHash('sha256').update(bytes).digest('hex');
 const f=await fixture(t,async()=>{started();await deferred;return {safe:true,sha256:sha};});
 const pending=f.post('/check',{frame:bytes.toString('base64')});await waiting;
 assert.equal((await f.post('/discard',{})).status,200);release();assert.equal((await pending).status,409);
 assert.equal(fs.readdirSync(f.runtime).some(name=>name.endsWith('.jpg')),false);
});
