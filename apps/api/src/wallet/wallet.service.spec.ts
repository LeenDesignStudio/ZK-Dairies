import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PushProvider, WhatsAppOutbound as OutboundPayload } from '../providers/types.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { WalletService } from './wallet.service.js';

type Entry = {
  id: string;
  walletId: string;
  amount: number;
  type: string;
  refType: string | null;
  refId: string | null;
  createdBy: string | null;
  reversesId: string | null;
  idempotencyKey: string;
  createdAt: Date;
};

type Subscription = {
  id: string;
  customerId: string;
  qtyPerDay: number;
  slot: 'MORNING';
  status: 'ACTIVE' | 'PAUSED';
};

type Change = {
  id: string;
  subscriptionId: string;
  qtyPerDay: number;
  slot: 'MORNING';
  status: 'ACTIVE' | 'PAUSED';
  source: 'WALLET' | 'WHATSAPP';
  createdAt: Date;
};

type Data = {
  wallet: {
    id: string;
    customerId: string;
    balance: number;
    minBalance: number;
    creditLimit: number;
    autoTopUp: boolean;
  };
  entries: Entry[];
  customer: { id: string; phone: string; language: 'EN' | 'UR'; whatsappOptIn: boolean; billingMode: 'WALLET' | 'INVOICE' };
  tokens: { customerId: string; token: string }[];
  notifications: { customerId: string; title: string; body: string; status: string }[];
  subscriptions: Subscription[];
  changes: Change[];
  deliveries: { id: string; status: string; qty: number; unitPrice: number | null; failureReason: string | null }[];
  orders: { id: string; customerId: string; walletId: string; status: string; total: number }[];
  deposits: { id: string; walletId: string; amount: number }[];
  settings: Record<string, number>;
  zones: Record<string, number>;
  addresses: { customerId: string; zoneId: string }[];
};

