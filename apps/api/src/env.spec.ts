import { describe, expect, it } from 'vitest';
import { DEV_FIELD_KEY, fieldKey, loadEnv, productionProblems } from './env.js';

const valid = {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgresql://zk:zk@localhost:5432/zk',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
};

// Every real provider chosen and set up, as a live server would be.
const production = {
  ...valid,
  NODE_ENV: 'production',
  ADMIN_ORIGIN: 'https://desk.zk.test',
  FIELD_ENCRYPTION_KEY: 'production-field-key-0123456789abcdef',
  WHATSAPP_PROVIDER: 'meta',
  WHATSAPP_ACCESS_TOKEN: 'wa-token',
  WHATSAPP_PHONE_NUMBER_ID: '123',
  WHATSAPP_APP_SECRET: 'wa-secret',
  WHATSAPP_VERIFY_TOKEN: 'wa-verify',
  SMS_PROVIDER: 'gateway',
  SMS_GATEWAY_URL: 'https://sms.zk.test/send?to={to}&text={message}',
  EMAIL_PROVIDER: 'gateway',
  SMTP_URL: 'smtps://user:pass@smtp.zk.test:465',
  EMAIL_FROM: 'ZK <no-reply@zk.test>',
  MAPS_PROVIDER: 'google',
  MAPS_API_KEY: 'maps-key',
  STORAGE_PROVIDER: 's3',
  S3_ENDPOINT: 'https://s3.zk.test',
  S3_ACCESS_KEY: 'access',
  S3_SECRET_KEY: 'secret',
  S3_BUCKET: 'zk',
  PUSH_PROVIDER: 'gateway',
  PAYMENTS_PROVIDER: 'live',
  PAYMENTS_RETURN_URL: 'https://zk.test/wallet',
  JAZZCASH_MERCHANT_ID: 'm',
  JAZZCASH_INTEGRITY_SALT: 's',
  JAZZCASH_CHECKOUT_URL: 'https://jc.test/checkout',
  JAZZCASH_INQUIRY_URL: 'https://jc.test/inquiry',
  MASK_PROVIDER: 'fake',
  ALLOW_FAKE_PROVIDERS: 'mask',
};

describe('production guard', () => {
  it('starts when every provider is real and set up', () => {
    expect(productionProblems(loadEnv(production))).toEqual([]);
  });

  it('refuses fake providers unless allowed, and names each one', () => {
    const env = { ...production, SMS_PROVIDER: 'fake', ALLOW_FAKE_PROVIDERS: '' };
    expect(() => loadEnv(env)).toThrow(/SMS_PROVIDER: is "fake"[\s\S]*MASK_PROVIDER: is "fake"/);
    expect(loadEnv({ ...env, ALLOW_FAKE_PROVIDERS: 'sms, mask' }).SMS_PROVIDER).toBe('fake');
  });

  it('lists the settings a real provider is missing', () => {
    expect(() => loadEnv({ ...production, MAPS_API_KEY: '', SMS_GATEWAY_URL: '' })).toThrow(/SMS_GATEWAY_URL: required[\s\S]*MAPS_API_KEY: required/);
    expect(() => loadEnv({ ...production, JAZZCASH_INQUIRY_URL: '' })).toThrow(/at least one gateway/);
    expect(() => loadEnv({ ...production, ADMIN_ORIGIN: 'http://localhost:3000' })).toThrow(/ADMIN_ORIGIN: still points at localhost/);
  });

  it('does not apply outside production', () => {
    expect(productionProblems(loadEnv(valid))).toEqual([]);
  });
});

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
    expect(fieldKey(loadEnv({ ...production, FIELD_ENCRYPTION_KEY: key }))).toBe(key);
    expect(() => loadEnv({ ...production, FIELD_ENCRYPTION_KEY: 'short' })).toThrow(/FIELD_ENCRYPTION_KEY/);
    expect(() => loadEnv({ ...production, FIELD_ENCRYPTION_KEY: '' })).toThrow(/FIELD_ENCRYPTION_KEY: required/);
  });

  it('requires both a phone and a code for a review sign-in', () => {
    expect(() => loadEnv({ ...valid, REVIEWER_CUSTOMER_PHONE: '+923001110001' })).toThrow(/REVIEWER_CUSTOMER/);
    expect(loadEnv({ ...valid, REVIEWER_RIDER_PHONE: '03009990001', REVIEWER_RIDER_CODE: '135790' }).REVIEWER_RIDER_CODE).toBe('135790');
  });
});
