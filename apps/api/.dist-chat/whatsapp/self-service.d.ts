import type { WhatsAppOutbound } from '../providers/types.js';
import type { InboundMessage } from './parse-webhook.js';
import { type Plan } from './plan-change.js';
import { Talk } from './talk.js';
export type { Plan } from './plan-change.js';
/** Days a customer has to pay after an invoice period ends. */
export declare const DUE_DAYS = 7;
export type InvoiceSnap = {
    id: string;
    number: number;
    periodStart: string;
    periodEnd: string;
    total: number;
    /** Still to pay. Zero once it is settled or carried into a later invoice. */
    remaining: number;
    delivered: number;
    missed: number;
};
export type Account = {
    customerId: string;
    name: string;
    language: 'EN' | 'UR';
    plans: Plan[];
    /** Newest first. */
    invoices: InvoiceSnap[];
    payments: {
        number: number;
        amount: number;
        date: string;
    }[];
    balance: number;
    /** Null for a customer who pays by invoice. */
    wallet: number | null;
    bankDetails: string | null;
};
export type TicketInput = {
    customerId: string;
    subject: string;
    body: string;
    category: 'MISSED_DELIVERY' | 'QUALITY' | 'BILLING' | 'OTHER';
    priority: 'LOW' | 'NORMAL' | 'HIGH';
    deliveryId?: string;
};
export type Arrival = {
    stopsBefore: number;
    at: Date | null;
};
export interface SelfStore {
    changeCutoff(): Promise<string>;
    account(phone: string): Promise<Account | null>;
    savePlan(before: Plan, after: Plan): Promise<void>;
    /** One open ticket for each missed delivery. Asking again returns the same number. */
    openTicket(input: TicketInput): Promise<{
        number: number;
        created: boolean;
    }>;
    saveCancelReason(planId: string, reason: string): Promise<void>;
    setHandoff(customerId: string): Promise<void>;
    handoff(phone: string): Promise<'BOT' | 'HUMAN'>;
    /** What was said just before this message. */
    recent(phone: string, messageId: string): Promise<{
        lastOutbound: string | null;
        previousInbound: string | null;
    }>;
    arrival(deliveryId: string, now: Date): Promise<Arrival | null>;
    invoiceLink(invoiceId: string): Promise<string | null>;
    /** Attach a stored payment picture to an invoice as a payment waiting for billing. */
    attachProof(input: {
        customerId: string;
        invoiceId: string;
        amount: number;
        proofKey: string;
    }): Promise<void>;
}
type Deps = {
    store: SelfStore;
    send: (input: WhatsAppOutbound) => Promise<unknown>;
    now: Date;
};
export declare function firstName(name: string): string;
export declare function invoiceFile(invoice: InvoiceSnap): string;
/** The invoice with its file. `link` is left out when the file store cannot give a web address. */
export declare function invoiceBody(account: Account, invoice: InvoiceSnap, talk: Talk, link: string | null): string;
/** Whether this person is a customer the menu can help. Anyone else is offered registration. */
export declare function servedBySelf(account: Account | null, message: InboundMessage): account is Account;
/** Rupees written in a caption, such as "Paid 1,960". Invoice numbers and dates are not amounts. */
export declare function captionPaisa(caption: string): number | null;
export declare function serveAccount(message: InboundMessage, phone: string, account: Account, deps: Deps & {
    proofKey?: string | null;
}): Promise<void>;
//# sourceMappingURL=self-service.d.ts.map