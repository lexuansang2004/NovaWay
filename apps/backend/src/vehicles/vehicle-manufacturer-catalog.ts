import { Injectable } from '@nestjs/common';
import { load, type CheerioAPI } from 'cheerio';
import {
  normalizeVehicleName, type RoadVehicleProfile, type VehicleCatalogEntry, type VehicleIdentityResult,
} from '@novaway/shared-types';

type VehicleType = VehicleCatalogEntry['type'];
type Evidence = 'model-name' | 'photo-text';
type Maker = 'Honda' | 'Yamaha' | 'Toyota';
type Product = { maker: Maker; type: VehicleType; label: string; url: URL };
type Variant = { entry: VehicleCatalogEntry; read: () => Promise<RoadVehicleProfile | null> };
type Directory = { maker: Maker; type: VehicleType; url: string; link: string; label: string };

const directories: Directory[] = [
  { maker: 'Honda', type: 'motorbike', url: 'https://www.honda.com.vn/xe-may/san-pham',
    link: 'a.category-item-content', label: 'h3' },
  { maker: 'Honda', type: 'car', url: 'https://www.honda.com.vn/o-to/san-pham',
    link: 'a.homepage-product-slide-tab', label: '.homepage-product-slide-tab-name' },
  { maker: 'Yamaha', type: 'motorbike', url: 'https://yamaha-motor.com.vn/xe/',
    link: 'a.submenu-item__link', label: '.submenu-item__name' },
];
const vios = 'https://www.toyota.com.vn/tin-tuc/thong-tin-bo-tro/thong-so-ky-thuat-toyotavios-42966';
const veloz = 'https://www.toyota.com.vn/tin-tuc/thong-tin-bo-tro/mua-xe-veloz-43376';
const productHosts = new Set(['www.honda.com.vn', 'yamaha-motor.com.vn', 'www.toyota.com.vn']);
const empty: VehicleIdentityResult = { matches: [], identified: null, evidence: 'none', sourceStatus: 'none' };
const dimensionLabel = /dai x rong x cao/u;
const engineLabel = /^(?:loai dong co|kieu dong co)/u;
const displacementLabel = /^dung tich (?:xy|xi) lanh/u;

