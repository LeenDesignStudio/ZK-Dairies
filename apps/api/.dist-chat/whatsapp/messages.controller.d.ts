import { WhatsAppOutbound as OutboundService } from './outbound.js';
export declare class WhatsAppMessagesController {
    private readonly outbound;
    constructor(outbound: OutboundService);
    send(body: unknown): Promise<{
        messageId: string;
    }>;
}
//# sourceMappingURL=messages.controller.d.ts.map