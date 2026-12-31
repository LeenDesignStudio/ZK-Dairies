import { describe, expect, it } from 'vitest';
import { sheetOf } from './dispatch.service.js';
import { manifestSheetPdf, wrap } from './manifest-sheet.js';

const stop = (position: number) => ({
  id: String(position),
  position,
  customer: 'Ayesha Khan (Mrs)',
  address: 'House 12, Street 7, Phase 5, DHA, Lahore',
  instructions: '',
  qty: 2,
  unit: '1 L',
  product: 'Full cream milk',
  extras: [],
  cash: position === 1 ? 46000 : 0,
  status: 'OUT',
  reason: null,
});

function pdfOf(count: number): string {
  const manifest = { id: 'r1', rider: 'Ali Raza', zones: ['DHA'], sent: false, load: [{ name: 'Full cream milk', unit: '1 L', qty: count * 2 }], cash: 46000, cashCustomers: 1, stops: Array.from({ length: count }, (_, index) => stop(index + 1)) };
  const bytes = manifestSheetPdf(sheetOf(manifest, '2026-12-31', 'MORNING', '06:00–09:00'));
  return String.fromCharCode(...bytes);
}

describe('manifest sheet PDF', () => {
  it('lays out the rider, load, cash and stops with a matching xref', () => {
    const text = pdfOf(2);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('(Ali Raza)');
    expect(text).toContain('(Ayesha Khan \\(Mrs\\))');
    expect(text).toContain('(Not sent to the rider yet)');
    expect(text).toContain('(4 \xd7 1 L)');
    expect(text).toContain('(PKR 460)');
    expect(text).toContain('(DHA \xb7 2 stops)');
    const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const first = Number(/0000000000 65535 f \n(\d{10})/.exec(text)?.[1]);
    expect(text.slice(first, first + 7)).toBe('1 0 obj');
  });

  it('starts new pages and numbers them', () => {
    const text = pdfOf(40);
    const pages = Number(/\/Count (\d+)/.exec(text)?.[1]);
    expect(pages).toBeGreaterThan(1);
    expect(text).toContain(`(Page ${pages} of ${pages})`);
  });

  it('wraps long text and cuts what does not fit', () => {
    const lines = wrap('one two three four five six seven eight nine ten', 'R', 9, 40, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith('...')).toBe(true);
  });
});
