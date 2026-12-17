import { expect, test, type Page } from '@playwright/test';
async function setup(page:Page,available=true,error=false){
  await page.addInitScript(({available,error})=>{
    let timers:number[]=[];
    class FixtureUtterance {text:string;constructor(text:string){this.text=text;}}
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:FixtureUtterance});
    const mock={getVoices:()=>available?[{name:'QA fixture · Vietnamese',lang:'vi-VN',localService:true}]:[],addEventListener:()=>{},removeEventListener:()=>{},resume:()=>{},cancel:()=>{timers.forEach(clearTimeout);timers=[];},speak:(u:SpeechSynthesisUtterance)=>{
      timers.push(window.setTimeout(()=>u.onstart?.(new Event('start') as SpeechSynthesisEvent),5));
      timers.push(window.setTimeout(()=>error?u.onerror?.(new Event('error') as SpeechSynthesisErrorEvent):u.onend?.(new Event('end') as SpeechSynthesisEvent),20));
    }};Object.defineProperty(window,'speechSynthesis',{configurable:true,value:mock});
  },{available,error});
  const external:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(!['localhost','127.0.0.1'].includes(u.hostname))external.push(u.hostname);});
  await page.goto('/traffic-sign-voice.html');await expect(page.getByLabel('Giọng nói cục bộ')).toContainText(available?'QA fixture':'Không có giọng');return external;
}
const fire=(p:Page)=>p.getByRole('button',{name:'Kích hoạt biển báo',exact:true}).click();
test('five exact cases pass consecutively with independent expected text and no reset',async({page},info)=>{
  const external=await setup(page);
  await fire(page);await expect(page.getByTestId('case-result-1')).toContainText('PASS');await expect(page.getByLabel('Bộ đếm âm thanh')).toContainText('TTS calls: 0');await page.screenshot({path:info.outputPath('TC1-silent.png'),fullPage:true});
  await page.getByRole('button',{name:'Beginner',exact:true}).click();await fire(page);await expect(page.getByTestId('spoken-text')).toHaveText('Bắt buộc rẽ phải phía trước.');await expect(page.getByTestId('case-result-2')).toContainText('PASS');await page.screenshot({path:info.outputPath('TC2-beginner.png'),fullPage:true});
  await page.getByRole('button',{name:'Standard',exact:true}).click();await page.getByLabel('Tốc độ xe',{exact:true}).fill('25');await page.getByRole('button',{name:'Xi-nhan trái',exact:true}).click();await page.getByRole('button',{name:'P.123a',exact:true}).click();await fire(page);
  await expect(page.getByTestId('spoken-text')).toHaveText('Cảnh báo! Phía trước cấm rẽ trái, tắt xi-nhan.');await expect(page.getByTestId('case-result-3')).toContainText('PASS');await page.screenshot({path:info.outputPath('TC3-turn.png'),fullPage:true});
  await page.getByLabel('Tốc độ xe',{exact:true}).fill('70');await page.getByRole('button',{name:'Tắt xi-nhan',exact:true}).click();await page.getByRole('button',{name:'Ba biển tốc độ/cua',exact:true}).click();await fire(page);
  await expect(page.getByTestId('spoken-text')).toHaveText('Chú ý, tốc độ tối đa năm mươi ki-lô-mét trên giờ. Cảnh báo, khúc cua nguy hiểm sang trái, giảm tốc độ.');await expect(page.getByTestId('case-result-4')).toContainText('PASS');await page.screenshot({path:info.outputPath('TC4-two-signs.png'),fullPage:true});
  await page.getByRole('button',{name:'Chỉ P.127(50)',exact:true}).click();await fire(page);await expect(page.getByRole('status',{name:'Kết quả kích hoạt',exact:true})).toContainText('COOLDOWN_SKIPPED');await expect(page.getByTestId('campaign-result')).toHaveText('5/5 PASS — cùng một lượt liên tục');await expect(page.getByLabel('Bộ đếm âm thanh')).toHaveText('TTS calls: 3 · starts: 3 · ends: 3 · errors: 0');await page.screenshot({path:info.outputPath('TC5-cooldown.png'),fullPage:true});expect(external).toEqual([]);
});
test('mute and unknown codes do not call speech',async({page})=>{
  await setup(page);await page.getByLabel('Bật giọng cảnh báo').uncheck();await page.getByRole('button',{name:'P.123a',exact:true}).click();await fire(page);await expect(page.getByRole('list',{name:'Log TTS',exact:true})).toContainText('AUDIO_UNAVAILABLE');await expect(page.getByLabel('Bộ đếm âm thanh')).toContainText('TTS calls: 0');
  await page.getByLabel('Chọn biển báo').fill('W.201z\n<script>');await fire(page);await expect(page.getByRole('status',{name:'Kết quả kích hoạt',exact:true})).toContainText('IGNORED / SILENT');
});
test('missing local voice cannot earn an audible PASS',async({page})=>{
  await setup(page,false);await fire(page);await page.getByRole('button',{name:'Beginner',exact:true}).click();await fire(page);await expect(page.getByTestId('case-result-2')).toContainText('FAIL');await expect(page.getByLabel('Bộ đếm âm thanh')).toContainText('TTS calls: 0');
});
test('a synthesis error fails the spoken case and never produces5of5',async({page})=>{
  await setup(page,true,true);await fire(page);await page.getByRole('button',{name:'Beginner',exact:true}).click();await fire(page);await expect(page.getByTestId('case-result-2')).toContainText('FAIL');await expect(page.getByRole('list',{name:'Log TTS',exact:true})).toContainText('AUDIO_ERROR');await expect(page.getByTestId('campaign-result')).not.toContainText('5/5 PASS');
});
test('low speed retains only the no-entry and matching turn exception',async({page})=>{
  await setup(page);await page.getByLabel('Tốc độ xe',{exact:true}).fill('10');await page.getByLabel('Chọn biển báo').fill('P.127(50)\nW.201a\nP.102\nP.123a');await page.getByRole('button',{name:'Xi-nhan trái',exact:true}).click();await fire(page);await expect(page.getByTestId('spoken-text')).toHaveText('Cảnh báo, đường cấm đi ngược chiều, không được đi vào. Cảnh báo! Phía trước cấm rẽ trái, tắt xi-nhan.');
});
test('controls reflow without horizontal overflow',async({page})=>{
  await page.setViewportSize({width:360,height:800});await setup(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.getByRole('button',{name:'Kích hoạt biển báo',exact:true})).toBeVisible();
});
