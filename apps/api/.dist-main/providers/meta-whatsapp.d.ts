import type { WhatsAppButtons, WhatsAppFlow, WhatsAppList, WhatsAppOutbound, WhatsAppProvider, WhatsAppTemplate, WhatsAppText } from './types.js';
export type GraphPost = (url: string, token: string, body: unknown) => Promise<{
    id: string;
}>;
export type MetaWhatsAppConfig = {
    token?: string;
    phoneNumberId?: string;
    graphVersion?: string;
};
export declare function postGraph(url: string, token: string, body: unknown): Promise<{
    id: string;
}>;
export declare class MetaWhatsAppProvider implements WhatsAppProvider {
    private readonly config;
    private readonly post;
    readonly name = "meta";
    constructor(config?: MetaWhatsAppConfig, post?: GraphPost);
    send(input: WhatsAppOutbound): Promise<{
        id: string;
    }>;
    sendText(input: WhatsAppText): Promise<{
        id: string;
    }>;
    sendTemplate(input: WhatsAppTemplate): Promise<{
        id: string;
    }>;
    sendButtons(input: WhatsAppButtons): Promise<{
        id: string;
    }>;
    sendList(input: WhatsAppList): Promise<{
        id: string;
    }>;
    sendFlow(input: WhatsAppFlow): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=meta-whatsapp.d.ts.map