function harness(): {
  service: WalletService;
  data: Data;
  push: { sent: { title: string; body: string }[]; fail: boolean };
  sent: OutboundPayload[];
  gate: { mode: 'ok' | 'text-closed' | 'all-closed' };
  meta: { locks: number; now: Date };
} {
  const data: Data = {
    wallet: { id: 'wal_1', customerId: 'cus_1', balance: 100, minBalance: 0, creditLimit: 0, autoTopUp: false },
    entries: [],
    customer: { id: 'cus_1', phone: '+923001110001', language: 'EN', whatsappOptIn: true, billingMode: 'WALLET' },
    tokens: [{ customerId: 'cus_1', token: 'device-1' }],
    notifications: [],
    subscriptions: [{ id: 'sub_1', customerId: 'cus_1', qtyPerDay: 1, slot: 'MORNING', status: 'ACTIVE' }],
    changes: [],
    deliveries: [],
    orders: [],
    deposits: [],
    settings: {},
    zones: { z1: 0 },
    addresses: [{ customerId: 'cus_1', zoneId: 'z1' }],
  };
  const meta = { locks: 0, now: new Date() };
  const sent: OutboundPayload[] = [];
  const gate: { mode: 'ok' | 'text-closed' | 'all-closed' } = { mode: 'ok' };
  const push = {
    sent: [] as { title: string; body: string }[],
    fail: false,
  };
  let held = false;
  const waiters: Array<() => void> = [];

  async function acquire(): Promise<void> {
    if (!held) {
      held = true;
      return;
    }
    await new Promise<void>((resolve) => {
      waiters.push(resolve);
    });
  }

  function release(): void {
    const next = waiters.shift();
    if (next) {
      next();
      return;
    }
    held = false;
  }

  function clone(): Data {
    return structuredClone(data);
  }

  function restore(snap: Data): void {
    data.wallet = snap.wallet;
    data.entries = snap.entries;
    data.notifications = snap.notifications;
    data.subscriptions = snap.subscriptions;
    data.changes = snap.changes;
    data.deliveries = snap.deliveries;
    data.orders = snap.orders;
    data.deposits = snap.deposits;
  }

  function writeEntry(args: readonly unknown[]): string {
    const amount = args[1] as number;
    const key = args[8] as string;
    const floor = args[9] as number;
    const existing = data.entries.find((row) => row.idempotencyKey === key);
    if (existing) {
      return existing.id;
    }
    const next = data.wallet.balance + amount;
    if (amount < 0 && next < floor) {
      throw new Error('Not enough balance');
    }
    const row: Entry = {
      id: `led_${data.entries.length + 1}`,
      walletId: String(args[0]),
      amount,
      type: String(args[2]),
      refType: (args[3] as string | null) ?? null,
      refId: (args[4] as string | null) ?? null,
      createdBy: (args[5] as string | null) ?? null,
      reversesId: (args[7] as string | null) ?? null,
      idempotencyKey: key,
      createdAt: new Date(meta.now.getTime()),
    };
    data.entries.push(row);
    data.wallet.balance = next;
    return row.id;
  }

  const base = {
    wallet: {
      findUnique: async (args: { where: { customerId?: string; id?: string } }) => {
        if (args.where.customerId && args.where.customerId !== data.wallet.customerId) {
          return null;
        }
        if (args.where.id && args.where.id !== data.wallet.id) {
          return null;
        }
        return data.wallet;
      },
      findMany: async () => [{ customerId: data.wallet.customerId }],
    },
    ledgerEntry: {
      findUnique: async (args: { where: { id?: string; idempotencyKey?: string }; include?: { wallet: boolean } }) => {
        const found = data.entries.find(
          (row) =>
            (args.where.id !== undefined && row.id === args.where.id) ||
            (args.where.idempotencyKey !== undefined && row.idempotencyKey === args.where.idempotencyKey),
        );
        if (!found) {
          return null;
        }
        return args.include?.wallet ? { ...found, wallet: data.wallet } : found;
      },
      findFirst: async (args: { where: { reversesId: string } }) =>
        data.entries.find((row) => row.reversesId === args.where.reversesId) ?? null,
      findMany: async (args: { where: { walletId?: string; refType?: string; refId?: string } }) =>
        data.entries.filter((row) => {
          if (args.where.walletId !== undefined && row.walletId !== args.where.walletId) {
            return false;
          }
          if (args.where.refType !== undefined && row.refType !== args.where.refType) {
            return false;
          }
          if (args.where.refId !== undefined && row.refId !== args.where.refId) {
            return false;
          }
          return true;
        }),
    },
    customer: {
      findUnique: async () => data.customer,
    },
    deviceToken: {
      findMany: async () => data.tokens.filter((row) => row.customerId === data.customer.id),
    },
    notification: {
      create: async (args: { data: { customerId: string; title: string; body: string; status: string } }) => {
        data.notifications.push(args.data);
        return args.data;
      },
    },
    setting: {
      findUnique: async (args: { where: { key: string } }) => {
        const value = data.settings[args.where.key];
        return value === undefined ? null : { value };
      },
    },
    zone: {
      findUnique: async (args: { where: { id: string } }) => {
        const minBalance = data.zones[args.where.id];
        return minBalance === undefined ? null : { minBalance };
      },
    },
    address: {
      findMany: async () =>
        data.addresses.map((row) => ({ zone: { minBalance: data.zones[row.zoneId] ?? 0 } })),
    },
    subscription: {
      findMany: async (args: { where: { customerId: string; status: { in: Array<'ACTIVE' | 'PAUSED'> } } }) =>
        data.subscriptions
          .filter((row) => row.customerId === args.where.customerId && args.where.status.in.includes(row.status))
          .map((row) => ({
            ...row,
            changes: data.changes
              .filter((change) => change.subscriptionId === row.id)
              .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
              .slice(0, 1),
          })),
      update: async (args: { where: { id: string }; data: { status: 'ACTIVE' | 'PAUSED' } }) => {
        const row = data.subscriptions.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing subscription');
        }
        row.status = args.data.status;
        return row;
      },
    },
    subscriptionChange: {
      create: async (args: { data: Omit<Change, 'id' | 'createdAt'> }) => {
        const row: Change = { ...args.data, id: `chg_${data.changes.length + 1}`, createdAt: new Date(meta.now.getTime()) };
        data.changes.push(row);
        return row;
      },
    },
    delivery: {
      findUnique: async (args: { where: { id: string } }) => {
        const row = data.deliveries.find((item) => item.id === args.where.id);
        return row ? { ...row, subscription: { customerId: data.customer.id } } : null;
      },
      update: async (args: {
        where: { id: string };
        data: Partial<Data['deliveries'][number]>;
      }) => {
        const row = data.deliveries.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing delivery');
        }
        Object.assign(row, args.data);
        return row;
      },
    },
    order: {
      findUnique: async (args: { where: { id: string } }) => data.orders.find((row) => row.id === args.where.id) ?? null,
      update: async (args: { where: { id: string }; data: { status: string } }) => {
        const row = data.orders.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing order');
        }
        row.status = args.data.status;
        return row;
      },
    },
    deposit: {
      create: async (args: { data: { walletId: string; amount: number } }) => {
        const row = { id: `dep_${data.deposits.length + 1}`, ...args.data };
        data.deposits.push(row);
        return row;
      },
    },
  };

  const prisma = {
    ...base,
    $transaction: async <T>(
      fn: (tx: typeof base & { $queryRawUnsafe: (sql: string, ...args: unknown[]) => Promise<unknown> }) => Promise<T>,
    ): Promise<T> => {
      let snap: Data | null = null;
      let locked = false;
      const tx = {
        ...base,
        $queryRawUnsafe: async (sql: string, ...args: unknown[]) => {
          if (sql.includes('FOR UPDATE')) {
            await acquire();
            locked = true;
            meta.locks += 1;
            snap = clone();
            return [{ ...data.wallet }];
          }
          if (sql.includes('post_ledger')) {
            return [{ post_ledger: writeEntry(args) }];
          }
          throw new Error(`unexpected sql ${sql}`);
        },
      };
      try {
        return await fn(tx);
      } catch (error) {
        if (snap) {
          restore(snap);
        }
        throw error;
      } finally {
        if (locked) {
          release();
        }
      }
    },
  };

  const whatsapp = {
    send: async (input: OutboundPayload) => {
      if (gate.mode === 'all-closed' || (gate.mode === 'text-closed' && input.kind === 'text')) {
        throw new Error('Outside the 24-hour window; only an approved template can be sent');
      }
      sent.push(input);
      return { messageId: `m${sent.length}` };
    },
  };
  const pushProvider: PushProvider = {
    name: 'fake',
    send: async (input) => {
      if (push.fail) {
        throw new Error('push down');
      }
      push.sent.push({ title: input.title, body: input.body });
      return { id: 'push_1' };
    },
  };
  const service = new WalletService(
    prisma as unknown as PrismaClient,
    pushProvider,
    whatsapp as unknown as WhatsAppOutbound,
  );
  return { service, data, push, sent, gate, meta };
}

