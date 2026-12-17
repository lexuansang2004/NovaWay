import { describe, expect, it, vi } from 'vitest';
import { configuredHereKey, configuredHereOrigin, createHereStyle, hereTileUrl, hereCopyrightUrl, parseHereCopyrights, hereAttribution, hasFreshHereCopyrights, loadHereCopyrights } from './hereMaps';

const box = { west: 100, south: 8, east: 110, north: 24 };
function metadata() {
  return { copyrights: {
    base: [{ label: 'Vietnam supplier', minLevel: 0, maxLevel: 20, boundingBoxes: [box] }],
    sat: [{ label: 'Satellite imagery', minLevel: 14, maxLevel: 20, boundingBoxes: [] }],
  }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base', 'sat'] } } } };
}
describe('HERE basemap boundary', () => {
  it.each(['local-gateway-placeholder', 'public-placeholder', 'key+&?/#'])('always uses the public gateway marker rather than the configured value %s', key => {
    expect(hereCopyrightUrl(key, '/here')).toBe('/here/v3/copyright?apiKey=local-budget-proxy');
    for (const mode of ['street', 'night', 'satellite'] as const) {
      const url = new URL(hereTileUrl(key, mode, '/here'), 'http://localhost');
      expect(url.searchParams.get('apiKey')).toBe('local-budget-proxy');
      expect(url.origin).toBe('http://localhost');
    }
  });
  it('retains the prior style beneath its replacement when switching day/night or satellite', () => {
    const style = createHereStyle('fixture', 'night', true, 2, '/here', 1, 'satellite');
    expect(Object.keys(style.sources)).toEqual(['here-satellite-1', 'here-night-2']);
    expect(JSON.stringify(style.sources['here-satellite-1'])).toContain('explore.satellite.day');
    expect(JSON.stringify(style.sources['here-night-2'])).toContain('explore.night');
    expect(style.layers.map(layer => layer.id)).toEqual(['map-background', 'here-satellite-1', 'here-night-2']);
  });
  it('keeps cache origins isolated and stops treating 24-hour copyright data as fresh', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const transport = vi.fn(async () => new Response(JSON.stringify(metadata()), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', transport);
    try {
      const signal = new AbortController().signal;
      await loadHereCopyrights('cache-boundary-fixture', signal, '/here');
      expect(hasFreshHereCopyrights('cache-boundary-fixture', '/here')).toBe(true);
      expect(hasFreshHereCopyrights('cache-boundary-fixture')).toBe(false);
      await loadHereCopyrights('cache-boundary-fixture', signal, '/here');
      expect(transport).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(1000 + 24 * 60 * 60 * 1000);
      expect(hasFreshHereCopyrights('cache-boundary-fixture', '/here')).toBe(false);
      transport.mockImplementation(async () => new Response('', { status: 503 }));
      await expect(loadHereCopyrights('cache-boundary-fixture', signal, '/here')).rejects.toThrow('HERE copyright metadata unavailable');
      expect(hasFreshHereCopyrights('cache-boundary-fixture', '/here')).toBe(false);
    } finally { clock.mockRestore(); vi.unstubAllGlobals(); }
  });
  it('allows only the managed relative gateway or the default official origin', () => {
    expect(configuredHereOrigin(undefined)).toBe('https://maps.hereapi.com');
    expect(hereCopyrightUrl('local-budget-proxy', '/here')).toBe('/here/v3/copyright?apiKey=local-budget-proxy');
    expect(hereTileUrl('local-budget-proxy', 'street', '/here')).toMatch(/^\/here\/v3\/base\/mc\//);
    expect(JSON.stringify(createHereStyle('public-placeholder', 'night', true, 0, '/here'))).toContain('/here/v3/');
    for (const value of ['https://example.com', '//example.com', '/here/../other', null, 42]) {
      expect(() => configuredHereOrigin(value)).toThrow('Unsupported HERE endpoint');
    }
  });
  it.each([undefined, null, '', '  ', 42])('missing key %s disables every external raster source', value => {
    const key = configuredHereKey(value);
    expect(key).toBeNull();
    expect(createHereStyle(key, 'street', true).sources).toEqual({});
  });
  it('does not enable tiles before copyright metadata is ready', () => {
    expect(createHereStyle('test', 'street', false).sources).toEqual({});
  });
  it('bounds retry staging to the prior source and one candidate without losing their order', () => {
    const style = createHereStyle('fixture', 'street', true, 3, '/here', 0);
    expect(Object.keys(style.sources)).toEqual(['here-street-0', 'here-street-3']);
    expect(style.layers.map(layer => layer.id)).toEqual(['map-background', 'here-street-0', 'here-street-3']);
    expect(Object.keys(createHereStyle('fixture', 'street', true, 3, '/here', 3).sources)).toHaveLength(1);
    expect(createHereStyle('fixture', 'street', false, 3, '/here', 0).sources).toEqual({});
  });
  it('uses HERE v3, Vietnamese labels and safely encoded credentials', () => {
    const url = new URL(hereTileUrl('key+&?/#', 'street'));
    expect(url.origin).toBe('https://maps.hereapi.com');
    expect(decodeURIComponent(url.pathname)).toBe('/v3/base/mc/{z}/{x}/{y}/png');
    expect(Object.fromEntries(url.searchParams)).toEqual({ apiKey: 'key+&?/#', style: 'explore.day', size: '512', ppi: '200', lang: 'vi' });
    expect(new URL(hereCopyrightUrl('key&x')).searchParams.get('apiKey')).toBe('key&x');
  });
  it('uses jpeg satellite and a night style without changing overlay data', () => {
    expect(hereTileUrl('test', 'satellite')).toContain('/jpeg?');
    expect(new URL(hereTileUrl('test', 'night')).searchParams.get('style')).toBe('explore.night');
  });
  it('selects every supplier relevant to the style, extent and zoom', () => {
    const data = parseHereCopyrights(metadata());
    expect(hereAttribution(data, 'street', box, 16, 2026)).toContain('Vietnam supplier');
    expect(hereAttribution(data, 'street', box, 16, 2026)).not.toContain('Satellite imagery');
    expect(hereAttribution(data, 'satellite', box, 16, 2026)).toContain('Satellite imagery');
    expect(hereAttribution(data, 'satellite', box, 13, 2026)).not.toContain('Satellite imagery');
    expect(hereAttribution(data, 'street', { west: 10, east: 20, south: 0, north: 5 }, 16, 2026)).not.toContain('Vietnam supplier');
  });
  it('includes edge intersections and crosses the antimeridian', () => {
    const raw = metadata(); raw.copyrights.base[0].boundingBoxes = [{ west: 170, east: -170, south: -10, north: 10 }];
    const data = parseHereCopyrights(raw);
    expect(hereAttribution(data, 'street', { west: 175, east: 185, south: 0, north: 5 }, 10, 2026)).toContain('Vietnam supplier');
    expect(hereAttribution(data, 'street', { west: -175, east: -171, south: 0, north: 5 }, 10, 2026)).toContain('Vietnam supplier');
    expect(hereAttribution(data, 'street', { west: -10, east: 10, south: 0, north: 5 }, 10, 2026)).not.toContain('Vietnam supplier');
  });
  it('escapes supplier HTML instead of allowing it to inject markup', () => {
    const raw = metadata(); raw.copyrights.base[0].label = '<img src=x onerror=alert(1)>&';
    const attr = hereAttribution(parseHereCopyrights(raw), 'street', box, 16, 2026);
    expect(attr).toContain('&lt;img'); expect(attr).not.toContain('<img');
  });
  it('handles a full-world supplier box encoded across both meridian endpoints', () => {
    const raw = metadata(); raw.copyrights.base[0].boundingBoxes = [{ west: 180, east: -180, south: -90, north: 90 }];
    expect(hereAttribution(parseHereCopyrights(raw), 'street', box, 16, 2026)).toContain('Vietnam supplier');
  });
  it.each([{}, { copyrights: {}, resources: {} }, { ...metadata(), copyrights: { base: 'invalid' } }])('rejects malformed metadata', value => {
    expect(() => parseHereCopyrights(value)).toThrow('HERE copyright metadata unavailable');
  });
  it('rejects nonfinite geometry and missing supplier groups', () => {
    const invalid = metadata(); invalid.copyrights.base[0].boundingBoxes[0].north = NaN;
    expect(() => parseHereCopyrights(invalid)).toThrow();
    const absent = metadata(); absent.resources.base.styles['explore.day'] = ['unknown'];
    expect(() => parseHereCopyrights(absent)).toThrow();
  });
});
