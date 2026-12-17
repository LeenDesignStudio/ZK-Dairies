export type HandoverFile = {
    money: 'paisa';
    exportedAt: string;
    zones: unknown[];
    products: unknown[];
    customers: unknown[];
    addresses: unknown[];
    subscriptions: unknown[];
    riders: unknown[];
    deliveries: unknown[];
    invoices: unknown[];
    payments: unknown[];
    wallets: unknown[];
    ledger: unknown[];
    topUps: unknown[];
};
export declare function stripSecrets(value: unknown): unknown;
export declare function handoverFile(input: Omit<HandoverFile, 'money'>): HandoverFile;
//# sourceMappingURL=export.d.ts.map