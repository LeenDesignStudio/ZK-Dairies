import { PrismaClient } from '@zk/db';
import type { InboundMessage, StatusUpdate } from './parse-webhook.js';
export type TemplateLanguage = 'EN' | 'UR';
export interface WhatsAppStore {
    ensureCustomer(phone: string): Promise<string>;
    ensureConversation(customerId: string): Promise<string>;
    insertInbound(message: InboundMessage): Promise<'created' | 'duplicate'>;
    applyStatus(update: StatusUpdate): Promise<void>;
    latestInboundAt(customerId: string): Promise<Date | null>;
    findTemplate(name: string, language: TemplateLanguage): Promise<{
        approved: boolean;
    } | null>;
    createOutbound(input: {
        customerId: string;
        body: string;
    }): Promise<string>;
    outboundStatus(messageId: string): Promise<string | null>;
    markSent(messageId: string, providerMessageId: string): Promise<void>;
    markFailed(messageId: string): Promise<void>;
}
/** Messages written in our own app are kept in the same thread, but they do not open the 24-hour window. */
export declare const FROM_WHATSAPP: {
    direction: "INBOUND";
    OR: ({
        providerMessageId: null;
        NOT?: undefined;
    } | {
        NOT: {
            providerMessageId: {
                startsWith: string;
            };
        };
        providerMessageId?: undefined;
    })[];
};
export declare function isDuplicateError(error: unknown): boolean;
export declare class PrismaWhatsAppStore implements WhatsAppStore {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    ensureCustomer(phone: string): Promise<string>;
    ensureConversation(customerId: string): Promise<string>;
    insertInbound(message: InboundMessage): Promise<'created' | 'duplicate'>;
    applyStatus(update: StatusUpdate): Promise<void>;
    latestInboundAt(customerId: string): Promise<Date | null>;
    findTemplate(name: string, language: TemplateLanguage): Promise<{
        approved: boolean;
    } | null>;
    createOutbound(input: {
        customerId: string;
        body: string;
    }): Promise<string>;
    outboundStatus(messageId: string): Promise<string | null>;
    markSent(messageId: string, providerMessageId: string): Promise<void>;
    markFailed(messageId: string): Promise<void>;
}
//# sourceMappingURL=store.d.ts.map