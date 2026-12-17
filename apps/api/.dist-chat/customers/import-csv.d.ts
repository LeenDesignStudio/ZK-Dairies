import { type ZoneShape } from '../whatsapp/zone.js';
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
export declare function parseCsv(text: string): string[][];
/** A local number such as 0300 1234567 becomes +92 300 1234567. */
export declare function importPhone(raw: string): string;
export declare function planImport(text: string, catalog: ImportCatalog): ImportPlan;
//# sourceMappingURL=import-csv.d.ts.map