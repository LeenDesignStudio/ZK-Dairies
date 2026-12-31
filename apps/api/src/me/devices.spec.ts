import type { PrismaClient } from '@zk/db';
import { describe, expect, it, vi } from 'vitest';
import type { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import type { StorageProvider } from '../providers/types.js';
import { AccountService } from './account.service.js';

function harness() {
  const upsert = vi.fn(async () => ({}));
  const deleteMany = vi.fn(async () => ({ count: 1 }));
  const prisma = { deviceToken: { upsert, deleteMany } } as unknown as PrismaClient;
  const customers = { customerId: vi.fn(async () => 'cus_1') } as unknown as CustomerAuthService;
  return { service: new AccountService(prisma, customers, {} as StorageProvider), upsert, deleteMany };
}

describe('push devices', () => {
  it('saves an Expo token for the signed-in customer and moves it from anyone else', async () => {
    const { service, upsert } = harness();
    await expect(service.registerDevice('Bearer x', { token: 'ExponentPushToken[abc]', platform: 'android', deviceId: 'pixel' })).resolves.toEqual({ saved: true });
    expect(upsert).toHaveBeenCalledWith({
      where: { token: 'ExponentPushToken[abc]' },
      create: { customerId: 'cus_1', token: 'ExponentPushToken[abc]', platform: 'android', deviceId: 'pixel' },
      update: { customerId: 'cus_1', riderId: null, platform: 'android', deviceId: 'pixel' },
    });
  });

  it('refuses tokens that are not Expo push tokens', async () => {
    const { service, upsert } = harness();
    await expect(service.registerDevice('Bearer x', { token: 'abc', platform: 'ios' })).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('forgets only the customer’s own token', async () => {
    const { service, deleteMany } = harness();
    await expect(service.forgetDevice('Bearer x', { token: 'ExponentPushToken[abc]' })).resolves.toEqual({ removed: 1 });
    expect(deleteMany).toHaveBeenCalledWith({ where: { customerId: 'cus_1', token: 'ExponentPushToken[abc]' } });
  });
});
