export function roadSchemeAt(date = new Date()): 'street' | 'night' {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const minutes = Number(parts.find(p => p.type === 'hour')!.value) * 60 + Number(parts.find(p => p.type === 'minute')!.value);
  return minutes >= 360 && minutes < 1050 ? 'street' : 'night';
}
