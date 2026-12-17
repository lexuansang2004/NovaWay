const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createRequire}=require('node:module'),req=createRequire(path.resolve(__dirname,'../../apps/web/package.json'));
const {chromium,expect}=req('@playwright/test'),{makeServer}=require('./server.cjs');
async function fixture(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'novaway-device-ui-')),server=makeServer({runtime:path.join(base,'run'),port:0,guard:async()=>({safe:false,reason:'FACE_SCREEN_BLOCKED'})});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();const writes=[];
 await page.route('**/*',route=>{if(route.request().method()==='POST'){writes.push({path:new URL(route.request().url()).pathname,body:route.request().postDataJSON()});return route.fulfill({contentType:'application/json',body:'{"saved":true}'});}return route.continue();});
 t.after(async()=>{await browser.close();await new Promise(r=>server.close(r));const target=fs.realpathSync(base);assert.equal(path.dirname(target),fs.realpathSync(os.tmpdir()));assert.ok(path.basename(target).startsWith('novaway-device-ui-'));fs.rmSync(target,{recursive:true,force:true});});
 await page.addInitScript(()=>{
  const probe={clears:[],stopped:0,success:null,resolveCamera:null};window.__deviceProbe=probe;
  Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:success=>success({timestamp:Date.now(),coords:{latitude:10,longitude:100,accuracy:8,speed:null}}),watchPosition:success=>{probe.success=success;return 0;},clearWatch:id=>probe.clears.push(id)}});
  navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{probe.resolveCamera=()=>resolve({getTracks:()=>[{stop:()=>probe.stopped++}]});});
 });
 await page.goto('http://127.0.0.1:'+server.address().port);await page.clock.install();return {page,writes};
}
test('one shot never turns missing speed into zero or exports coordinates',async t=>{
 const {page,writes}=await fixture(t);await page.getByRole('button',{name:'Lấy vị trí thực · tối đa 30 giây',exact:true}).click();
 await expect(page.locator('#stats')).toContainText('Tốc độ do thiết bị báo: chưa xác định');
 await page.getByRole('button',{name:'Lưu báo cáo tổng hợp không có tọa độ',exact:true}).click();
 await expect(page.locator('#geo-status')).toHaveText('Đã lưu báo cáo tổng hợp; không lưu tọa độ.');
 const report=writes.find(w=>w.path==='/report').body;assert.equal(report.samples,1);assert.equal(report.nativeSpeedMinKmh,null);assert.equal('latitude'in report,false);assert.equal('longitude'in report,false);
});
test('watch zero handle is cleared and late fix ignored at deadline',async t=>{
 const {page}=await fixture(t);await page.getByRole('button',{name:'Kiểm định vị liên tục · 60 giây',exact:true}).click();await page.clock.fastForward(60001);
 assert.deepEqual(await page.evaluate(()=>window.__deviceProbe.clears),[0]);
 await page.evaluate(()=>window.__deviceProbe.success({timestamp:Date.now(),coords:{latitude:10,longitude:100,accuracy:5,speed:4}}));
 await expect(page.locator('#stats')).toContainText('Mẫu hợp lệ: 0');await expect(page.locator('#geo-status')).toContainText('INCONCLUSIVE');
});
test('unresolved camera permission also expires; late track is stopped',async t=>{
 const {page,writes}=await fixture(t);await page.getByRole('button',{name:'Mở camera môi trường',exact:true}).click();
 await expect(page.locator('#camera-status')).toContainText('Đang chờ quyền');await page.clock.fastForward(90001);
 await expect(page.getByRole('button',{name:'Mở camera môi trường',exact:true})).toBeEnabled();
 await page.evaluate(()=>window.__deviceProbe.resolveCamera());await expect.poll(()=>page.evaluate(()=>window.__deviceProbe.stopped)).toBe(1);
 await expect(page.locator('#preview')).toBeHidden();assert.equal(writes.some(w=>w.path==='/save'||w.path==='/check'),false);
});
