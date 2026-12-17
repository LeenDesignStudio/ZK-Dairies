import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PrivacyService } from './privacy.service.js';

type Customer = { id: string; name: string; phone: string; language: string; status: string };
type RequestRow = { id: string; customerId: string; kind: string; status: string; createdAt: Date };
type Address = { customerId: string; label: string; text: string };
type Subscription = { customerId: string; status: string; qtyPerDay: number; slot: string };

function harness(): {
  service: PrivacyService;
  customer: Customer;
  ledger: { id: string }[];
  audit: unknown[];
} {
  const customer: Customer = { id: 'cus_1', name: 'Sana', phone: '+923001110001', language: 'ur', status: 'ACTIVE' };
  const requests: RequestRow[] = [
    { id: 'req_export', customerId: 'cus_1', kind: 'EXPORT', status: 'PENDING', createdAt: new Date('2026-12-07T00:00:00Z') },
    { id: 'req_delete', customerId: 'cus_1', kind: 'DELETION', status: 'PENDING', createdAt: new Date('2026-12-07T01:00:00Z') },
  ];
  const addresses: Address[] = [{ customerId: 'cus_1', label: 'Home', text: 'House 1' }];
  const subscriptions: Subscription[] = [{ customerId: 'cus_1', status: 'ACTIVE', qtyPerDay: 1, slot: 'MORNING' }];
  const ledger = [{ id: 'led_1' }];
  const audit: unknown[] = [];
  const prisma = {
    auditLog: {
      create: async (args: { data: unknown }) => {
        audit.push(args.data);
      },
    },
    deviceToken: { deleteMany: async () => ({ count: 0 }) },
    dataRequest: {
      findUnique: async (args: { where: { id: string } }) => {
        const row = requests.find((item) => item.id === args.where.id);
        return row ? { ...row, customer } : null;
      },
      update: async (args: { where: { id: string }; data: { status: string } }) => {
        const row = requests.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing request');
        }
        row.status = args.data.status;
        return row;
      },
    },
    customer: {
      findUnique: async () => ({
        ...customer,
        addresses,
        subscriptions,
        wallet: { balance: 500 },
      }),
      update: async (args: { data: Partial<Customer> }) => {
        Object.assign(customer, args.data);
        return customer;
      },
    },
    address: {
      updateMany: async (args: { data: { text: string } }) => {
        for (const row of addresses) {
          row.text = args.data.text;
        }
        return { count: addresses.length };
      },
    },
    familyContact: { deleteMany: async () => ({ count: 0 }) },
    subscription: {
      updateMany: async (args: { data: { status: string } }) => {
        for (const row of subscriptions) {
          if (row.status !== 'CANCELLED') {
            row.status = args.data.status;
          }
        }
        return { count: 1 };
      },
    },
    customerSession: { updateMany: async () => ({ count: 1 }) },
    $transaction: async (ops: Promise<unknown>[]) => {
      for (const op of ops) {
        await op;
      }
    },
  };
  return { service: new PrivacyService(prisma as never), customer, ledger, audit };
}

describe('privacy decisions', () => {
  it('rejects a request and leaves the customer', async () => {
    const { service, customer } = harness();
    await expect(service.decide('missing', { decision: 'reject' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.decide('req_export', { decision: 'reject' })).resolves.toEqual({ id: 'req_export', status: 'REJECTED' });
    expect(customer).toMatchObject({ name: 'Sana', phone: '+923001110001', status: 'ACTIVE' });
    await expect(service.decide('req_export', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('sends a copy only after approval, and logs who read it', async () => {
    const { service, audit } = harness();
    await expect(service.download('req_export', 'staff_1')).rejects.toBeInstanceOf(NotFoundException);
    const result = await service.decide('req_export', { decision: 'approve' });
    expect(result).toEqual({ id: 'req_export', status: 'DONE' });
    expect(await service.download('req_export', 'staff_1')).toEqual({
      name: 'Sana',
      phone: '+923001110001',
      language: 'ur',
      status: 'ACTIVE',
      addresses: [{ label: 'Home', text: 'House 1' }],
      subscriptions: [{ status: 'ACTIVE', qtyPerDay: 1, slot: 'MORNING' }],
      balance: 500,
    });
    expect(audit).toEqual([{ actorId: 'staff_1', action: 'GET requests.export', entity: 'privacy', entityId: 'req_export' }]);
    await expect(service.decide('req_export', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('anonymizes a customer on deletion and keeps the ledger', async () => {
    const { service, customer, ledger } = harness();
    await expect(service.decide('req_delete', { decision: 'approve' })).resolves.toEqual({ id: 'req_delete', status: 'DONE' });
    expect(customer).toMatchObject({ name: 'Deleted customer', phone: 'deleted:cus_1', status: 'INACTIVE' });
    expect(ledger).toEqual([{ id: 'led_1' }]);
  });
});
