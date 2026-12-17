import { describe, expect, it } from 'vitest';
import { importSafetyCandidates, observedSpeedLimit } from './roadSafetyImport';
import { evaluateRoadSafety, type SafetyCatalog } from './roadSafety';
import { createRoadSafetyFixture } from '../qa/roadSafetyFixture';
const time = Date.parse('2026-11-17T00:00:00Z');
const node = { type: 'node', id: 1, lat: 10, lon: 106, tags: { traffic_sign: 'VN:P.127', maxspeed: '40', direction: '180' } };
const osm = (elements: unknown[]) => importSafetyCandidates('osm', { elements }, time);
describe('candidate import keeps observations out of live regulatory catalogs', () => {
  it.each([['50',50],['50 km/h',50],['50 kph',50],['50 mph',80.4672],['none',null],['signals',null],['40;60',null],['0',null],['300',null],['Infinity',null]])('parses units conservatively: %s', (raw, expected) => { expect(observedSpeedLimit(raw)).toBe(expected); });
  it('normalizes face orientation to travel direction, preserves source and never approves', () => {
    const batch = osm([node]), c = batch.candidates[0]; expect(c.travelHeading).toBe(0); expect(c.limitKmh).toBe(40); expect(c.geometry).toEqual([[10,106]]);
    expect(c.sourceUrl).toBe('https://www.openstreetmap.org/node/1'); expect(c.issues.length).toBeGreaterThan(2); expect(batch.source).toBe('osm'); expect(batch).not.toHaveProperty('events'); expect(c).not.toHaveProperty('verified');
  });
  it('does not infer node-relative direction without parent topology', () => { expect(osm([{ ...node, tags: { traffic_sign: 'stop', direction: 'forward' } }]).candidates[0].travelHeading).toBeNull(); });
  it('keeps way geometry and changes backward relative to way direction', () => {
    const c = osm([{ type: 'way', id: 1, geometry: [{lat:10,lon:106},{lat:10.001,lon:106}], tags: { 'traffic_sign:backward': 'stop' } }]).candidates[0];
    expect(c.sourceId).toBe('osm:way:1'); expect(c.travelHeading).toBe(180); expect(c.geometry).toHaveLength(2);
  });
  it('does not collapse conditional or vehicle-specific limits into one number', () => { const c= osm([{...node,tags:{maxspeed:'60','maxspeed:conditional':'40 @ (wet)'}}]).candidates[0]; expect(c.limitKmh).toBeNull(); expect(c.issues.join()).toContain('điều kiện'); });
  it('does not invent geometry from a center or an unsupported relation', () => { expect(osm([{type:'way',id:2,center:{lat:10,lon:106},tags:{maxspeed:'60'}},{type:'relation',id:3,tags:{traffic_sign:'city_limit'}}]).rejected).toBe(2); });
  it.each([NaN, 91, undefined])('rejects invalid latitude %s', lat => { expect(osm([{...node,lat}]).rejected).toBe(1); });
  it('deduplicates by source element type and id', () => { const r=osm([node,node,{...node,id:2}]); expect(r.candidates).toHaveLength(2); expect(r.rejected).toBe(1); });
  it('rejects partial Overpass errors instead of presenting them as zero coverage', () => { expect(()=>importSafetyCandidates('osm',{elements:[],remark:'runtime error'},time)).toThrow(); });
  it('never refreshes an unknown, old or future observation timestamp', () => {
    const r=osm([node,{...node,id:2,timestamp:'2020-01-01T00:00:00Z'},{...node,id:3,timestamp:'2099-01-01T00:00:00Z'}]);
    expect(r.candidates.map(c=>c.observedAt)).toEqual([null,null,null]);
  });
  it('rejects invalid OSM IDs and cannot promote candidates into a live catalog', () => {
    expect(osm([{...node,id:'abc'},{...node,id:0},{...node,id:Number.MAX_SAFE_INTEGER+1}]).rejected).toBe(3);
    const f=createRoadSafetyFixture(),batch=osm([node]);
    expect(evaluateRoadSafety(f.route,batch as unknown as SafetyCatalog,f.position(800),'scooter',f.now).status).toBe('unavailable');
  });
  it('bounds candidate count and marks truncation', () => { const r=osm(Array.from({length:5001},(_,i)=>({...node,id:i+1}))); expect(r.candidates).toHaveLength(2000); expect(r.truncated).toBe(true); });
  it('rejects oversized or broken way geometry', () => { expect(osm([{type:'way',id:3,tags:{maxspeed:'40'},geometry:Array(2001).fill({lat:10,lon:106})}]).rejected).toBe(1); });
  it('converts Mapillary coordinates but does not mistake image compass for applicability', () => {
    const raw={type:'FeatureCollection',features:[{type:'Feature',id:8,geometry:{type:'Point',coordinates:[106,10]},properties:{object_value:'regulatory--maximum-speed-limit-40--g1',compass_angle:180,last_seen_at:time-1000}}]};
    const before=JSON.stringify(raw),c=importSafetyCandidates('mapillary',raw,time).candidates[0]; expect(c.geometry).toEqual([[10,106]]); expect(c.travelHeading).toBeNull(); expect(c.limitKmh).toBeNull(); expect(c.observedAt).toBe(time-1000); expect(JSON.stringify(raw)).toBe(before);
  });
  it('rejects invalid collections and fetchedAt', () => { expect(()=>importSafetyCandidates('mapillary',{},time)).toThrow(); expect(()=>importSafetyCandidates('osm',{elements:[]},NaN)).toThrow(); });
});
