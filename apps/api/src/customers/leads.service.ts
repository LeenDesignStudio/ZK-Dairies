import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { toCsv } from '../reports/sheet.js';
import { AccountsService, type AddInput } from './accounts.service.js';
import { leadStats } from './leads.js';

export type LeadState = 'OUT_OF_ZONE' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';

export type LeadRow = {
  id: string;
  name: string;
  phone: string;
  area: string;
  address: string;
  lat: string | null;
  lng: string | null;
  wantedQty: number | null;
  wantedUnit: string | null;
  wantedSlot: string | null;
  status: LeadState;
  customerId: string | null;
  at: string;
};

@Injectable()
export class LeadsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  async list(now = new Date()) {
    const leads = await this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
    const stats = leadStats(
      leads.map((lead) => ({ ...lead, month: businessDateIso(lead.createdAt).slice(0, 7) })),
      businessDateIso(now).slice(0, 7),
    );
    return { stats, rows: leads.map(toRow) };
  }

  async get(id: string): Promise<LeadRow> {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      throw new NotFoundException('Lead not found');
    }
    return toRow(lead);
  }

  async setStatus(id: string, status: Exclude<LeadState, 'CONVERTED'>): Promise<LeadRow> {
    const lead = await this.get(id);
    if (lead.status === 'CONVERTED') {
      throw new BadRequestException('This lead is already a customer');
    }
    return toRow(await this.prisma.lead.update({ where: { id }, data: { status } }));
  }

  async convert(id: string, input: Omit<AddInput, 'phone'>, now = new Date()): Promise<{ id: string; customerId: string }> {
    const lead = await this.get(id);
    if (lead.status === 'CONVERTED') {
      throw new BadRequestException('This lead is already a customer');
    }
    const customer = await this.accounts.add({ ...input, phone: lead.phone }, now);
    await this.prisma.lead.update({ where: { id }, data: { status: 'CONVERTED', customerId: customer.id } });
    return { id, customerId: customer.id };
  }

  async exportCsv(): Promise<{ csv: string }> {
    const { rows } = await this.list();
    return {
      csv: toCsv(
        ['name', 'phone', 'area', 'address', 'quantity', 'pack', 'slot', 'registered', 'status'],
        rows.map((row) => [
          row.name,
          row.phone,
          row.area,
          row.address,
          row.wantedQty === null ? '' : String(row.wantedQty),
          row.wantedUnit ?? '',
          row.wantedSlot ?? '',
          businessDateIso(new Date(row.at)),
          row.status,
        ]),
      ),
    };
  }
}

function toRow(lead: {
  id: string;
  name: string;
  phone: string;
  area: string;
  addressText: string;
  lat: { toString(): string } | null;
  lng: { toString(): string } | null;
  wantedQty: number | null;
  wantedUnit: string | null;
  wantedSlot: string | null;
  status: LeadState;
  customerId: string | null;
  createdAt: Date;
}): LeadRow {
  return {
    id: lead.id,
    name: lead.name,
    phone: lead.phone,
    area: lead.area,
    address: lead.addressText,
    lat: lead.lat?.toString() ?? null,
    lng: lead.lng?.toString() ?? null,
    wantedQty: lead.wantedQty,
    wantedUnit: lead.wantedUnit,
    wantedSlot: lead.wantedSlot,
    status: lead.status,
    customerId: lead.customerId,
    at: lead.createdAt.toISOString(),
  };
}
