import { Catalog, mapillary, overpass } from './sources';
const p = { lat: 10.772, lng: 106.7, kind: 'stop' as const };
const reply = (body: object) => ({ ok: true, json: async () => body }) as Response;
describe('road sources', () => {
  afterEach(() => jest.restoreAllMocks());
  it('separates mapped objects, caches a public bbox and keeps the key in headers', async () => {
    const f = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        reply({ elements: [{ type: 'node', lat: p.lat, lon: p.lng, tags: { highway: 'stop' } }] }),
      )
      .mockResolvedValueOnce(
        reply({
          data: [
            { geometry: { type: 'Point', coordinates: [106.7, 10.772] }, object_value: 'object--traffic-light' },
          ],
        }),
      );
    const c = new Catalog(overpass('https://example.org'), mapillary('fixture-token'));
    expect(await c.check(p)).toEqual({ osm: 'hit', mapillary: 'miss', state: 'known' });
    expect(await c.check({ ...p, kind: 'light' })).toEqual({ osm: 'miss', mapillary: 'hit', state: 'known' });
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[1][0])).not.toContain('fixture-token');
  });
  it('keeps unknown sources pending', async () => {
    expect((await new Catalog(async () => [], mapillary()).check(p)).state).toBe('pending');
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(reply({ elements: [], remark: 'timeout' }))
      .mockResolvedValueOnce(reply({ data: [], paging: { next: 'more' } }));
    expect(await new Catalog(overpass('https://example.org'), mapillary('token')).check(p)).toEqual({
      osm: 'unknown',
      mapillary: 'unknown',
      state: 'pending',
    });
  });
  it('sends only a double miss for review', async () => {
    expect(
      (
        await new Catalog(
          async () => [],
          async () => [{ ...p, lng: 106.8 }],
        ).check(p)
      ).state,
    ).toBe('review');
  });
});

it('separates a T junction from a stop sign in the two provider adapters', async () => {
  const mock = jest.spyOn(global,'fetch')
    .mockResolvedValueOnce(reply({elements:[{type:'node',lat:p.lat,lon:p.lng,tags:{traffic_sign:'VN:W.205d'}}]}))
    .mockResolvedValueOnce(reply({data:[{geometry:{type:'Point',coordinates:[p.lng,p.lat]},object_value:'warning--t-intersection--g1'}]}));
  try {
    const catalog=new Catalog(overpass('https://example.org'),mapillary('test'));
    expect(await catalog.check({...p,kind:'tjunction'})).toMatchObject({osm:'hit',mapillary:'hit'});
    expect(await catalog.check(p)).toMatchObject({osm:'miss',mapillary:'miss'});
  } finally {mock.mockRestore();}
});
