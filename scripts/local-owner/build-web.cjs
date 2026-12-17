'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const w=require('./workspace.cjs');
async function checkBuild(dist){
 const html=fs.readFileSync(path.join(dist,'index.html'),'utf8'),asset=html.match(/src="(\/assets\/[^"/]+\.js)"/)?.[1];assert(asset,'Built entry asset missing');
 const bundle=fs.readFileSync(path.join(dist,asset),'utf8');
 const ignored=fs.readFileSync(path.join(w.root,'apps/web/.env.local'),'utf8'),key=ignored.match(/^HERE_API_KEY=(.+)\r?$/m)?.[1].trim();
 assert(key&&key.length>=20&&!bundle.includes(key),'Built entry must not contain server key');
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{
  try{
   const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(dist,'.'+pathname);
   if(pathname.includes('\\')||pathname.includes('\0')||!file.startsWith(dist+path.sep))return res.writeHead(403).end();
   const target=fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(dist,'index.html');
   res.writeHead(200,{'Content-Type':types[path.extname(target)]??'application/octet-stream','Cache-Control':'no-store'}).end(fs.readFileSync(target));
  }catch{res.writeHead(500).end();}
 });
 const req=createRequire(path.join(w.root,'apps/web/package.json'));let browser;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await req('@playwright/test').chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext(),page=await context.newPage(),errors=[];let blocked=0;
  page.on('pageerror',()=>errors.push('bootstrap error'));
  page.on('requestfailed',()=>errors.push('resource failure'));
  await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();blocked++;return route.abort();});
  await page.goto(origin+'/login',{waitUntil:'networkidle',timeout:20000});
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).waitFor({state:'visible',timeout:5000});
  assert(await page.locator('#root').evaluate(e=>e.childElementCount>0),'Built app did not mount');
  assert.equal(errors.length,0,'Built app bootstrap failed');assert.equal(blocked,0,'Unexpected external request during login bootstrap');
  return {asset,assetSha256:crypto.createHash('sha256').update(bundle).digest('hex'),loginVisible:true,bootstrapErrors:0,externalRequests:0,serverKeyEmbedded:false};
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
async function main(){
 const runtime=w.runtimePath(process.argv[2]),m=w.readManifest(runtime),env={...process.env,
  VITE_API_BASE_URL:`http://localhost:${m.apiPort}/api`,VITE_WS_BASE_URL:`http://localhost:${m.apiPort}`,
  VITE_HERE_API_KEY:'local-budget-proxy',VITE_HERE_BASE_URL:'/here',
  VITE_LOCAL_NAVIGATION_ENABLED:String(process.argv.includes('--navigation')),
  VITE_VEHICLE_ACCESS_ENABLED:String(fs.existsSync(path.join(runtime,'vehicle-access-key.dpapi')))};
 const result=cp.spawnSync('pnpm',['--filter','@novaway/web','build'],{cwd:w.root,env,shell:process.platform==='win32',stdio:'inherit',windowsHide:true});
 if(result.status!==0)throw Error('Managed local web build failed');
 const checked=await checkBuild(path.resolve(w.root,'apps/web/dist'));
 fs.writeFileSync(path.join(runtime,'web-build-check.json'),JSON.stringify({...checked,checkedAt:new Date().toISOString()},null,2));
 console.log(JSON.stringify({managedBuildChecked:true,...checked,hereGateway:'/here',navigation:env.VITE_LOCAL_NAVIGATION_ENABLED==='true',budgetChanged:false}));
}
if(require.main===module)main().catch(()=>{console.error('Managed web build/check failed; private details suppressed.');process.exitCode=1;});
