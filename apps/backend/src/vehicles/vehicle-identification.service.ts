import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { vehicleCatalog, vehicleCandidates, type VehicleCatalogEntry, type VehicleIdentityResult } from '@novaway/shared-types';
import { DocumentProcessor } from '../vehicle-access/document-processor';
import { IdentifyVehicleDto } from './dto/identify-vehicle.dto';
import { VehicleManufacturerCatalog } from './vehicle-manufacturer-catalog';
import { matchVehicleReference } from './vehicle-visual-reference';

const brochure = 'https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dw44c8ddc8/Document/Vinfast_EvoGrand_Brochure_FA_2025-07.pdf';

function readProgram(command: string, args: string[], input: Buffer): Promise<string> {
  return new Promise(resolve => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, OMP_THREAD_LIMIT: '1' },
    });
    let output = '';
    const finish = (text: string) => { clearTimeout(timer); resolve(text); };
    const timer = setTimeout(() => { child.kill(); finish(''); }, 6500);
    child.once('error', () => finish(''));
    child.stdout.setEncoding('utf8').on('data', (data: string) => {
      output += data;
      if (output.length > 24000) { child.kill(); finish(''); }
    });
    child.once('close', status => finish(status === 0 ? output : ''));
    child.stdin.on('error', () => finish(''));
    child.stdin.end(input);
  });
}

export function readEvoProfile(text: string, entry: VehicleCatalogEntry): VehicleCatalogEntry | null {
  if (!text.includes('Evo Grand Lite') || !text.includes('Evo Grand') || !text.includes('LFP')) return null;
  const dimensions = text.match(/Dài\s*x\s*Rộng\s*x\s*Cao\s*\(mm\)\s*(\d{3,4})\s*x\s*(\d{3,4})\s*x\s*(\d{3,4})\s*(\d{3,4})\s*x\s*(\d{3,4})\s*x\s*(\d{3,4})/u);
  const watts = text.match(/Công\s*suất\s*tối\s*đa\s*(\d{3,4})\s*W\s*(\d{3,4})\s*W/u);
  if (!dimensions || !watts) return null;
  const lite = entry.id === 'vinfast-evo-grand-lite';
  const [length_mm, width_mm, height_mm] = dimensions.slice(lite ? 1 : 4, lite ? 4 : 7).map(Number);
  const power = Number(watts[lite ? 1 : 2]);
  if (length_mm < 600 || width_mm < 300 || height_mm < 400 || power < 500) return null;
  return { ...entry, source: brochure + '#page=4', profile: { ...entry.profile, length_mm, width_mm, height_mm,
    engine: 'Điện · LFP · ' + new Intl.NumberFormat('vi-VN').format(power) + ' W tối đa',
  } };
}

@Injectable()
export class VehicleIdentificationService {
  private recognizing = false;
  private source?: { expires: number; request: Promise<string> };

  constructor(private readonly photos: DocumentProcessor, private readonly manufacturers: VehicleManufacturerCatalog) {}

  private officialBrochure(): Promise<string> {
    if (this.source && this.source.expires > Date.now()) return this.source.request;
    const entry = { expires: Date.now() + 30000, request: this.fetchBrochure() };
    this.source = entry;
    void entry.request.then(text => { if (text) entry.expires = Date.now() + 86400000; });
    return entry.request;
  }

  private async fetchBrochure(): Promise<string> {
    try {
      const response = await fetch(brochure, { redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf') || !response.body) return '';
      const reader = response.body.getReader();
      const pieces: Buffer[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1500000) { await reader.cancel(); return ''; }
        pieces.push(Buffer.from(value));
      }
      const pdf = Buffer.concat(pieces);
      if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) return '';
      return await readProgram(process.env.NOVAWAY_PDFTOTEXT_BINARY || 'pdftotext',
        ['-f', '4', '-l', '4', '-layout', '-enc', 'UTF-8', '-', '-'], pdf);
    } catch { return ''; }
  }

  private async readPhoto(photo: string, type: IdentifyVehicleDto['type']): Promise<{ text: string; visualId?: string }> {
    if (!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/u.test(photo)) {
      throw new BadRequestException('Cần ảnh xe JPEG đã xử lý.');
    }
    if (this.recognizing) throw new ServiceUnavailableException({ error_code: 'VEHICLE_PHOTO_LOOKUP_BUSY', message: 'Bộ đọc ảnh đang xử lý. Hãy thử lại.' });
    this.recognizing = true;
    try {
      const clean = await this.photos.process(photo.slice('data:image/jpeg;base64,'.length));
      try {
        const program = process.env.NOVAWAY_VEHICLE_OCR_BINARY || 'tesseract';
        const args = ['stdin', 'stdout', '-l', 'eng', '--dpi', '180', '--psm'];
        const sparse = await readProgram(program, [...args, '11'], clean);
        if (vehicleCandidates(sparse, type, 'photo-text').identified) return { text: sparse };
        const block = await readProgram(program, [...args, '6'], clean);
        const text = [sparse, block].filter(Boolean).join('\n');
        const visualId = type === 'car' && !vehicleCandidates(text, type, 'photo-text').matches.length
          ? await matchVehicleReference(clean, readProgram) : undefined;
        return { text, visualId };
      } finally { clean.fill(0); }
    }
    finally { this.recognizing = false; }
  }

  async identify(dto: IdentifyVehicleDto): Promise<VehicleIdentityResult> {
    const model = dto.model?.trim();
    if (Boolean(model) === Boolean(dto.vehicle_photo)) throw new BadRequestException('Hãy cung cấp tên dòng hoặc ảnh xe.');
    if (!model && dto.candidate_id) throw new BadRequestException('Hãy cung cấp tên phiên bản đã chọn.');
    const photo = model ? undefined : await this.readPhoto(dto.vehicle_photo!, dto.type);
    const text = model || photo?.text || '';
    const evidence = model ? 'model-name' : 'photo-text';
    const visual = vehicleCatalog.find(entry => entry.id === photo?.visualId && entry.type === dto.type);
    if (visual) {
      const result = vehicleCandidates(visual.label, dto.type);
      return { ...result, evidence: 'photo-reference', sourceStatus: 'manufacturer' };
    }
    const result = vehicleCandidates(text, dto.type, evidence);
    const exact = result.matches.find(entry => entry.id === result.identified);
    if (!dto.candidate_id && exact) {
      if (!exact.id.startsWith('vinfast-evo-grand')) return result;
      const live = readEvoProfile(await this.officialBrochure(), exact);
      return live ? { ...result, matches: [live], sourceStatus: 'manufacturer' } : result;
    }
    if (!dto.candidate_id && result.matches.some(entry => entry.id.startsWith('vinfast-'))) return result;
    const official = await this.manufacturers.identify(text, dto.type, evidence, dto.candidate_id);
    return dto.candidate_id || official.matches.length ? official : result;
  }
}
