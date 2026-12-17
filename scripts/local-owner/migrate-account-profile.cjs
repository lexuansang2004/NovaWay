'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),w=require('./workspace.cjs');
async function main(){
 const runtime=w.runtimePath(process.argv[2]),m=w.readManifest(runtime),s=w.secrets(runtime);
 assert.equal(m.state,'SCHEMA_READY');await w.marker(m,s);
 const {DataSource}=w.req('typeorm');
 const db=new DataSource({type:'postgres',url:w.url(m,s,true),entities:[],migrations:[path.join(w.root,'apps/backend/dist/database/migrations/*.js')]});
 await db.initialize();
 try{
  const applied=new Set((await db.query('SELECT name FROM migrations')).map(row=>row.name));
  const pending=db.migrations.filter(item=>!applied.has(item.name||item.constructor.name));
  assert(pending.length===0||(pending.length===1&&(pending[0].name||pending[0].constructor.name)==='CreateAccountProfiles1794445200000'),'Unexpected pending migrations; no changes applied.');
  if(pending.length)await db.runMigrations({transaction:'all'});
  assert((await db.query("SELECT to_regclass('public.account_profiles') AS name"))[0].name);
  await db.query('GRANT SELECT, INSERT, UPDATE ON account_profiles TO novaway_owner_app');
  console.log('Account profile additive schema ready; existing account/face/trip rows unchanged.');
 }finally{await db.destroy();}
}
main().catch(()=>{console.error('Account profile migration refused or failed; sensitive details suppressed.');process.exitCode=1});
