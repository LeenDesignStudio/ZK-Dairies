var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { toCsv } from '../reports/sheet.js';
import { AccountsService } from './accounts.service.js';
import { leadStats } from './leads.js';
let LeadsService = class LeadsService {
    prisma;
    accounts;
    constructor(prisma, accounts) {
        this.prisma = prisma;
        this.accounts = accounts;
    }
    async list(now = new Date()) {
        const leads = await this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
        const stats = leadStats(leads.map((lead) => ({ ...lead, month: businessDateIso(lead.createdAt).slice(0, 7) })), businessDateIso(now).slice(0, 7));
        return { stats, rows: leads.map(toRow) };
    }
    async get(id) {
        const lead = await this.prisma.lead.findUnique({ where: { id } });
        if (!lead) {
            throw new NotFoundException('Lead not found');
        }
        return toRow(lead);
    }
    async setStatus(id, status) {
        const lead = await this.get(id);
        if (lead.status === 'CONVERTED') {
            throw new BadRequestException('This lead is already a customer');
        }
        return toRow(await this.prisma.lead.update({ where: { id }, data: { status } }));
    }
    async convert(id, input, now = new Date()) {
        const lead = await this.get(id);
        if (lead.status === 'CONVERTED') {
            throw new BadRequestException('This lead is already a customer');
        }
        const customer = await this.accounts.add({ ...input, phone: lead.phone }, now);
        await this.prisma.lead.update({ where: { id }, data: { status: 'CONVERTED', customerId: customer.id } });
        return { id, customerId: customer.id };
    }
    async exportCsv() {
        const { rows } = await this.list();
        return {
            csv: toCsv(['name', 'phone', 'area', 'address', 'quantity', 'pack', 'slot', 'registered', 'status'], rows.map((row) => [
                row.name,
                row.phone,
                row.area,
                row.address,
                row.wantedQty === null ? '' : String(row.wantedQty),
                row.wantedUnit ?? '',
                row.wantedSlot ?? '',
                businessDateIso(new Date(row.at)),
                row.status,
            ])),
        };
    }
};
LeadsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(AccountsService)),
    __metadata("design:paramtypes", [PrismaClient,
        AccountsService])
], LeadsService);
export { LeadsService };
function toRow(lead) {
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
//# sourceMappingURL=leads.service.js.map