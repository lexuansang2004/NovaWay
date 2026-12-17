import { expect, test, type Page } from '@playwright/test';
import { fixture, search } from './navigation-fixture';
import type { Simulation } from '../src/qa/radarSimulator';

const logs=new WeakMap<Page,{errors:string[];console:string[];requests:string[];blocked:string[];sockets:string[]}>();
test.beforeEach(async({page})=>{
  const log={errors:[] as string[],console:[] as string[],requests:[] as string[],blocked:[] as string[],sockets:[] as string[]};logs.set(page,log);
  page.on('pageerror',e=>log.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')log.console.push(m.text());});
  page.on('request',r=>log.requests.push(r.method()+' '+r.url()));page.on('websocket',w=>log.sockets.push(w.url()));
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='http://127.0.0.1:5197'&&!/^\/(api|here)(\/|$)/.test(u.pathname))return r.fallback();log.blocked.push(u.href);return r.abort();});
  await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const i=document.createElement('link');i.rel='icon';i.href='data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';document.head.append(i);},{once:true}));
});
test.afterEach(async({page},info)=>{
  const log=logs.get(page)!;await info.attach('journey-radar-network-console',{body:JSON.stringify(log,null,2),contentType:'application/json'});
  expect(log.errors).toEqual([]);expect(log.console).toEqual([]);expect(log.blocked).toEqual([]);
  expect(log.requests.every(r=>{const u=new URL(r.slice(r.indexOf(' ')+1));return u.origin==='http://127.0.0.1:5197'||u.origin==='http://127.0.0.1:5319'&&u.pathname.startsWith('/api/')||u.origin==='https://maps.hereapi.com'&&/^\/v3\/(copyright|base\/)/.test(u.pathname);})).toBe(true);
});
const qa=(p:Page)=>p.getByTestId('journey-safety-qa');
async function controls(p:Page,work:()=>Promise<unknown>){const was=await qa(p).evaluate(e=>(e as HTMLDetailsElement).open);if(!was)await qa(p).locator(':scope > summary').click();await work();if(!was)await qa(p).locator(':scope > summary').click();}
async function open(p:Page,enabled=true){await fixture(p,{safetyPreview:true,voice:'local',share:false});
  await expect(p.locator('.maplibregl-canvas')).toBeVisible();await expect(p.getByTestId('journey-radar-hud')).toHaveCount(0);
  if(enabled)await p.getByRole('button',{name:'Bật Radar mô phỏng',exact:true}).click();await qa(p).locator(':scope > summary').click();
  if(enabled)await expect(p.getByTestId('journey-radar-hud')).toBeVisible();
}
async function snapshot(p:Page):Promise<Simulation>{return JSON.parse((await p.getByTestId('radar-snapshot').textContent())!) as Simulation;}
const hud=(p:Page)=>p.getByTestId('journey-radar-hud');
const step=(p:Page)=>controls(p,()=>p.getByRole('button',{name:'Bước 100 ms',exact:true}).click());
async function probe(p:Page){return p.evaluate(()=>{
  const g=navigator.geolocation,old=g.watchPosition.bind(g),clear=g.clearWatch.bind(g),s=window.speechSynthesis.speak.bind(window.speechSynthesis);
  const counts={watch:0,clear:0,speech:0};Object.defineProperty(window,'__hudProbe',{configurable:true,value:counts});
  g.watchPosition=(...a)=>{counts.watch++;return old(...a);};g.clearWatch=id=>{counts.clear++;clear(id);};window.speechSynthesis.speak=u=>{counts.speech++;s(u);};return counts;
});}
const counts=(p:Page)=>p.evaluate(()=>(window as unknown as {__hudProbe:{watch:number;clear:number;speech:number}}).__hudProbe);

for(const width of [320,390,1280])test(`embedded Radar controls fit the narrow Journey QA panel at ${width}`,async({page})=>{
  await page.setViewportSize({width,height:800});await open(page);await controls(page,async()=>{
    const size=await qa(page).locator(':scope > div').evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth}));
    expect(size.scroll,'Only the explicit result table may scroll horizontally, not the whole QA controller').toBeLessThanOrEqual(size.client);
    await expect(page.getByRole('button',{name:'Bước 100 ms',exact:true})).toBeVisible();
    await page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('static');
    await expect(page.getByTestId('radar-dot-static').locator('circle')).toHaveAttribute('r','12');
    await page.getByRole('button',{name:'Reset Radar',exact:true}).click();
    await expect(page.getByTestId('radar-dot-static').locator('circle')).toHaveAttribute('r','12');
  });
});

