import { NanoVoiceController } from './nano.module';

it('provides complete MP3 vocabulary without trip or user data', () => {
  const { clips } = new NanoVoiceController().pack();
  const keys = [
    'hello','bye','tip','greet','help','thanks','speed','estimated','limit','kmh',
    'left','km','meters','minutes','point','hundred','mot','lam','le',
    ...Array.from({length:20},(_,i)=>String(i)),
    ...Array.from({length:8},(_,i)=>String(20+i*10)),
  ];
  expect(Object.keys(clips).sort()).toEqual(keys.sort());
  for (const data of Object.values(clips)) {
    const bytes = Buffer.from(data,'base64');
    expect(bytes.length).toBeGreaterThan(1500);
    expect(bytes.toString('ascii',0,3)).toBe('ID3');
  }
});
