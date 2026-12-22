export function findJunction(data: Uint8ClampedArray, w: number, h: number) {
  // Search for a dark horizontal bar and stem inside a triangular amber field.
  const amber = (i: number) => {
    const r=data[4*i], g=data[4*i+1], b=data[4*i+2];
    return r>85 && g>57 && r>1.35*b && g>1.19*b && r>g && r<1.85*g;
  };
  const dark = (i: number) => data[4*i+1]<65 && data[4*i]<82;
  for(let y=9;y<h-9;y++){
    for(let x=10;x<w-10;x++){
      const i=y*w+x;
      if(!dark(i) || !amber(i-3*w) || !dark(i+1) || !dark(i-1)) continue;
      for(const s of [5,7,9,12,16,21,28,36]){
        if(x<2*s || x>=w-2*s || y<2*s || y>=h-2*s) continue;
        const at=(a:number,b:number)=>i+Math.round(s*a)+w*Math.round(s*b);
        if(!amber(at(0,-.65)) || !dark(at(0,.8)) || !dark(at(0,.4))) continue;
        let matches=0;
        for(const side of [-1,1]){
          if(dark(at(side*.48,0))) matches++;
          if(dark(at(side*.8,0))) matches++;
          if(amber(at(side*.57,.58))) matches++;
          if(amber(at(side*.91,.84))) matches++;
          if(amber(at(side*1.18,1.24))) matches++;
          if(amber(at(side*.38,-.48))) matches++;
          if(!amber(at(side*1.26,-.7))) matches++;
          if(!amber(at(side*1.73,0))) matches++;
        }
        if(matches>=15 && amber(at(0,1.46)) && !amber(at(0,1.96)))
          return {x:x-2*s,y:y-2*s,width:4*s,height:4*s};
      }
    }
  }
  return null;
}

type Box = NonNullable<ReturnType<typeof findJunction>>;
export function junctionTracker() {
  let previous: (Box & { at: number }) | undefined;
  return (box: Box | null, at: number) => {
    const last = previous;
    previous = box ? { ...box, at } : undefined;
    if (!last || !box || at-last.at < 70 || at-last.at > 420) return false;
    return Math.abs(box.width-last.width) <= last.width*.5 &&
      Math.hypot(box.x-last.x, box.y-last.y) <= Math.max(last.width,box.width)*1.6;
  };
}
