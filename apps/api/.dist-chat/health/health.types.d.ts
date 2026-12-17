export interface HealthReport {
    status: 'ok' | 'error';
    checks: {
        db: 'ok' | 'error';
        redis: 'ok' | 'error';
    };
}
export interface RedisPing {
    ping(): Promise<string>;
}
//# sourceMappingURL=health.types.d.ts.map