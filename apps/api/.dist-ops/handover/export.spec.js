import { describe, expect, it } from 'vitest';
import { handoverFile, stripSecrets } from './export.js';
const empty = {
    exportedAt: '2026-12-08T06:00:00.000Z',
    zones: [],
    products: [],
    customers: [],
    addresses: [],
    subscriptions: [],
    riders: [],
    deliveries: [],
    invoices: [],
    payments: [],
    wallets: [],
    ledger: [],
    topUps: [],
};
describe('handover export', () => {
    it('drops passwords, pins, tokens, and raw payment callbacks', () => {
        const file = handoverFile({
            ...empty,
            customers: [{ id: 'cus_1', name: 'Sana', phone: '+923001110001', pinHash: 'secret-pin' }],
            payments: [{ id: 'pay_1', amount: 50000, reference: 'TRX1', passwordHash: 'nope' }],
            topUps: [{ id: 'top_1', amount: 10000, rawCallback: { hash: 'abc' }, tokenHash: 'session' }],
            ledger: [{ id: 'led_1', amount: -28000, accessToken: 'token', refreshToken: 'refresh' }],
        });
        expect(file.money).toBe('paisa');
        expect(file.customers).toEqual([{ id: 'cus_1', name: 'Sana', phone: '+923001110001' }]);
        expect(file.payments).toEqual([{ id: 'pay_1', amount: 50000, reference: 'TRX1' }]);
        expect(file.topUps).toEqual([{ id: 'top_1', amount: 10000 }]);
        expect(file.ledger).toEqual([{ id: 'led_1', amount: -28000 }]);
        expect(JSON.stringify(file)).not.toMatch(/pinHash|passwordHash|rawCallback|tokenHash|accessToken|refreshToken/);
        expect(stripSecrets(new Date('2026-12-08T00:00:00.000Z'))).toBe('2026-12-08T00:00:00.000Z');
    });
});
