import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { OpsService } from './ops.service.js';

describe('wallet approvals', () => {
  it('posts an adjustment only after a different person approves it', async () => {
    const { ops, adjusted } = harness();
    await expect(ops.decide('apr_1', { decision: 'approve' }, 'user_a')).rejects.toBeInstanceOf(BadRequestException);
    expect(adjusted).toEqual([]);
    await expect(ops.decide('apr_1', { decision: 'approve' }, 'user_b')).resolves.toEqual({ id: 'apr_1', status: 'APPROVED' });
    expect(adjusted).toEqual([
      { customerId: 'cus_1', amount: 5000, approvalId: 'apr_1', idempotencyKey: 'approval:apr_1', createdBy: 'user_b' },
    ]);
    await expect(ops.decide('apr_1', { decision: 'approve' }, 'user_c')).rejects.toBeInstanceOf(ConflictException);
    expect(adjusted).toHaveLength(1);
  });

  it('rejects a request without moving the wallet', async () => {
    const { ops, adjusted } = harness();
    await expect(ops.decide('apr_1', { decision: 'reject' }, 'user_b')).resolves.toEqual({ id: 'apr_1', status: 'REJECTED' });
    expect(adjusted).toEqual([]);
  });
});

function harness(): { ops: OpsService; adjusted: unknown[] } {
  const adjusted: unknown[] = [];
  let status = 'PENDING';
  const prisma = {
    approval: {
      findUnique: async () => ({
        id: 'apr_1',
        kind: 'ADJUSTMENT',
        status,
        requestedBy: 'user_a',
        amount: 5000,
        wallet: { customerId: 'cus_1' },
        refunds: [],
      }),
      update: async (input: { data: { status: string } }) => {
        status = input.data.status;
        return { id: 'apr_1', status };
      },
    },
    refund: { update: async () => ({}) },
  };
  const wallets = {
    adjust: async (input: unknown) => {
      adjusted.push(input);
      return { id: 'led_1', balance: 5000 };
    },
    refundToWallet: async () => ({ id: 'led_1', balance: 5000 }),
  };
  return {
    ops: new OpsService(prisma as unknown as ConstructorParameters<typeof OpsService>[0], wallets as unknown as ConstructorParameters<typeof OpsService>[1], {} as unknown as ConstructorParameters<typeof OpsService>[2]),
    adjusted,
  };
}
