import { expect, test, type Page } from '@playwright/test';
import { fixture, sample, search } from './navigation-fixture';
import { closeJourneyInformation, openJourneyInformation } from './map-test-controls';

async function openAssistant(page: Page) {
  await openJourneyInformation(page);
  await page.getByTestId('journey-information-panel').getByText('Trợ lý lái xe', { exact: true }).click();
  return page.getByTestId('driving-assistant');
}
async function useRoute(page: Page) {
  await search(page);
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  await sample(page, 10.77, 5, 0);
  await expect(page.getByTestId('guidance-eta')).toBeVisible();
}
function recognition(page: Page, availability = 'available') {
  return page.addInitScript(availability => {
    const probe = { checks: [] as unknown[], starts: [] as unknown[], installs: [] as unknown[], aborted: 0, stop: 0,
      deliver: (_: string) => {}, deny: () => {} };
    Object.defineProperty(window, '__assistantMic', { value: probe });
    class LocalSpeech {
      processLocally = false;
      lang = '';
      onresult: ((event: { resultIndex: number; results: Array<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      static async available(options: unknown) { probe.checks.push(options); return availability; }
      static async install(options: unknown) { probe.installs.push(options); availability = 'available'; return true; }
      start() {
        probe.starts.push({ local: this.processLocally, lang: this.lang });
        const late = this.onresult;
        probe.deliver = transcript => late?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });
        probe.deny = () => this.onerror?.({error: 'not-allowed'});
      }
      stop() { probe.stop++; }
      abort() { probe.aborted++; }
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: LocalSpeech });
  }, availability);
}
interface MicProbe { checks: unknown[]; starts: unknown[]; installs: unknown[]; aborted: number; stop: number; deliver(text: string): void; deny(): void }
const mic = (page: Page) => page.evaluate(() => {
  const { checks, starts, installs, aborted, stop } = (window as unknown as { __assistantMic: MicProbe }).__assistantMic;
  return { checks, starts, installs, aborted, stop };
});
const result = (page: Page) => page.getByTestId('driving-assistant-result');

test.use({ viewport: { width: 390, height: 820 } });

test('announces a trip summary without opening the assistant or using the microphone', async ({ page }) => {
  await recognition(page);
  await page.addInitScript(() => localStorage.setItem('novaway.journey-voice.v1:nav-user', JSON.stringify({ version: 1, enabled: true })));
  const app = await fixture(page, { voice: 'local', controlledSpeech: true });
  await useRoute(page);
  await expect(page.getByTestId('driving-assistant')).toHaveCount(0);
  const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  await expect.poll(spoken).toHaveLength(1);
  expect((await spoken())[0]).toContain('Rẽ phải');
  const endSpeech = () => page.evaluate(() => (window as unknown as { __voiceProbe: { end(): void } }).__voiceProbe.end());
  await endSpeech();
  await expect.poll(spoken).toHaveLength(2);
  expect((await spoken())[1]).toMatch(/^Bắt đầu chỉ đường\. Còn khoảng .* dự kiến .* phút\.$/);
  await endSpeech();
  await sample(page, 10.77001, 5, 0);
  await sample(page, 10.77002, 5, 0);
  expect((await spoken()).filter(text => text.startsWith('Bắt đầu chỉ đường.'))).toHaveLength(1);
  expect(await mic(page)).toMatchObject({ checks: [], starts: [] });
  expect(app.requests.map(request => request.path)).toEqual(['/api/navigation/destinations', '/api/navigation/routes']);
});

