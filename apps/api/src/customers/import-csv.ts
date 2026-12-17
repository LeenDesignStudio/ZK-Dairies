import { zoneForPoint, type ZoneShape } from '../whatsapp/zone.js';
import { normalizePhone } from '../whatsapp/phone.js';

const REQUIRED = ['name', 'phone', 'address', 'lat', 'lng', 'product', 'qty', 'slot', 'startDate'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 2000;
const ALREADY = 'This phone is already a customer';

export type CatalogProduct = {
  id: string;
  name: string;
  unit: string;
  active: boolean;
};

export type ImportReady = {
  row: number;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  whatsappOptIn: boolean;
  label: string;
  address: string;
  lat: string;
  lng: string;
  instructions: string | null;
  zoneId: string;
  zoneName: string;
  productId: string;
  productLabel: string;
  qtyPerDay: number;
  slot: 'MORNING' | 'EVENING';
  startDate: string;
};

export type ImportIssue = {
  row: number;
  phone: string;
  message: string;
};

export type ImportPlan = {
  ready: ImportReady[];
  errors: ImportIssue[];
  /** Rows whose phone is already a customer. They are left as they are. */
  existing: ImportIssue[];
};

export type ImportCatalog = {
  zones: readonly ZoneShape[];
  products: readonly CatalogProduct[];
  phones: ReadonlySet<string>;
  /** First start date that is still before the slot cut-off. Left out means any date. */
  earliest?: Readonly<Record<'MORNING' | 'EVENING', string>>;
};

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ',') {
      row.push(cell);
      cell = '';
      continue;
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') {
        index += 1;
      }
      row.push(cell);
      cell = '';
      if (row.some((value) => value.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      continue;
    }
    cell += char;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.trim().length > 0)) {
      rows.push(row);
    }
  }
  return rows;
}

/** A local number such as 0300 1234567 becomes +92 300 1234567. */
export function importPhone(raw: string): string {
  const phone = normalizePhone(raw);
  return /^\+03\d{9}$/.test(phone) ? `+92${phone.slice(2)}` : phone;
}

function fileError(message: string): ImportPlan {
  return { ready: [], errors: [{ row: 1, phone: '', message }], existing: [] };
}

export function planImport(text: string, catalog: ImportCatalog): ImportPlan {
  const table = parseCsv(text);
  const header = table[0];
  if (!header) {
    return fileError('The file has no customers');
  }
  const columns = new Map<string, number>();
  header.forEach((name, index) => {
    const key = name.trim().toLowerCase();
    if (key.length > 0 && !columns.has(key)) {
      columns.set(key, index);
    }
  });
  const missing = REQUIRED.filter((name) => !columns.has(name.toLowerCase()));
  if (missing.length > 0) {
    return fileError(`The file needs these columns: ${REQUIRED.join(', ')}`);
  }
  const data = table.slice(1);
  if (data.length === 0) {
    return fileError('The file has no customers');
  }
  if (data.length > MAX_ROWS) {
    return fileError('The file has more than 2000 customers. Split it and import again.');
  }
  const ready: ImportReady[] = [];
  const errors: ImportIssue[] = [];
  const existing: ImportIssue[] = [];
  const seen = new Set<string>();
  data.forEach((cells, index) => {
    const line = index + 2;
    const value = (name: string): string => {
      const at = columns.get(name);
      return at === undefined ? '' : (cells[at] ?? '').trim();
    };
    const parsed = readRow(line, value, catalog, seen);
    if ('message' in parsed) {
      const issue = { row: line, phone: value('phone'), message: parsed.message };
      (parsed.message === ALREADY ? existing : errors).push(issue);
      return;
    }
    seen.add(parsed.phone);
    ready.push(parsed);
  });
  return { ready, errors, existing };
}

