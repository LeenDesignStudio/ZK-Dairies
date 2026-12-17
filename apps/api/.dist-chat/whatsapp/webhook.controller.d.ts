import { RegistrationService } from './registration.service.js';
import { PrismaWhatsAppStore } from './store.js';
type WebhookRequest = {
    query: Record<string, unknown>;
    rawBody?: Buffer;
    body?: unknown;
    headers: Record<string, string | string[] | undefined>;
};
export declare class WhatsAppWebhookController {
    private readonly store;
    private readonly registration;
    constructor(store: PrismaWhatsAppStore, registration: RegistrationService);
    verify(request: WebhookRequest): string;
    receive(request: WebhookRequest): Promise<{
        received: true;
    }>;
}
export {};
//# sourceMappingURL=webhook.controller.d.ts.map