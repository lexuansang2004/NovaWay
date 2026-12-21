import { expect, it } from 'vitest';
import { coverage, ownSigns, readSigns } from './signCoverage';
import { record } from './signLedger';

it('pairs competing signs once, separating duplicates and incorrect limits', () => {
  expect(coverage(readSigns('10 STOP\n18 STOP\n33 40'),readSigns('26 STOP\n17 STOP\n10 STOP\n33 50')))
    .toEqual({ hits:2, missed:1, duplicates:1, extra:1, percent:66.7 });
  expect(coverage(readSigns('10 STOP\n18 STOP'),readSigns('26 STOP\n17 STOP')).hits).toBe(2);
});
it('checks survey bounds and rejects duplicate references', () => {
  for (const line of ['', '1 STOP\n1 stop','2 201','99 STOP','nan STOP','1 0']) expect(()=>readSigns(line,true)).toThrow();
  expect(readSigns('2,5 stop')).toEqual([{at:2.5,value:'STOP'}]);
});
it('excludes expired and mixed-source observations', () => {
  const m=record({markers:[],images:[]},{kind:'stop',source:'Camera · STOP',at:14,vehicle:'car',speed:0,time:100},100).markers[0];
  expect(ownSigns([m],100)).toHaveLength(1);
  expect(ownSigns([m],m.until)).toHaveLength(0);
  expect(ownSigns([{...m,sources:[...m.sources,'osm:1']}],100)).toHaveLength(0);
});