function words(value: string): string {
  return normalizeVehicleName(value).replace(/(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])/gu, ' ')
    .replace(/\bairblade\b/gu, 'air blade').replace(/\bphien ban\s+/gu, '').replace(/\s+/gu, ' ').trim();
}
function name(value: string): string {
  return words(value).replace(/^(honda|yamaha|toyota)\s+/u, '');
}
function includesPhrase(text: string, phrase: string): boolean {
  return (' ' + text + ' ').includes(' ' + phrase + ' ');
}
function makerName(maker: Maker, value: string): string {
  const clean = value.replace(/\s+/gu, ' ').trim();
  return new RegExp('^' + maker + '\\s', 'iu').test(clean) ? clean : maker + ' ' + clean;
}
function millis(value: string): number {
  return Number(value.replace(/[.,]/gu, ''));
}
function dimensions(value: string): Pick<RoadVehicleProfile, 'length_mm' | 'width_mm' | 'height_mm'> | undefined {
  const full = value.trim().match(/^(\d{3,4}|\d[.,]\d{3})\s*(?:mm)?\s*[x×]\s*(\d{3,4}|\d[.,]\d{3})\s*(?:mm)?\s*[x×]\s*(\d{3,4}|\d[.,]\d{3})\s*(?:mm)?$/iu);
  if (!full) return;
  const [length_mm, width_mm, height_mm] = full.slice(1).map(millis);
  if (length_mm >= 600 && length_mm <= 12000 && width_mm >= 300 && width_mm <= 3000 && height_mm >= 400 && height_mm <= 4000) {
    return { length_mm, width_mm, height_mm };
  }
}
function profile(read: (label: RegExp) => string): RoadVehicleProfile | null {
  const size = dimensions(read(dimensionLabel));
  const capacity = read(displacementLabel).match(/^\s*(\d[.,]\d{3}|\d+(?:[.,]\d{1,2})?)(?:\s*(?:cc|cm3|cm³))?\s*$/iu)?.[1];
  const cc = capacity && Math.round(/^[1-9][,.]\d{3}$/u.test(capacity) ? millis(capacity) : Number(capacity.replace(',', '.')));
  const engine = read(engineLabel).trim().replace(/\s+/gu, ' ');
  const details = { ...size, ...(cc && cc >= 1 && cc <= 10000 ? { displacement_cc: cc } : {}),
    ...(engine.length <= 80 && engine ? { engine } : {}) };
  return Object.keys(details).length ? details : null;
}
function permittedLink(href: string, base: URL, path: RegExp): URL | undefined {
  try {
    const url = new URL(href, base);
    if (url.origin !== base.origin || url.username || url.password || !path.test(url.pathname)) return;
    url.hash = '';
    for (const field of [...url.searchParams.keys()]) {
      if (field !== 'category' || !/^\d{1,3}$/u.test(url.searchParams.get(field) ?? '')) url.searchParams.delete(field);
    }
    return url;
  } catch { return; }
}
function productAliases(product: Product): string[] {
  const label = name(product.label);
  const base = product.label.split(/\s+(?=\d+\s*[a-z]*\/)|\s+hoàn toàn mới|\s+phiên bản/iu)[0];
  const aliases = [label, name(base)];
  if (label.startsWith('air blade')) aliases.push('air blade', 'ab');
  if (label.startsWith('sh mode')) aliases.push('sh mode');
  if (label.startsWith('lead abs')) aliases.push('lead');
  if (label.startsWith('janus ')) aliases.push('janus', 'janus 125');
  if (label === 'exciter') aliases.push('exciter 150', 'exciter 155');
  return [...new Set(aliases.filter(Boolean))];
}
function score(product: Product, text: string, evidence: Evidence): number {
  const model = name(text);
  const explicitMaker = words(text).split(' ')[0];
  if (evidence === 'model-name' && /^(honda|yamaha|toyota|vinfast|suzuki|ford|hyundai|kia|mazda|mitsubishi|sym|piaggio|vespa)$/u.test(explicitMaker)
    && explicitMaker !== product.maker.toLowerCase()) return 0;
  return Math.max(0, ...productAliases(product).map(alias => {
    if (evidence === 'photo-text') {
      return alias.length >= 3 && includesPhrase(words(text), alias) ? alias.length : 0;
    }
    return model === alias ? 100 + alias.length : model.startsWith(alias + ' ') ? alias.length : 0;
  }));
}
function variantLabel(product: Product, trim: string): string {
  const isFullModel = productAliases(product).some(alias => name(trim).startsWith(alias + ' '));
  return makerName(product.maker, isFullModel ? trim : [product.label, trim].filter(Boolean).join(' '));
}
function variant(product: Product, label: string, source: URL, suffix: string, read: Variant['read']): Variant {
  const slug = product.url.pathname.split('/').filter(Boolean).at(-1);
  const id = ['oem', product.maker.toLowerCase(), slug, suffix].filter(Boolean).join('-');
  return { entry: { id, label, type: product.type, source: source.href, brand: product.maker,
    aliases: [], photoLabels: [], profile: {} }, read };
}

@Injectable()
export class VehicleManufacturerCatalog {
  private readonly pages = new Map<string, { expires: number; request: Promise<CheerioAPI | null> }>();
  private fetching = 0;