test('uses current route, GPS and one vehicle fetch, with no assistant API calls', async ({ page }, info) => {
  const requests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/') && request.method() !== 'OPTIONS') requests.push(url.pathname);
  });
  const app = await fixture(page, { vehiclePhoto: true, hereSpeed: true });
  await useRoute(page);
  const panel = await openAssistant(page);
  await panel.getByRole('button', {name: 'Hướng rẽ', exact: true}).click();
  await expect(result(page)).toContainText('Rẽ phải sau khoảng');
  await panel.getByRole('button', {name: 'Còn bao xa?', exact: true}).click();
  await expect(result(page)).toContainText('đến điểm đến');
  await panel.getByRole('button', {name: 'Còn bao lâu?', exact: true}).click();
  await expect(result(page)).toContainText('phút theo tuyến hiện tại');
  await panel.getByRole('button', {name: 'Tốc độ hiện tại', exact: true}).click();
  await expect(result(page)).toContainText('7,2 km/h');
  await panel.getByRole('button', {name: 'Giới hạn tốc độ', exact: true}).click();
  await expect(result(page)).toContainText('40 km/h');
  await panel.getByRole('button', {name: 'Xe đang dùng', exact: true}).click();
  await expect(result(page)).toContainText('Xe mẫu QA');
  await result(page).screenshot({ path: info.outputPath('assistant-vehicle.png'), animations: 'disabled' });
  for (const question of ['giao thông', 'camera giao thông', 'SOC', 'odo', 'chi phí', 'bảo dưỡng', 'ttc']) {
    await panel.getByLabel('Hỏi về chuyến đi').fill(question);
    await panel.getByRole('button', {name: 'Hỏi', exact: true}).click();
    await expect(result(page)).toHaveAttribute('data-status', question === 'ttc' ? 'EXPERIMENTAL' : 'UNKNOWN');
  }
  expect(app.requests.map(request => request.path)).toEqual(['/api/navigation/destinations', '/api/navigation/routes']);
  expect(requests.filter(path => path.endsWith('/journey-photo'))).toHaveLength(1);
  expect(requests.some(path => /assistant|speech/i.test(path))).toBe(false);
  expect(app.errors).toEqual([]);
});

test('local speech gate needs consent, handles refusal and drops late speech after closing', async ({ page }, info) => {
  await recognition(page);
  await fixture(page, { vehiclePhoto: true });
  const panel = await openAssistant(page);
  expect(await mic(page)).toMatchObject({ checks: [], starts: [] });
  await panel.getByRole('checkbox').check();
  const start = panel.getByRole('button', { name: 'Bấm để nói' });
  await start.click();
  expect(await mic(page)).toMatchObject({
    checks: [{ langs: ['vi-VN'], processLocally: true }], starts: [{local: true, lang: 'vi-VN'}],
  });
  await page.evaluate(() => (window as unknown as { __assistantMic: MicProbe }).__assistantMic.deny());
  await expect(panel.getByRole('status')).toContainText('Cài đặt');
  await start.click();
  await panel.getByRole('button', {name: 'Kết thúc nói'}).click();
  expect((await mic(page)).stop).toBe(1);
  await page.evaluate(() => (window as unknown as { __assistantMic: MicProbe }).__assistantMic.deliver('Xe đang dùng'));
  await expect(result(page)).toContainText('Xe mẫu QA');
  await panel.getByRole('checkbox').uncheck();
  await expect(start).toHaveCount(0);
  await panel.getByRole('checkbox').check();
  await start.click();
  await closeJourneyInformation(page);
  await page.evaluate(() => (window as unknown as { __assistantMic: MicProbe }).__assistantMic.deliver('Giới hạn tốc độ'));
  await openJourneyInformation(page);
  await expect(result(page)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('assistant-mic-closed.png'), animations: 'disabled' });
  expect((await mic(page)).aborted).toBe(3);
});

test('missing on-device language keeps text input and never opens a microphone', async ({ page }, info) => {
  await recognition(page, 'unavailable');
  await fixture(page);
  const panel = await openAssistant(page);
  await panel.getByRole('checkbox').check();
  await expect(panel.getByText(/Chưa có nhận dạng tiếng Việt/)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Bấm để nói' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Tốc độ hiện tại' }).click();
  await expect(result(page)).toHaveAttribute('data-status', 'UNKNOWN');
  await panel.screenshot({ path: info.outputPath('assistant-text-fallback.png'), animations: 'disabled' });
  expect((await mic(page)).starts).toEqual([]);
});

