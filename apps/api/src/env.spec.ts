import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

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

  it('defaults external providers to fake and rejects an unknown one', () => {
    expect(loadEnv(valid)).toMatchObject({
      WHATSAPP_PROVIDER: 'fake',
      SMS_PROVIDER: 'fake',
      MAPS_PROVIDER: 'fake',
      STORAGE_PROVIDER: 'fake',
    });
    expect(() => loadEnv({ ...valid, WHATSAPP_PROVIDER: 'twilio' })).toThrow(/WHATSAPP_PROVIDER/);
  });
});
