import { describe, expect, it } from 'vitest';
import { DEV_FIELD_KEY, fieldKey, loadEnv } from './env.js';
const valid = {
    NODE_ENV: 'test',
    PORT: '3001',
    DATABASE_URL: 'postgresql://zk:zk@localhost:5432/zk',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef',
    JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
};
describe('loadEnv', () => {
    it('parses a valid environment and coerces PORT', () => {
        expect(loadEnv(valid)).toMatchObject({
            NODE_ENV: 'test',
            PORT: 3001,
            DATABASE_URL: valid.DATABASE_URL,
            REDIS_URL: valid.REDIS_URL,
        });
    });
    it('fails fast when the database or redis URL is missing', () => {
        expect(() => loadEnv({ NODE_ENV: 'test' })).toThrow(/DATABASE_URL/);
        expect(() => loadEnv({ ...valid, REDIS_URL: 'http://localhost:6379' })).toThrow(/REDIS_URL/);
    });
    it('rejects a non-numeric port', () => {
        expect(() => loadEnv({ ...valid, PORT: 'nope' })).toThrow(/PORT/);
    });
    it('rejects a short JWT secret', () => {
        expect(() => loadEnv({ ...valid, JWT_ACCESS_SECRET: 'too-short' })).toThrow(/JWT_ACCESS_SECRET/);
    });
    it('defaults the request limits and accepts an allow-list and a Sentry DSN', () => {
        const parsed = loadEnv(valid);
        expect(parsed).toMatchObject({ TRUST_PROXY: false, RATE_LIMIT_AUTH: 20, RATE_LIMIT_WEBHOOK: 600 });
        expect(parsed.SENTRY_DSN).toBeUndefined();
        expect(loadEnv({ ...valid, ADMIN_ORIGIN: 'https://staging.example,http://localhost:3000', TRUST_PROXY: 'true', SENTRY_DSN: 'https://example.ingest.sentry.io/1' })).toMatchObject({
            ADMIN_ORIGIN: 'https://staging.example,http://localhost:3000',
            TRUST_PROXY: true,
            SENTRY_DSN: 'https://example.ingest.sentry.io/1',
        });
        expect(() => loadEnv({ ...valid, ADMIN_ORIGIN: 'not a url' })).toThrow(/ADMIN_ORIGIN/);
        expect(() => loadEnv({ ...valid, SENTRY_DSN: 'not-a-url' })).toThrow(/SENTRY_DSN/);
    });
    it('defaults external providers to fake and rejects an unknown one', () => {
        expect(loadEnv(valid)).toMatchObject({
            WHATSAPP_PROVIDER: 'fake',
            SMS_PROVIDER: 'fake',
            MAPS_PROVIDER: 'fake',
            STORAGE_PROVIDER: 'fake',
            PUSH_PROVIDER: 'fake',
            PAYMENTS_PROVIDER: 'fake',
            PAYMENTS_RETURN_URL: 'http://localhost:8081/wallet',
        });
        expect(() => loadEnv({ ...valid, WHATSAPP_PROVIDER: 'twilio' })).toThrow(/WHATSAPP_PROVIDER/);
    });
    it('requires the field key in production and uses the dev key otherwise', () => {
        expect(fieldKey(loadEnv(valid))).toBe(DEV_FIELD_KEY);
        expect(fieldKey(loadEnv({ ...valid, FIELD_ENCRYPTION_KEY: '' }))).toBe(DEV_FIELD_KEY);
        const key = 'production-field-key-0123456789abcdef';
        expect(fieldKey(loadEnv({ ...valid, NODE_ENV: 'production', FIELD_ENCRYPTION_KEY: key }))).toBe(key);
        expect(() => loadEnv({ ...valid, NODE_ENV: 'production', FIELD_ENCRYPTION_KEY: 'short' })).toThrow(/FIELD_ENCRYPTION_KEY/);
        expect(() => fieldKey(loadEnv({ ...valid, NODE_ENV: 'production' }))).toThrow(/FIELD_ENCRYPTION_KEY/);
    });
    it('requires both a phone and a code for a review sign-in', () => {
        expect(() => loadEnv({ ...valid, REVIEWER_CUSTOMER_PHONE: '+923001110001' })).toThrow(/REVIEWER_CUSTOMER/);
        expect(loadEnv({ ...valid, REVIEWER_RIDER_PHONE: '03009990001', REVIEWER_RIDER_CODE: '135790' }).REVIEWER_RIDER_CODE).toBe('135790');
    });
});