function readRow(
  line: number,
  value: (name: string) => string,
  catalog: ImportCatalog,
  seen: ReadonlySet<string>,
): ImportReady | { row: number; message: string } {
  const name = value('name');
  if (name.length === 0) {
    return { row: line, message: 'Name is required' };
  }
  const phone = importPhone(value('phone'));
  const digits = phone.slice(1);
  if (digits.length < 10 || digits.length > 15) {
    return { row: line, message: 'Phone needs a full number' };
  }
  if (seen.has(phone)) {
    return { row: line, message: 'This phone is already in the file' };
  }
  if (catalog.phones.has(phone)) {
    return { row: line, message: ALREADY };
  }
  const address = value('address');
  if (address.length === 0) {
    return { row: line, message: 'Address is required' };
  }
  const lat = Number(value('lat'));
  const lng = Number(value('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { row: line, message: 'Latitude and longitude are required' };
  }
  const language = languageOf(value('language'));
  if (!language) {
    return { row: line, message: 'Language must be EN or UR' };
  }
  const whatsapp = flagOf(value('whatsapp'));
  if (whatsapp === null) {
    return { row: line, message: 'WhatsApp must be yes or no' };
  }
  const qty = Number(value('qty'));
  if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
    return { row: line, message: 'Quantity must be from 1 to 10' };
  }
  const slot = slotOf(value('slot'));
  if (!slot) {
    return { row: line, message: 'Slot must be MORNING or EVENING' };
  }
  const startDate = value('startdate');
  if (!DATE.test(startDate)) {
    return { row: line, message: 'Start date must be YYYY-MM-DD' };
  }
  if (catalog.earliest && startDate < catalog.earliest[slot]) {
    return { row: line, message: `Start date is before the cut-off. The first date is ${catalog.earliest[slot]}` };
  }
  const product = matchProduct(catalog.products, value('product'));
  if (product === 'missing') {
    return { row: line, message: 'Unknown product' };
  }
  if (product === 'ambiguous') {
    return { row: line, message: 'Name the pack size, for example 1L' };
  }
  const zone = zoneForPoint(catalog.zones, lat, lng);
  if (!zone) {
    return { row: line, message: 'This address is outside the delivery area' };
  }
  if (!zone.slots.includes(slot)) {
    return { row: line, message: 'This zone does not offer that slot' };
  }
  const instructions = value('instructions');
  const label = value('label');
  return {
    row: line,
    name,
    phone,
    language,
    whatsappOptIn: whatsapp,
    label: label.length > 0 ? label : 'Home',
    address,
    lat: lat.toFixed(6),
    lng: lng.toFixed(6),
    instructions: instructions.length > 0 ? instructions : null,
    zoneId: zone.id,
    zoneName: zone.name,
    productId: product.id,
    productLabel: `${product.name} ${product.unit}`,
    qtyPerDay: qty,
    slot,
    startDate,
  };
}

function languageOf(value: string): 'EN' | 'UR' | null {
  if (value.length === 0 || value.toLowerCase() === 'en') {
    return 'EN';
  }
  if (value.toLowerCase() === 'ur') {
    return 'UR';
  }
  return null;
}

function flagOf(value: string): boolean | null {
  const text = value.toLowerCase();
  if (text.length === 0 || text === 'no' || text === 'false' || text === '0') {
    return false;
  }
  if (text === 'yes' || text === 'true' || text === '1') {
    return true;
  }
  return null;
}

function slotOf(value: string): 'MORNING' | 'EVENING' | null {
  const text = value.toLowerCase();
  if (text === 'morning') {
    return 'MORNING';
  }
  if (text === 'evening') {
    return 'EVENING';
  }
  return null;
}

function matchProduct(products: readonly CatalogProduct[], raw: string): CatalogProduct | 'missing' | 'ambiguous' {
  const needle = raw.trim().toLowerCase();
  if (needle.length === 0) {
    return 'missing';
  }
  const active = products.filter((product) => product.active);
  const byUnit = active.filter((product) => product.unit.toLowerCase() === needle);
  if (byUnit.length === 1) {
    return byUnit[0] ?? 'missing';
  }
  if (byUnit.length > 1) {
    return 'ambiguous';
  }
  const byLabel = active.filter((product) => `${product.name} ${product.unit}`.toLowerCase() === needle);
  if (byLabel.length === 1) {
    return byLabel[0] ?? 'missing';
  }
  if (byLabel.length > 1) {
    return 'ambiguous';
  }
  const byName = active.filter((product) => product.name.toLowerCase() === needle);
  if (byName.length === 1) {
    return byName[0] ?? 'missing';
  }
  if (byName.length > 1) {
    return 'ambiguous';
  }
  return 'missing';
}
