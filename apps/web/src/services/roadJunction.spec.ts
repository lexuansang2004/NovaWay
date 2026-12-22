
import {it,expect} from 'vitest';
import {findJunction,junctionTracker} from './roadJunction';
import {record, type Book} from './roadMemory';
it('requires a T bar and stem, two distinct frames and a private, deduplicated mark',()=>{
  const data=new Uint8ClampedArray(80*80*4);
  for(let y=22;y<56;y++) for(let x=20;x<61;x++){
    if(Math.abs(x-40)<=(y-22)*.58) data.set([170,120,50,255],4*(80*y+x));
  }
  expect(findJunction(data,80,80)).toBeNull();
  for(let y=39;y<51;y++) for(let x=32;x<=48;x++){
    if(y<42 || Math.abs(x-40)<=1) data.set([24,20,21,255],4*(80*y+x));
  }
  const box=findJunction(data,80,80);
  expect(box).not.toBeNull();
  const track=junctionTracker();
  expect(track(box,0)).toBe(false);
  expect(track(box,160)).toBe(true);
  expect(track(box,1000)).toBe(false);
  const b:Book={marks:[],sources:{}};
  const spot={lat:10,lng:106,at:Date.now(),accuracy:5,heading:30};
  expect(record(b,spot,'tjunction')).toBe('saved');
  expect(record(b,spot,'tjunction')).toBe('duplicate');
  expect(b.marks[0].verified).toBe(false);
});
