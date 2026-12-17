import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const raw = JSON.stringify({ elements: [{type:'node',id:7,lat:10.83,lon:106.67,tags:{traffic_sign:'Biển ứng viên',direction:'180',maxspeed:'40'}},{type:'way',id:8,geometry:[{lat:10.83,lon:106.67},{lat:10.831,lon:106.67}],tags:{maxspeed:'60','maxspeed:conditional':'40 @ (wet)'}}] });
const manifest = { source:'osm',fetchedAt:Date.parse('2026-11-17T00:00:00Z'),sha256:createHash('sha256').update(raw).digest('hex') };
async function open(page: Page) {
  await page.route('**/*',route=>['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname)?route.fallback():route.abort());
  await page.goto('/road-safety-preview.html'); await expect(page.getByRole('status',{name:'Cảnh báo sắp tới'})).toContainText('Chưa có biển cần cảnh báo');
}
test('replays at 50km/h through the 1km boundary, pauses and resets',async({page})=>{
  await open(page); await page.clock.install();
  await page.getByRole('button',{name:'1.001 m',exact:true}).click();
  await page.getByRole('button',{name:'Chạy mô phỏng 50 km/h'}).click(); await page.clock.runFor(2000);
  const position=Number(await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).inputValue()); expect(position).toBeGreaterThan(970); expect(position).toBeLessThan(976);
  await expect(page.getByTestId('sign-ahead-40')).toBeVisible(); await expect(page.getByRole('img',{name:'Giới hạn hiện tại: 60',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Tạm dừng mô phỏng'}).click(); const paused=await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).inputValue(); await page.clock.runFor(3000); expect(await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).inputValue()).toBe(paused);
  await page.getByRole('button',{name:'Đặt lại mô phỏng'}).click(); await expect(page.getByLabel('Khoảng cách tới biển 40',{exact:true})).toHaveValue('1200');
});
test('changes the active limit only after crossing and stops when hidden',async({page})=>{
  await open(page); await page.clock.install();
  await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).fill('1');
  await page.getByRole('button',{name:'Chạy mô phỏng 50 km/h'}).click(); await page.clock.runFor(200);
  await expect(page.getByRole('img',{name:'Giới hạn hiện tại: 40',exact:true})).toBeVisible();
  await page.evaluate(()=>{ Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByRole('button',{name:'Chạy mô phỏng 50 km/h'})).toBeVisible(); const at=await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).inputValue(); await page.clock.runFor(5000); expect(await page.getByLabel('Khoảng cách tới biển 40',{exact:true}).inputValue()).toBe(at);
});
test('shows the imported source, attribution and every outstanding gate without live approval',async({page})=>{
  await page.route('**/qa-data/source-manifest.json',r=>r.fulfill({json:manifest})); await page.route('**/qa-data/osm-pilot.json',r=>r.fulfill({body:raw,contentType:'application/json'}));
  await open(page); await page.getByRole('button',{name:'Kiểm nguồn dữ liệu',exact:true}).click();
  await expect(page.getByLabel('Thống kê nguồn')).toContainText('2'); await expect(page.getByLabel('Thống kê nguồn')).toContainText(/0\s*được phép cảnh báo live/);
  await expect(page.getByLabel('Ứng viên đang xem')).toContainText('40 km/h'); await expect(page.getByLabel('Ứng viên đang xem')).toContainText('Chưa đối chứng');
  await page.getByRole('button',{name:'Ứng viên tiếp',exact:true}).click(); await expect(page.getByLabel('Ứng viên đang xem')).toContainText('Chưa giải nghĩa được');
  await expect(page.getByRole('link',{name:'Nguồn và giấy phép ODbL'})).toHaveAttribute('href','https://www.openstreetmap.org/copyright');
  await page.getByRole('button',{name:'Tiếp cận biển mẫu',exact:true}).click(); await expect(page.getByRole('note')).toContainText('MÔ PHỎNG');
});
test('handles unavailable snapshots and deliberate retry without inventing zero coverage',async({page})=>{
  let attempts=0;
  await page.route('**/qa-data/source-manifest.json',r=>{attempts++;return r.fulfill({status:503,body:'unavailable'});}); await page.route('**/qa-data/osm-pilot.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await open(page); await page.getByRole('button',{name:'Kiểm nguồn dữ liệu',exact:true}).click(); await expect(page.getByRole('alert')).toContainText('Chưa đọc được snapshot');
  expect(attempts).toBe(1); await expect(page.getByLabel('Thống kê nguồn')).toHaveCount(0); await page.getByRole('button',{name:'Thử đọc snapshot lại'}).click(); await expect.poll(()=>attempts).toBe(2);
});
test('rejects a mismatched snapshot digest rather than importing a different file',async({page})=>{
  await page.route('**/qa-data/source-manifest.json',r=>r.fulfill({json:{...manifest,sha256:'0'.repeat(64)}})); await page.route('**/qa-data/osm-pilot.json',r=>r.fulfill({body:raw,contentType:'application/json'}));
  await open(page); await page.getByRole('button',{name:'Kiểm nguồn dữ liệu',exact:true}).click(); await expect(page.getByRole('alert')).toContainText('Chưa đọc được snapshot');
});
test('shows loading and a bounded timeout when the local snapshot never responds',async({page})=>{
  await open(page); await page.clock.install();
  await page.route('**/qa-data/**',()=>{});
  await page.getByRole('button',{name:'Kiểm nguồn dữ liệu',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Đang kiểm snapshot');
  await page.clock.runFor(10100);
  await expect(page.getByRole('alert')).toContainText('quá 10 giây');
  await expect(page.getByRole('button',{name:'Thử đọc snapshot lại'})).toBeVisible();
});
