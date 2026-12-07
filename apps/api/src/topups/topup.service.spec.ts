import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { FakePaymentGateway, PaymentGatewaySet, SANDBOX_SALT } from '../providers/payment-gateway.js';
import { integrityHash } from '../providers/payment-hash.js';
import type { StorageProvider } from '../providers/types.js';
import { WalletService } from '../wallet/wallet.service.js';
import { TopUpService } from './topup.service.js';

type Row = {
  id: string;
  walletId: string;
  gateway: string;
  amount: number;
  status: string;
  gatewayRef: string | null;
  rawCallback: unknown;
  proofKey: string | null;
  promoCode: string | null;
  createdAt: Date;
};

function signed(topUpId: string, amount = '50000'): Record<string, string> {
  const payload: Record<string, string> = {
    pp_Amount: amount,
    pp_BillReference: topUpId,
    pp_ResponseCode: '111',
    pp_RetreivalReferenceNo: 'JC-1001',
  };
  payload.pp_SecureHash = integrityHash(SANDBOX_SALT, payload);
  return payload;
}

function harness(rewards?: Pick<RewardsService, 'checkCode' | 'onTopUp'>): {
  service: TopUpService;
  rows: Row[];
  credits: { amount: number; idempotencyKey: string }[];
  jazz: FakePaymentGateway;
  files: string[];
} {
  const rows: Row[] = [];
  const credits: { amount: number; idempotencyKey: string }[] = [];
  const files: string[] = [];
  const jazz = new FakePaymentGateway('jazzcash');
  const payments = new PaymentGatewaySet({
    jazzcash: jazz,
    easypaisa: new FakePaymentGateway('easypaisa'),
    card: new FakePaymentGateway('card'),
  });
  const prisma = {
    wallet: {
      findUnique: async () => ({ id: 'wal_1', customerId: 'cus_1' }),
    },
    topUp: {
      create: async (args: {
        data: { walletId: string; gateway: string; amount: number; status: string; promoCode?: string };
      }) => {
        const row: Row = {
          id: `top_${rows.length + 1}`,
          walletId: args.data.walletId,
          gateway: args.data.gateway,
          amount: args.data.amount,
          status: args.data.status,
          gatewayRef: null,
          rawCallback: null,
          proofKey: null,
          promoCode: args.data.promoCode ?? null,
          createdAt: new Date(),
        };
        rows.push(row);
        return row;
      },
      findUnique: async (args: { where: { id?: string; gatewayRef?: string }; include?: { wallet: boolean } }) => {
        const found = rows.find(
          (row) =>
            (args.where.id !== undefined && row.id === args.where.id) ||
            (args.where.gatewayRef !== undefined && row.gatewayRef === args.where.gatewayRef),
        );
        if (!found) {
          return null;
        }
        return args.include?.wallet ? { ...found, wallet: { customerId: 'cus_1' } } : found;
      },
      findMany: async (args: { where: { status: string; gateway: { in: string[] }; createdAt: { lt: Date } } }) =>
        rows.filter(
          (row) =>
            row.status === args.where.status &&
            args.where.gateway.in.includes(row.gateway) &&
            row.createdAt < args.where.createdAt.lt,
        ),
      update: async (args: { where: { id: string }; data: Partial<Row> }) => {
        const row = rows.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing top-up');
        }
        Object.assign(row, args.data);
        return row;
      },
      updateMany: async (args: { where: { id: string; status: string }; data: { status: string } }) => {
        const row = rows.find((item) => item.id === args.where.id && item.status === args.where.status);
        if (!row) {
          return { count: 0 };
        }
        row.status = args.data.status;
        return { count: 1 };
      },
    },
  };
  const wallets = {
    credit: async (input: { amount: number; idempotencyKey: string }) => {
      credits.push({ amount: input.amount, idempotencyKey: input.idempotencyKey });
      return { id: 'led_1', balance: input.amount };
    },
  };
  const storage: StorageProvider = {
    name: 'fake',
    put: async (input) => {
      files.push(input.key);
      return { key: input.key };
    },
    signedUrl: async (key) => `memory://${key}`,
  };
  const customers = { customerId: async () => 'cus_1' };
  const service = new TopUpService(
    prisma as unknown as PrismaClient,
    wallets as unknown as WalletService,
    payments,
    storage,
    customers as unknown as CustomerAuthService,
    rewards as RewardsService | undefined,
  );
  return { service, rows, credits, jazz, files };
}

