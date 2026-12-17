export type InboundMessage = {
    from: string;
    id: string;
    timestamp: number;
    body: string;
    replyId?: string;
    flowResponse?: unknown;
    mediaId?: string;
    mediaType?: string;
    /** Words sent with a photo or file. */
    caption?: string;
    location?: {
        lat: string;
        lng: string;
    };
};
export type StatusUpdate = {
    id: string;
    status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
};
export type ParsedWebhook = {
    messages: InboundMessage[];
    statuses: StatusUpdate[];
};
export declare function parseWebhook(payload: unknown): ParsedWebhook;
//# sourceMappingURL=parse-webhook.d.ts.map