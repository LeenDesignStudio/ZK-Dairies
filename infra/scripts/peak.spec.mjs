import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PEAK, customerCalls, opensPerSecond, riderPings } from '../load/peak.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('morning load', () => {
  it('spreads 5,000 customer opens and 100 riders across 30 minutes', () => {
    expect(PEAK).toEqual({ customers: 5000, riders: 100, windowMinutes: 30, locationSeconds: 45 });
    expect(opensPerSecond()).toBeCloseTo(5000 / 1800, 5);
    expect(customerCalls()).toBe(10_000);
    expect(riderPings()).toBe(4_000);
  });

  it('keeps the k6 script on those same numbers and routes', async () => {
    const script = await readFile(path.join(root, 'infra/load/morning.js'), 'utf8');
    expect(script).toContain('const customers = 5000');
    expect(script).toContain('const riders = 100');
    expect(script).toContain("const windowMinutes = '30m'");
    expect(script).toContain("http.get(`${base}/me`");
    expect(script).toContain("http.get(`${base}/me/deliveries`");
    expect(script).toContain("http.get(`${base}/run`");
    expect(script).toContain("`${base}/run/location`");
    expect(script).toContain('sleep(45)');
    expect(script).toContain("http.get(`${base}/catalog/products`)");
  });
});

describe('maestro flows', () => {
  it('covers the customer and rider journeys named in the plan', async () => {
    const customer = await readdir(path.join(root, 'apps/customer/.maestro'));
    const rider = await readdir(path.join(root, 'apps/rider/.maestro'));
    expect(customer.sort()).toEqual(['addon.yaml', 'login.yaml', 'pin.yaml', 'rate.yaml', 'subscribe.yaml', 'top-up.yaml', 'track.yaml']);
    expect(rider.sort()).toEqual(['deliver.yaml', 'fail.yaml', 'handover.yaml', 'load-out.yaml', 'login.yaml', 'offline.yaml', 'shift.yaml']);
    const login = await readFile(path.join(root, 'apps/customer/.maestro/login.yaml'), 'utf8');
    const deliver = await readFile(path.join(root, 'apps/rider/.maestro/deliver.yaml'), 'utf8');
    const offline = await readFile(path.join(root, 'apps/rider/.maestro/offline.yaml'), 'utf8');
    expect(login).toContain('pk.zkpremier.customer.dev');
    expect(login).toContain('Send code');
    expect(deliver).toContain('Mark delivered');
    expect(offline).toContain('setAirplaneMode');
    expect(offline).toContain('Offline · 1 to sync');
  });
});