describe('top-ups', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('credits a recorded callback once and ignores a duplicate', async () => {
    const { service, rows, credits } = harness();
    const started = await service.start(undefined, { gateway: 'jazzcash', amount: 50_000 });
    expect(started.url.startsWith('https://payments.sandbox.invalid/jazzcash?')).toBe(true);
    expect(started.url.toLowerCase()).not.toContain('cvv');
    const payload = signed(started.id);
    await expect(service.callback('jazzcash', payload)).resolves.toEqual({ status: 'CONFIRMED' });
    await expect(service.callback('jazzcash', payload)).resolves.toEqual({ status: 'CONFIRMED' });
    expect(credits).toEqual([{ amount: 50_000, idempotencyKey: `topup:sandbox:${started.id}` }]);
    expect(rows[0]?.rawCallback).toEqual(payload);
    expect(rows[0]?.status).toBe('CONFIRMED');
  });

  it('rejects a bad hash and does not credit when the inquiry is unpaid or the amount differs', async () => {
    const { service, rows, credits, jazz } = harness();
    const started = await service.start(undefined, { gateway: 'jazzcash', amount: 50_000 });
    const payload = signed(started.id);
    await expect(service.callback('jazzcash', { ...payload, pp_SecureHash: 'DEADBEEF' })).rejects.toThrow(
      'Payment signature is not valid',
    );
    expect(credits).toHaveLength(0);
    expect(rows[0]?.rawCallback).toBeNull();

    jazz.inquiry = { paid: false, failed: false, amount: 50_000, gatewayRef: 'JC-1001' };
    await expect(service.callback('jazzcash', payload)).resolves.toEqual({ status: 'PENDING' });
    expect(credits).toHaveLength(0);

    jazz.inquiry = { paid: true, failed: false, amount: 1, gatewayRef: 'JC-1001' };
    await expect(service.callback('jazzcash', payload)).resolves.toEqual({ status: 'PENDING' });
    expect(credits).toHaveLength(0);
    expect(rows[0]?.status).toBe('PENDING');
  });

  it('checks an old pending top-up and expires one the gateway never paid', async () => {
    const { service, rows, credits, jazz } = harness();
    const paid = await service.start(undefined, { gateway: 'jazzcash', amount: 50_000 });
    const unpaid = await service.start(undefined, { gateway: 'jazzcash', amount: 20_000 });
    const fresh = await service.start(undefined, { gateway: 'jazzcash', amount: 10_000 });
    rows[0]!.createdAt = new Date(Date.now() - 31 * 60 * 1000);
    rows[1]!.createdAt = new Date(Date.now() - 25 * 60 * 60 * 1000);
    jazz.inquiry = { paid: false, failed: false, amount: 20_000, gatewayRef: 'JC-open' };
    const first = await service.reconcile();
    expect(rows.find((row) => row.id === unpaid.id)?.status).toBe('EXPIRED');
    expect(rows.find((row) => row.id === fresh.id)?.status).toBe('PENDING');
    expect(first.confirmed).toBe(0);

    jazz.inquiry = null;
    rows[0]!.createdAt = new Date(Date.now() - 31 * 60 * 1000);
    const second = await service.reconcile();
    expect(second.confirmed).toBe(1);
    expect(rows.find((row) => row.id === paid.id)?.status).toBe('CONFIRMED');
    expect(credits).toHaveLength(1);
  });

  it('credits a bank transfer once when staff accept the proof', async () => {
    const { service, rows, credits, files } = harness();
    const started = await service.startBank(undefined, {
      amount: 75_000,
      proofBase64: Buffer.from('proof').toString('base64'),
      contentType: 'image/jpeg',
    });
    expect(files).toEqual([`topups/${started.id}`]);
    await expect(service.review(started.id, { decision: 'confirm' }, 'staff_1')).resolves.toEqual({ status: 'CONFIRMED' });
    await expect(service.review(started.id, { decision: 'confirm' }, 'staff_1')).resolves.toEqual({ status: 'CONFIRMED' });
    expect(credits).toEqual([{ amount: 75_000, idempotencyKey: `topup:bank:${started.id}` }]);
    expect(rows[0]?.gatewayRef).toBe(`bank:${started.id}`);

    const other = await service.start(undefined, { gateway: 'card', amount: 10_000 });
    await expect(service.review(other.id, { decision: 'confirm' }, 'staff_1')).rejects.toThrow(
      'This top-up is waiting on the gateway',
    );
  });

  it('keeps a promo code and asks for the reward after the wallet is credited', async () => {
    const called: string[] = [];
    const { service, rows, credits } = harness({
      checkCode: async () => 'MILK10',
      onTopUp: async (id) => {
        called.push(id);
      },
    });
    const started = await service.start(undefined, { gateway: 'jazzcash', amount: 50_000, code: 'milk10' });
    expect(rows[0]?.promoCode).toBe('MILK10');
    const payload = signed(started.id);
    await service.callback('jazzcash', payload);
    await service.callback('jazzcash', payload);
    expect(called).toEqual([started.id, started.id]);
    expect(credits).toHaveLength(1);
  });

  it('rejects an invalid promo before opening checkout', async () => {
    const { service, rows } = harness({
      checkCode: async () => {
        throw new BadRequestException('Promo code is not valid');
      },
      onTopUp: async () => undefined,
    });
    await expect(service.start(undefined, { gateway: 'jazzcash', amount: 50_000, code: 'nope' })).rejects.toThrow(
      'Promo code is not valid',
    );
    expect(rows).toHaveLength(0);
  });
});