test('a downloadable local language requires a separate click and never opens the mic itself', async ({ page }) => {
  await recognition(page, 'downloadable');
  await fixture(page);
  const panel = await openAssistant(page);
  await panel.getByRole('checkbox').check();
  const download = panel.getByRole('button', { name: 'Tải gói nhận dạng tiếng Việt' });
  await expect(download).toBeVisible();
  expect(await mic(page)).toMatchObject({ installs: [], starts: [] });
  await download.click();
  await expect(panel.getByRole('button', { name: 'Bấm để nói' })).toBeVisible();
  expect(await mic(page)).toMatchObject({ installs: [{ langs: ['vi-VN'], processLocally: true }], starts: [] });
});

test('iPhone without the local speech API can submit text using the system keyboard', async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 685 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)' });
    class RemoteOnlyRecognition {
      constructor() { throw new Error('Remote speech must never open'); }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined });
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: RemoteOnlyRecognition });
  });
  await fixture(page);
  const panel = await openAssistant(page);
  await panel.getByRole('checkbox').check();
  await expect(panel.getByText(/chưa hỗ trợ nhận dạng giọng nói trên thiết bị/)).toBeVisible();
  await expect(panel.getByText(/nút đọc chính tả trên bàn phím iPhone/)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Bấm để nói' })).toHaveCount(0);
  await panel.getByLabel('Hỏi về chuyến đi').fill('Tốc độ hiện tại');
  await panel.getByRole('button', { name: 'Hỏi', exact: true }).click();
  await expect(result(page)).toHaveAttribute('data-status', 'UNKNOWN');
  await panel.getByText(/nút đọc chính tả trên bàn phím iPhone/).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('iphone-dictation-fallback.png') });
});

test('iPhone native mic asks only after consent and reads the answer without a second tap', async ({ page }) => {
  await page.addInitScript(() => {
    let authorized = false;
    const calls: Array<{action: string; id?: string}> = [];
    Object.defineProperty(window, '__nativeMicCalls', { value: calls });
    Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { novaWayAssistantSpeech: {
      async postMessage(message: {action: string; id?: string}) {
        calls.push(message);
        if (message.action === 'prepare') authorized = true;
        if (message.action === 'start') return { transcript: 'Xe đang dùng' };
        return { state: authorized ? 'available' : 'native-permission' };
      }
    } } } });
    localStorage.setItem('novaway.journey-voice.v1:nav-user', JSON.stringify({ version: 1, enabled: true }));
  });
  const app = await fixture(page, { vehiclePhoto: true, voice: 'local' });
  const panel = await openAssistant(page);
  const calls = () => page.evaluate(() => (window as unknown as { __nativeMicCalls: Array<{action: string; id?: string}> }).__nativeMicCalls);
  expect(await calls()).toEqual([]);
  await panel.getByRole('checkbox').check();
  const authorize = panel.getByRole('button', { name: 'Cấp quyền mic trên iPhone' });
  await expect(authorize).toBeVisible();
  expect(await calls()).toEqual([{ action: 'status' }]);
  await authorize.click();
  const start = panel.getByRole('button', { name: 'Bấm để nói' });
  await expect(start).toBeVisible();
  expect((await calls()).map(call => call.action)).toEqual(['status', 'prepare']);
  await start.click();
  await expect(result(page)).toContainText('Xe mẫu QA');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken.some(text => text.includes('Xe mẫu QA')))).toBe(true);
  expect((await calls())[2]).toMatchObject({ action: 'start', id: expect.stringMatching(/^[a-f0-9-]{36}$/) });
  expect(app.requests).toEqual([]);
});

