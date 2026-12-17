import { expect,test,type Page } from '@playwright/test';
import {fixture,search} from './navigation-fixture';
async function setup(page:Page){
  const external:string[]=[];await page.route('**/*',r=>{const u=new URL(r.request().url());if(['127.0.0.1','localhost'].includes(u.hostname)||u.hostname==='maps.hereapi.com')return r.fallback();external.push(u.origin);return r.abort();});
  const f=await fixture(page,{safetyPreview:true,voice:'local',share:false});
  await page.getByTestId('journey-safety-qa').locator('summary').click();await search(page);await page.getByRole('button',{name:'Bắt đầu chỉ dẫn',exact:true}).click();
  await expect(page.getByTestId('journey-current-limit')).toHaveText('60');return{...f,external};
}
async function controls(page:Page,work:()=>Promise<void>){const qa=page.getByTestId('journey-safety-qa');await qa.locator('summary').click();await work();await qa.locator('summary').click();}
async function info(page:Page){await page.getByLabel('Thông tin chuyến đi',{exact:true}).click();return page.getByTestId('journey-information');}
const spoken=(page:Page)=>page.evaluate(()=>(window as unknown as {__voiceProbe:{spoken:string[]}}).__voiceProbe.spoken);
test('integrated trip warns at1km with current/upcoming limits and45s cooldown',async({page})=>{
  await page.clock.install();const f=await setup(page);await expect(page.getByTestId('journey-sign-alert')).toHaveCount(0);expect(await spoken(page)).toEqual([]);
  await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill('1000'));await expect(page.getByTestId('journey-sign-alert')).toContainText('1.0 km');await expect.poll(()=>spoken(page)).toHaveLength(1);
  expect((await spoken(page))[0]).toBe('Phía trước có biển báo, hãy chú ý quan sát. Chú ý, tốc độ tối đa năm mươi ki-lô-mét trên giờ.');
  await expect(page.getByTestId('journey-current-limit')).toHaveText('60');await page.getByRole('button',{name:'Xem biển báo phía trước'}).click();await expect(page.getByLabel('Biển báo trên tuyến',{exact:true})).toContainText('Sắp tới 50 km/h');
  await page.getByLabel('Thông tin chuyến đi',{exact:true}).click();await controls(page,()=>page.getByRole('button',{name:'Phát lại mẫu hiện tại'}).click());expect(await spoken(page)).toHaveLength(1);
  await page.clock.fastForward(46000);await controls(page,()=>page.getByRole('button',{name:'Phát lại mẫu hiện tại'}).click());await expect.poll(()=>spoken(page)).toHaveLength(2);expect(f.requests).toHaveLength(2);expect(f.errors).toEqual([]);expect(f.external).toEqual([]);
});
test('independent safety/nav switches and beginner preference persist without storing observations',async({page})=>{
  await setup(page);const panel=await info(page);await panel.getByRole('button',{name:'Giọng cảnh báo an toàn',exact:true}).click();await expect(panel.getByRole('button',{name:'Giọng chỉ đường',exact:true})).toHaveAttribute('aria-pressed','false');
  await panel.getByLabel('Chế độ cảnh báo biển báo').selectOption('beginner');await page.getByLabel('Thông tin chuyến đi',{exact:true}).click();
  await controls(page,async()=>{await page.getByLabel('Biển mẫu',{exact:true}).selectOption('R.301b');await page.getByLabel('Khoảng cách mẫu tới biển').fill('1000');});expect(await spoken(page)).toEqual([]);
  await info(page);await panel.getByRole('button',{name:'Giọng cảnh báo an toàn',exact:true}).click();await expect.poll(()=>spoken(page)).toHaveLength(1);expect((await spoken(page))[0]).toContain('Bắt buộc rẽ phải phía trước.');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('novaway.safety-voice.v1:nav-user')!))).toEqual({version:1,enabled:true,mode:'beginner'});
  await page.reload();await page.getByTestId('journey-safety-qa').locator('summary').click();const p=await info(page);await expect(p.getByLabel('Chế độ cảnh báo biển báo')).toHaveValue('beginner');
});
for(const scenario of ['missing','gps','stale','layer'])test(`integration suppresses invalid ${scenario} data`,async({page})=>{
  await setup(page);await controls(page,async()=>{await page.getByLabel('Tình huống mẫu').selectOption(scenario);await page.getByLabel('Khoảng cách mẫu tới biển').fill('1000');});await expect(page.getByTestId('journey-sign-alert')).toHaveCount(0);await expect(page.getByTestId('journey-current-limit')).toHaveCount(0);expect(await spoken(page)).toEqual([]);
});
test('missing speed keeps visual warning but never assumes zero for TTS',async({page})=>{
  await setup(page);await controls(page,async()=>{await page.getByLabel('Tình huống mẫu').selectOption('speed');await page.getByLabel('Khoảng cách mẫu tới biển').fill('1000');});await expect(page.getByTestId('journey-sign-alert')).toBeVisible();expect(await spoken(page)).toEqual([]);
});
test('a matching signal promotes the prohibited turn while standard mandatory signs stay silent',async({page})=>{
  await setup(page);await controls(page,async()=>{await page.getByLabel('Biển mẫu',{exact:true}).selectOption('R.301b');await page.getByLabel('Khoảng cách mẫu tới biển').fill('1000');});expect(await spoken(page)).toEqual([]);
  await controls(page,async()=>{await page.getByLabel('Biển mẫu',{exact:true}).selectOption('P.123a');await page.getByLabel('Xi-nhan mẫu').selectOption('left');});await expect.poll(()=>spoken(page)).toHaveLength(1);expect((await spoken(page))[0]).toContain('Cảnh báo! Phía trước cấm rẽ trái, tắt xi-nhan.');
});
test('stopping guidance clears signs and limits without ending the active trip',async({page})=>{
  await setup(page);await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill('1000'));await expect(page.getByTestId('journey-sign-alert')).toBeVisible();await page.getByTestId('journey-guidance-hud').getByRole('button',{name:/Rẽ phải/}).click();await page.getByRole('button',{name:'Dừng chỉ dẫn',exact:true}).click();await expect(page.getByTestId('journey-sign-alert')).toHaveCount(0);await expect(page.getByTestId('journey-current-limit')).toHaveCount(0);await expect(page.getByRole('button',{name:'Kết thúc chuyến đi',exact:true})).toBeVisible();
});
test('limits change only after crossing the two actual effect points; nearby signs keep their own meters',async({page})=>{
  await page.clock.install();await setup(page);
  await controls(page,async()=>{for(let m=950;m>=50;m-=50){await page.clock.fastForward(2000);await page.getByLabel('Khoảng cách mẫu tới biển').fill(String(m));}await page.clock.fastForward(2000);await page.getByLabel('Khoảng cách mẫu tới biển').fill('1');});
  await expect(page.getByTestId('journey-current-limit')).toHaveText('60');const cards=page.getByTestId('journey-upcoming-sign');await expect(cards).toHaveCount(3);await expect(cards.nth(0)).toContainText('1 m');await expect(cards.nth(1)).toContainText('61 m');await expect(cards.nth(2)).toContainText('121 m');await page.getByRole('button',{name:'Xem biển báo phía trước',exact:true}).click();const list=page.getByRole('list',{name:'Các biển sắp tới',exact:true});await expect(list).toContainText('1 m');await expect(list).toContainText('61 m');await expect(list).toContainText('121 m');await page.getByLabel('Thông tin chuyến đi',{exact:true}).click();
  await page.clock.fastForward(2000);await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill('0'));await expect(page.getByTestId('journey-current-limit')).toHaveText('50');
  for(const m of [-50,-100,-120]){await page.clock.fastForward(2000);await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill(String(m)));}await expect(page.getByTestId('journey-current-limit')).toHaveText('30');
});
test('mini map hides the full warning card and reopening preserves one route and cooldown',async({page})=>{
  const f=await setup(page);await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill('1000'));await expect.poll(()=>spoken(page)).toHaveLength(1);await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();await page.getByRole('link',{name:'Dashboard',exact:true}).click();await expect(page.getByTestId('journey-sign-alert')).toBeHidden();await page.getByRole('button',{name:'Mở bản đồ chuyến đi',exact:true}).click();await expect(page.getByTestId('journey-sign-alert')).toBeVisible();await controls(page,()=>page.getByRole('button',{name:'Phát lại mẫu hiện tại'}).click());expect(await spoken(page)).toHaveLength(1);expect(f.requests).toHaveLength(2);
});
test('real entry without a verified source clearly shows unknown and never imports QA data',async({page})=>{
  await fixture(page,{voice:'local',share:false});await search(page);await page.getByRole('button',{name:'Bắt đầu chỉ dẫn',exact:true}).click();await info(page);await expect(page.getByRole('status',{name:'Trạng thái dữ liệu biển báo',exact:true})).toHaveText('Chưa có dữ liệu biển báo đã kiểm chứng cho tuyến này.');await expect(page.getByTestId('journey-current-limit')).toHaveCount(0);await expect(page.getByTestId('journey-safety-qa')).toHaveCount(0);expect(await spoken(page)).toEqual([]);
});
for(const viewport of [{width:320,height:640},{width:740,height:360},{width:1280,height:800}])test(`integrated safety reflow ${viewport.width}x${viewport.height}`,async({page},info)=>{
  await page.setViewportSize(viewport);await setup(page);await controls(page,()=>page.getByLabel('Khoảng cách mẫu tới biển').fill('1000'));await expect(page.getByTestId('journey-current-limit')).toBeVisible();
  const end=await page.getByRole('button',{name:'Kết thúc chuyến đi',exact:true}).boundingBox(),alert=await page.getByTestId('journey-sign-alert').boundingBox();expect(end).not.toBeNull();if(alert&&end)expect(alert.y+alert.height<=end.y||alert.x+alert.width<=end.x||alert.x>=end.x+end.width).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const hud=await page.getByTestId('journey-guidance-hud').boundingBox();if(alert&&hud)expect(alert.y>=hud.y+hud.height||alert.x>=hud.x+hud.width||alert.y+alert.height<=hud.y).toBe(true);
  await page.screenshot({path:info.outputPath('integrated-safety.png'),fullPage:true});
});
