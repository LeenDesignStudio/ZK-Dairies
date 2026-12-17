import { PrismaClient } from '@zk/db';
import type { PushProvider, SmsProvider } from '../providers/types.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { type NotifyEvent } from './rules.js';
export type Reach = {
    push: number;
    sms: number;
    whatsapp: number;
    none: number;
    total: number;
};
export type CampaignRow = {
    id: string;
    name: string;
    kind: string;
    status: string;
    sendAt: string | null;
    segment: string | null;
    segmentId: string | null;
    body: string;
    channels: string[];
    templateName: string | null;
    sent: number;
    failed: number;
    queued: number;
    read: number;
    readable: number;
    /** What recipients did in the week after: topped up, resumed, or brought a friend. */
    result: number;
};
export declare class NotifyService {
    private readonly prisma;
    private readonly push;
    private readonly sms;
    private readonly whatsapp;
    constructor(prisma: PrismaClient, push: PushProvider, sms: SmsProvider, whatsapp: WhatsAppOutbound);
    campaigns(): Promise<CampaignRow[]>;
    /** Approved WhatsApp templates, one line per name with the languages it is approved in. */
    templates(): Promise<{
        name: string;
        languages: string[];
        body: string | null;
    }[]>;
    /** How many people each channel would reach. Nothing is sent. */
    reach(query: unknown): Promise<Reach>;
    create(body: unknown, now?: Date): Promise<{
        id: string;
    }>;
    /** Change a campaign that has not gone out. Saving it without the draft flag schedules or sends it. */
    update(id: string, body: unknown, now?: Date): Promise<{
        id: string;
    }>;
    private campaignData;
    private audience;
    private outcome;
    run(now?: Date): Promise<{
        sent: number;
    }>;
    event(body: unknown, now?: Date): Promise<{
        id: string;
        status: string;
    }>;
    sendEvent(input: {
        customerId: string;
        event: NotifyEvent;
        detail?: string;
        now?: Date;
    }): Promise<{
        id: string;
        status: string;
    }>;
    private fanOut;
    private deliver;
    private dispatchStored;
    private send;
    private quiet;
    private clock;
    private loadOne;
}
//# sourceMappingURL=notify.service.d.ts.map