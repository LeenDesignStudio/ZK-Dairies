import { NotifyService, type CampaignRow, type Reach } from './notify.service.js';
export declare class NotifyController {
    private readonly notify;
    constructor(notify: NotifyService);
    campaigns(): Promise<CampaignRow[]>;
    templates(): ReturnType<NotifyService['templates']>;
    reach(kind?: string, segmentId?: string, channels?: string): Promise<Reach>;
    create(body: unknown): Promise<{
        id: string;
    }>;
    update(id: string, body: unknown): Promise<{
        id: string;
    }>;
    run(): Promise<{
        sent: number;
    }>;
    event(body: unknown): Promise<{
        id: string;
        status: string;
    }>;
}
//# sourceMappingURL=notify.controller.d.ts.map