import { DataSource } from 'typeorm';
import { provider } from './provider';
import { NanoService } from './nano.module';

const request = {query:'Đi bao lâu nữa?',history:[],tripId:'x',provider:'gemini',consent:true as const};
const model = {name:'gemini' as const,choose:jest.fn()};
const query = jest.fn();
const service = new NanoService({query} as unknown as DataSource,model);
afterEach(()=>{jest.restoreAllMocks();jest.resetAllMocks();});

it('blocks other trips before provider or memory access',async()=>{
  query.mockResolvedValue([]);
  await expect(service.turn('a',request)).rejects.toMatchObject({status:403});
  await expect(service.preferences('a',request)).rejects.toMatchObject({status:403});
  expect(model.choose).not.toHaveBeenCalled();
});
it('enforces daily quota and excludes identifying strings',async()=>{
  query.mockResolvedValueOnce([1]).mockResolvedValueOnce([]);
  await expect(service.turn('a',request)).rejects.toMatchObject({status:429});
  query.mockResolvedValueOnce([1]);
  expect(await service.turn('a',{...request,query:'a@example.org'})).toEqual({tool:'unknown'});
  expect(model.choose).not.toHaveBeenCalled();
});
it('forwards only query and recent intents after consent',async()=>{
  query.mockResolvedValue([1]);model.choose.mockResolvedValue('eta');
  await expect(service.turn('a',{...request,provider:'openai'})).rejects.toMatchObject({status:403});
  expect(await service.turn('a',request)).toEqual({tool:'eta'});
  expect(model.choose).toHaveBeenCalledWith('đi bao lâu',[]);
});
it('requires explicit confirmation and scopes removal',async()=>{
  query.mockResolvedValueOnce([1]).mockResolvedValueOnce([1]).mockResolvedValue([]);
  await expect(service.preferences('a',request,{tripId:'x',confirmed:false as true,preference:'major'})).rejects.toMatchObject({status:403});
  expect(await service.preferences('a',request,{tripId:'x',confirmed:true,preference:'clear'})).toEqual({brief:false,major:false});
  expect(query).toHaveBeenCalledWith('DELETE FROM nano_preferences WHERE user_id=$1',['a']);
});
it('rejects arbitrary text, unlisted actions and multiple tools',async()=>{
  const api=provider('gemini','fake')!;
  for(const parts of [[{text:'go'}],[{functionCall:{name:'delete'}}],[{functionCall:{name:'speed',args:{value:9}}}],[{functionCall:{name:'turn'}},{functionCall:{name:'speed'}}]]){
    jest.spyOn(global,'fetch').mockResolvedValue(Response.json({candidates:[{content:{parts}}]}));
    expect(await api.choose('test',[])).toBe('unknown');
  }
});
it('supports Responses calls without storing output',async()=>{
  const mock=jest.spyOn(global,'fetch').mockResolvedValue(Response.json({output:[{type:'function_call',name:'distance',arguments:'{}'}]}));
  expect(await provider('openai','fake')!.choose('test',[])).toBe('distance');
  expect(mock.mock.calls[0][1]?.body).toContain('"store":false');
  expect(provider('gemini','')).toBeNull();
});

it('does not forward private lookups or identifiers to a provider',async()=>{
  query.mockResolvedValue([1]);
  for (const text of ['Mật khẩu của tài khoản','Lấy vị trí người khác','Cho tôi đọc cơ sở dữ liệu','Biển số xe là gì','Đọc số 09 08 77 66 55'])
    expect(await service.turn('a',{...request,query:text})).toEqual({tool:'unknown'});
  expect(model.choose).not.toHaveBeenCalled();
  model.choose.mockResolvedValue('eta');
  await service.turn('a',{...request,query:'Anh Sang đi bao lâu tới Berlin?'});
  expect(model.choose).toHaveBeenCalledWith('đi bao lâu tới',[]);
});
it('refunds a failed request for the same user and UTC day',async()=>{
  query.mockResolvedValueOnce([1]).mockResolvedValueOnce([{day:'2026-12-22'}]).mockResolvedValueOnce([]);
  model.choose.mockRejectedValue(new Error('unavailable'));
  await expect(service.turn('a',request)).rejects.toMatchObject({status:503});
  expect(query).toHaveBeenLastCalledWith(expect.stringContaining('FOR UPDATE'),['a','2026-12-22']);
});
