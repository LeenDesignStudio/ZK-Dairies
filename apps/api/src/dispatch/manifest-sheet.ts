/**
 * The rider manifest as a laid-out A4 PDF: header, load-out / cash / signature boxes,
 * and a stop table with wrapped addresses that repeats its header on every page.
 * Drawn with the PDF built-in Helvetica faces, so no font files ship with the API.
 */

export type SheetStop = {
  position: number;
  customer: string;
  address: string;
  instructions: string;
  qty: string;
  cash: string;
  status: string;
};

export type ManifestSheet = {
  brand: string;
  title: string;
  when: string;
  rider: string;
  riderLine: string;
  notSent: string | null;
  load: { label: string; lines: string[] };
  cash: { label: string; amount: string | null; detail: string };
  signatures: { label: string; dispatcher: string; rider: string };
  columns: { no: string; customer: string; address: string; qty: string; instructions: string; cash: string; done: string };
  failed: string;
  stops: SheetStop[];
  footer: string;
  page: (current: number, total: number) => string;
};

type Font = 'R' | 'B';
type Rgb = readonly [number, number, number];

const INK: Rgb = [0.055, 0.133, 0.094];
const MUTED: Rgb = [0.29, 0.353, 0.322];
const BRAND: Rgb = [0, 0.502, 0.227];
const LINE: Rgb = [0.886, 0.914, 0.898];
const TINT: Rgb = [0.945, 0.957, 0.949];
const ZEBRA: Rgb = [0.976, 0.98, 0.976];
const AMBER: Rgb = [0.706, 0.325, 0.035];
const RED: Rgb = [0.6, 0.106, 0.106];

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = 28;

// Advance widths (per 1000 em) for WinAnsi 32..126, from the standard Helvetica AFM files.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667,
  667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500,
  556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722,
  722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556,
  611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
// The few non-ASCII characters the sheet uses, with their WinAnsi byte and widths.
const EXTRA: Record<string, { code: number; r: number; b: number }> = {
  '×': { code: 0xd7, r: 584, b: 584 },
  '·': { code: 0xb7, r: 278, b: 278 },
  '–': { code: 0x96, r: 556, b: 556 },
  '—': { code: 0x97, r: 1000, b: 1000 },
  '½': { code: 0xbd, r: 834, b: 834 },
  '’': { code: 0x92, r: 222, b: 278 },
};

/** Text as WinAnsi bytes (one char per byte); anything outside it becomes '?'. */
function winAnsi(text: string): string {
  let out = '';
  for (const char of plain(text)) {
    const code = char.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      out += char;
    } else if (EXTRA[char]) {
      out += String.fromCharCode(EXTRA[char].code);
    } else {
      out += '?';
    }
  }
  return out;
}

/** Fold the spaces and quotes that number and date formatting produce into WinAnsi ones. */
function plain(text: string): string {
  return text.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2018]/g, "'").replace(/[\u201c\u201d]/g, '"');
}

export function textWidth(text: string, font: Font, size: number): number {
  let units = 0;
  for (const char of plain(text)) {
    const code = char.charCodeAt(0);
    const extra = EXTRA[char];
    if (code >= 32 && code <= 126) {
      units += (font === 'B' ? BOLD : REGULAR)[code - 32] ?? 556;
    } else if (extra) {
      units += font === 'B' ? extra.b : extra.r;
    } else {
      units += 556;
    }
  }
  return (units * size) / 1000;
}

/** Cut text to fit a width, ending with an ellipsis-like '...'. */
function fit(text: string, font: Font, size: number, width: number): string {
  if (textWidth(text, font, size) <= width) {
    return text;
  }
  let cut = text;
  while (cut.length > 0 && textWidth(`${cut}...`, font, size) > width) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

/** Break text into lines no wider than width, at most maxLines (the last one cut short). */
export function wrap(text: string, font: Font, size: number, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (textWidth(next, font, size) <= width) {
      current = next;
      continue;
    }
    if (current) {
      lines.push(current);
    }
    current = word;
  }
  if (current) {
    lines.push(current);
  }
  if (lines.length <= maxLines) {
    return lines.map((line) => fit(line, font, size, width));
  }
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fit(`${kept[maxLines - 1] ?? ''} ${lines.slice(maxLines).join(' ')}`, font, size, width);
  return kept;
}

