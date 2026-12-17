export type Bucket = {
    count: number;
    resetAt: number;
};
export type LimitDecision = {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
};
export declare function limitGroup(method: string, path: string): 'auth' | 'webhook' | null;
/** Fixed window. A new window starts once `now` reaches `resetAt`. */
export declare function take(buckets: Map<string, Bucket>, key: string, now: number, limit: number, windowMs: number): LimitDecision;
//# sourceMappingURL=limit.d.ts.map