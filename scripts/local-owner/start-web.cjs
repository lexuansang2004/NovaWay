'use strict';
// Reuses the existing protected owner workspace and its unchanged HERE ledger.
const fs=require('node:fs'),path=require('node:path'),{hkdfSync}=require('node:crypto'),w=require('./workspace.cjs');
async function main(){
 const runtime=w.runtimePath(process.argv[2]),ready=path.resolve(process.argv[3]||''),m=w.readManifest(runtime),s=w.secrets(runtime);
 if(!path.isAbsolute(process.argv[3]||'')||!fs.existsSync(path.join(ready,'here-budget.json'))||!fs.existsSync(path.join(ready,'start.cjs')))throw Error('Existing managed HERE runtime required.');
 await w.marker(m,s);
 delete process.env.LOCAL_NAVIGATION_GATEWAY_TOKEN;
 if(process.argv.includes('--navigation'))process.env.LOCAL_NAVIGATION_GATEWAY_TOKEN=Buffer.from(hkdfSync('sha256',Buffer.from(s.jwtSecret),Buffer.from('NovaWay-local-v1'),Buffer.from('navigation-gateway-v1'),32)).toString('hex');
 require(path.join(ready,'start.cjs'));
}
main().catch(()=>{process.exitCode=1;console.error('Managed web startup failed; secret output suppressed.');});