function escape(text: string): string {
  return winAnsi(text).replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
}

const num = (value: number) => (Math.round(value * 100) / 100).toString();
const rgb = (color: Rgb) => color.map(num).join(' ');

class Page {
  readonly ops: string[] = [];

  text(x: number, y: number, value: string, size: number, font: Font = 'R', color: Rgb = INK): void {
    this.ops.push(`BT /F${font} ${num(size)} Tf ${rgb(color)} rg ${num(x)} ${num(y)} Td (${escape(value)}) Tj ET`);
  }

  textRight(right: number, y: number, value: string, size: number, font: Font = 'R', color: Rgb = INK): void {
    this.text(right - textWidth(value, font, size), y, value, size, font, color);
  }

  rect(x: number, y: number, w: number, h: number, fill: Rgb | null, stroke: Rgb | null = null, radius = 0): void {
    const path = radius > 0 ? roundedPath(x, y, w, h, radius) : `${num(x)} ${num(y)} ${num(w)} ${num(h)} re`;
    const paint = fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.ops.push(`${fill ? `${rgb(fill)} rg ` : ''}${stroke ? `${rgb(stroke)} RG 0.75 w ` : ''}${path} ${paint}`);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: Rgb = LINE, width = 0.75): void {
    this.ops.push(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
  }

  tick(x: number, y: number, color: Rgb): void {
    this.ops.push(`${rgb(color)} RG 1.4 w ${num(x + 2)} ${num(y + 4.5)} m ${num(x + 4.2)} ${num(y + 2)} l ${num(x + 8)} ${num(y + 7.5)} l S`);
  }
}

function roundedPath(x: number, y: number, w: number, h: number, r: number): string {
  const k = r * 0.5523;
  return [
    `${num(x + r)} ${num(y)} m`,
    `${num(x + w - r)} ${num(y)} l`,
    `${num(x + w - r + k)} ${num(y)} ${num(x + w)} ${num(y + r - k)} ${num(x + w)} ${num(y + r)} c`,
    `${num(x + w)} ${num(y + h - r)} l`,
    `${num(x + w)} ${num(y + h - r + k)} ${num(x + w - r + k)} ${num(y + h)} ${num(x + w - r)} ${num(y + h)} c`,
    `${num(x + r)} ${num(y + h)} l`,
    `${num(x + r - k)} ${num(y + h)} ${num(x)} ${num(y + h - r + k)} ${num(x)} ${num(y + h - r)} c`,
    `${num(x)} ${num(y + r)} l`,
    `${num(x)} ${num(y + r - k)} ${num(x + r - k)} ${num(y)} ${num(x + r)} ${num(y)} c`,
    'h',
  ].join(' ');
}

// Table columns: key, width, and whether the text wraps.
const COLUMNS = [
  { key: 'no', width: 24 },
  { key: 'customer', width: 104 },
  { key: 'address', width: 138 },
  { key: 'qty', width: 62 },
  { key: 'instructions', width: 105 },
  { key: 'cash', width: 56 },
  { key: 'done', width: 26 },
] as const;
const CELL_PAD = 5;
const BODY = 9;
const LEADING = 11;

export function manifestSheetPdf(sheet: ManifestSheet): Uint8Array {
  const pages: Page[] = [];
  let page = new Page();
  pages.push(page);
  let y = PAGE_H - MARGIN;

  // Header: brand, title and run on the left; rider on the right.
  page.text(MARGIN, y - 9, sheet.brand.toUpperCase(), 8, 'B', BRAND);
  page.text(MARGIN, y - 32, sheet.title, 20, 'B');
  page.text(MARGIN, y - 48, sheet.when, 10, 'R', MUTED);
  const right = PAGE_W - MARGIN;
  page.textRight(right, y - 30, fit(sheet.rider, 'B', 15, 220), 15, 'B');
  page.textRight(right, y - 46, fit(sheet.riderLine, 'R', 9.5, 240), 9.5, 'R', MUTED);
  if (sheet.notSent) {
    page.textRight(right, y - 59, sheet.notSent, 8.5, 'B', AMBER);
  }
  y -= 70;
  page.line(MARGIN, y, right, y);
  y -= 14;

  // Three summary boxes.
  const gap = 10;
  const boxW = (CONTENT_W - gap * 2) / 3;
  const loadLines = sheet.load.lines.length > 0 ? sheet.load.lines : ['—'];
  const boxH = Math.max(64, 34 + loadLines.length * 17);
  const boxY = y - boxH;
  for (let index = 0; index < 3; index += 1) {
    page.rect(MARGIN + index * (boxW + gap), boxY, boxW, boxH, TINT, null, 6);
  }
  const inner = 12;
  let bx = MARGIN + inner;
  page.text(bx, y - 18, sheet.load.label.toUpperCase(), 7.5, 'B', MUTED);
  loadLines.forEach((line, index) => page.text(bx, y - 37 - index * 17, fit(line, 'B', 13, boxW - inner * 2), 13, 'B'));
  bx += boxW + gap;
  page.text(bx, y - 18, sheet.cash.label.toUpperCase(), 7.5, 'B', MUTED);
  if (sheet.cash.amount) {
    page.text(bx, y - 37, sheet.cash.amount, 13, 'B');
    page.text(bx, y - 51, sheet.cash.detail, 8.5, 'R', MUTED);
  } else {
    page.text(bx, y - 37, sheet.cash.detail, 9.5, 'R', MUTED);
  }
  bx += boxW + gap;
  page.text(bx, y - 18, sheet.signatures.label.toUpperCase(), 7.5, 'B', MUTED);
  for (const [index, label] of [sheet.signatures.dispatcher, sheet.signatures.rider].entries()) {
    const sy = y - 38 - index * 18;
    page.text(bx, sy, label, 9, 'R', INK);
    page.line(bx + textWidth(label, 'R', 9) + 6, sy - 2, bx + boxW - inner * 2, sy - 2, MUTED, 0.5);
  }
  y = boxY - 22;

  // Stop table.
  const header = (target: Page, top: number): number => {
    const h = 20;
    target.rect(MARGIN, top - h, CONTENT_W, h, TINT, null, 4);
    let x = MARGIN;
    for (const column of COLUMNS) {
      const label = sheet.columns[column.key].toUpperCase();
      if (column.key === 'cash') {
        target.textRight(x + column.width - CELL_PAD, top - 13.5, label, 7, 'B', MUTED);
      } else if (column.key === 'done') {
        target.text(x + (column.width - textWidth(label, 'B', 7)) / 2, top - 13.5, label, 7, 'B', MUTED);
      } else {
        target.text(x + CELL_PAD, top - 13.5, label, 7, 'B', MUTED);
      }
      x += column.width;
    }
    return top - h;
  };
  y = header(page, y);

  sheet.stops.forEach((stop, index) => {
    const cellW = (key: (typeof COLUMNS)[number]['key']) => (COLUMNS.find((column) => column.key === key)?.width ?? 0) - CELL_PAD * 2;
    const customer = wrap(stop.customer, 'B', BODY, cellW('customer'), 2);
    const address = wrap(stop.address, 'R', BODY, cellW('address'), 3);
    const instructions = stop.instructions ? wrap(stop.instructions, 'R', 8.5, cellW('instructions'), 3) : ['—'];
    const qty = wrap(stop.qty, 'R', BODY, cellW('qty'), 3);
    const lines = Math.max(customer.length, address.length, instructions.length, qty.length, 1);
    const h = lines * LEADING + 12;
    if (y - h < FOOTER_Y + 30) {
      page = new Page();
      pages.push(page);
      y = header(page, PAGE_H - MARGIN);
    }
    const top = y;
    if (index % 2 === 1) {
      page.rect(MARGIN, top - h, CONTENT_W, h, ZEBRA);
    }
    page.line(MARGIN, top - h, PAGE_W - MARGIN, top - h);
    const base = top - 6 - BODY;
    let x = MARGIN;
    const column = (lines: string[], font: Font, size: number, color: Rgb) => {
      lines.forEach((line, row) => page.text(x + CELL_PAD, base - row * LEADING, line, size, font, color));
    };
    for (const col of COLUMNS) {
      switch (col.key) {
        case 'no':
          page.text(x + CELL_PAD, base, String(stop.position), BODY, 'B', INK);
          break;
        case 'customer':
          column(customer, 'B', BODY, INK);
          break;
        case 'address':
          column(address, 'R', BODY, INK);
          break;
        case 'qty':
          column(qty, 'R', BODY, INK);
          break;
        case 'instructions':
          column(instructions, 'R', 8.5, stop.instructions ? INK : MUTED);
          break;
        case 'cash':
          page.textRight(x + col.width - CELL_PAD, base, stop.cash, BODY, stop.cash === '—' ? 'R' : 'B', stop.cash === '—' ? MUTED : INK);
          break;
        case 'done': {
          const size = 10;
          const bx0 = x + (col.width - size) / 2;
          const by0 = base - 1.5;
          page.rect(bx0, by0, size, size, [1, 1, 1], stop.status === 'FAILED' ? RED : MUTED, 2);
          if (stop.status === 'DELIVERED') {
            page.tick(bx0, by0, BRAND);
          } else if (stop.status === 'FAILED') {
            page.line(bx0 + 2.5, by0 + 2.5, bx0 + size - 2.5, by0 + size - 2.5, RED, 1.2);
            page.line(bx0 + 2.5, by0 + size - 2.5, bx0 + size - 2.5, by0 + 2.5, RED, 1.2);
          }
          break;
        }
      }
      x += col.width;
    }
    y = top - h;
  });

  // Footer on every page.
  pages.forEach((target, index) => {
    target.line(MARGIN, FOOTER_Y + 12, PAGE_W - MARGIN, FOOTER_Y + 12);
    target.text(MARGIN, FOOTER_Y, fit(`${sheet.rider} · ${sheet.when} · ${sheet.footer}`, 'R', 7.5, CONTENT_W - 80), 7.5, 'R', MUTED);
    target.textRight(PAGE_W - MARGIN, FOOTER_Y, sheet.page(index + 1, pages.length), 7.5, 'R', MUTED);
  });

  return assemble(pages);
}

/** Write the pages out as PDF objects with a byte-exact xref. */
function assemble(pages: readonly Page[]): Uint8Array {
  const objects: string[] = [];
  const regular = 3;
  const bold = 4;
  objects[regular] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`;
  objects[bold] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;
  const kids: number[] = [];
  let next = 5;
  for (const page of pages) {
    const stream = page.ops.join('\n');
    const contentId = next;
    const pageId = next + 1;
    next += 2;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentId} 0 R /Resources << /Font << /FR ${regular} 0 R /FB ${bold} 0 R >> >> >>`;
    kids.push(pageId);
  }
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((id) => `${id} 0 R`).join(' ')}] >>`;

  const header = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  let body = '';
  const offsets: number[] = [0];
  for (let id = 1; id < next; id += 1) {
    offsets[id] = header.length + body.length;
    body += `${id} 0 obj\n${objects[id] ?? '<< >>'}\nendobj\n`;
  }
  const xrefStart = header.length + body.length;
  let xref = `xref\n0 ${next}\n0000000000 65535 f \n`;
  for (let id = 1; id < next; id += 1) {
    xref += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  const all = `${header}${body}${xref}trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  // Every char is a single byte (WinAnsi), so the string length is the byte length.
  return Uint8Array.from(all, (char) => char.charCodeAt(0) & 0xff);
}