test('explicit QA activation uses same real snapshot, no remount or GPS/audio side effects',async({page})=>{
  await open(page,false);const canvas=await page.locator('.maplibregl-canvas').elementHandle();await probe(page);
  await controls(page,()=>page.getByRole('button',{name:'Bật Radar mô phỏng',exact:true}).click());await step(page);
  const s=await snapshot(page);await expect(hud(page)).toHaveAttribute('data-tick',String(s.nowMs));await expect(hud(page)).toContainText('VISUAL');
  expect(s.radar.evaluatedAtMs).toBe(s.collision.evaluatedAtMs);expect(s.nowMs).toBe(s.encounterState.lastNowMs);
  expect(await counts(page)).toEqual({watch:0,clear:0,speech:0});expect(await canvas!.evaluate(n=>n===document.querySelector('.maplibregl-canvas'))).toBe(true);
});
test('normal App ignores opt-in-looking query/localStorage and has no Radar HUD',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('radar-qa','true'));await fixture(page,{voice:'local',share:false});
  await page.goto('/start-trip?radar=1&simulation=true');await expect(page.getByRole('button',{name:'Đi đến đâu?',exact:true})).toBeVisible();
  await expect(hud(page)).toHaveCount(0);await expect(page.getByTestId('radar-simulator')).toHaveCount(0);
});
for(const [speed,fov,visual,voice] of [[35,30,100,50],[60,30,250,120],[60.01,20,250,120],[100,15,450,200]])test(`HUD follows real speed policy ${speed}`,async({page})=>{
  await open(page);await controls(page,()=>page.getByRole('button',{name:'Đặt tốc độ '+speed,exact:true}).click());const s=await snapshot(page);
  expect(s.radar.configuration).toMatchObject({totalFovDeg:fov,visualThresholdM:visual,voiceThresholdM:voice});
  await expect(hud(page)).toContainText(`${fov}° / 1000 m`);await expect(hud(page)).toContainText(`${visual} m / ${voice} m`);
  await expect(hud(page)).toHaveAttribute('data-tick',String(s.nowMs));
});
test('heading rotates existing QA cone and HUD, never fabricates missing North',async({page})=>{
  await open(page);await controls(page,()=>page.getByLabel('Hướng xe (độ)',{exact:true}).selectOption('0'));
  await expect(hud(page)).toContainText('35 km/h / 0°');expect((await snapshot(page)).radar.entities[0].reason).toBe('OUTSIDE_FOV');
  await controls(page,()=>page.getByLabel('Hướng xe (độ)',{exact:true}).selectOption('unknown'));
  await expect(hud(page)).toContainText('DEGRADED');await expect(hud(page)).toContainText('UNKNOWN');await expect(page.getByTestId('radar-cone')).toHaveCount(0);
});
test('Visual Voice eligibility Emergency TTC and episode are actually shared with Journey',async({page})=>{
  await open(page);await controls(page,()=>page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('escalation'));await step(page);await expect(hud(page)).toContainText('VISUAL');
  await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('45'));await expect(hud(page)).toContainText('VOICE ELIGIBLE');
  await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('20'));let s=await snapshot(page);const id=s.encounterState.encounters[0].episode!.id;
  await expect(hud(page)).toHaveAttribute('data-level','EMERGENCY');await expect(hud(page)).toContainText('TTC '+s.collision.tracks[0].ttc.seconds!.toFixed(2)+' s');
  await expect(hud(page)).toHaveAttribute('data-tick',String(s.encounterState.encounters[0].episode!.startedAtMs));
  for(let i=0;i<3;i++)await step(page);s=await snapshot(page);expect(s.encounterState.encounters[0].episode!.id).toBe(id);
  expect(s.events.filter(e=>e.detail.includes('NEW_EMERGENCY'))).toHaveLength(1);
});
test('missing velocity, stale and jump do not present retained Emergency as confirmed',async({page})=>{
  await open(page);await controls(page,()=>page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('dynamic'));
  await controls(page,()=>page.getByLabel('Tốc độ entity (km/h)',{exact:true}).fill('0'));await expect(hud(page)).toHaveAttribute('data-level','EMERGENCY');
  await controls(page,()=>page.getByLabel('Thiếu velocity động',{exact:true}).check());await expect(hud(page)).not.toHaveAttribute('data-level','EMERGENCY');
  await expect(page.getByTestId('journey-radar-hazard')).toContainText('TTC UNKNOWN');
  await controls(page,()=>page.getByLabel('Chất lượng GPS tổng hợp',{exact:true}).selectOption('stale'));await expect(hud(page)).toContainText('DEGRADED');
  await controls(page,()=>page.getByLabel('Chất lượng GPS tổng hợp',{exact:true}).selectOption('jump'));await expect(hud(page)).not.toHaveAttribute('data-level','EMERGENCY');
});
test('Pause Resume Step Replay Reset preserve synchronization and no old Emergency',async({page})=>{
  await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);
  await controls(page,()=>page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('static'));await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('20'));
  await controls(page,()=>page.getByRole('button',{name:'Resume',exact:true}).click());await page.clock.runFor(300);
  await controls(page,()=>page.getByRole('button',{name:'Pause',exact:true}).click());const a=await snapshot(page);await page.clock.runFor(1000);expect(await snapshot(page)).toEqual(a);
  await controls(page,()=>page.getByRole('button',{name:'Resume',exact:true}).click());await page.clock.runFor(200);await controls(page,()=>page.getByRole('button',{name:'Pause',exact:true}).click());
  const b=await snapshot(page);expect(b.nowMs).toBe(a.nowMs+200);await controls(page,()=>page.getByRole('button',{name:'Replay actions',exact:true}).click());expect(await snapshot(page)).toEqual(b);
  await expect(hud(page)).toHaveAttribute('data-tick',String(b.nowMs));await controls(page,()=>page.getByRole('button',{name:'Reset Radar',exact:true}).click());
  await expect(hud(page)).not.toHaveAttribute('data-level','EMERGENCY');await expect(hud(page)).toHaveAttribute('data-tick','100000');
});
test('simulated delivered ACK updates HUD evidence but never invokes speech',async({page})=>{
  await open(page);await probe(page);await controls(page,()=>page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('static'));
  await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('20'));await controls(page,()=>page.getByRole('button',{name:/^SIMULATED ACK delivered EMERGENCY/}).click());
  await hud(page).getByLabel('Chi tiết Radar QA',{exact:true}).click();await expect(hud(page)).toContainText('Candidate DELIVERED');
  expect((await counts(page)).speech).toBe(0);await expect(hud(page)).toContainText('không có âm thanh');
});
test('disable clears source, stops timer and reactivation starts fresh instead of leaking run',async({page})=>{
  await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);await controls(page,()=>page.getByRole('button',{name:'Start',exact:true}).click());await page.clock.runFor(200);
  await controls(page,()=>page.getByRole('button',{name:'Tắt Radar mô phỏng',exact:true}).click());await expect(hud(page)).toHaveCount(0);await expect(page.getByTestId('radar-simulator')).toHaveCount(0);await page.clock.runFor(1000);
  await controls(page,()=>page.getByRole('button',{name:'Bật Radar mô phỏng',exact:true}).click());await expect(hud(page)).toHaveAttribute('data-tick','100000');await expect(page.getByTestId('simulation-clock')).toContainText('PAUSED');
});
test('Full Mini PiP and focus preserve canvas and the original simulator run',async({page})=>{
  await open(page);await step(page);const s=await snapshot(page),canvas=await page.locator('.maplibregl-canvas').elementHandle();
  await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();await page.getByRole('link',{name:'Dashboard',exact:true}).click();
  await expect(hud(page)).toHaveAttribute('data-compact','true');await expect(hud(page)).toHaveAttribute('data-tick',String(s.nowMs));
  const pip=page.getByTestId('compact-journey').getByRole('button',{name:'Bản đồ nổi trên ứng dụng khác',exact:true});await pip.focus();await pip.press('Enter');
  await expect.poll(()=>page.evaluate(()=>!!window.documentPictureInPicture?.window)).toBe(true);
  expect(await page.evaluate(()=>window.documentPictureInPicture!.window!.document.querySelector('[data-testid="journey-radar-hud"]'))).toBeNull();
  await page.evaluate(()=>window.documentPictureInPicture!.window!.close());await page.bringToFront();await expect(pip).toBeFocused();await pip.press('Tab');
  const expand=page.getByRole('button',{name:'Mở bản đồ chuyến đi',exact:true});await expect(expand).toBeFocused();await expand.press('Enter');
  await expect(hud(page)).toHaveAttribute('data-compact','false');expect(await canvas!.evaluate(n=>n===document.querySelector('.maplibregl-canvas'))).toBe(true);
  expect((await snapshot(page)).nowMs).toBe(s.nowMs);
});
test('sign1km/current limit/navigation remain independent while Radar Emergency is shown',async({page})=>{
  await open(page);await search(page);await page.getByRole('button',{name:'Bắt đầu chỉ dẫn',exact:true}).click();await expect(page.getByTestId('journey-current-limit')).toHaveText('60');
  await controls(page,()=>page.getByLabel('Kịch bản Radar',{exact:true}).selectOption('static'));await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('20'));
  await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển',{exact:true}).fill('1000'));await expect(page.getByTestId('journey-sign-alert')).toContainText('1.0 km');
  await expect(page.getByTestId('journey-guidance-hud')).toBeVisible();await expect(hud(page)).toHaveAttribute('data-level','EMERGENCY');await expect(page.getByTestId('journey-current-limit')).toHaveText('60');
});
test('ending trip invalidates source and old snapshot, no automatic reactivation',async({page})=>{
  await open(page);await page.route('**/api/trips/*/end',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({id:new URL(r.request().url()).pathname.split('/').at(-2),vehicle_id:'00000000-0000-4000-8000-000000000972',status:'ended',started_at:'2026-11-01T00:00:00Z',ended_at:'2026-11-19T00:00:00Z'})}));
  await page.getByRole('button',{name:'Kết thúc chuyến đi',exact:true}).click();await page.getByRole('button',{name:'Xác nhận kết thúc',exact:true}).click();
  await expect(hud(page)).toHaveCount(0);await expect(page.getByTestId('radar-simulator')).toHaveCount(0);await expect(page.getByTestId('radar-qa-toggle')).toHaveAttribute('aria-pressed','false');
});
test('logout/unmount closes Radar source without retaining a synthetic candidate',async({page})=>{
  await open(page);await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();await page.getByRole('link',{name:'Dashboard',exact:true}).click();
  await page.getByRole('button',{name:/^Tài khoản:/}).click();await page.getByRole('menuitem',{name:'Đăng xuất',exact:true}).click();
  await expect(page.getByTestId('journey-workspace')).toHaveCount(0);await expect(page.getByTestId('radar-simulator')).toHaveCount(0);await expect(page.getByTestId('radar-qa-toggle')).toHaveAttribute('aria-pressed','false');
});
for(const width of [320,390,1280])test(`HUD dock keyboard/non-overlap/responsive ${width}`,async({page},info)=>{
  await page.setViewportSize({width,height:800});await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);await step(page);const summary=hud(page).getByLabel('Chi tiết Radar QA',{exact:true});
  await summary.focus();await summary.press('Space');await expect(summary).toBeFocused();expect(await summary.evaluate(e=>getComputedStyle(e).outlineStyle)).toBe('solid');
  await controls(page,()=>page.getByLabel('Đông entity (m)',{exact:true}).fill('20'));await summary.focus();await step(page);
  await summary.focus();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab');await expect(summary).toBeFocused();
  await controls(page,()=>page.getByRole('button',{name:'Resume',exact:true}).click());await summary.focus();await page.clock.runFor(100);await expect(summary).toBeFocused();
  await controls(page,()=>page.getByRole('button',{name:'Pause',exact:true}).click());
  const h=await hud(page).boundingBox(),end=await page.getByRole('button',{name:'Kết thúc chuyến đi',exact:true}).boundingBox();expect(h&&end&&end.y+end.height<=h.y).toBe(true);
  await expect(page.getByRole('button',{name:'Kết thúc chuyến đi',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('hud-responsive.png'),fullPage:true});
});
for(const count of [10,100,500,1000])test(`Journey HUD load ${count} keeps one snapshot and measures view/render`,async({page},info)=>{
  await open(page);const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const first=await metrics(),canvas=await page.locator('.maplibregl-canvas').elementHandle(),before=performance.now();await controls(page,()=>page.getByRole('button',{name:`Tải ${count} entity`,exact:true}).click());
  const s=await snapshot(page);expect(s.radar.entities).toHaveLength(count);await expect(hud(page)).toHaveAttribute('data-tick',String(s.nowMs));
  expect(await canvas!.evaluate(n=>n===document.querySelector('.maplibregl-canvas'))).toBe(true);
  const last=await metrics();await info.attach('journey-hud-load',{body:JSON.stringify({entities:count,automationMs:performance.now()-before,hudSubtreeRenderMs:await hud(page).getAttribute('data-render-ms'),simulatorRender:await page.getByTestId('radar-render-metric').textContent(),snapshotBytes:Buffer.byteLength(JSON.stringify(s)),browserDelta:Object.fromEntries(['LayoutDuration','RecalcStyleDuration','ScriptDuration','TaskDuration','LayoutCount'].map(k=>[k,last[k]-first[k]])),paint:'NOT_MEASURED; CDP Performance metrics do not isolate paint here'}),contentType:'application/json'});
  await cdp.detach();
});
