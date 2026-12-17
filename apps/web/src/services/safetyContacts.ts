import { devicePermission, LOCATION_SETTINGS_HELP, rememberDevicePermission } from './devicePermissions';

export type SafetyPurpose = 'location' | 'sos' | 'checkIn';

export interface SafetyContact {
  id: string;
  name: string;
  email: string;
  phone: string;
  friendId?: string;
  location: boolean;
  sos: boolean;
  checkIn: boolean;
}

const contactsKey = (owner: string) => 'novaway:web:safety-contacts:' + owner;

export function readSafetyContacts(owner: string): SafetyContact[] {
  const value: unknown = JSON.parse(localStorage.getItem(contactsKey(owner)) ?? '[]');
  if (!Array.isArray(value)) throw new Error('Invalid contacts');
  return value.filter((contact): contact is SafetyContact => contact &&
    ['id', 'name', 'email', 'phone'].every(key => typeof contact[key] === 'string') &&
    (contact.friendId === undefined || typeof contact.friendId === 'string') &&
    ['location', 'sos', 'checkIn'].every(key => typeof contact[key] === 'boolean'));
}

export function writeSafetyContacts(owner: string, contacts: SafetyContact[]) {
  localStorage.setItem(contactsKey(owner), JSON.stringify(contacts));
}

interface ContactPicker {
  select(fields: string[], options: { multiple: false }): Promise<{
    name?: string[]; email?: string[]; tel?: string[];
  }[]>;
}

export function safetyContactPicker() {
  if (!window.isSecureContext || window.top !== window) return undefined;
  return (navigator as Navigator & { contacts?: ContactPicker }).contacts;
}

export async function readSafetyVCard(file: File) {
  if (file.size > 512_000) throw new Error('Contact file too large');
  const lines = (await file.text()).trim().replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!/^BEGIN:VCARD$/i.test(lines[0]) || !/^END:VCARD$/i.test(lines.at(-1) ?? '') ||
      lines.filter(line => /^BEGIN:VCARD$/i.test(line)).length !== 1 ||
      lines.filter(line => /^END:VCARD$/i.test(line)).length !== 1) {
    throw new Error('Expected a single vCard');
  }
  const values = { name: '', email: '', phone: '' };
  for (const line of lines) {
    const match = /^(?:[\w-]+\.)?(FN|EMAIL|TEL)(?:;[^:]*)?:(.*)$/i.exec(line);
    if (!match) continue;
    const key = match[1].toUpperCase() === 'FN' ? 'name' : match[1].toUpperCase() === 'EMAIL' ? 'email' : 'phone';
    const value = match[2].replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim();
    if (!values[key]) values[key] = key === 'phone' ? value.replace(/^tel:/i, '') : value;
  }
  if (!values.name || !(values.email || values.phone)) throw new Error('Not enough contact details');
  return { name: values.name.slice(0, 100), email: values.email.length <= 200 ? values.email : '',
    phone: values.phone.length <= 25 ? values.phone : '' };
}

export async function safetyFix(): Promise<{ url: string; timestamp: number; accuracy: number }> {
  if (await devicePermission('geolocation') === 'denied') throw new Error(LOCATION_SETTINGS_HELP);
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new Error('Geolocation unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords, timestamp }) => {
      const { latitude, longitude, accuracy } = coords;
      if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
          accuracy < 0 || Date.now() - timestamp > 30_000) {
        reject(new Error('Invalid position'));
        return;
      }
      const query = encodeURIComponent(latitude.toFixed(5) + ',' + longitude.toFixed(5));
      rememberDevicePermission('geolocation', 'granted');
      resolve({ url: 'https://www.google.com/maps/search/?api=1&query=' + query, timestamp, accuracy });
    }, error => {
      if (error.code !== 1) { reject(error); return; }
      rememberDevicePermission('geolocation', 'denied');
      reject(new Error(LOCATION_SETTINGS_HELP));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
  });
}

export function safetyEmail(email: string, subject: string, body: string) {
  return 'mailto:' + encodeURIComponent(email).replace('%40', '@') +
    '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}
