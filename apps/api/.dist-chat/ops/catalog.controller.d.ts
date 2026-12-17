import { type StaffRequest } from './actor.js';
import { CatalogService } from './catalog.service.js';
export declare class CatalogController {
    private readonly catalog;
    constructor(catalog: CatalogService);
    products(): Promise<{
        products: import("./catalog.service.js").CatalogProduct[];
        rules: import("./catalog.service.js").CatalogRules;
    }>;
    addProduct(body: unknown): Promise<{
        id: string;
    }>;
    editProduct(id: string, body: unknown): Promise<{
        id: string;
    }>;
    stock(id: string, body: unknown): Promise<{
        id: string;
    }>;
    schedulePrice(id: string, body: unknown, request: StaffRequest): Promise<{
        id: string;
    }>;
    cancelPrice(id: string, priceId: string): Promise<{
        id: string;
    }>;
    zones(): Promise<import("./catalog.service.js").ZoneRow[]>;
    inside(corners?: string): Promise<{
        customers: number;
        leads: number;
    }>;
    addZone(body: unknown): Promise<{
        id: string;
    }>;
    editZone(id: string, body: unknown): Promise<{
        id: string;
    }>;
    deleteZone(id: string): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=catalog.controller.d.ts.map