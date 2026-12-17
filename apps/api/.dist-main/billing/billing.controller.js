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
import { Body, Controller, Get, Header, Inject, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { BillingService } from './billing.service.js';
import { InvoicesService } from './invoices.service.js';
import { PaymentsService } from './payments.service.js';
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const runSchema = z.object({ date: dateField.optional() });
const adjustmentSchema = z.object({
    customerId: z.string().trim().min(1),
    type: z.enum(['CREDIT', 'DEBIT']),
    amount: z.number().int().positive().max(100_000_000),
    reason: z.string().trim().min(1).max(200),
});
const creditSchema = z.object({
    invoiceId: z.string().trim().min(1),
    amount: z.number().int().positive().max(100_000_000),
    reason: z.string().trim().min(1).max(200),
});
const pageSchema = z.object({
    filter: z.enum(['ALL', 'UNPAID', 'OVERDUE', 'PAID']).default('ALL'),
    q: z.string().trim().max(100).optional(),
    week: dateField.optional(),
    page: z.coerce.number().int().min(1).default(1),
});
const rejectSchema = z.object({ reason: z.string().trim().min(1).max(200) });
const paymentSchema = z.object({
    customerId: z.string().trim().min(1),
    method: z.enum(['CASH', 'BANK_TRANSFER', 'OTHER']),
    amount: z.number().int().positive().max(100_000_000),
    riderId: z.string().trim().min(1).optional(),
    date: dateField.optional(),
    reference: z.string().trim().max(200).optional(),
    invoiceId: z.string().trim().min(1).optional(),
    proofBase64: z.string().trim().min(1).max(3_000_000).optional(),
    contentType: z.string().trim().max(100).optional(),
});
let BillingController = class BillingController {
    billing;
    payments;
    invoices;
    constructor(billing, payments, invoices) {
        this.billing = billing;
        this.payments = payments;
        this.invoices = invoices;
    }
    async list() {
        const [board, money, stats, proofs] = await Promise.all([
            this.billing.list(),
            this.payments.summary(),
            this.invoices.stats(),
            this.invoices.proofs(),
        ]);
        return { ...board, ...money, stats, proofs };
    }
    page(query) {
        return this.invoices.page(parseBody(pageSchema, query));
    }
    invoice(id) {
        return this.invoices.detail(id);
    }
    sendInvoice(id) {
        return this.invoices.send(id);
    }
    payers(q) {
        return this.invoices.payers((q ?? '').slice(0, 100));
    }
    preview(query) {
        return this.billing.preview(parseBody(runSchema, query).date ?? businessDateIso(new Date()));
    }
    proof(id) {
        return this.invoices.proofUrl(id);
    }
    approveProof(id) {
        return this.invoices.approve(id);
    }
    rejectProof(id, body) {
        return this.invoices.reject(id, parseBody(rejectSchema, body).reason);
    }
    mode(body) {
        const input = parseBody(z.object({
            customerId: z.string().trim().min(1),
            mode: z.enum(['INVOICE', 'WALLET']),
        }), body);
        return this.billing.setMode(input.customerId, input.mode);
    }
    run(body) {
        const input = parseBody(runSchema, body ?? {});
        return this.billing.run(input.date ?? businessDateIso(new Date()));
    }
    adjustment(body) {
        return this.billing.adjustment(parseBody(adjustmentSchema, body));
    }
    approve(id) {
        return this.billing.approve(id);
    }
    creditNote(body) {
        return this.invoices.creditNote(parseBody(creditSchema, body));
    }
    payment(body) {
        return this.payments.record(parseBody(paymentSchema, body));
    }
    reminders(body) {
        const input = parseBody(runSchema, body ?? {});
        return this.payments.remind(input.date ?? businessDateIso(new Date()));
    }
    async pdf(id) {
        return new StreamableFile(await this.billing.pdf(id));
    }
};
__decorate([
    Get(),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "list", null);
__decorate([
    Get('invoices'),
    RequirePermission('billing.read'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "page", null);
__decorate([
    Get('invoices/:id'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "invoice", null);
__decorate([
    Post('invoices/:id/send'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "sendInvoice", null);
__decorate([
    Get('payers'),
    RequirePermission('billing.read'),
    __param(0, Query('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "payers", null);
__decorate([
    Get('preview'),
    RequirePermission('billing.read'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "preview", null);
__decorate([
    Get('payments/:id/proof'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "proof", null);
__decorate([
    Post('payments/:id/approve'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "approveProof", null);
__decorate([
    Post('payments/:id/reject'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "rejectProof", null);
__decorate([
    Post('mode'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "mode", null);
__decorate([
    Post('run'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "run", null);
__decorate([
    Post('adjustments'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "adjustment", null);
__decorate([
    Post('adjustments/:id/approve'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "approve", null);
__decorate([
    Post('credit-notes'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "creditNote", null);
__decorate([
    Post('payments'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "payment", null);
__decorate([
    Post('reminders'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "reminders", null);
__decorate([
    Get('invoices/:id/pdf'),
    RequirePermission('billing.read'),
    Header('content-type', 'application/pdf'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "pdf", null);
BillingController = __decorate([
    Controller('billing'),
    __param(0, Inject(BillingService)),
    __param(1, Inject(PaymentsService)),
    __param(2, Inject(InvoicesService)),
    __metadata("design:paramtypes", [BillingService,
        PaymentsService,
        InvoicesService])
], BillingController);
export { BillingController };
//# sourceMappingURL=billing.controller.js.map