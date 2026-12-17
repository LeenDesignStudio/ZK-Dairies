import { PrismaClient } from '@zk/db';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { type TicketCategory, type TicketPriority, type TicketStatus } from './tickets.js';
export type TicketRow = {
    id: string;
    number: number;
    customerId: string;
    name: string;
    phone: string;
    subject: string;
    status: TicketStatus;
    category: TicketCategory;
    priority: TicketPriority;
    assigneeId: string | null;
    assignee: string;
    slaDueAt: string | null;
    overdue: boolean;
    at: string;
};
export type TicketLine = {
    id: string;
    body: string;
    author: string;
    from: 'CUSTOMER' | 'STAFF';
    internal: boolean;
    at: string;
};
export type TicketDetail = TicketRow & {
    messages: TicketLine[];
    notes: TicketLine[];
    windowOpen: boolean;
};
export type TicketInput = {
    customerId: string;
    subject: string;
    category: TicketCategory;
    priority: TicketPriority;
    body: string;
    assigneeId?: string;
};
export type TicketPatch = {
    status?: TicketStatus;
    assigneeId?: string | null;
    priority?: TicketPriority;
    category?: TicketCategory;
};
/** What happened to the WhatsApp copy of a reply. The reply itself is always saved. */
export type ReplyDelivery = 'SENT' | 'WINDOW_CLOSED' | 'FAILED';
export declare class TicketsService {
    private readonly prisma;
    private readonly outbound;
    constructor(prisma: PrismaClient, outbound: WhatsAppOutbound);
    board(now?: Date): Promise<{
        stats: {
            open: number;
            breaching: number;
            resolvedToday: number;
            averageMinutes: number | null;
        };
        rows: TicketRow[];
        agents: {
            id: string;
            name: string;
        }[];
    }>;
    agents(): Promise<{
        id: string;
        name: string;
    }[]>;
    rows(now: Date): Promise<TicketRow[]>;
    create(input: TicketInput, authorUserId: string, now?: Date): Promise<{
        id: string;
        number: number;
    }>;
    summary(id: string): Promise<{
        status: string;
        priority: string;
        category: string;
        owner: string;
    }>;
    update(id: string, patch: TicketPatch): Promise<{
        id: string;
        status: string;
        priority: string;
        category: string;
        owner: string;
    }>;
    note(id: string, body: string, authorUserId: string): Promise<{
        id: string;
    }>;
    /** Saved for the customer app first. The WhatsApp copy goes out only while the 24-hour window is open. */
    reply(id: string, body: string, wait: boolean, authorUserId: string, now?: Date): Promise<{
        id: string;
        whatsapp: ReplyDelivery;
    }>;
    detail(id: string, now?: Date): Promise<TicketDetail>;
    private copy;
    private windowOpen;
    private find;
    private checkOwner;
    private slaHours;
}
//# sourceMappingURL=tickets.service.d.ts.map