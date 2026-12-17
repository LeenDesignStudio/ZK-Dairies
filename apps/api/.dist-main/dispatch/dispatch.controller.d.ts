import { StreamableFile } from '@nestjs/common';
import { DispatchService } from './dispatch.service.js';
export declare class DispatchController {
    private readonly dispatch;
    constructor(dispatch: DispatchService);
    board(date: string | undefined, slot: string | undefined): Promise<{
        date: string;
        slot: "MORNING" | "EVENING";
        totals: {
            productId: string;
            name: string;
            unit: string;
            qty: number;
        }[];
        zones: {
            id: string;
            name: string;
            unassigned: {
                id: string;
                zoneId: string;
                customer: string;
                address: string;
                qty: number;
                unit: string;
                product: string;
                status: string;
                riderId: string | null;
            }[];
            riders: {
                id: string;
                name: string;
                phone: string;
                pouches: number;
                deliveries: {
                    id: string;
                    zoneId: string;
                    customer: string;
                    address: string;
                    qty: number;
                    unit: string;
                    product: string;
                    status: string;
                    riderId: string | null;
                }[];
            }[];
        }[];
        routes: {
            id: string;
            riderName: string;
            totalQty: number;
            stops: {
                id: string;
                position: number;
                customer: string;
                address: string;
                qty: number;
                unit: string;
                status: string;
                reason: string | null;
            }[];
        }[];
    }>;
    auto(body: unknown): Promise<{
        assigned: number;
    }>;
    routes(body: unknown): Promise<{
        routes: number;
        stops: number;
    }>;
    mark(id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    pdf(id: string): Promise<StreamableFile>;
}
//# sourceMappingURL=dispatch.controller.d.ts.map