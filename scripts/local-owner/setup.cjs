'use strict';
// One guarded local environment; never remove/reinitialize another container/volume/database.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const w=require('./workspace.cjs');const protect=require('./protected-secrets.cjs');
let stage='input';
async function main(){
 const runtime=w.runtimePath(process.argv[2]),file=path.join(runtime,'manifest.json');
 let m;
 if(fs.existsSync(file))m=w.readManifest(runtime);
 else{
  await w.vacant(5434);await w.vacant(3019);assert.equal(w.docker(['image','inspect','postgis/postgis:16-3.4-alpine','--format','{{.Id}}']),w.IMAGE);
  const suffix=crypto.randomBytes(4).toString('hex');m={version:1,purpose:w.PURPOSE,id:crypto.randomUUID(),suffix,container:'novaway-owner-pg-'+suffix,volume:'novaway-owner-data-'+suffix,imageId:w.IMAGE,database:'novaway_owner',dbPort:5434,apiPort:3019,state:'PLANNED',createdAt:new Date().toISOString()};
  fs.writeFileSync(file,JSON.stringify(m,null,2),{flag:'wx'});
 }
 stage='protected secrets';
 if(!fs.existsSync(path.join(runtime,'secrets.dpapi'))){assert.equal(m.state,'PLANNED');assert.equal(w.docker(['container','inspect','--format','{{.Id}}',m.container],undefined,true),null);assert.equal(w.docker(['volume','inspect','--format','{{.Name}}',m.volume],undefined,true),null);protect.create(path.join(runtime,'secrets.dpapi'),{purpose:w.PURPOSE,workspaceId:m.id,adminPassword:crypto.randomBytes(32).toString('base64url'),appPassword:crypto.randomBytes(32).toString('base64url'),jwtSecret:crypto.randomBytes(32).toString('base64url'),faceKey:crypto.randomBytes(32).toString('hex')});}
 const s=w.secrets(runtime);stage='volume';
 const volume=w.docker(['volume','inspect','--format','{{json .Labels}}',m.volume],undefined,true);
 if(volume)assert.equal(JSON.parse(volume)['novaway.owner.workspace'],m.id);
 else w.docker(['volume','create','--label','novaway.owner.workspace='+m.id,m.volume]);
 stage='container';
 if(!w.docker(['container','inspect','--format','{{.Id}}',m.container],undefined,true)){
  await w.vacant(m.dbPort);
  w.docker(['run','--detach','--name',m.container,'--label','novaway.owner.workspace='+m.id,'--restart','unless-stopped','--publish','127.0.0.1:5434:5432','--mount','type=volume,source='+m.volume+',target=/var/lib/postgresql/data','--env','POSTGRES_USER=novaway_owner_admin','--env','POSTGRES_DB=novaway_owner','--env','POSTGRES_PASSWORD',w.IMAGE],{...process.env,POSTGRES_PASSWORD:s.adminPassword});
 }
 w.verifyContainer(m);const status=w.docker(['container','inspect','--format','{{.State.Status}}',m.container]);
 if(['created','exited'].includes(status))w.docker(['start',m.container]);else assert.equal(status,'running');m.state='CONTAINER_READY';w.writeManifest(runtime,m);
 stage='database readiness';const {Client}=w.req('pg');let admin;
 const deadline=Date.now()+30000;
 while(Date.now()<deadline){const c=new Client({connectionString:w.url(m,s,true),connectionTimeoutMillis:1000});try{await c.connect();admin=c;break;}catch{await c.end().catch(()=>{});await new Promise(r=>setTimeout(r,300));}}
 if(!admin)throw Error('Private DB did not become ready.');
 try{
  assert.equal((await admin.query('SELECT current_database() AS n')).rows[0].n,m.database);
  stage='bootstrap marker';
  const exists=(await admin.query("SELECT to_regclass('novaway_local_control.workspace_marker') AS marker")).rows[0].marker;
  if(exists){const rows=(await admin.query('SELECT id,purpose FROM novaway_local_control.workspace_marker')).rows;assert.equal(rows.length,1);assert.equal(rows[0].id,m.id);assert.equal(rows[0].purpose,w.PURPOSE);}
  else{
   assert.equal((await admin.query("SELECT to_regclass('public.users') AS users")).rows[0].users,null);
   await admin.query('BEGIN');
   try{
    await admin.query("SET LOCAL password_encryption='scram-sha-256'");
    // Password is generated in-process, never a command argument/file/log; validated base64url.
    await admin.query("CREATE ROLE novaway_owner_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '"+s.appPassword+"'");
    await admin.query('REVOKE ALL ON DATABASE novaway_owner FROM PUBLIC');
    await admin.query('GRANT CONNECT, CREATE, TEMPORARY ON DATABASE novaway_owner TO novaway_owner_app');
    await admin.query('GRANT USAGE, CREATE ON SCHEMA public TO novaway_owner_app');
    for(const extension of ['pgcrypto','postgis','btree_gist'])await admin.query('CREATE EXTENSION IF NOT EXISTS '+extension);
    await admin.query('CREATE SCHEMA novaway_local_control AUTHORIZATION novaway_owner_admin');
    await admin.query('REVOKE ALL ON SCHEMA novaway_local_control FROM PUBLIC');
    await admin.query('CREATE TABLE novaway_local_control.workspace_marker(id UUID PRIMARY KEY,purpose TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    await admin.query('INSERT INTO novaway_local_control.workspace_marker(id,purpose) VALUES($1,$2)',[m.id,w.PURPOSE]);
    await admin.query('COMMIT');
   }catch(e){await admin.query('ROLLBACK');throw e;}
  }
 }finally{await admin.end();}
 await w.marker(m,s);stage='app migrations';require(w.req.resolve('reflect-metadata'));const {DataSource}=w.req('typeorm');
 const db=new DataSource({type:'postgres',url:w.url(m,s),entities:[],migrations:[path.join(w.root,'apps/backend/dist/database/migrations/*.js')],logging:false});
 await db.initialize();try{
  const migrations=await db.runMigrations();const flags=(await db.query('SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user'))[0];assert.deepEqual(flags,{rolsuper:false,rolcreatedb:false,rolcreaterole:false});
  // Counts only: setup does not create any account, vehicle or face.
  const counts=(await db.query('SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM driver_face_profiles) AS faces'))[0];
  m.state='SCHEMA_READY';m.migrations=[...new Set([...(m.migrations||[]),...migrations.map(x=>x.name)])];m.verifiedAt=new Date().toISOString();w.writeManifest(runtime,m);
  fs.writeFileSync(path.join(runtime,'setup-verification.json'),JSON.stringify({scope:'dedicated local private workspace; no raw face or password evidence',loopbackDb:true,nonSuperuserApp:true,markerVerified:true,protectedSecretsReload:true,counts:{users:Number(counts.users),faces:Number(counts.faces)}},null,2));
  console.log(JSON.stringify({status:'SCHEMA_READY',privateContainer:m.container,loopbackDbPort:m.dbPort,counts:{users:Number(counts.users),faces:Number(counts.faces)},secretOutput:'NONE'}));
 }finally{await db.destroy();}
}
main().catch(e=>{process.exitCode=1;console.error(JSON.stringify({status:'FAILED',stage,code:e.code||e.driverError?.code||e.name,secretOutput:'NONE'}));});
