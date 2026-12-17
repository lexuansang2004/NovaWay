import { expect, test, type Page } from '@playwright/test';
import type { Simulation } from '../src/qa/radarSimulator';
type Logical = Pick<Simulation,'nowMs'|'revision'|'ego'|'entities'|'travelledM'|'radar'|'collision'|'encounter'|'encounterState'|'events'>;
const audit = new WeakMap<Page,{errors:string[];console:string[];requests:string[];blocked:string[];sockets:string[]}>();
test.beforeEach(async({page})=>{
  const log={errors:[] as string[],console:[] as string[],requests:[] as string[],blocked:[] as string[],sockets:[] as string[]};audit.set(page,log);
  page.on('pageerror',e=>log.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')log.console.push(m.text());});
  page.on('request',r=>log.requests.push(r.method()+' '+r.url()));
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='http://127.0.0.1:5197'&&!/^\/(api|here)(\/|$)/.test(u.pathname))return route.continue();log.blocked.push(route.request().url());return route.abort();});
  page.on('websocket',ws=>log.sockets.push(ws.url()));
  await page.addInitScript(()=>{
    const probe={gps:0,speech:0};Object.defineProperty(window,'__radarIsolationProbe',{value:probe});
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){probe.gps++;throw Error('Radar attempted GPS');},watchPosition(){probe.gps++;throw Error('Radar attempted GPS');},clearWatch(){}}});
    if(window.speechSynthesis)window.speechSynthesis.speak=()=>{probe.speech++;throw Error('Radar attempted speech');};
    document.addEventListener('DOMContentLoaded',()=>{const icon=document.createElement('link');icon.rel='icon';icon.href='data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';document.head.append(icon);},{once:true});
  });
});
test.afterEach(async({page},info)=>{
  const log=audit.get(page)!;await info.attach('radar-network-console',{body:JSON.stringify(log,null,2),contentType:'application/json'});
  expect(log.errors).toEqual([]);expect(log.console).toEqual([]);expect(log.blocked).toEqual([]);
  expect(log.requests.every(r=>r.includes('http://127.0.0.1:5197/')&&!/http:\/\/127\.0\.0\.1:5197\/(api|here)\//.test(r))).toBe(true);
  expect(log.sockets.every(u=>u.startsWith('ws://127.0.0.1:5197/'))).toBe(true);
  if(!page.isClosed()&&page.url().includes('road-safety-preview'))expect(await page.evaluate(()=>(window as unknown as {__radarIsolationProbe:{gps:number;speech:number}}).__radarIsolationProbe)).toEqual({gps:0,speech:0});
});
async function open(page:Page){await page.goto('/road-safety-preview.html');await page.getByRole('button',{name:'Radar Simulator',exact:true}).click();await expect(page.getByTestId('radar-simulator')).toBeVisible();}
const snapshot=async(page:Page):Promise<Logical>=>JSON.parse((await page.getByTestId('radar-snapshot').textContent())!);
const step=async(page:Page,seconds=false)=>{await page.getByRole('button',{name:seconds?'Bước 1 giây':'Bước 100 ms',exact:true}).click();};
const scenario=async(page:Page,id:string)=>{await page.getByLabel('Kịch bản Radar',{exact:true}).selectOption(id);};
const firstEncounter=(s:Logical,id=s.entities[0].id)=>s.encounterState.encounters.find(e=>e.entityId===id)!;
test('opens existing QA tab, labelled synthetic, actual synchronized Core output',async({page})=>{
  await open(page);await expect(page.getByTestId('radar-simulator').getByRole('note')).toHaveText('SIMULATION / SYNTHETIC DATA — NOT LIVE SAFETY DETECTION');
  const s=await snapshot(page);expect(s.radar.evaluatedAtMs).toBe(s.collision.evaluatedAtMs);expect(s.nowMs).toBe(s.encounterState.lastNowMs);
  await expect(page.getByTestId('radar-row-hazard')).toContainText('Visual true / Voice false');await expect(page.getByTestId('radar-row-outside')).toContainText('OUTSIDE_FOV');
});
for(const [speed,fov,visual,voice] of [[0,30,100,50],[35,30,100,50],[40,30,150,80],[60,30,250,120],[60.01,20,250,120],[80,20,250,120],[80.01,15,450,200],[100,15,450,200]]){
  test(`speed ${speed} changes actual cone and threshold inputs`,async({page})=>{
    await open(page);await page.getByRole('button',{name:'Đặt tốc độ '+speed,exact:true}).click();const s=await snapshot(page);
    expect(s.radar.configuration).toMatchObject({effectiveSpeedKmh:speed,totalFovDeg:fov,visualThresholdM:visual,voiceThresholdM:voice});
    await expect(page.getByTestId('radar-cone')).toHaveAttribute('data-fov',String(fov));await expect(page.getByTestId('radar-configuration')).toContainText(`${visual} / ${voice} m`);
  });
}
for(const heading of ['0','90','180','270','359','unknown'])test(`heading ${heading} reaches Core and cone quality`,async({page})=>{
  await open(page);await page.getByLabel('Hướng xe (độ)',{exact:true}).selectOption(heading);const s=await snapshot(page);
  expect(s.ego.headingDeg).toBe(heading==='unknown'?null:Number(heading));
  if(heading==='unknown'){await expect(page.getByTestId('radar-cone')).toHaveCount(0);expect(s.radar.inputValidation.issues.some(i=>i.code==='HEADING_UNAVAILABLE')).toBe(true);}
  else if(heading==='270')await expect(page.getByTestId('radar-row-hazard')).toContainText('OUTSIDE_FOV');
});
test('highway visualization and voice eligibility are real, signs never become hazards',async({page})=>{
  await open(page);await scenario(page,'highway');expect((await snapshot(page)).radar.configuration?.totalFovDeg).toBe(15);
  await page.getByLabel('Đông entity (m)',{exact:true}).fill('190');await expect(page.getByTestId('radar-row-hazard')).toContainText('Visual true / Voice true');
  await expect(page.getByRole('list',{name:'Voice candidates Radar'})).toContainText('HAZARD');
  await scenario(page,'urban');await step(page);const s=await snapshot(page);expect(s.encounterState.encounters.some(e=>e.entityId==='sign')).toBe(false);
  await expect(page.getByTestId('radar-row-sign')).toContainText('TRAFFIC_SIGN_GEOMETRY_ONLY');
});
test('static obstacle valid TTC and same-tick Emergency; no episode spam',async({page})=>{
  await open(page);await scenario(page,'static');await expect(page.getByTestId('radar-row-static')).toContainText('TTC VALID');
  const initial=await snapshot(page);await expect(page.getByTestId('radar-row-static')).toContainText('Tâm '+initial.collision.tracks[0].centerDistanceM!.toFixed(2)+' m');
  await page.getByLabel('Đông entity (m)',{exact:true}).fill('20');let s=await snapshot(page);const ep=firstEncounter(s).episode!;
  expect(ep.startedAtMs).toBe(s.nowMs);expect(s.collision.tracks[0].emergencyEligible).toBe(true);await expect(page.getByTestId('radar-active-alerts')).toContainText('EMERGENCY · confirmed');
  for(let i=0;i<5;i++)await step(page);s=await snapshot(page);expect(firstEncounter(s).episode?.id).toBe(ep.id);
  expect(s.events.filter(e=>e.detail.includes('NEW_EMERGENCY'))).toHaveLength(1);
});
test('dynamic same-speed UNKNOWN, moving away clear, slower collision then confirmed resolution',async({page})=>{
  await open(page);await scenario(page,'dynamic');await expect(page.getByTestId('radar-row-dynamic')).toContainText('TTC UNKNOWN · UNKNOWN');
  await page.getByLabel('Tốc độ entity (km/h)',{exact:true}).fill('70');expect((await snapshot(page)).collision.tracks[0].ttc.status).toBe('NO_PREDICTED_COLLISION');
  await page.getByLabel('Tốc độ entity (km/h)',{exact:true}).fill('0');expect((await snapshot(page)).collision.tracks[0].emergencyEligible).toBe(true);
  await page.getByLabel('Tốc độ entity (km/h)',{exact:true}).fill('70');for(let i=0;i<3;i++)await step(page);
  expect(firstEncounter(await snapshot(page)).episode?.reason).toBe('CONFIRMED_CLEAR');
});
test('crossing track, missing velocity and missing radius remain distinct',async({page})=>{
  await open(page);await scenario(page,'crossing');expect((await snapshot(page)).collision.tracks[0].ttc.status).toBe('VALID');
  await page.getByLabel('Thiếu velocity động',{exact:true}).check();let s=await snapshot(page);expect(s.collision.tracks[0].ttc.status).toBe('UNKNOWN');expect(s.encounter.activeAlerts.every(a=>a.confirmation!=='confirmed')).toBe(true);
  await page.getByLabel('Thiếu velocity động',{exact:true}).uncheck();await page.getByLabel('Hướng entity (độ)',{exact:true}).fill('180');expect((await snapshot(page)).collision.tracks[0].ttc.status).toBe('NO_PREDICTED_COLLISION');
  await page.getByLabel('Bán kính entity synthetic (m)',{exact:true}).fill('');s=await snapshot(page);expect(s.collision.tracks[0].combinedRadiusM).toBeNull();await expect(page.getByTestId('radar-row-crossing')).toContainText('TTC UNKNOWN · UNKNOWN');
});
for(const fault of ['heading','stale','jitter','jump'])test(`GPS ${fault} withholds dispatch and recovers identity`,async({page})=>{
  await open(page);await scenario(page,'noise');await step(page);const id=firstEncounter(await snapshot(page)).id;
  await page.getByLabel('Chất lượng GPS tổng hợp',{exact:true}).selectOption(fault);let s=await snapshot(page);expect(s.encounter.alertCandidates).toEqual([]);expect(firstEncounter(s).quality).toBe('UNKNOWN');
  await page.getByLabel('Chất lượng GPS tổng hợp',{exact:true}).selectOption('good');s=await snapshot(page);expect(firstEncounter(s).id).toBe(id);expect(firstEncounter(s).quality).toBe('CONFIRMED');
});
test('multiple hazards, separate identities, ordinary candidate and Emergency coexist',async({page})=>{
  await open(page);await scenario(page,'multiple');await step(page);const s=await snapshot(page);expect(s.encounterState.encounters).toHaveLength(3);expect(firstEncounter(s,'road').normalCandidate).not.toBeNull();
  expect(firstEncounter(s,'static').episode?.phase).toBe('ACTIVE');
});
test('Visual to Voice to Emergency does not wait ordinary cooldown',async({page})=>{
  await open(page);await scenario(page,'escalation');await step(page);expect(firstEncounter(await snapshot(page)).level).toBe('VISUAL');
  await page.getByLabel('Đông entity (m)',{exact:true}).fill('45');let s=await snapshot(page);const normal=firstEncounter(s).normalCandidate!.id;expect(firstEncounter(s).level).toBe('VOICE');
  await page.getByLabel('Đông entity (m)',{exact:true}).fill('20');s=await snapshot(page);expect(firstEncounter(s).episode?.startedAtMs).toBe(s.nowMs);expect(firstEncounter(s).normalCandidate?.id).toBe(normal);
});
test('disappearance retains identity then actually expires and cleans up',async({page})=>{
  await open(page);await scenario(page,'disappearance');await step(page);const id=firstEncounter(await snapshot(page)).id;
  await page.getByLabel('Hiện entity',{exact:true}).uncheck();await page.getByLabel('Hiện entity',{exact:true}).check();expect(firstEncounter(await snapshot(page)).id).toBe(id);
  await page.getByLabel('Hiện entity',{exact:true}).uncheck();for(let i=0;i<8;i++)await step(page,true);const s=await snapshot(page);
  expect(s.encounterState.encounters).toHaveLength(0);expect(s.events.some(e=>e.kind==='CLEANUP')).toBe(true);
});
test('simulated ACK status transitions and dedupe remain Core driven',async({page})=>{
  await open(page);await scenario(page,'disappearance');await step(page);const s=await snapshot(page),id=firstEncounter(s).normalCandidate!.id;
  await page.getByRole('button',{name:/^SIMULATED ACK accepted HAZARD/}).click();await expect(page.getByRole('list',{name:'Voice candidates Radar'})).toContainText('PENDING');
  await page.getByRole('button',{name:/^SIMULATED ACK delivered HAZARD/}).click();for(let i=0;i<5;i++)await step(page);
  const after=await snapshot(page);expect(firstEncounter(after).normalCandidate).toMatchObject({id,status:'DELIVERED',deliveryEvidence:'consumer-ack'});
});
test('Start Pause Resume Step Replay Reset and timer cleanup use deterministic clock',async({page})=>{
  await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);await scenario(page,'dynamic');
  await page.getByRole('button',{name:'Start',exact:true}).click();await page.clock.runFor(500);await page.getByRole('button',{name:'Pause',exact:true}).click();
  const paused=await snapshot(page);await page.clock.runFor(2000);expect(await snapshot(page)).toEqual(paused);
  await page.getByRole('button',{name:'Resume',exact:true}).click();await page.clock.runFor(200);await page.getByRole('button',{name:'Pause',exact:true}).click();
  expect((await snapshot(page)).nowMs).toBe(paused.nowMs+200);await step(page);const before=await snapshot(page);
  await page.getByRole('button',{name:'Replay actions',exact:true}).click();expect(await snapshot(page)).toEqual(before);
  await page.getByRole('button',{name:'Reset Radar',exact:true}).click();expect((await snapshot(page)).nowMs).toBe(100000);expect(JSON.parse((await page.getByTestId('radar-actions').textContent())!)).toEqual([]);
});
test('fixture add, selection, position/heading/speed/quality edits and remove all feed Core',async({page})=>{
  await open(page);await page.getByLabel('Loại fixture thêm',{exact:true}).selectOption('DYNAMIC_OBJECT');await page.getByRole('button',{name:'Thêm entity fixture',exact:true}).click();
  await page.getByLabel('Entity đang sửa',{exact:true}).selectOption('added-1');await page.getByLabel('Đông entity (m)',{exact:true}).fill('40');await page.getByLabel('Bắc entity (m)',{exact:true}).fill('80');
  await page.getByLabel('Hướng entity (độ)',{exact:true}).fill('270');await page.getByLabel('Tốc độ entity (km/h)',{exact:true}).fill('20');await expect(page.getByTestId('radar-row-added-1')).toContainText('OUTSIDE_FOV');
  await page.getByLabel('Chất lượng entity',{exact:true}).selectOption('unknown');expect((await snapshot(page)).radar.entities.find(e=>e.entityId==='added-1')?.reason).toBe('ENTITY_QUALITY_INSUFFICIENT');
  await page.getByRole('button',{name:'Xóa entity mẫu',exact:true}).click();await expect(page.getByTestId('radar-row-added-1')).toHaveCount(0);
});
for(const width of [320,390,1280])test(`keyboard and responsive Radar controls at${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:800});await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);
  const select=page.getByLabel('Kịch bản Radar',{exact:true});await select.focus();await select.press('Tab');const start=page.getByRole('button',{name:'Start',exact:true});await expect(start).toBeFocused();
  await start.press('Space');const pause=page.getByRole('button',{name:'Pause',exact:true});await expect(pause).toBeFocused();await pause.press('Space');
  const resume=page.getByRole('button',{name:'Resume',exact:true});await resume.press('Tab');await expect(page.getByRole('button',{name:'Bước 100 ms',exact:true})).toBeFocused();
  await page.keyboard.press('Shift+Tab');await expect(resume).toBeFocused();await page.keyboard.press('Tab');await page.keyboard.press('Enter');expect((await snapshot(page)).nowMs).toBe(100100);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(await page.getByRole('button',{name:'Bước 100 ms',exact:true}).evaluate(el=>getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.screenshot({path:info.outputPath('radar-responsive.png'),fullPage:true});
});
test('old sign/source tabs work and unmount stops Radar timer; reopening is isolated',async({page})=>{
  await page.clock.install({time:0});await page.clock.pauseAt(0);await open(page);await page.getByRole('button',{name:'Start',exact:true}).click();await page.clock.runFor(200);
  await page.getByRole('button',{name:'Tiếp cận biển mẫu',exact:true}).click();await expect(page.getByTestId('radar-simulator')).toHaveCount(0);await page.clock.runFor(3000);
  await page.getByRole('button',{name:'1.000 m',exact:true}).click();await expect(page.getByRole('status',{name:'Cảnh báo sắp tới',exact:true})).toContainText('1.000 m');
  await page.getByRole('button',{name:'Kiểm nguồn dữ liệu',exact:true}).click();await expect(page.getByRole('button',{name:'Tiếp cận biển mẫu',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Radar Simulator',exact:true}).click();expect((await snapshot(page)).nowMs).toBe(100000);await expect(page.getByTestId('simulation-clock')).toContainText('PAUSED');
});
for(const count of [10,100,500,1000])test(`synthetic load ${count} has actual Core counts and bounded table rendering`,async({page},info)=>{
  await open(page);const start=performance.now();await page.getByRole('button',{name:`Tải ${count} entity`,exact:true}).click();const s=await snapshot(page);
  expect(s.radar.entities).toHaveLength(count);expect(s.collision.tracks).toHaveLength(count);expect(s.events.length).toBeLessThanOrEqual(200);
  expect(await page.locator('[data-testid^="radar-row-"]').count()).toBe(Math.min(25,count));
  const metric={entities:count,automationClickAndSnapshotMs:performance.now()-start,renderMetric:await page.getByTestId('radar-render-metric').textContent(),stateBytes:Buffer.byteLength(JSON.stringify(s))};
  await info.attach('radar-ui-load-metric',{body:JSON.stringify(metric,null,2),contentType:'application/json'});
  await page.getByRole('button',{name:'Replay actions',exact:true}).click();expect(await snapshot(page)).toEqual(s);
  if(count>25){await page.getByRole('button',{name:'Trang sau',exact:true}).click();await expect(page.getByTestId('radar-row-load-0025')).toBeVisible();}
});
