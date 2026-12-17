import { PrismaClient } from '@zk/db';
import { WhatsAppOutbound } from './outbound.js';
import { PrismaSelfStore } from './self-service.store.js';
/**
 * Messages the business starts: the rider leaving, a delivery done or failed, a payment confirmed, an
 * invoice ready. Each is sent once. Outside the 24-hour window the approved template carries it, and
 * without one nothing is sent. Every method answers whether a message went out, and never throws.
 */
export declare class WhatsAppUpdates {
    private readonly prisma;
    private readonly outbound;
    private readonly self;
    constructor(prisma: PrismaClient, outbound: WhatsAppOutbound, self: PrismaSelfStore);
    onTheWay(deliveryId: string, now?: Date): Promise<boolean>;
    delivered(deliveryId: string, now?: Date): Promise<boolean>;
    failed(deliveryId: string, now?: Date): Promise<boolean>;
    paymentConfirmed(paymentId: string, now?: Date): Promise<boolean>;
    invoiceReady(invoiceId: string, now?: Date): Promise<boolean>;
    private forDelivery;
    private send;
    private quietly;
}
//# sourceMappingURL=updates.service.d.ts.map