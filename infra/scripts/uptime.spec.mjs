import { describe, expect, it } from 'vitest';
import { checkOnce, healthOk } from './uptime.mjs';

describe('uptime check', () => {
  it('accepts a healthy report and rejects anything else', async () => {
    expect(healthOk({ status: 'ok', checks: { db: 'ok', redis: 'ok' } })).toBe(true);
    expect(healthOk({ status: 'error', checks: { db: 'error', redis: 'ok' } })).toBe(false);
    expect(healthOk(null)).toBe(false);
    const healthy = async () => ({ ok: true, json: async () => ({ status: 'ok', checks: { db: 'ok', redis: 'ok' } }) });
    await expect(checkOnce('http://api:3001/health', healthy)).resolves.toBe(true);
    const down = async () => ({ ok: false, json: async () => ({ status: 'error', checks: { db: 'error', redis: 'ok' } }) });
    await expect(checkOnce('http://api:3001/health', down)).resolves.toBe(false);
  });
});
