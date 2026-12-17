import { PrismaClient } from '@zk/db';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { type TopicSwitches } from '../notify/rules.js';
import type { StorageProvider } from '../providers/types.js';
type TicketLine = {
    id: string;
    number: number;
    subject: string;
    status: string;
    category: string;
    at: string;
    updatedAt: string;
    lastBy: string | null;
};
export declare class AccountService {
    private readonly prisma;
    private readonly customers;
    private readonly storage;
    constructor(prisma: PrismaClient, customers: CustomerAuthService, storage: StorageProvider);
    profile(header: string | undefined): Promise<{
        name: string;
        phone: string;
        email: string;
        language: string;
        photoUrl: string | null;
    }>;
    update(header: string | undefined, body: unknown): Promise<{
        language: 'EN' | 'UR';
    }>;
    photo(header: string | undefined, body: unknown): Promise<{
        photoUrl: string;
    }>;
    notifications(header: string | undefined): Promise<{
        id: string;
        event: string;
        title: string;
        body: string;
        at: string;
        read: boolean;
    }[]>;
    markRead(header: string | undefined, body: unknown): Promise<{
        read: number;
    }>;
    topics(header: string | undefined): Promise<Required<TopicSwitches>>;
    /** Saving any row moves the customer to per-topic switches, so an old overall "off" becomes an "off" on each topic. */
    setTopic(header: string | undefined, body: unknown): Promise<Required<TopicSwitches>>;
    /** An address outside the zones. Staff see it under leads. */
    lead(header: string | undefined, body: unknown): Promise<{
        saved: true;
    }>;
    tickets(header: string | undefined): Promise<TicketLine[]>;
    ticket(header: string | undefined, id: string): Promise<TicketLine & {
        messages: {
            id: string;
            mine: boolean;
            author: string | null;
            body: string;
            at: string;
        }[];
    }>;
    openTicket(header: string | undefined, body: unknown): Promise<{
        id: string;
        number: number;
    }>;
    replyTicket(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
    }>;
    /** Staff work from one inbox, so an app message also lands in the customer's conversation. */
    private mirror;
}
export {};
//# sourceMappingURL=account.service.d.ts.map