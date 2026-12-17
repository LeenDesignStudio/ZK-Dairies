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
import { Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { slaOverdue } from '../support/handoff.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { toCsv } from '../reports/sheet.js';
import { AccountsService } from './accounts.service.js';
import { balanceDue } from './balance.js';
import { ImportService } from './import.service.js';
import { LeadsService } from './leads.service.js';
import { CustomerListService } from './list.service.js';
const csvSchema = z.object({
    csv: z.string().trim().min(1).max(2_000_000),
    dryRun: z.boolean().optional(),
});
const accountFields = {
    name: z.string().trim().min(1).max(120),
    language: z.enum(['EN', 'UR']).default('EN'),
    whatsappOptIn: z.boolean().default(false),
    address: z.string().trim().min(1).max(300),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    instructions: z.string().trim().max(300).nullable().default(null),
    productId: z.string().trim().min(1),
    qtyPerDay: z.number().int().min(1).max(10),
    slot: z.enum(['MORNING', 'EVENING']),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
};
const convertSchema = z.object(accountFields);
const addSchema = z.object({ ...accountFields, phone: z.string().trim().min(5).max(30) });
const leadSchema = z.object({ status: z.enum(['OUT_OF_ZONE', 'CONTACTED', 'NOT_INTERESTED']) });
const listSchema = z.object({
    q: z.string().trim().max(100).optional(),
    status: z.enum(['ACTIVE', 'PAUSED', 'NEW', 'OVERDUE', 'STOPPED', 'LEAD']).optional(),
    zoneId: z.string().trim().min(1).optional(),
    slot: z.enum(['MORNING', 'EVENING']).optional(),
    due: z.enum(['1']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    size: z.coerce.number().int().min(1).max(100).default(20),
});
/** Calendar date as stored: UTC midnight for the business date. */
function dateOnly(value) {
    return value.toISOString().slice(0, 10);
}
function inclusiveDays(from, to) {
    const start = Date.parse(`${from}T00:00:00Z`);
    const end = Date.parse(`${to}T00:00:00Z`);
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
        return 0;
    }
    return Math.round((end - start) / 86_400_000) + 1;
}
let CustomersController = class CustomersController {
    prisma;
    imports;
    people;
    accounts;
    leads;
    constructor(prisma, imports, people, accounts, leads) {
        this.prisma = prisma;
        this.imports = imports;
        this.people = people;
        this.accounts = accounts;
        this.leads = leads;
    }
    importCustomers(body) {
        const parsed = parseBody(csvSchema, body);
        return this.imports.run(parsed.csv, parsed.dryRun ?? true);
    }
    list(query) {
        const { page, size, due, ...filter } = parseBody(listSchema, query);
        return this.people.page({ ...filter, due: due === '1' }, page, size);
    }
    add(body) {
        return this.accounts.add(parseBody(addSchema, body));
    }
    options() {
        return this.accounts.options();
    }
    leadList() {
        return this.leads.list();
    }
    leadExport() {
        return this.leads.exportCsv();
    }
    async leadStatus(id, body, request) {
        request.auditBefore = { status: (await this.leads.get(id)).status };
        return this.leads.setStatus(id, parseBody(leadSchema, body).status);
    }
    leadConvert(id, body) {
        return this.leads.convert(id, parseBody(convertSchema, body));
    }
    async exportCustomers() {
        const customers = await this.prisma.customer.findMany({
            orderBy: { name: 'asc' },
            select: { name: true, phone: true, status: true, language: true },
        });
        return {
            csv: toCsv(['name', 'phone', 'status', 'language'], customers.map((customer) => [customer.name, customer.phone, customer.status, customer.language])),
        };
    }
    async profile(id) {
        const now = new Date();
        const customer = await this.prisma.customer.findUnique({
            where: { id },
            include: {
                addresses: { include: { zone: true } },
                subscriptions: {
                    include: { product: true, changes: { orderBy: { createdAt: 'desc' } }, deliveries: true, pauses: { orderBy: { fromDate: 'desc' } } },
                    orderBy: { updatedAt: 'desc' },
                },
                invoices: { orderBy: { createdAt: 'desc' } },
                payments: { orderBy: { createdAt: 'desc' } },
                tickets: {
                    include: { assignee: true, messages: { orderBy: { createdAt: 'asc' }, include: { author: true } } },
                    orderBy: { createdAt: 'desc' },
                },
                conversations: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                    include: { messages: { orderBy: { createdAt: 'asc' }, take: 100 } },
                },
                wallet: { include: { entries: { orderBy: { createdAt: 'desc' }, take: 20 } } },
                orders: { orderBy: { createdAt: 'desc' }, take: 20 },
                ratings: { orderBy: { createdAt: 'desc' }, take: 20 },
                deviceTokens: { orderBy: { createdAt: 'desc' }, take: 10 },
                sessions: { orderBy: { createdAt: 'desc' }, take: 1 },
            },
        });
        if (!customer) {
            throw new NotFoundException('Customer not found');
        }
        const conversation = customer.conversations[0];
        const inbound = conversation?.messages.filter((message) => message.direction === 'INBOUND').at(-1);
        const allDeliveries = customer.subscriptions.flatMap((subscription) => subscription.deliveries);
        const deliveries = [...allDeliveries].sort((left, right) => dateOnly(right.date).localeCompare(dateOnly(left.date))).slice(0, 40);
        const pausedDays = customer.subscriptions.reduce((sum, subscription) => sum + subscription.pauses.reduce((days, pause) => days + inclusiveDays(dateOnly(pause.fromDate), dateOnly(pause.toDate)), 0), 0);
        return {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            language: customer.language,
            status: customer.status,
            balancePaisa: balanceDue(customer.invoices.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: invoice.carriedAt !== null })), customer.payments),
            handoff: conversation?.handoffState ?? 'BOT',
            windowOpen: serviceWindowOpen(inbound?.createdAt ?? null, now),
            conversationId: conversation?.id ?? null,
            whatsapp: customer.whatsappOptIn,
            since: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(customer.createdAt),
            counts: {
                delivered: allDeliveries.filter((delivery) => delivery.status === 'DELIVERED').length,
                missed: allDeliveries.filter((delivery) => delivery.status === 'MISSED').length,
                pausedDays,
            },
            addresses: customer.addresses.map((address) => ({
                id: address.id,
                label: address.label,
                text: address.text,
                zone: address.zone.name,
                instructions: address.instructions ?? '',
            })),
            subscriptions: customer.subscriptions.map((subscription) => ({
                id: subscription.id,
                product: `${subscription.product.name} ${subscription.product.unit}`,
                qtyPerDay: subscription.qtyPerDay,
                slot: subscription.slot,
                status: subscription.status,
                startDate: dateOnly(subscription.startDate),
                pauses: subscription.pauses.map((pause) => ({ from: dateOnly(pause.fromDate), to: dateOnly(pause.toDate) })),
                changes: subscription.changes.map((change) => ({
                    id: change.id,
                    qtyPerDay: change.qtyPerDay,
                    slot: change.slot,
                    status: change.status,
                    source: change.source,
                    at: change.createdAt.toISOString(),
                })),
            })),
            deliveries: deliveries.map((delivery) => ({
                id: delivery.id,
                date: dateOnly(delivery.date),
                slot: delivery.slot,
                qty: delivery.qty,
                status: delivery.status,
            })),
            invoices: customer.invoices.map((invoice) => ({
                id: invoice.id,
                number: invoice.number,
                periodStart: dateOnly(invoice.periodStart),
                periodEnd: dateOnly(invoice.periodEnd),
                total: invoice.total,
                status: invoice.status,
            })),
            payments: customer.payments.map((payment) => ({
                id: payment.id,
                amount: payment.amount,
                method: payment.method,
                status: payment.status,
                invoiceId: payment.invoiceId,
                proof: payment.proofFileId !== null,
                at: payment.createdAt.toISOString(),
            })),
            tickets: customer.tickets.map((ticket) => ({
                id: ticket.id,
                subject: ticket.subject,
                status: ticket.status,
                category: ticket.category,
                priority: ticket.priority,
                assignee: ticket.assignee?.name ?? '',
                slaDueAt: ticket.slaDueAt ? ticket.slaDueAt.toISOString() : null,
                overdue: slaOverdue(ticket.slaDueAt, now),
                at: ticket.createdAt.toISOString(),
                notes: ticket.messages.map((message) => ({
                    id: message.id,
                    body: message.body,
                    author: message.author?.name ?? '',
                    at: message.createdAt.toISOString(),
                    internal: message.internal,
                })),
            })),
            messages: (conversation?.messages ?? []).map((message) => ({
                id: message.id,
                direction: message.direction,
                body: message.body,
                at: message.createdAt.toISOString(),
            })),
            wallet: customer.wallet
                ? {
                    id: customer.wallet.id,
                    balance: customer.wallet.balance,
                    entries: customer.wallet.entries.map((entry) => ({
                        id: entry.id,
                        amount: entry.amount,
                        type: entry.type,
                        at: entry.createdAt.toISOString(),
                    })),
                }
                : null,
            orders: customer.orders.map((order) => ({
                id: order.id,
                date: dateOnly(order.date),
                status: order.status,
                total: order.total,
            })),
            ratings: customer.ratings.map((rating) => ({
                id: rating.id,
                stars: rating.stars,
                comment: rating.comment ?? '',
                at: rating.createdAt.toISOString(),
            })),
            devices: customer.deviceTokens.map((token) => ({
                id: token.id,
                platform: token.platform,
                at: token.createdAt.toISOString(),
            })),
            lastSignIn: customer.sessions[0] ? customer.sessions[0].createdAt.toISOString() : null,
        };
    }
};
__decorate([
    Post('import'),
    RequirePermission('users.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "importCustomers", null);
__decorate([
    Get(),
    RequirePermission('support.read'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "list", null);
__decorate([
    Post(),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "add", null);
__decorate([
    Get('options'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "options", null);
__decorate([
    Get('leads'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "leadList", null);
__decorate([
    Get('leads/export'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "leadExport", null);
__decorate([
    Patch('leads/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "leadStatus", null);
__decorate([
    Post('leads/:id/convert'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "leadConvert", null);
__decorate([
    Get('export'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "exportCustomers", null);
__decorate([
    Get(':id'),
    RequirePermission('support.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomersController.prototype, "profile", null);
CustomersController = __decorate([
    Controller('customers'),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(ImportService)),
    __param(2, Inject(CustomerListService)),
    __param(3, Inject(AccountsService)),
    __param(4, Inject(LeadsService)),
    __metadata("design:paramtypes", [PrismaClient,
        ImportService,
        CustomerListService,
        AccountsService,
        LeadsService])
], CustomersController);
export { CustomersController };
//# sourceMappingURL=customers.controller.js.map