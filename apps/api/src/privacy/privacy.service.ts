import { ConflictException, Inject, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { parseBody } from '../parse.js';

const decisionSchema = z.object({ decision: z.enum(['approve', 'reject']) });
const revokeSchema = z.object({ kind: z.enum(['staff', 'customer', 'rider', 'device']) });

const STORED = [
  { table: 'Customer', column: 'phone', model: 'customer' },
  { table: 'Rider', column: 'phone', model: 'rider' },
  { table: 'FamilyContact', column: 'phone', model: 'familyContact' },
  { table: 'Lead', column: 'phone', model: 'lead' },
  { table: 'Lead', column: 'addressText', model: 'lead' },
  { table: 'FlowSubmission', column: 'phone', model: 'flowSubmission' },
  { table: 'OtpChallenge', column: 'phone', model: 'otpChallenge' },
  { table: 'Address', column: 'text', model: 'address' },
  { table: 'Payment', column: 'reference', model: 'payment' },
  { table: 'TopUp', column: 'gatewayRef', model: 'topUp' },
  { table: 'GatewaySettlement', column: 'gatewayRef', model: 'gatewaySettlement' },
] as const;

type StoredModel = (typeof STORED)[number]['model'];

export type PrivacyRequest = {
  id: string;
  kind: string;
  status: string;
  customer: string;
  at: string;
};

export type SessionRow = {
  id: string;
  kind: 'staff' | 'customer' | 'rider' | 'device';
  who: string;
  at: string;
};

export type CustomerExport = {
  name: string;
  phone: string;
  language: string;
  status: string;
  addresses: { label: string; text: string }[];
  subscriptions: { status: string; qtyPerDay: number; slot: string }[];
  balance: number | null;
};

export type PrivacyDecision = {
  id: string;
  status: 'DONE' | 'REJECTED';
  export?: CustomerExport;
};

@Injectable()
export class PrivacyService implements OnModuleInit {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async onModuleInit(): Promise<void> {
    for (const column of STORED) {
      try {
        await this.sealColumn(column.table, column.column, column.model);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'failed';
        console.error(`Seal ${column.table}.${column.column}: ${message}`);
      }
    }
  }

  async requests(): Promise<PrivacyRequest[]> {
    const rows = await this.prisma.dataRequest.findMany({
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      customer: row.customer.name,
      at: row.createdAt.toISOString(),
    }));
  }

  async decide(id: string, body: unknown): Promise<PrivacyDecision> {
    const input = parseBody(decisionSchema, body);
    const row = await this.prisma.dataRequest.findUnique({ where: { id }, include: { customer: true } });
    if (!row) {
      throw new NotFoundException('Not found');
    }
    if (row.status !== 'PENDING') {
      throw new ConflictException('This request is already decided');
    }
    if (input.decision === 'reject') {
      await this.prisma.dataRequest.update({ where: { id }, data: { status: 'REJECTED' } });
      return { id, status: 'REJECTED' };
    }
    if (row.kind === 'EXPORT') {
      const exported = await this.exportOf(row.customerId);
      await this.prisma.dataRequest.update({ where: { id }, data: { status: 'DONE' } });
      return { id, status: 'DONE', export: exported };
    }
    await this.removeCustomer(row.customerId, id);
    return { id, status: 'DONE' };
  }

  async sessions(): Promise<SessionRow[]> {
    const [staff, customers, riders, devices] = await Promise.all([
      this.prisma.refreshToken.findMany({
        where: { revokedAt: null },
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.customerSession.findMany({
        where: { revokedAt: null },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.riderSession.findMany({
        where: { revokedAt: null },
        include: { rider: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.riderDevice.findMany({
        where: { approved: true },
        include: { rider: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return [
      ...staff.map((row) => ({ id: row.id, kind: 'staff' as const, who: row.user.email, at: row.createdAt.toISOString() })),
      ...customers.map((row) => ({ id: row.id, kind: 'customer' as const, who: row.customer.name, at: row.createdAt.toISOString() })),
      ...riders.map((row) => ({ id: row.id, kind: 'rider' as const, who: row.rider.name, at: row.createdAt.toISOString() })),
      ...devices.map((row) => ({ id: row.id, kind: 'device' as const, who: row.rider.name, at: row.createdAt.toISOString() })),
    ];
  }

  async revoke(id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(revokeSchema, body);
    if (input.kind === 'staff') {
      const row = await this.prisma.refreshToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
      return found(id, row.count);
    }
    if (input.kind === 'customer') {
      const row = await this.prisma.customerSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
      return found(id, row.count);
    }
    if (input.kind === 'rider') {
      const row = await this.prisma.riderSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
      return found(id, row.count);
    }
    const row = await this.prisma.riderDevice.updateMany({ where: { id, approved: true }, data: { approved: false } });
    return found(id, row.count);
  }

  private async exportOf(customerId: string): Promise<CustomerExport> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        addresses: { select: { label: true, text: true } },
        subscriptions: { select: { status: true, qtyPerDay: true, slot: true } },
        wallet: { select: { balance: true } },
      },
    });
    if (!customer) {
      throw new NotFoundException('Not found');
    }
    return {
      name: customer.name,
      phone: customer.phone,
      language: customer.language,
      status: customer.status,
      addresses: customer.addresses.map((address) => ({ label: address.label, text: address.text })),
      subscriptions: customer.subscriptions.map((subscription) => ({
        status: subscription.status,
        qtyPerDay: subscription.qtyPerDay,
        slot: subscription.slot,
      })),
      balance: customer.wallet?.balance ?? null,
    };
  }

  private async removeCustomer(customerId: string, requestId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.customer.update({
        where: { id: customerId },
        data: { name: 'Deleted customer', phone: `deleted:${customerId}`, status: 'INACTIVE' },
      }),
      this.prisma.address.updateMany({ where: { customerId }, data: { text: 'Removed' } }),
      this.prisma.familyContact.deleteMany({ where: { customerId } }),
      this.prisma.subscription.updateMany({
        where: { customerId, status: { not: 'CANCELLED' } },
        data: { status: 'CANCELLED' },
      }),
      this.prisma.customerSession.updateMany({
        where: { customerId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.dataRequest.update({ where: { id: requestId }, data: { status: 'DONE' } }),
    ]);
  }

  private async sealColumn(table: string, column: string, model: StoredModel): Promise<void> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string; value: string | null }>>(
      `SELECT id, "${column}" AS value FROM "${table}" WHERE "${column}" IS NOT NULL AND "${column}" NOT LIKE 'zk1.%'`,
    );
    for (const row of rows) {
      if (row.value === null) {
        continue;
      }
      const delegates = this.prisma as unknown as Record<
        StoredModel,
        { update: (args: { where: { id: string }; data: Record<string, string> }) => Promise<unknown> }
      >;
      await delegates[model].update({ where: { id: row.id }, data: { [column]: row.value } });
    }
  }
}

function found(id: string, count: number): { id: string } {
  if (count < 1) {
    throw new NotFoundException('Not found');
  }
  return { id };
}
