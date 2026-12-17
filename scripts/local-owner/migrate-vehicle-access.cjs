'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),w=require('./workspace.cjs'),protectedSecrets=require('./protected-secrets.cjs');
const approved=['CreateAccountConnections1794618000000','CreateVehicleIntroductions1794618000001','CreateVehicleAccessAgreements1794618000002'];
async function main(){
  const runtime=w.runtimePath(process.argv[2]),m=w.readManifest(runtime),s=w.secrets(runtime);assert.equal(m.state,'SCHEMA_READY');await w.marker(m,s);await w.vacant(m.apiPort);
  const {DataSource}=w.req('typeorm'),db=new DataSource({type:'postgres',url:w.url(m,s,true),entities:[],migrations:[path.join(w.root,'apps/backend/dist/database/migrations/*.js')]});await db.initialize();
  // Fingerprints never leave process memory. Existing private fields are not printed or written.
  const originals=['users','vehicles','driver_face_profiles','account_profiles','trips'];
  async function fingerprint(table){const projection=table==='users'?"to_jsonb(t)-'public_handle'":'to_jsonb(t)';return (await db.query(`SELECT md5(COALESCE(string_agg(row_text,'|' ORDER BY row_text),'')) AS h,count(*)::int AS n FROM(SELECT (${projection})::text AS row_text FROM ${table} t)s`))[0];}
  try{
    const before=await Promise.all(originals.map(fingerprint));
    const applied=new Set((await db.query('SELECT name FROM migrations')).map(x=>x.name));const pending=db.migrations.filter(x=>!applied.has(x.name||x.constructor.name));
    assert(pending.every(x=>approved.includes(x.name||x.constructor.name)),'Unexpected migration; no changes applied');
    if(pending.length)await db.runMigrations({transaction:'all'});
    for(const name of approved)assert((await db.query('SELECT 1 FROM migrations WHERE name=$1',[name])).length===1);
    const tables=['account_contact_cards','account_connections','account_blocks','vehicle_introductions','vehicle_discovery_receipts','vehicle_access_agreements','vehicle_access_versions','vehicle_access_evidence','vehicle_access_signatures','vehicle_access_reviews','vehicle_access_audits','account_vehicle_selections'];
    await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON '+tables.join(',')+' TO novaway_owner_app');
    assert.deepEqual(await Promise.all(originals.map(fingerprint)),before,'Existing data changed unexpectedly');
    const keyFile=path.join(runtime,'vehicle-access-key.dpapi');if(!fs.existsSync(keyFile))protectedSecrets.create(keyFile,{purpose:'novaway-vehicle-access-key-v1',workspaceId:m.id,key:crypto.randomBytes(32).toString('hex')});
    const key=protectedSecrets.read(keyFile);assert.equal(key.purpose,'novaway-vehicle-access-key-v1');assert.equal(key.workspaceId,m.id);assert.match(key.key,/^[a-f0-9]{64}$/);
    console.log('Vehicle access additive schema/key ready; fingerprints of existing private records unchanged.');
  }finally{await db.destroy();}
}
main().catch(()=>{console.error('Vehicle access migration refused or failed; private details suppressed.');process.exitCode=1;});
