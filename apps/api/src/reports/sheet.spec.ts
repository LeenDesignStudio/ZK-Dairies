import { describe, expect, it } from 'vitest';
import { toCsv, toXlsx } from './sheet.js';

describe('report sheets', () => {
  it('quotes a value that contains a comma', () => {
    expect(toCsv(['amount'], [['PKR 1,120.00']])).toBe('amount\n"PKR 1,120.00"');
  });

  it('stores the sheet text inside an xlsx zip', () => {
    const file = toXlsx(['rider'], [['Ali & Raza']]);
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(file.toString('utf8')).toContain('Ali &amp; Raza');
    expect(file.toString('utf8')).toContain('xl/worksheets/sheet1.xml');
  });
});