test('closing the assistant aborts the iPhone microphone and discards a late native reply', async ({ page }) => {
  await page.addInitScript(() => {
    let finish: (reply: object) => void = () => {};
    const calls: Array<{action: string; id?: string}> = [];
    Object.defineProperty(window, '__nativeMic', { value: { calls, reply: () => finish({ transcript: 'Xe đang dùng' }) } });
    Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { novaWayAssistantSpeech: {
      async postMessage(message: {action: string; id?: string}) {
        calls.push(message);
        if (message.action === 'start') return new Promise(resolve => { finish = resolve; });
        return { state: 'available' };
      }
    } } } });
  });
  await fixture(page, { vehiclePhoto: true });
  const panel = await openAssistant(page);
  await panel.getByRole('checkbox').check();
  await panel.getByRole('button', { name: 'Bấm để nói' }).click();
  await closeJourneyInformation(page);
  const messages = await page.evaluate(() => {
    const probe = (window as unknown as { __nativeMic: { calls: Array<{action: string; id?: string}>; reply: () => void } }).__nativeMic;
    probe.reply();
    return probe.calls;
  });
  expect(messages[2]).toEqual({ action: 'abort', id: messages[1].id });
  await openAssistant(page);
  await expect(result(page)).toHaveCount(0);
});

test('replacing the active route invalidates a response while the assistant remains open', async ({ page }) => {
  const app = await fixture(page, { reroute: 'held' });
  await useRoute(page);
  await page.clock.install();
  const panel = await openAssistant(page);
  await panel.getByRole('button', { name: 'Hướng rẽ', exact: true }).click();
  await expect(result(page)).toContainText('Rẽ phải');
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward(2200);
    await sample(page, 10.77008 + i * .00016, 8, 0, 106.70065);
  }
  await expect.poll(() => app.requests.filter(request => request.path.endsWith('/routes')).length).toBe(2);
  app.release();
  await expect(result(page)).toHaveCount(0);
  await page.clock.fastForward(3000);
  await sample(page, 10.77095, 8, 0, 106.70065);
  await panel.getByRole('button', { name: 'Hướng rẽ', exact: true }).click();
  await expect(result(page)).toContainText('Rẽ trái');
});

test('Nano follows two spoken questions after the panel closes, says goodbye, and releases the mic when disabled', async ({ page }) => {
  await page.addInitScript(() => {
    // Exercise speech synthesis fallback without Web Audio.
    Object.defineProperty(window, 'AudioContext', {configurable:true, value:undefined});
    type Message = { action: string; id?: string; timeoutMs?: number };
    const calls: Message[] = [];
    let settle: (reply: object) => void = () => {};
    Object.defineProperty(window, '__nanoProbe', { value: { calls, deliver: (reply: object) => settle(reply) } });
    Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { novaWayAssistantSpeech: {
      async postMessage(message: Message) {
        calls.push(message);
        if (message.action === 'nano-status') return { nano: true, state: 'native-permission' };
        if (message.action === 'nano-prepare') return { nano: true, state: 'available' };
        if (message.action === 'abort') return { ok: true };
        return new Promise<object>(resolve => { settle = resolve; });
      },
    } } } });
  });
  const app = await fixture(page, { voice: 'local', controlledSpeech: true, vehiclePhoto: true });
  const panel = await openAssistant(page);
  const calls = () => page.evaluate(() => (window as unknown as { __nanoProbe: { calls: { action: string; id?: string; timeoutMs?: number }[] } }).__nanoProbe.calls);
  const speak = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  const reply = (value: object) => page.evaluate(value => (window as unknown as { __nanoProbe: { deliver(reply: object): void } }).__nanoProbe.deliver(value), value);
  const finishSpeech = () => page.evaluate(() => (window as unknown as { __voiceProbe: { end(): void } }).__voiceProbe.end());
  expect(await calls()).toEqual([]);
  await panel.getByRole('button', { name: 'Bật Hey Nano', exact: true }).click();
  await expect.poll(async () => (await calls()).map(call => call.action)).toEqual(['nano-status', 'nano-prepare', 'nano-wake']);
  await closeJourneyInformation(page);
  await expect(page.getByTestId('nano-standby')).toHaveAccessibleName('Đang chờ Hey Nano');
  await expect(page.getByTestId('nano-indicator')).toHaveCount(0);
  await reply({ wake: true });
  await expect.poll(speak).toEqual(['Nano đây, bạn cần giúp đỡ gì?']);
  await expect(page.getByTestId('nano-indicator')).toHaveText('Nano · Đang nói');
  const kitten = page.getByTestId('nano-indicator').locator('.nano-frames');
  await expect(kitten).toBeVisible();
  await expect.poll(() => kitten.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(() => page.getByTestId('nano-indicator').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await calls()).toHaveLength(3);
  await finishSpeech();
  await expect.poll(async () => (await calls()).at(-1)?.action).toBe('nano-question');
  await expect(page.getByTestId('nano-indicator')).toHaveText('Nano · Đang nghe');
  await expect(kitten).toBeVisible();
  const firstWindow = (await calls()).at(-1)?.timeoutMs ?? 0;
  expect(firstWindow).toBeGreaterThan(9_500);
  expect(firstWindow).toBeLessThanOrEqual(10_000);
  await reply({ transcript: 'Xe đang dùng' });
  await expect.poll(async () => (await speak()).at(-1)).toContain('Xe mẫu QA');
  await finishSpeech();
  await expect.poll(async () => (await calls()).filter(call => call.action === 'nano-question')).toHaveLength(2);
  await reply({ transcript: 'Còn bao xa' });
  await expect.poll(async () => (await speak()).at(-1)).toContain('quãng đường còn lại');
  await page.clock.install();
  await finishSpeech();
  await expect.poll(async () => (await calls()).filter(call => call.action === 'nano-question')).toHaveLength(3);
  await page.clock.fastForward(10_005);
  await expect(page.getByTestId('nano-indicator')).toHaveCount(0);
  await expect.poll(async () => (await speak()).at(-1)).toBe('Nếu không có gì, chúc bạn đi vui vẻ.');
  await finishSpeech();
  await page.clock.runFor(300);
  await expect.poll(async () => (await calls()).filter(call => call.action === 'nano-wake')).toHaveLength(2);
  const wake = (await calls()).at(-1);
  await (await openAssistant(page)).getByRole('button', { name: 'Tắt Hey Nano', exact: true }).click();
  await expect.poll(async () => (await calls()).at(-1)).toEqual({ action: 'abort', id: wake?.id });
  await reply({ wake: true });
  await expect(page.getByTestId('nano-indicator')).toHaveCount(0);
  expect(await speak()).toHaveLength(4);
  expect(app.requests).toEqual([]);
});