describe('wallet service', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('posts a credit once for the same idempotency key', async () => {
    const { service, data } = harness();
    const first = await service.credit({ customerId: 'cus_1', amount: 2_500, idempotencyKey: 'topup-1' });
    const second = await service.credit({ customerId: 'cus_1', amount: 2_500, idempotencyKey: 'topup-1' });
    expect(second).toEqual(first);
    expect(data.wallet.balance).toBe(2_600);
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0]?.type).toBe('TOPUP');
  });

  it('refuses a second debit that would overdraw, even when both run together', async () => {
    const { service, data, meta } = harness();
    const settled = await Promise.allSettled([
      service.debit({ customerId: 'cus_1', amount: 60, idempotencyKey: 'a' }),
      service.debit({ customerId: 'cus_1', amount: 60, idempotencyKey: 'b' }),
    ]);
    expect(settled.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
    const denied = settled.find((row) => row.status === 'rejected');
    expect(denied?.status).toBe('rejected');
    if (denied?.status === 'rejected') {
      expect(denied.reason).toBeInstanceOf(BadRequestException);
    }
    expect(data.wallet.balance).toBe(40);
    expect(data.entries).toHaveLength(1);
    expect(meta.locks).toBe(2);
  });

  it('keeps the customer minimum, the zone minimum, and the pay-later limit', async () => {
    const { service, data } = harness();
    data.wallet.balance = 5_000;
    data.wallet.minBalance = 3_000;
    await expect(service.debit({ customerId: 'cus_1', amount: 3_000, idempotencyKey: 'min' })).rejects.toThrow(
      'Not enough balance',
    );
    data.wallet.minBalance = 0;
    data.zones.z1 = 4_000;
    await expect(service.debit({ customerId: 'cus_1', amount: 2_000, idempotencyKey: 'zone' })).rejects.toThrow(
      'Not enough balance',
    );
    data.zones.z1 = 0;
    data.wallet.balance = 0;
    data.wallet.creditLimit = 5_000;
    await service.debit({ customerId: 'cus_1', amount: 5_000, idempotencyKey: 'limit' });
    expect(data.wallet.balance).toBe(-5_000);
    await expect(service.debit({ customerId: 'cus_1', amount: 1, idempotencyKey: 'past' })).rejects.toThrow(
      'Not enough balance',
    );
    expect(data.wallet.balance).toBe(-5_000);
  });

  it('reverses an entry once and refuses a reversal that would overdraw', async () => {
    const { service, data } = harness();
    const debit = await service.debit({ customerId: 'cus_1', amount: 40, idempotencyKey: 'spend' });
    const reversed = await service.reverse(debit.id);
    const again = await service.reverse(debit.id);
    expect(again.id).toBe(reversed.id);
    expect(data.wallet.balance).toBe(100);
    expect(data.entries.filter((row) => row.type === 'REVERSAL')).toHaveLength(1);

    data.wallet.balance = 10;
    const credit = await service.credit({ customerId: 'cus_1', amount: 50, idempotencyKey: 'add' });
    await service.debit({ customerId: 'cus_1', amount: 50, idempotencyKey: 'use' });
    await expect(service.reverse(credit.id)).rejects.toThrow('Not enough balance');
    expect(data.wallet.balance).toBe(10);
  });

  it('charges a delivered stop for the planned quantity and credits the shortfall', async () => {
    const { service, data } = harness();
    data.wallet.balance = 1_000;
    data.deliveries.push({ id: 'del_1', status: 'OUT', qty: 2, unitPrice: null, failureReason: null });
    await service.applyDelivery({
      deliveryId: 'del_1',
      customerId: 'cus_1',
      zoneId: 'z1',
      status: 'DELIVERED',
      reason: null,
      plannedQty: 2,
      deliveredQty: 1,
      unitPrice: 100,
    });
    expect(data.wallet.balance).toBe(900);
    expect(data.entries.map((row) => row.amount)).toEqual([-200, 100]);
    expect(data.deliveries[0]).toMatchObject({ status: 'DELIVERED', qty: 1, unitPrice: 100 });
  });

  it('leaves the stop out for delivery when the wallet cannot cover it', async () => {
    const { service, data } = harness();
    data.wallet.balance = 150;
    data.deliveries.push({ id: 'del_1', status: 'OUT', qty: 2, unitPrice: null, failureReason: null });
    await expect(
      service.applyDelivery({
        deliveryId: 'del_1',
        customerId: 'cus_1',
        zoneId: 'z1',
        status: 'DELIVERED',
        reason: null,
        plannedQty: 2,
        deliveredQty: 2,
        unitPrice: 100,
      }),
    ).rejects.toThrow('Not enough balance');
    expect(data.wallet.balance).toBe(150);
    expect(data.entries).toHaveLength(0);
    expect(data.deliveries[0]?.status).toBe('OUT');
  });

  it('delivers to an invoice customer without charging the wallet', async () => {
    const { service, data } = harness();
    data.customer.billingMode = 'INVOICE';
    data.wallet.balance = 0;
    data.deliveries.push({ id: 'del_1', status: 'OUT', qty: 2, unitPrice: null, failureReason: null });
    await service.applyDelivery({
      deliveryId: 'del_1',
      customerId: 'cus_1',
      zoneId: 'z1',
      status: 'DELIVERED',
      reason: null,
      plannedQty: 2,
      deliveredQty: 1,
      unitPrice: 100,
    });
    expect(data.wallet.balance).toBe(0);
    expect(data.entries).toHaveLength(0);
    expect(data.deliveries[0]).toMatchObject({ status: 'DELIVERED', qty: 1, unitPrice: 100 });
  });

  it('credits a missed delivery only when it was already charged', async () => {
    const { service, data } = harness();
    data.wallet.balance = 1_000;
    data.deliveries.push({ id: 'del_1', status: 'OUT', qty: 2, unitPrice: null, failureReason: null });
    await service.applyDelivery({
      deliveryId: 'del_1',
      customerId: 'cus_1',
      zoneId: 'z1',
      status: 'FAILED',
      reason: 'gate closed',
      plannedQty: 2,
      deliveredQty: 0,
      unitPrice: 100,
    });
    expect(data.entries).toHaveLength(0);
    expect(data.wallet.balance).toBe(1_000);
    await service.creditUndelivered('del_1');
    expect(data.entries).toHaveLength(0);

    data.deliveries[0]!.status = 'OUT';
    await service.applyDelivery({
      deliveryId: 'del_1',
      customerId: 'cus_1',
      zoneId: 'z1',
      status: 'DELIVERED',
      reason: null,
      plannedQty: 2,
      deliveredQty: 2,
      unitPrice: 100,
    });
    data.deliveries[0]!.status = 'MISSED';
    await service.creditUndelivered('del_1');
    await service.creditUndelivered('del_1');
    expect(data.wallet.balance).toBe(1_000);
    expect(data.entries.filter((row) => row.idempotencyKey === 'delivery-credit:del_1')).toHaveLength(1);
  });

  it('charges an add-on order once when it is confirmed', async () => {
    const { service, data } = harness();
    data.wallet.balance = 1_000;
    data.orders.push({ id: 'ord_1', customerId: 'cus_1', walletId: 'wal_1', status: 'PENDING', total: 150 });
    await service.confirmOrder('ord_1');
    await service.confirmOrder('ord_1');
    expect(data.orders[0]?.status).toBe('CONFIRMED');
    expect(data.wallet.balance).toBe(850);
    expect(data.entries.filter((row) => row.type === 'ORDER_CHARGE')).toHaveLength(1);

    data.orders.push({ id: 'ord_2', customerId: 'cus_1', walletId: 'wal_1', status: 'PENDING', total: 10_000 });
    await expect(service.confirmOrder('ord_2')).rejects.toThrow('Not enough balance');
    expect(data.orders[1]?.status).toBe('PENDING');
    expect(data.wallet.balance).toBe(850);
  });

  it('holds a security deposit as its own entry and does not hold it twice', async () => {
    const { service, data } = harness();
    data.wallet.balance = 1_000;
    await service.holdDeposit({ customerId: 'cus_1', amount: 200, idempotencyKey: 'deposit-1' });
    await service.holdDeposit({ customerId: 'cus_1', amount: 200, idempotencyKey: 'deposit-1' });
    expect(data.wallet.balance).toBe(800);
    expect(data.deposits).toEqual([{ id: 'dep_1', walletId: 'wal_1', amount: 200 }]);
    expect(data.entries[0]?.type).toBe('DEPOSIT');
    expect(data.entries[0]?.amount).toBe(-200);
  });

  it('pauses after the grace period and resumes only a wallet pause', async () => {
    const { service, data, meta } = harness();
    meta.now = new Date();
    await service.debit({ customerId: 'cus_1', amount: 100, idempotencyKey: 'empty' });
    expect(data.subscriptions[0]?.status).toBe('ACTIVE');
    await service.reviewAll(new Date(meta.now.getTime() + 2 * 24 * 60 * 60 * 1000));
    expect(data.subscriptions[0]?.status).toBe('PAUSED');
    expect(data.changes[0]?.source).toBe('WALLET');

    meta.now = new Date(meta.now.getTime() + 3 * 24 * 60 * 60 * 1000);
    await service.credit({ customerId: 'cus_1', amount: 50, idempotencyKey: 'back', now: meta.now });
    expect(data.subscriptions[0]?.status).toBe('ACTIVE');

    data.subscriptions[0]!.status = 'PAUSED';
    data.changes.push({
      id: 'chg_manual',
      subscriptionId: 'sub_1',
      qtyPerDay: 1,
      slot: 'MORNING',
      status: 'PAUSED',
      source: 'WHATSAPP',
      createdAt: new Date(meta.now.getTime() + 1_000),
    });
    await service.credit({ customerId: 'cus_1', amount: 10, idempotencyKey: 'more', now: meta.now });
    expect(data.subscriptions[0]?.status).toBe('PAUSED');
  });

  it('sends one low-balance alert and a top-up reminder only when auto top-up is on', async () => {
    const { service, data, push, sent } = harness();
    data.wallet.balance = 25_000;
    data.wallet.autoTopUp = true;
    await service.debit({ customerId: 'cus_1', amount: 10_000, idempotencyKey: 'low' });
    await service.debit({ customerId: 'cus_1', amount: 1_000, idempotencyKey: 'lower' });
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]?.title).toBe(t('en', 'wallet.lowTitle'));
    expect(push.sent[0]?.body).toContain(t('en', 'wallet.lowBody'));
    expect(push.sent[0]?.body).toContain(t('en', 'wallet.topUpReminder'));
    expect(sent.map((row) => row.kind)).toEqual(['text']);
    expect(data.notifications).toHaveLength(1);
  });

  it('uses the approved template outside the 24-hour window and still posts when sending fails', async () => {
    const { service, data, sent, gate, push } = harness();
    data.wallet.balance = 30_000;
    data.tokens = [];
    gate.mode = 'text-closed';
    await service.debit({ customerId: 'cus_1', amount: 15_000, idempotencyKey: 'tpl' });
    expect(sent.map((row) => row.kind)).toEqual(['template']);
    expect(data.wallet.balance).toBe(15_000);

    gate.mode = 'all-closed';
    push.fail = true;
    data.tokens = [{ customerId: 'cus_1', token: 'device-1' }];
    data.wallet.balance = 30_000;
    await service.debit({ customerId: 'cus_1', amount: 15_000, idempotencyKey: 'quiet' });
    expect(data.wallet.balance).toBe(15_000);
    expect(data.notifications.at(-1)?.status).toBe('QUEUED');
  });

  it('skips WhatsApp when the customer has opted out', async () => {
    const { service, data, sent } = harness();
    data.customer.whatsappOptIn = false;
    data.wallet.balance = 25_000;
    await service.debit({ customerId: 'cus_1', amount: 10_000, idempotencyKey: 'opt' });
    expect(sent).toHaveLength(0);
    expect(data.notifications[0]?.status).toBe('SENT');
  });

  it('uses the line and amount the customer chose once auto top-up is on', async () => {
    const { service, data, push } = harness();
    Object.assign(data.wallet, { balance: 100_000, autoTopUp: true, autoTopUpBelow: 80_000, autoTopUpAmount: 300_000 });
    await service.debit({ customerId: 'cus_1', amount: 10_000, idempotencyKey: 'above' });
    expect(push.sent).toHaveLength(0);
    await service.debit({ customerId: 'cus_1', amount: 15_000, idempotencyKey: 'below' });
    expect(push.sent[0]?.body).toContain('3,000');
    expect(data.notifications[0]).toMatchObject({ event: 'LOW_BALANCE', channel: 'PUSH', status: 'SENT' });

    const off = harness();
    Object.assign(off.data.wallet, { balance: 100_000, autoTopUp: false, autoTopUpBelow: 80_000 });
    await off.service.debit({ customerId: 'cus_1', amount: 30_000, idempotencyKey: 'off' });
    expect(off.push.sent).toHaveLength(0);
  });

  it('keeps to the low-balance switches the customer set', async () => {
    const { service, data, push, sent } = harness();
    data.wallet.balance = 25_000;
    Object.assign(data.customer, { notifyPref: { push: true, sms: true, whatsapp: true, topics: { LOW_BALANCE: { push: false, sms: false, whatsapp: true } } } });
    await service.debit({ customerId: 'cus_1', amount: 10_000, idempotencyKey: 'wa' });
    expect(push.sent).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(data.notifications[0]).toMatchObject({ event: 'LOW_BALANCE', channel: 'WHATSAPP', status: 'SENT' });

    const muted = harness();
    muted.data.wallet.balance = 25_000;
    Object.assign(muted.data.customer, { notifyPref: { push: true, sms: true, whatsapp: true, topics: { LOW_BALANCE: { push: false, sms: false, whatsapp: false } } } });
    await muted.service.debit({ customerId: 'cus_1', amount: 10_000, idempotencyKey: 'muted' });
    expect(muted.push.sent).toHaveLength(0);
    expect(muted.sent).toHaveLength(0);
    expect(muted.data.notifications[0]).toMatchObject({ event: 'LOW_BALANCE', channel: null, status: 'FAILED' });
  });
});
