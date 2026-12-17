import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const sql = readFileSync(new URL('../../../../packages/db/prisma/migrations/20261207140000_wallet_floor/migration.sql', import.meta.url), 'utf8');
describe('wallet floor migration', () => {
    it('rejects an overdraft while the wallet row is locked', () => {
        const lockedAt = sql.indexOf('FOR UPDATE');
        const refusedAt = sql.indexOf('Not enough balance');
        expect(lockedAt).toBeGreaterThan(-1);
        expect(refusedAt).toBeGreaterThan(lockedAt);
        expect(sql).toContain('p_floor integer');
        expect(sql).toContain("'WALLET'");
        expect(sql).toContain('"minBalance" INTEGER NOT NULL DEFAULT 0');
    });
});
