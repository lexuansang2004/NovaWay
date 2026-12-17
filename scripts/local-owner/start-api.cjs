'use strict';
const fs=require('node:fs'),path=require('node:path'),{hkdfSync}=require('node:crypto');const w=require('./workspace.cjs');
async function main(){
 const runtime=w.runtimePath(process.argv[2]),driver=path.resolve(process.argv[3]||''),m=w.readManifest(runtime),s=w.secrets(runtime);
 process.env.LOCAL_NAVIGATION_ENABLED='false';delete process.env.LOCAL_NAVIGATION_GATEWAY_TOKEN;
 if(process.argv.includes('--navigation'))Object.assign(process.env,{LOCAL_NAVIGATION_ENABLED:'true',LOCAL_NAVIGATION_GATEWAY_TOKEN:Buffer.from(hkdfSync('sha256',Buffer.from(s.jwtSecret),Buffer.from('NovaWay-local-v1'),Buffer.from('navigation-gateway-v1'),32)).toString('hex')});
 if(m.state!=='SCHEMA_READY')throw Error('Private schema is not ready.');await w.marker(m,s);await w.vacant(m.apiPort);
 for(const file of ['venv/Scripts/python.exe','models/face_detection_yunet_2023mar.onnx','models/face_recognition_sface_2021dec.onnx'])if(!fs.existsSync(path.join(driver,file)))throw Error('Pinned local face runtime missing.');
 Object.assign(process.env,{DATABASE_URL:w.url(m,s),JWT_SECRET:s.jwtSecret,JWT_EXPIRES_IN:'1h',NODE_ENV:'development',BIND_HOST:'127.0.0.1',PORT:String(m.apiPort),WEB_ORIGIN:'http://localhost:5173',ROUTING_PROVIDER:'mock',BIOMETRIC_PROVIDER:'mock',VERIFICATION_VALIDITY_MINUTES:'5',REQUIRE_LOCAL_DRIVER_MATCH:'true',LOCAL_FACE_ENABLED:'true',LOCAL_FACE_ENCRYPTION_KEY:s.faceKey,LOCAL_FACE_KEY_ID:'owner-v1',LOCAL_FACE_PYTHON:path.join(driver,'venv/Scripts/python.exe'),LOCAL_FACE_WORKER:path.join(w.root,'tools/local-face-worker/worker.py'),LOCAL_FACE_MODELS_DIR:path.join(driver,'models')});
 fs.writeFileSync(path.join(runtime,'api-process.json'),JSON.stringify({pid:process.pid,script:__filename,root:w.root,startedAt:new Date().toISOString(),host:'127.0.0.1',port:m.apiPort},null,2));
 Object.assign(process.env,{ACCOUNT_PROFILE_ENABLED:'true',ACCOUNT_PROFILE_ENCRYPTION_KEY:Buffer.from(hkdfSync('sha256',Buffer.from(s.faceKey,'hex'),Buffer.from('NovaWay-local-v1'),Buffer.from('account-personal-profile-v1'),32)).toString('hex'),ACCOUNT_PROFILE_KEY_ID:'owner-account-v1'});
 delete process.env.LOCAL_JOURNEY_VEHICLE_PHOTO_FILE;
 const journeyPhotoFile=path.join(runtime,'journey-vehicle-photo.json');
 if(fs.existsSync(journeyPhotoFile))process.env.LOCAL_JOURNEY_VEHICLE_PHOTO_FILE=journeyPhotoFile;
 const accessFile=path.join(runtime,'vehicle-access-key.dpapi');
 if(fs.existsSync(accessFile)){
  const assert=require('node:assert/strict'),access=require('./protected-secrets.cjs').read(accessFile);assert.equal(access.purpose,'novaway-vehicle-access-key-v1');assert.equal(access.workspaceId,m.id);assert.match(access.key,/^[a-f0-9]{64}$/);
  const {Client}=w.req('pg'),db=new Client({connectionString:w.url(m,s)});await db.connect();try{const rows=await db.query('SELECT name FROM migrations WHERE name=ANY($1)',[['CreateAccountConnections1794618000000','CreateVehicleIntroductions1794618000001','CreateVehicleAccessAgreements1794618000002']]);assert.equal(rows.rowCount,3);}finally{await db.end();}
  Object.assign(process.env,{VEHICLE_ACCESS_ENABLED:'true',VEHICLE_ACCESS_ENCRYPTION_KEY:access.key,VEHICLE_DOCUMENT_PYTHON:path.join(driver,'venv/Scripts/python.exe'),VEHICLE_DOCUMENT_WORKER:path.join(w.root,'tools/local-document-worker/worker.py')});
 }
 process.chdir(path.join(w.root,'apps/backend'));console.log('Private local API starting on loopback; owner account/camera not created by launcher.');require(path.join(w.root,'apps/backend/dist/main.js'));
}
main().catch(()=>{process.exitCode=1;console.error('Private API startup failed; secret output suppressed.');});
