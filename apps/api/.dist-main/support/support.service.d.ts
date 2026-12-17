import { PrismaClient } from '@zk/db';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { type Handoff } from './handoff.js';
import { TicketsService, type TicketRow } from './tickets.service.js';
export type WaitingRow = {
    id: string;
    customerId: string;
    name: string;
    phone: string;
    lastBody: string;
    lastAt: string | null;
    windowOpen: boolean;
    handoff: string;
    ticket: {
        id: string;
        number: number;
        category: string;
        assigneeId: string | null;
    } | null;
};
export type Inbox = {
    waiting: WaitingRow[];
    chats: WaitingRow[];
    tickets: TicketRow[];
    templates: {
        name: string;
        language: string;
        body: string;
        variables: string[];
    }[];
    agents: {
        id: string;
        name: string;
    }[];
    customers: {
        id: string;
        name: string;
        phone: string;
    }[];
};
export type Thread = {
    id: string;
    customerId: string;
    name: string;
    phone: string;
    handoff: string;
    windowOpen: boolean;
    messages: {
        id: string;
        direction: string;
        body: string;
        at: string;
        status: string;
    }[];
    zone: string;
    plan: {
        qty: number;
        unit: string;
        slot: string;
        status: string;
        pause: {
            from: string;
            to: string;
        } | null;
    } | null;
    balance: number;
    invoice: {
        id: string;
        number: number;
        pending: boolean;
    } | null;
    tickets: {
        id: string;
        number: number;
        category: string;
        status: string;
    }[];
};
type ReplyInput = {
    body?: string;
    templateName?: string;
    language?: string;
    variables?: string[];
};
export declare class SupportService {
    private readonly prisma;
    private readonly outbound;
    private readonly tickets;
    constructor(prisma: PrismaClient, outbound: WhatsAppOutbound, tickets: TicketsService);
    inbox(now?: Date): Promise<Inbox>;
    thread(id: string, now?: Date): Promise<Thread>;
    reply(id: string, input: ReplyInput, now?: Date): Promise<{
        messageId: string;
    }>;
    returnToBot(id: string): Promise<{
        handoff: Handoff;
    }>;
    /** Ends the chat: its open tickets are resolved and the bot answers from here. */
    resolve(id: string): Promise<{
        handoff: Handoff;
        resolved: number;
    }>;
    private windowOpen;
}
export {};
//# sourceMappingURL=support.service.d.ts.map