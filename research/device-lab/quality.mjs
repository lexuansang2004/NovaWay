export function validFix(p, now) {
  return p && [p.latitude, p.longitude, p.accuracy, p.timestamp].every(Number.isFinite)
    && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180 && p.accuracy >= 0 && p.accuracy <= 1e6
    && now - p.timestamp <= 15000 && p.timestamp <= now + 1000;
}
export function distance(a, b) {
  const rad = Math.PI / 180, dlat = (b.latitude-a.latitude)*rad, dlon = (b.longitude-a.longitude)*rad;
  const h = Math.sin(dlat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dlon/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1, Math.max(0,h))));
}
export function aggregate(samples, now) {
  const fixes = samples.filter(p => validFix(p, p.observedAt) && Number.isFinite(p.observedAt) && p.observedAt <= now);
  const good = fixes.filter(p => p.accuracy <= 50);
  const speeds = good.filter(p => typeof p.speed === 'number' && Number.isFinite(p.speed) && p.speed >= 0 && p.speed <= 100).map(p => p.speed * 3.6);
  const range = values => values.length ? [Math.min(...values),Math.max(...values)] : [null,null];
  const accuracy = range(fixes.map(p=>p.accuracy)), speed = range(speeds);
  return {samples: fixes.length, rejected: samples.length-fixes.length, goodAccuracySamples:good.length,
    accuracyMin:accuracy[0], accuracyMax:accuracy[1], knownSpeedSamples:speeds.length, unknownSpeedSamples:fixes.length-speeds.length,
    nativeSpeedMinKmh:speed[0],nativeSpeedMaxKmh:speed[1],
    maxRelativeJitterM:fixes.length ? Math.max(...fixes.map(p=>distance(fixes[0],p))) : null,
    latestAgeMs:fixes.length ? Math.max(0,now-fixes.at(-1).timestamp) : null};
}
