import { describe, expect, it } from 'vitest';
import { toCsv, toPdf, toXlsx } from './sheet.js';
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
    it('writes a PDF that opens and keeps a Latin value', () => {
        const file = toPdf('Wallets', ['kind', 'amount'], [['positive', 'PKR 1.00'], ['اردو', '0']]);
        const text = file.toString('latin1');
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('Wallets');
        expect(text).toContain('positive');
        expect(text).toContain('(????)');
        expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    });
});