  private async fetch(url: URL): Promise<CheerioAPI | null> {
    if (url.protocol !== 'https:' || !productHosts.has(url.host) || this.fetching >= 8) return null;
    this.fetching++;
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4500) });
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body) return null;
      const chunks: Buffer[] = [];
      let size = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 850_000) { await reader.cancel(); return null; }
        chunks.push(Buffer.from(value));
      }
      return load(Buffer.concat(chunks).toString('utf8'));
    } catch { return null; }
    finally { this.fetching--; }
  }

  private page(url: URL): Promise<CheerioAPI | null> {
    const key = url.href;
    const existing = this.pages.get(key);
    if (existing && existing.expires > Date.now()) return existing.request;
    if (this.pages.size >= 96) {
      const oldest = this.pages.keys().next().value as string;
      this.pages.delete(oldest);
    }
    const entry = { expires: Date.now() + 20_000, request: this.fetch(url) };
    this.pages.set(key, entry);
    void entry.request.then(page => { if (page) entry.expires = Date.now() + 6 * 60 * 60 * 1000; });
    return entry.request;
  }

  private async products(directory: Directory): Promise<Product[]> {
    const base = new URL(directory.url);
    const page = await this.page(base);
    if (!page) return [];
    const path = directory.maker === 'Yamaha' ? /^\/xe\/[a-z0-9-]+\/$/u :
      directory.type === 'car' ? /^\/o-to\/chi-tiet\/\d+$/u : /^\/xe-may\/san-pham\/[a-z0-9-]+$/u;
    const products = new Map<string, Product>();
    for (const link of page(directory.link).toArray()) {
      const label = page(link).find(directory.label).first().text().trim();
      const url = permittedLink(page(link).attr('href') ?? '', base, path);
      if (label && label.length <= 85 && url && !products.has(url.pathname)) {
        products.set(url.pathname, { maker: directory.maker, type: directory.type, label, url });
      }
    }
    return [...products.values()];
  }

  private bikeProfile(page: CheerioAPI, row: string, title: string, value: string): RoadVehicleProfile | null {
    return profile(pattern => {
      const match = page(row).toArray().find(item => pattern.test(words(page(item).find(title).first().text())));
      return match ? page(match).find(value).first().text().trim() : '';
    });
  }

  private async hondaBike(product: Product, page: CheerioAPI): Promise<Variant[]> {
    const options = page('select[name="version"]').first().find('option[data-index]').toArray();
    const variants = options.flatMap(option => {
      const version = page(option).attr('value') ?? '';
      if (!/^\d{1,4}$/u.test(version)) return [];
      const url = new URL(product.url);
      url.searchParams.set('version', version);
      return [variant(product, variantLabel(product, page(option).text().trim()), url, version, async () => {
        const spec = await this.page(url);
        if (!spec) return null;
        const marker = spec('a[href*="/xe-may/so-sanh"][href*="version="]').first().attr('href');
        if (!marker || new URL(marker, url).searchParams.get('version') !== version) return null;
        return this.bikeProfile(spec, '.spec-item', '.spec-item-label', '.spec-item-value');
      })];
    });
    return variants.length ? variants : [variant(product, makerName(product.maker, product.label), product.url, '', async () =>
      this.bikeProfile(page, '.spec-item', '.spec-item-label', '.spec-item-value'))];
  }

  private hondaCar(product: Product, page: CheerioAPI): Variant[] {
    return page('select#selectColumn option').toArray().flatMap(option => {
      const column = page(option).attr('value') ?? '';
      if (!/^\d{1,2}$/u.test(column)) return [];
      return [variant(product, variantLabel(product, page(option).text().trim()), product.url, column, async () =>
        profile(pattern => {
          const row = page('tr.child-row').toArray().find(item => pattern.test(words(page(item).find('td').first().text())));
          if (!row) return '';
          const cells = page(row).find('td.col-data');
          return (cells.filter('[data-version-col="' + column + '"]').first().text() || cells.filter('[data-version-col="all"]').first().text()).trim();
        }))];
    });
  }

  private yamahaBike(product: Product, page: CheerioAPI): Variant[] {
    const variants = new Map<string, Variant>();
    const make = (url: URL, label: string) => {
      const edition = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
      const candidate = variant({ ...product, url }, makerName(product.maker, label), url, '', async () => {
        const spec = await this.page(url);
        return spec ? this.bikeProfile(spec, '#thong-so-ky-thuat li', 'p.lttl', 'p.text') : null;
      });
      variants.set(edition, candidate);
    };
    const title = page('h1.ttl').first().text().trim();
    if (title) make(product.url, title);
    for (const link of page('ul.cate-list a.prod-link[href]').toArray()) {
      const title = page(link).text().trim();
      const url = permittedLink(page(link).attr('href') ?? '', product.url, /^\/xe\/[a-z0-9-]+\/$/u);
      if (!url || !title || url.href === product.url.href) continue;
      const edition = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
      const label = edition.replace(/-[a-z][a-z0-9]{3,5}(?:-\d)?$/iu, '').replace(/-/gu, ' ');
      if (label && !variants.has(edition)) make(url, label.length > title.length ? label : title);
    }
    return [...variants.values()];
  }

  private async variants(product: Product): Promise<Variant[]> {
    const page = await this.page(product.url);
    if (!page) return [];
    if (product.maker === 'Yamaha') return this.yamahaBike(product, page);
    if (product.maker === 'Honda') return product.type === 'car' ? this.hondaCar(product, page) : this.hondaBike(product, page);
    if (product.url.href === veloz) return ['CVT', 'CVT Top'].map((trim, index) =>
      variant(product, 'Toyota Veloz Cross ' + trim, product.url, String(index + 1), async () =>
        profile(pattern => page('table tr').toArray().map(row => page(row).find('td').map((_, cell) =>
          page(cell).text().trim()).get()).find(cells => pattern.test(words(cells[0] ?? '')) ||
            (pattern === engineLabel && words(cells[0] ?? '') === 'dong co'))?.[1] ?? '')));
    return [variant(product, 'Toyota Vios', product.url, '', async () => {
      const description = page('meta[name="description"]').attr('content') ?? '';
      const match = description.match(/kích thước tổng thể\s+([\d.,]+\s*x\s*[\d.,]+\s*x\s*[\d.,]+\s*mm).*kiểu động cơ\s+([A-Z0-9-]{3,16}),\s+dung tích\s*\(cc\)\s*(\d{1,2}[.,]\d{3}|\d{3,4})(?!\d)/iu);
      if (!match) return null;
      return profile(pattern => pattern === dimensionLabel ? match[1] : pattern === engineLabel ? match[2] : match[3]);
    })];
  }

  async identify(text: string, type: VehicleType, evidence: Evidence, candidateId?: string): Promise<VehicleIdentityResult> {
    const input = name(text);
    if (input.length < 3) return empty;
    const explicitMaker = evidence === 'model-name' ? words(text).split(' ')[0] : '';
    const selected = directories.filter(directory => directory.type === type &&
      (!['honda', 'yamaha', 'toyota'].includes(explicitMaker) || directory.maker.toLowerCase() === explicitMaker));
    const products = (await Promise.all(selected.map(directory => this.products(directory)))).flat();
    if (type === 'car') products.push(
      { maker: 'Toyota', type, label: 'Vios', url: new URL(vios) },
      { maker: 'Toyota', type, label: 'Veloz Cross', url: new URL(veloz) },
    );
    const scored = products.map(product => ({ product, score: score(product, text, evidence) })).filter(item => item.score > 0);
    if (!scored.length) return empty;
    const best = Math.max(...scored.map(item => item.score));
    const eligible = scored.filter(item => item.score >= best - (evidence === 'photo-text' ? 3 : 0)).slice(0, 3);
    const variants = (await Promise.all(eligible.map(item => this.variants(item.product)))).flat();
    const distinct = [...new Map(variants.map(item => [item.entry.id, item])).values()];
    const mentionedYear = input.match(/\b(?:19|20)\d{2}\b/u)?.[0];
    const byYear = mentionedYear ? distinct.filter(item => includesPhrase(name(item.entry.label), mentionedYear)) : distinct;
    const exact = byYear.filter(({ entry }) => candidateId ? entry.id === candidateId :
      evidence === 'model-name' ? name(entry.label) === input :
        name(entry.label).length >= 8 && includesPhrase(words(text), name(entry.label)));
    if (exact.length === 1) {
      const { entry, read } = exact[0];
      const details = await read();
      if (details && Object.keys(details).length) {
        const year = name(entry.label).match(/\b(?:19|20)\d{2}\b/u)?.[0];
        const label = entry.label.slice(0, 100);
        const result = { ...entry, label, profile: { ...details, variant: label.slice(0, 60), catalog_id: entry.id, source_url: entry.source,
          ...(year ? { model_year: Number(year) } : {}) } };
        return { matches: [result], identified: entry.id, evidence, sourceStatus: 'manufacturer' };
      }
    }
    if (candidateId) return empty;
    const matching = evidence === 'model-name' ? byYear.filter(item => name(item.entry.label).startsWith(input + ' ')) :
      this.photoSuggestions(byYear, text);
    const suggestions = exact.length ? exact : matching.length ? matching : byYear;
    const matches = suggestions.slice(0, 10).map(item => item.entry);
    return matches.length ? { matches, identified: null, evidence, sourceStatus: 'manufacturer' } : empty;
  }

  private photoSuggestions(variants: Variant[], text: string): Variant[] {
    const observed = words(text);
    const scores = variants.map(item => {
      const parts = name(item.entry.label).split(' ');
      while (parts.length && !includesPhrase(observed, parts.join(' '))) parts.pop();
      return { item, length: parts.join(' ').length };
    });
    const best = Math.max(0, ...scores.map(item => item.length));
    return best > 0 ? scores.filter(item => item.length === best).map(item => item.item) : [];
  }
}
