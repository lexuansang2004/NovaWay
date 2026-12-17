export function normalizedAlias(value: string) {
  const name = value.normalize('NFC').trim().replace(/ {2,}/g, ' ');
  if (name.length > 80 || (name && (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\p{N} .’'()-]+$/u.test(name)))) return null;
  return name;
}
const key = (owner: string, friend: string) => 'novaway:web:friend-alias:' + owner + ':' + friend;
export function friendAlias(owner: string, friend: string) {
  try { return localStorage.getItem(key(owner, friend)) ?? ''; } catch { return ''; }
}
export function saveFriendAlias(owner: string, friend: string, name: string) {
  if (name) localStorage.setItem(key(owner, friend), name);
  else localStorage.removeItem(key(owner, friend));
}