test('Nano keeps the microphone closed when iOS cannot recognize the two languages locally', async ({ page }) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, '__nanoCalls', { value: calls });
    Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { novaWayAssistantSpeech: {
      async postMessage({ action }: { action: string }) {
        calls.push(action);
        return { nano: true, state: 'native-unavailable' };
      },
    } } } });
  });
  await fixture(page, { voice: 'local' });
  const panel = await openAssistant(page);
  await panel.getByRole('button', { name: 'Bật Hey Nano' }).click();
  await expect(panel.getByRole('img', { name: 'Mèo Nano' })).toBeVisible();
  await expect(panel.getByText('Thiết bị chưa hỗ trợ nhận dạng Hey Nano và tiếng Việt tại thiết bị.')).toBeVisible();
  await expect(page.getByTestId('nano-indicator')).toHaveCount(0);
  await expect(panel.getByRole('textbox', { name: 'Hỏi về chuyến đi' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __nanoCalls: string[] }).__nanoCalls)).toEqual(['nano-status']);
});

test('uses the existing Vietnamese voice and blocks input while reading', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('novaway.journey-voice.v1:nav-user', JSON.stringify({version: 1, enabled: true})));
  await recognition(page);
  await fixture(page, { vehiclePhoto: true, voice: 'local', controlledSpeech: true });
  const panel = await openAssistant(page);
  await panel.getByRole('button', { name: 'Xe đang dùng', exact: true }).click();
  await panel.getByRole('checkbox').check();
  await panel.getByRole('button', { name: 'Đọc câu trả lời' }).click();
  const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  await expect.poll(spoken).toHaveLength(1);
  expect((await spoken())[0]).toContain('Xe mẫu QA');
  expect((await spoken())[0].split(/\s+/).length).toBeLessThan(25);
  await panel.getByRole('button', { name: 'Bấm để nói' }).click();
  await expect(panel.getByRole('status')).toContainText('đọc xong');
  expect((await mic(page)).starts).toEqual([]);
});

