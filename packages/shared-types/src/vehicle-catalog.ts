import type { RoadVehicleProfile } from './journey-camera';

const vinfastVF3Source = 'https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf3';

export interface VehicleCatalogEntry {
  id: string;
  label: string;
  brand: string;
  type: 'motorbike' | 'car';
  source: string;
  aliases: readonly string[];
  photoLabels: readonly string[];
  profile: RoadVehicleProfile;
}

export const vehicleCatalog: readonly VehicleCatalogEntry[] = [
  {
    id: 'vinfast-vf3', label: 'VinFast VF 3', brand: 'VinFast', type: 'car',
    source: vinfastVF3Source,
    aliases: ['vf 3', 'vf3'],
    photoLabels: ['vinfast vf 3', 'vinfast vf3', 'vf 3', 'vf3'],
    profile: { catalog_id: 'vinfast-vf3', source_url: vinfastVF3Source,
      length_mm: 3190, width_mm: 1679, height_mm: 1652, engine: 'Điện · 30 kW · 110 Nm · RWD' },
  },
  {
    id: 'yamaha-nouvo-gp-2015', label: 'Yamaha Nouvo FI GP 2015', brand: 'Yamaha Nouvo',
    source: 'https://global.yamaha-motor.com/news/2014/1028/nouvo-sx.html', type: 'motorbike',
    aliases: ['nouvo', 'nouvo gp', 'nouvo fi gp', '2xc1'],
    photoLabels: ['nouvo gp', 'nouvo fi gp', '2xc1'],
    profile: { variant: 'FI GP', model_code: '2XC1', model_year: 2015, displacement_cc: 125,
      engine: 'FI · làm mát bằng dung dịch', catalog_id: 'yamaha-nouvo-gp-2015' },
  },
  {
    id: 'yamaha-janus-125-2024', label: 'Yamaha Janus 125 2024', brand: 'Yamaha Janus',
    source: 'https://yamaha-motor.com.vn/tin-tuc/so-sanh-yamaha-janus-va-yamaha-janus-125-hoan-toan-moi/', type: 'motorbike',
    aliases: ['janus', 'janus 125', 'janus 125 2024'],
    photoLabels: ['janus 125 2024'],
    profile: { model_year: 2024, length_mm: 1850, width_mm: 705, height_mm: 1120, displacement_cc: 125,
      engine: '4 kỳ · làm mát bằng không khí', catalog_id: 'yamaha-janus-125-2024' },
  },
  {
    id: 'vinfast-evo-grand', label: 'VinFast Evo Grand', brand: 'VinFast',
    source: 'https://vinfastauto.com/vn_vi/xe-may-dien-evo-grand', type: 'motorbike',
    aliases: ['evo grand'], photoLabels: [],
    profile: { variant: 'Evo Grand', length_mm: 1856, width_mm: 683, height_mm: 1133,
      engine: 'Điện · LFP · 2.250 W tối đa', catalog_id: 'vinfast-evo-grand' },
  },
  {
    id: 'vinfast-evo-grand-lite', label: 'VinFast Evo Grand Lite', brand: 'VinFast',
    source: 'https://vinfastauto.com/vn_vi/xe-may-dien-evo-grand-lite', type: 'motorbike',
    aliases: ['evo grand lite'], photoLabels: ['evo grand lite'],
    profile: { variant: 'Evo Grand Lite', length_mm: 1856, width_mm: 683, height_mm: 1133,
      engine: 'Điện · LFP · 1.900 W tối đa', catalog_id: 'vinfast-evo-grand-lite' },
  },
];

export interface VehicleIdentityResult {
  matches: VehicleCatalogEntry[];
  identified: string | null;
  evidence: 'photo-text' | 'photo-reference' | 'model-name' | 'none';
  sourceStatus: 'manufacturer' | 'catalog' | 'none';
}

export function normalizeVehicleName(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/gu, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function vehicleManufacturerLink(value: string | undefined): string | undefined {
  if (!value) return;
  if (value === vinfastVF3Source) return value;
  const allowed = /^https:\/\/(?:www\.honda\.com\.vn\/(?:xe-may\/san-pham\/[a-z0-9-]+(?:\?category=\d{1,3}(?:&version=\d{1,4})?|\?version=\d{1,4})?|o-to\/chi-tiet\/\d+)|yamaha-motor\.com\.vn\/xe\/[a-z0-9-]+\/|www\.toyota\.com\.vn\/tin-tuc\/thong-tin-bo-tro\/(?:thong-so-ky-thuat-toyotavios-42966|mua-xe-veloz-43376))$/u;
  return allowed.test(value) ? value : undefined;
}

const includesPhrase = (text: string, phrase: string) => (' ' + text + ' ').includes(' ' + phrase + ' ');

export function vehicleCandidates(value: string, type: VehicleCatalogEntry['type'], evidence: 'model-name' | 'photo-text' = 'model-name'): VehicleIdentityResult {
  const text = normalizeVehicleName(value);
  const shortened = text.replace(/^(yamaha|vinfast|vin fast) /, '');
  const years: string[] = text.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  const candidates = vehicleCatalog.filter(entry => entry.type === type);
  const vf3Trim = evidence === 'model-name' && type === 'car' ? shortened.match(/^vf ?3 (eco|plus)$/u)?.[1] : undefined;
  const vf3 = vf3Trim && candidates.find(entry => entry.id === 'vinfast-vf3');
  if (vf3 && vf3Trim) {
    const variant = vf3Trim === 'eco' ? 'Eco' : 'Plus';
    const entry = { ...vf3, label: vf3.label + ' ' + variant, profile: { ...vf3.profile, variant } };
    return { matches: [entry], identified: entry.id, evidence, sourceStatus: 'manufacturer' };
  }
  const exact = candidates.filter(entry => {
    if (evidence === 'photo-text') return entry.photoLabels.some(label => includesPhrase(text, label));
    // A bare Yamaha family name can cover multiple years or editions.
    return text === normalizeVehicleName(entry.label) || entry.aliases.slice(entry.id.startsWith('yamaha') ? 1 : 0).includes(shortened);
  });
  if (exact.length === 1) return { matches: exact, identified: exact[0].id, evidence, sourceStatus: 'catalog' };
  const possible = exact.length ? exact : candidates.filter(entry => {
    if (entry.profile.model_year && years.length && !years.includes(String(entry.profile.model_year))) return false;
    if (entry.id === 'yamaha-nouvo-gp-2015' && /\b(?:rc|std|1db1|135|lx)\b/u.test(text)) return false;
    if (entry.id === 'vinfast-evo-grand-lite' && evidence === 'photo-text' &&
      includesPhrase(text, 'evo grand') && !/\bevo grand (?:neo|pro|max|ii|limited|premia|2)\b/u.test(text)) return true;
    if (entry.id === 'vinfast-evo-grand' && /\bevo grand (?:lite|neo|pro|max|ii|limited|premia|2)\b/u.test(text)) return false;
    return entry.aliases.some(alias => includesPhrase(text, alias));
  });
  return { matches: possible, identified: null, evidence: possible.length ? evidence : 'none', sourceStatus: possible.length ? 'catalog' : 'none' };
}
