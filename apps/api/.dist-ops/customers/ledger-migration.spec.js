import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const sql = readFileSync(new URL('../../../../packages/db/prisma/migrations/20261207130000_phase2_wallet/migration.sql', import.meta.url), 'utf8');
describe('phase 2 ledger migration', () => {
    it('freezes ledger rows and posts entries under a wallet lock', () => {
        expect(sql).toContain('Ledger entries cannot be changed');
        expect(sql).toContain('BEFORE UPDATE ON "LedgerEntry"');
        expect(sql).toContain('BEFORE DELETE ON "LedgerEntry"');
        expect(sql).toContain('FOR UPDATE');
        expect(sql).toContain('balance = balance + p_amount');
        expect(sql).toContain("'OPENING'");
        expect(sql).toContain('-rec.due');
    });
});