test('Nano uses AI only with consent, filters personal text and confirms memory separately', async ({page})=>{
  await fixture(page,{vehiclePhoto:true});
  const calls:string[]=[];
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};
  await page.route('**/api/nano/**',async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS') return route.fulfill({headers,status:204});
    const path=new URL(req.url()).pathname;
    calls.push(req.method()+' '+path);
    if(path.endsWith('/status'))return route.fulfill({headers,json:{provider:'gemini'}});
    if(path.endsWith('/turn')){
      expect(Object.keys(req.postDataJSON()).sort()).toEqual(['consent','history','provider','query','tripId']);
      return route.fulfill({headers,json:{tool:'major'}});
    }
    if(req.method()==='PUT')expect(req.postDataJSON()).toMatchObject({confirmed:true,preference:'major'});
    return route.fulfill({headers,json:{brief:false,major:req.method()==='PUT'}});
  });
  const panel=await openAssistant(page);
  const send=async(text:string)=>{
    await panel.getByLabel('Hỏi về chuyến đi').fill(text);
    await panel.getByRole('button',{name:'Hỏi',exact:true}).click();
  };
  await send('Mình thích đường lớn');
  await expect(result(page)).toHaveAttribute('data-status','UNKNOWN');
  expect(calls).toHaveLength(0);
  await panel.getByText('AI và bộ nhớ Nano').click();
  await panel.getByText('Xem cài đặt Nano').click();
  await panel.getByText('Đồng ý bật AI trực tuyến').click();
  await send('Liên hệ a@example.org');
  await expect(result(page)).toContainText('thông tin cá nhân');
  expect(calls).toHaveLength(2);
  await send('Mình thích đường lớn');
  await expect(result(page)).toContainText('chưa lưu');
  expect(calls).toHaveLength(3);
  await panel.getByRole('button',{name:'Xác nhận',exact:true}).click();
  await expect(panel.getByText('Đã cập nhật bộ nhớ.')).toBeVisible();
  expect(calls.at(-1)).toBe('PUT /api/nano/preferences');
});

test('optional setup microphone requests access only on tap and does not start Nano', async ({page}) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, '__micCalls', {value:calls});
    Object.defineProperty(window, 'webkit', { configurable:true, value:{messageHandlers:{novaWayAssistantSpeech:{
      async postMessage({action}:{action:string}) {
        calls.push(action);
        return {state: action === 'mic-request' ? 'granted' : 'prompt'};
      },
    }}}});
  });
  await fixture(page,{voice:'local'});
  await page.route('**/api/trips', route => route.fulfill({json:{trips:[]}}));
  await page.goto('/setup?step=camera');
  const section = page.getByRole('region',{name:'Quyền micro'});
  await expect(section.getByText('Bạn có thể cấp quyền sau.')).toBeVisible();
  await section.getByRole('button',{name:'Cấp quyền micro'}).click();
  await expect(section.getByText('Đã cấp quyền micro.')).toBeVisible();
  const calls = await page.evaluate(()=>(window as unknown as {__micCalls:string[]}).__micCalls);
  expect(calls.filter(x=>x !== 'mic-status')).toEqual(['mic-request']);
});

test('Nano preview uses the packaged MP3 or falls back when Web Audio is unavailable', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('novaway.journey-voice.v1:nav-user', JSON.stringify({ version: 1, enabled: true })));
  const app = await fixture(page, {voice:'local', controlledSpeech:true});
  await page.route('**/api/nano/voice-v13', route => route.fulfill({
    path: '../backend/src/nano/voice-v13.json', contentType:'application/json',
    headers: { 'Access-Control-Allow-Origin':'*' },
  }));
  if (!await page.evaluate(() => typeof AudioContext !== 'undefined')) {
    const panel = await openAssistant(page);
    await panel.getByRole('button', {name:'Nghe thử giọng Nano'}).click();
    await expect.poll(() => page.evaluate(() =>
      (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken
    )).toEqual(['Nano đây, bạn cần giúp đỡ gì?']);
    return;
  }
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const probe = document.documentElement.dataset;
      probe.nanoClip = String(this.buffer?.duration);
      this.addEventListener('ended', () => { probe.nanoEnded = 'true'; });
      start.apply(this,args);
    };
  });
  const panel = await openAssistant(page);
  await panel.getByRole('button', {name:'Nghe thử giọng Nano'}).click();
  await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.nanoClip))).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.nanoEnded)).toBe('true');
  expect(app.errors).toEqual([]);
});

