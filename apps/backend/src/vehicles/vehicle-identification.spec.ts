import { vehicleCandidates, vehicleCatalog, vehicleManufacturerLink } from '@novaway/shared-types';
import { readEvoProfile } from './vehicle-identification.service';
import { VehicleManufacturerCatalog } from './vehicle-manufacturer-catalog';

describe('vehicle identification', () => {
  it('distinguishes near-identical VinFast versions and keeps phone OCR ambiguous if LITE is missing', () => {
    expect(vehicleCandidates('Evo Grand Lite', 'motorbike').identified).toBe('vinfast-evo-grand-lite');
    expect(vehicleCandidates('EVO GRAND LITE\n', 'motorbike', 'photo-text').identified).toBe('vinfast-evo-grand-lite');
    expect(vehicleCandidates('EVO GRAND', 'motorbike', 'photo-text')).toMatchObject({
      identified: null, matches: [
        { id: 'vinfast-evo-grand' }, { id: 'vinfast-evo-grand-lite' },
      ],
    });
    expect(vehicleCandidates('Evo Grand Pro', 'motorbike').identified).toBeNull();
    expect(vehicleCandidates('Evo Grand II', 'motorbike').matches).toHaveLength(0);
    expect(vehicleCandidates('Evo Grand Lite', 'car').matches).toHaveLength(0);
  });

  it('recognizes a named VF 3 as a car and returns verified common dimensions without assuming an edition', () => {
    const named = vehicleCandidates('VinFast VF3', 'car');
    const badge = vehicleCandidates('VINFAST\nVF 3', 'car', 'photo-text');
    expect(named.identified).toBe('vinfast-vf3');
    expect(badge.identified).toBe('vinfast-vf3');
    expect(badge.matches[0].profile).toMatchObject({ length_mm: 3190, width_mm: 1679, height_mm: 1652 });
    expect(badge.matches[0].profile.variant).toBeUndefined();
    expect(vehicleCandidates('VF 3', 'motorbike', 'photo-text').matches).toHaveLength(0);
    expect(vehicleCandidates('VinFast', 'car', 'photo-text').matches).toHaveLength(0);
  });

  it('reads each manufacturer brochure column without confirming the vehicle geometry', () => {
    const pdfText = [
      'Evo Grand Lite  Evo Grand',
      'Công suất tối đa  1900 W  2250 W',
      'Loại Pin   LFP    LFP',
      'Dài x Rộng x Cao (mm)   1856 x 683 x 1133    1856 x 683 x 1133',
    ].join('\n');
    const lite = vehicleCatalog.find(entry => entry.id === 'vinfast-evo-grand-lite')!;
    const grand = vehicleCatalog.find(entry => entry.id === 'vinfast-evo-grand')!;
    expect(readEvoProfile(pdfText, lite)?.profile).toMatchObject({ width_mm: 683, engine: expect.stringMatching(/1[.]?900 W/) });
    expect(readEvoProfile(pdfText, grand)?.profile.engine).toMatch(/2[.]?250 W/);
    expect(readEvoProfile(pdfText, lite)?.profile.geometry_confirmed).toBeUndefined();
    expect(readEvoProfile('Product page unavailable', grand)).toBeNull();
  });

  it('suggests the matching Air Blade family trim and fetches only the confirmed manufacturer edition', async () => {
    const selector = '<select name="version"><option value="85" data-index="0">Air Blade 160 Phiên bản Tiêu chuẩn</option>' +
      '<option value="93" data-index="1">Air Blade 125 Phiên bản Tiêu chuẩn</option></select>';
    const row = (title: string, value: string) => '<div class="spec-item"><div class="spec-item-label">' + title +
      '</div><div class="spec-item-value">' + value + '</div></div>';
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async input => {
      const url = new URL(String(input));
      const html = (body: string) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url.pathname === '/xe-may/san-pham') {
        return html('<a href="/xe-may/san-pham/air-blade-160125?category=2" class="category-item-content"><h3>Air Blade 160/125</h3></a>');
      }
      if (!url.searchParams.has('version')) return html(selector);
      if (url.searchParams.get('version') === '93') return html(
        '<a href="/xe-may/so-sanh?version=93"></a>' +
        row('Dài x Rộng x Cao', '1884 mm x 687 mm x 1085 mm') + row('Dung tích xy-lanh', '124,8 cm3') +
        row('Loại động cơ', 'Xăng, 4 kỳ'));
      return new Response('', { status: 404 });
    });
    try {
      const manufacturer = new VehicleManufacturerCatalog();
      const badge = await manufacturer.identify('HONDA AIR BLADE 160', 'motorbike', 'photo-text');
      expect(badge.identified).toBeNull();
      expect(badge.matches.map(item => item.id)).toEqual(['oem-honda-air-blade-160125-85']);
      const result = await manufacturer.identify('Honda Air Blade 125 Tiêu chuẩn', 'motorbike', 'model-name', 'oem-honda-air-blade-160125-93');
      expect(result.identified).toBe('oem-honda-air-blade-160125-93');
      expect(result.matches[0].profile).toMatchObject({ length_mm: 1884, width_mm: 687, height_mm: 1085, displacement_cc: 125 });
      expect(vehicleManufacturerLink(result.matches[0].source)).toEqual(result.matches[0].source);
      expect(vehicleManufacturerLink('https://www.honda.com.vn.attacker.test/')).toBeUndefined();
      expect((await manufacturer.identify('Honda Air Blade 125 2018', 'motorbike', 'model-name')).matches).toEqual([]);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
