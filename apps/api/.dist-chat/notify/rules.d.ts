import { Prisma } from '@zk/db';
export declare const QUIET_START = "21:00";
export declare const QUIET_END = "08:00";
export declare const SEND_BATCH = 100;
export type Channel = 'PUSH' | 'SMS' | 'WHATSAPP';
export type NotifyEvent = 'ORDER' | 'DELIVERY' | 'WALLET' | 'PAYMENT' | 'LOW_BALANCE' | 'REMINDER' | 'DELAY';
/** The rows on the customer's notification settings screen. */
export declare const TOPICS: readonly ["DELIVERY", "WALLET", "LOW_BALANCE", "BILLS", "OFFERS"];
export type Topic = (typeof TOPICS)[number];
export type TopicSwitches = Partial<Record<Topic, Partial<Record<'push' | 'sms' | 'whatsapp', boolean>>>>;
export type CampaignKind = 'MESSAGE' | 'WINBACK' | 'REFERRAL';
export type ChannelPref = {
    push: boolean;
    sms: boolean;
    whatsapp: boolean;
    whatsappOptIn: boolean;
    hasPushToken: boolean;
};
export declare function karachiMinutes(now: Date): number;
export declare function parseClock(value: string): number | null;
/** Quiet from `start` inclusive until `end` exclusive. An overnight window crosses midnight. */
export declare function inQuietHours(now: Date, start: string, end: string): boolean;
/** Read stored switches. Anything that is not an explicit off stays on. */
export declare function readTopics(value: unknown): TopicSwitches;
/** Narrow the overall channel switches to one event. */
export declare function prefFor(pref: ChannelPref, topics: unknown, event: NotifyEvent | 'CAMPAIGN'): ChannelPref;
/** Keep only the channels a campaign was set up for. An empty list allows all of them. */
export declare function limitTo(pref: ChannelPref, channels: readonly string[]): ChannelPref;
/** Fill a template's slots. The first name goes in a name slot and the message goes in the others. */
export declare function templateValues(variables: unknown, name: string, body: string): string[];
/** One channel: push when a device is registered, otherwise SMS, otherwise an opted-in WhatsApp template. */
export declare function pickChannel(pref: ChannelPref): Channel | null;
export declare function templateName(event: NotifyEvent | 'CAMPAIGN'): string;
export declare function parseSendAt(value: string): Date | null;
export declare function segmentWhere(rule: unknown): Prisma.CustomerWhereInput;
export declare function winBackWhere(): Prisma.CustomerWhereInput;
export declare function referralWhere(): Prisma.CustomerWhereInput;
//# sourceMappingURL=rules.d.ts.map