test('Nano understands informal questions locally and animates only with motion enabled', async ({page})=>{
  const app = await fixture(page,{vehiclePhoto:true});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const panel = await openAssistant(page);
  const pet = panel.getByRole('button',{name:'Đổi động tác của mèo Nano'});
  const frames = pet.locator('.nano-frames');
  for (const motion of ['wave','run','jump']) {
    await expect(frames).toHaveCSS('animation-name','nano-'+motion);
    if (motion !== 'jump') await pet.click();
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(frames).toBeHidden();
  await expect(pet.locator('.nano-still')).toHaveCSS('opacity','1');
  const send=async(text:string)=>{
    await panel.getByLabel('Hỏi về chuyến đi').fill(text);
    await panel.getByRole('button',{name:'Hỏi',exact:true}).click();
  };
  await send('Nano ơi mình đang lái chiếc xe nào vậy?');
  await expect(result(page)).toContainText('Xe mẫu QA');
  await send('Đọc lại một lần nữa nhé');
  await expect(result(page)).toContainText('Xe mẫu QA');
  await send('Mình cần biển số xe của người khác');
  await expect(result(page)).toContainText('thông tin cá nhân');
  expect(app.requests).toEqual([]);
});

test('build 8 delivers a late captured vehicle query, retries interruption, answers again and says goodbye',async ({page})=>{
  test.setTimeout(60000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});
    let questions=0,wakes=0;
    const pending=new Map<string,(value:object)=>void>();
    Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{novaWayAssistantSpeech:{
      async postMessage({action,id}:{action:string;id:string}){
        if(action==='nano-status') return {nano:true,localDecode:true,state:'available'};
        if(action==='nano-wake' && ++wakes===1) return {wake:true};
        if(action==='nano-question'){
          questions++;
          if(questions===2) return {error:'interrupted'};
          if(questions===3) return {captured:true,transcript:'Phương tiện mình đang dùng là gì?'};
        }
        if(action==='stop'){
          const done=pending.get(id);
          if(questions===1) setTimeout(()=>done?.({captured:true,transcript:'Xe mình đang dùng là gì?'}),800);
          else done?.({error:'no-speech'});
          return {};
        }
        if(action==='abort'){ pending.get(id)?.({error:'aborted'});return {}; }
        return new Promise<object>(resolve=>pending.set(id,resolve));
      }
    }}}});
  });
  const app=await fixture(page,{voice:'local',controlledSpeech:true,vehiclePhoto:true});
  const panel=await openAssistant(page);
  const speak=()=>page.evaluate(()=>(window as unknown as {__voiceProbe:{spoken:string[]}}).__voiceProbe.spoken);
  const end=()=>page.evaluate(()=>(window as unknown as {__voiceProbe:{end():void}}).__voiceProbe.end());
  await panel.getByRole('button',{name:'Bật Hey Nano',exact:true}).click();
  await closeJourneyInformation(page);
  await expect.poll(speak).toHaveLength(1);
  await end();
  await expect(page.getByTestId('nano-indicator')).toHaveText('Nano · Đang nghe');
  await expect.poll(async()=>(await speak())[1],{timeout:15000}).toContain('Xe mẫu QA');
  await end();
  await expect.poll(async()=>(await speak())[2]).toContain('Xe mẫu QA');
  await end();
  await expect.poll(async()=>(await speak())[3],{timeout:13000}).toBe('Nếu không có gì, chúc bạn đi vui vẻ.');
  await end();
  await expect(page.getByTestId('nano-standby')).toBeVisible();
  expect(app.requests).toEqual([]);
});
