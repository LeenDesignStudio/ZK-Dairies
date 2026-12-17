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
import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor } from './actor.js';
import { AnalyticsService } from './analytics.service.js';
import { CustomerDeskService } from './customer.service.js';
import { MoneyService } from './money.service.js';
import { OpsService } from './ops.service.js';
import { SegmentService } from './segment.service.js';
let OpsController = class OpsController {
    ops;
    money;
    customers;
    analytics;
    segments;
    constructor(ops, money, customers, analytics, segments) {
        this.ops = ops;
        this.money = money;
        this.customers = customers;
        this.analytics = analytics;
        this.segments = segments;
    }
    wallets(q) {
        return this.ops.searchWallets(q ?? '');
    }
    console(request) {
        return this.money.console(actor(request));
    }
    wallet(id) {
        return this.ops.wallet(id);
    }
    ledger(id) {
        return this.money.ledger(id);
    }
    statement(id) {
        return this.money.statement(id);
    }
    adjustment(id, body, request) {
        return this.ops.requestAdjustment(id, body, actor(request));
    }
    refund(id, body, request) {
        return this.ops.requestRefund(id, body, actor(request));
    }
    decide(id, body, request) {
        return this.ops.decide(id, body, actor(request));
    }
    reconciliation(date) {
        return this.money.reconciliation(date);
    }
    settle(body) {
        return this.money.settle(body);
    }
    checkTopUp(id) {
        return this.money.checkTopUp(id);
    }
    customer(id) {
        return this.customers.view(id);
    }
    editCustomer(id, body) {
        return this.customers.edit(id, body);
    }
    pauseCustomer(id, body) {
        return this.customers.pause(id, body);
    }
    resumeCustomer(id) {
        return this.customers.resume(id);
    }
    analyticsView(from, to) {
        return this.analytics.view({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
    }
    segmentList() {
        return this.segments.list();
    }
    segmentCount(rules) {
        return this.segments.count(rules);
    }
    addSegment(body) {
        return this.segments.add(body);
    }
    editSegment(id, body) {
        return this.segments.edit(id, body);
    }
    removeSegment(id) {
        return this.segments.remove(id);
    }
};
__decorate([
    Get('wallets'),
    RequirePermission('billing.read'),
    __param(0, Query('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "wallets", null);
__decorate([
    Get('wallet-console'),
    RequirePermission('billing.read'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "console", null);
__decorate([
    Get('wallets/:id'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "wallet", null);
__decorate([
    Get('wallets/:id/ledger'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "ledger", null);
__decorate([
    Get('wallets/:id/statement'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "statement", null);
__decorate([
    Post('wallets/:id/adjustments'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "adjustment", null);
__decorate([
    Post('wallets/:id/refunds'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "refund", null);
__decorate([
    Post('approvals/:id'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "decide", null);
__decorate([
    Get('reconciliation'),
    RequirePermission('billing.read'),
    __param(0, Query('date')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "reconciliation", null);
__decorate([
    Post('settlements'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "settle", null);
__decorate([
    Post('topups/:id/check'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "checkTopUp", null);
__decorate([
    Get('customers/:id'),
    RequirePermission('support.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "customer", null);
__decorate([
    Patch('customers/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "editCustomer", null);
__decorate([
    Post('customers/:id/pause'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "pauseCustomer", null);
__decorate([
    Post('customers/:id/resume'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "resumeCustomer", null);
__decorate([
    Get('analytics'),
    RequirePermission('dashboard.read'),
    __param(0, Query('from')),
    __param(1, Query('to')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "analyticsView", null);
__decorate([
    Get('segments'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "segmentList", null);
__decorate([
    Get('segments/count'),
    RequirePermission('support.read'),
    __param(0, Query('rules')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "segmentCount", null);
__decorate([
    Post('segments'),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "addSegment", null);
__decorate([
    Patch('segments/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "editSegment", null);
__decorate([
    Delete('segments/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], OpsController.prototype, "removeSegment", null);
OpsController = __decorate([
    Controller('ops'),
    __param(0, Inject(OpsService)),
    __param(1, Inject(MoneyService)),
    __param(2, Inject(CustomerDeskService)),
    __param(3, Inject(AnalyticsService)),
    __param(4, Inject(SegmentService)),
    __metadata("design:paramtypes", [OpsService,
        MoneyService,
        CustomerDeskService,
        AnalyticsService,
        SegmentService])
], OpsController);
export { OpsController };
//# sourceMappingURL=ops.controller.js.map