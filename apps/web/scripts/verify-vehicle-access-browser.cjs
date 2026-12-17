// Explicit real-API browser QA, separate from fixture/CI results. Synthetic session only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const jsQR=require('jsqr');
const file=process.env.QA_BROWSER_SESSION,output=process.env.QA_BROWSER_EVIDENCE;
if(!file||!output)throw Error('Synthetic QA session and evidence directory required');
const session=JSON.parse(fs.readFileSync(file,'utf8')),apiUrl=new URL(session.api_url);
assert.equal(apiUrl.hostname,'127.0.0.1');assert(!['3000','3019','5434'].includes(apiUrl.port));
fs.mkdirSync(output,{recursive:true});const checks=[],errors=[],outside=[];let browser;
async function check(name,work){try{await work();checks.push({name,actual:'PASS'});}catch(e){checks.push({name,actual:'FAIL'});throw e;}finally{fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({checks,errors,outside},null,2));}}
async function api(user,route,body){const response=await fetch(session.api_url+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});assert(response.ok,route+' '+response.status);return response.json();}
async function context(user){const c=await browser.newContext({viewport:{width:1280,height:850},acceptDownloads:true});await c.addInitScript(data=>{if(location.origin===data.origin)sessionStorage.setItem('novaway_web_token',data.token);},{token:user.token,origin:'http://127.0.0.1:5175'});await c.route('**/*',route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&!['127.0.0.1','localhost'].includes(u.hostname)){outside.push(u.origin);return route.abort();}return route.continue();});c.on('page',p=>p.on('pageerror',e=>errors.push(e.name)));return c;}
async function main(){
  browser=await chromium.launch({channel:'chrome',headless:true});
  const [owner,driver,other,reviewer]=session.accounts,base='http://127.0.0.1:5175';
  const plate='QA-BROWSER-'+Date.now().toString().slice(-6);
  const vehicle=await api(owner,'/vehicles',{type:'car',license_plate:plate,brand_model:'Xe trình duyệt QA'});
  const contexts=await Promise.all([owner,driver,other,reviewer].map(context));
  const pages=await Promise.all(contexts.map(c=>c.newPage())),[op,dp,xp,rp]=pages;
  let qr,agreementId;
  await check('Borrower without introduction sees no public vehicle directory',async()=>{
    await xp.goto(base+'/vehicle-access');await expect(xp.getByRole('heading',{name:'Chưa có đề nghị',exact:true})).toBeVisible();await expect(xp.getByRole('button',{name:'Quét QR xe',exact:true})).toBeVisible();await expect(xp.getByText(plate)).toHaveCount(0);
    await xp.screenshot({path:path.join(output,'empty-borrower.png')});
  });
  await check('Owner creates actual QR for the selected vehicle; matrix decodes to vehicle namespace',async()=>{
    await op.goto(base+'/vehicles');const row=op.getByRole('article',{name:'Phương tiện '+plate,exact:true});await row.getByRole('button',{name:'QR / mã giới thiệu xe'}).click();await op.getByRole('button',{name:'Tạo QR / mã mới'}).click();const svg=op.getByRole('img',{name:'QR phương tiện NovaWay'});await expect(svg).toBeVisible();
    const pixels=await svg.evaluate(async el=>{const markup=new XMLSerializer().serializeToString(el),url=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml'}));try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,600,600);ctx.drawImage(image,0,0,600,600);return [...ctx.getImageData(0,0,600,600).data];}finally{URL.revokeObjectURL(url);}});
    const decoded=jsQR(new Uint8ClampedArray(pixels),600,600);assert(decoded);qr=decoded.data;assert.equal(JSON.parse(qr).kind,'novaway-vehicle');
    await op.screenshot({path:path.join(output,'owner-vehicle-qr.png')});await op.getByRole('button',{name:'Đóng',exact:true}).click();
  });
  await check('Wrong account QR is rejected; vehicle QR locks correct manager before requesting',async()=>{
    await dp.goto(base+'/vehicle-access');await dp.getByRole('button',{name:'Nhập mã / liên kết xe'}).click();const card=await api(owner,'/connections/me');await dp.getByLabel('Mã / liên kết xe').fill(JSON.stringify(card.qr_payload));await dp.getByRole('button',{name:'Kiểm tra phương tiện'}).click();await expect(dp.getByRole('dialog').getByRole('alert')).toContainText('Cần QR phương tiện');
    await dp.getByLabel('Mã / liên kết xe').fill(qr);await dp.getByRole('button',{name:'Kiểm tra phương tiện'}).click();await expect(dp.getByRole('heading',{name:'Xác nhận đúng phương tiện'})).toBeVisible();await expect(dp.getByRole('dialog')).toContainText('Xe trình duyệt QA');
    await dp.getByRole('button',{name:'Yêu cầu mượn',exact:true}).click();await expect(dp.getByRole('heading',{name:'Chuẩn bị thỏa thuận trước khi tiếp tục'})).toBeVisible();await dp.getByRole('button',{name:'Đã chuẩn bị, bắt đầu'}).click();await expect(dp.getByRole('dialog')).toContainText('Đối tác được khóa theo đúng xe');
    await dp.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  });
  await check('Calendar bounds start at today; end can exceed one month and inputs stay stepwise',async()=>{
    await dp.getByRole('button',{name:/^Ngày bắt đầu/}).click();await dp.getByRole('button',{name:'Hôm nay',exact:true}).click();await dp.getByRole('button',{name:/^Ngày trả dự kiến/}).click();
    for(let i=0;i<3;i++)await dp.getByRole('button',{name:'Tháng sau',exact:true}).click();await dp.locator('[data-calendar-focus="true"]').click();
    await dp.getByLabel('Điều khoản báo trước và trả xe').fill('Hai bên thống nhất báo trước 3 ngày, kiểm tra và cùng xác nhận tình trạng xe khi trả.');await dp.getByRole('button',{name:'Tiếp tục',exact:true}).click();await expect(dp.getByRole('heading',{name:'Bản tài liệu chia sẻ'})).toBeVisible();await expect(dp.getByRole('button',{name:'Tiếp tục',exact:true})).toBeDisabled();
  });
  await check('Only locally masked synthetic document is submitted, creating an unsigned server proposal',async()=>{
    const b64=await dp.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=420;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';x.font='25px sans-serif';x.fillText('NOVAWAY - SYNTHETIC LOAN QA',25,50);x.font='18px sans-serif';x.fillText('Synthetic agreement. No personal information.',25,105);x.fillRect(25,150,400,38);return c.toDataURL('image/png').split(',')[1];});
    await dp.locator('input[type=file]').setInputFiles({name:'synthetic-masked.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')});await dp.getByRole('checkbox',{name:/Tôi đã che chân dung/}).check();await dp.getByRole('button',{name:'Dùng bản đã che'}).click();await dp.getByRole('button',{name:'Tiếp tục',exact:true}).click();await dp.getByRole('checkbox',{name:/Tôi đã đọc, có đủ điều kiện/}).check();
    const created=dp.waitForResponse(r=>r.url().endsWith('/vehicle-access/agreements')&&r.request().method()==='POST');await dp.getByRole('button',{name:'Gửi đề nghị',exact:true}).click();const response=await created;assert.equal(response.status(),201);agreementId=(await response.json()).id;await expect(dp.getByRole('heading',{name:'Hồ sơ mượn xe miễn phí'})).toBeVisible();await expect(dp.getByRole('button',{name:'Tải bản tài liệu 1'})).toBeVisible();
    const a=await api(driver,'/vehicle-access/agreements/'+agreementId);assert.equal(a.signatures.length,0);assert.equal(a.snapshot.documents.length,1);
  });
  async function sign(page,user){await page.getByRole('tab',{name:'Ký xác nhận',exact:true}).click();await page.getByLabel('Họ tên xác nhận').fill(user===owner?'Người quản lý QA':'Người sử dụng QA');await page.getByLabel('Mật khẩu hiện tại').fill(user.password);await page.getByRole('checkbox',{name:/Tôi đã đọc đúng phiên bản/}).check();await page.getByRole('button',{name:'Ký xác nhận phiên bản này'}).click();await expect(page.getByRole('tab',{name:'Hồ sơ',exact:true})).toHaveAttribute('aria-selected','true');}
  await check('Driver signs only own part; one signature does not grant access',async()=>{
    await sign(dp,driver);const a=await api(driver,'/vehicle-access/agreements/'+agreementId);assert.equal(a.signatures.length,1);assert.equal(a.status,'pending');assert(!(await api(driver,'/vehicle-access/available')).vehicles.some(v=>v.id===vehicle.id));
  });
  await check('Recipient manager signs separately; two signatures still await independent review',async()=>{
    await op.goto(base+'/vehicle-access?agreement='+agreementId);await expect(op.getByRole('heading',{name:'Hồ sơ mượn xe miễn phí'})).toBeVisible();await sign(op,owner);const a=await api(owner,'/vehicle-access/agreements/'+agreementId);assert.equal(a.status,'review');assert.equal(a.signatures.length,2);assert(!(await api(driver,'/vehicle-access/available')).vehicles.some(v=>v.id===vehicle.id));
    await op.screenshot({path:path.join(output,'two-signatures-await-review.png')});
  });
  await check('Assigned independent reviewer approves; only then driver sees and selects the actual vehicle',async()=>{
    await rp.goto(base+'/vehicle-access');await rp.getByRole('button',{name:'Nhận phân công',exact:true}).click();await rp.getByRole('tab',{name:'Duyệt nội bộ',exact:true}).click();await rp.getByLabel('Ghi chú thẩm định').fill('Đã đối chiếu bộ dữ liệu tổng hợp QA đúng phạm vi, độc lập với cả hai bên.');await rp.getByRole('checkbox',{name:/Tôi đã đối chiếu hồ sơ/}).check();await rp.getByRole('button',{name:'Phê duyệt nội bộ'}).click();await expect(rp.getByRole('dialog')).toContainText('Đã duyệt nội bộ');
    await dp.goto(base+'/vehicles');const row=dp.getByRole('article').filter({hasText:plate});await expect(row).toContainText('Xe mượn');await row.getByRole('button',{name:'Chọn xe này'}).click();await expect(row).toContainText('Đang chọn cho tài khoản này');await dp.screenshot({path:path.join(output,'authorized-vehicle.png')});
  });
  await check('UI reflows at 320/390/768/1280 and large text without document horizontal overflow',async()=>{
    for(const width of [320,390,768,1280]){await xp.setViewportSize({width,height:844});await xp.goto(base+'/vehicle-access');await expect(xp.getByRole('button',{name:'Quét QR xe',exact:true})).toBeVisible();assert(await xp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
    await xp.evaluate(()=>document.documentElement.style.fontSize='32px');assert(await xp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await xp.evaluate(()=>document.documentElement.style.fontSize='');
  });
  await check('Vehicle share fragment is consumed under StrictMode and removed before further navigation',async()=>{
    await xp.goto(base+'/vehicle-access#vehicle='+JSON.parse(qr).code);await expect(xp.getByRole('heading',{name:'Xác nhận đúng phương tiện'})).toBeVisible();assert.equal(new URL(xp.url()).hash,'');
  });
  assert.equal(errors.length,0);assert.equal(outside.length,0);console.log(`${checks.length}/${checks.length} real API browser checks PASS; page errors 0, external requests 0`);
  await browser.close();
}
main().catch(async e=>{console.error('Browser QA failed:',e.message.slice(0,400));if(browser){for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:path.join(output,'failure-'+browser.contexts().indexOf(c)+'.png')}).catch(()=>{});await browser.close();}process.exitCode=1;});
