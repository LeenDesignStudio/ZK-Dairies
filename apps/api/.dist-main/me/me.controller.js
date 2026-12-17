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
import { Body, Controller, Delete, Get, Header, Headers, Inject, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { AccountService } from './account.service.js';
import { MeService } from './me.service.js';
import { MoneyService } from './money.service.js';
import { PlansService } from './plans.service.js';
let CatalogController = class CatalogController {
    me;
    money;
    constructor(me, money) {
        this.me = me;
        this.money = money;
    }
    contact() {
        return this.money.contact();
    }
    async file(token) {
        const file = await this.money.openLink(token);
        return new StreamableFile(file.body, { type: 'application/pdf', disposition: `inline; filename="${file.name}"` });
    }
    products() {
        return this.me.products();
    }
    check(body) {
        return this.me.check(body);
    }
};
__decorate([
    Public(),
    Get('catalog/contact'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "contact", null);
__decorate([
    Public(),
    Get('files/:token'),
    __param(0, Param('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogController.prototype, "file", null);
__decorate([
    Public(),
    Get('catalog/products'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "products", null);
__decorate([
    Public(),
    Post('catalog/check'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "check", null);
CatalogController = __decorate([
    Controller(),
    __param(0, Inject(MeService)),
    __param(1, Inject(MoneyService)),
    __metadata("design:paramtypes", [MeService,
        MoneyService])
], CatalogController);
export { CatalogController };
let OnboardController = class OnboardController {
    me;
    account;
    constructor(me, account) {
        this.me = me;
        this.account = account;
    }
    /** An address outside the zones, from a new number that passed the SMS code. */
    lead(body) {
        return this.account.lead(undefined, body);
    }
    onboard(body) {
        return this.me.onboard(body);
    }
};
__decorate([
    Public(),
    Post('lead'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OnboardController.prototype, "lead", null);
__decorate([
    Public(),
    Post('onboard'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OnboardController.prototype, "onboard", null);
OnboardController = __decorate([
    Controller('auth'),
    __param(0, Inject(MeService)),
    __param(1, Inject(AccountService)),
    __metadata("design:paramtypes", [MeService,
        AccountService])
], OnboardController);
export { OnboardController };
let MeController = class MeController {
    me;
    plans;
    money;
    account;
    constructor(me, plans, money, account) {
        this.me = me;
        this.plans = plans;
        this.money = money;
        this.account = account;
    }
    home(header) {
        return this.me.home(header);
    }
    profile(header) {
        return this.account.profile(header);
    }
    update(header, body) {
        return this.account.update(header, body);
    }
    photo(header, body) {
        return this.account.photo(header, body);
    }
    pin(header, body) {
        return this.me.setPin(header, body);
    }
    topics(header) {
        return this.account.topics(header);
    }
    setTopic(header, body) {
        return this.account.setTopic(header, body);
    }
    notifications(header) {
        return this.account.notifications(header);
    }
    markRead(header, body) {
        return this.account.markRead(header, body);
    }
    lead(header, body) {
        return this.account.lead(header, body);
    }
    addresses(header) {
        return this.me.addresses(header);
    }
    addAddress(header, body) {
        return this.me.addAddress(header, body);
    }
    patchAddress(header, id, body) {
        return this.me.patchAddress(header, id, body);
    }
    removeAddress(header, id) {
        return this.me.removeAddress(header, id);
    }
    subscriptions(header) {
        return this.plans.list(header);
    }
    addSubscription(header, body) {
        return this.me.addSubscription(header, body);
    }
    patchSubscription(header, id, body) {
        return this.me.patchSubscription(header, id, body);
    }
    pause(header, id, body) {
        return this.plans.pause(header, id, body);
    }
    resume(header, id) {
        return this.plans.resume(header, id);
    }
    skip(header, id, body) {
        return this.plans.skip(header, id, body);
    }
    cancel(header, id, body) {
        return this.plans.cancel(header, id, body);
    }
    vacation(header, body) {
        return this.plans.vacation(header, body);
    }
    deliveries(header, from, to) {
        return this.me.deliveries(header, from, to);
    }
    async mapTile(header, z, x, y) {
        const tile = await this.me.mapTile(header, Number(z), Number(x), Number(y));
        return new StreamableFile(Buffer.from(tile.body), { type: tile.contentType });
    }
    delivery(header, id) {
        return this.me.delivery(header, id);
    }
    callRider(header, id) {
        return this.me.callRider(header, id);
    }
    rate(header, id, body) {
        return this.me.rate(header, id, body);
    }
    orders(header) {
        return this.plans.orders(header);
    }
    placeOrder(header, body) {
        return this.me.placeOrder(header, body);
    }
    cancelOrder(header, id) {
        return this.plans.cancelOrder(header, id);
    }
    wallet(header) {
        return this.money.wallet(header);
    }
    autoTopUp(header, body) {
        return this.money.setAutoTopUp(header, body);
    }
    transactions(header, kind, before) {
        return this.money.transactions(header, kind, before);
    }
    topUp(header, body) {
        return this.me.startTopUp(header, body);
    }
    bank(header, body) {
        return this.me.startBank(header, body);
    }
    topUpStatus(header, id) {
        return this.money.topUp(header, id);
    }
    statement(header) {
        return this.me.statement(header);
    }
    statements(header) {
        return this.money.statements(header);
    }
    invoices(header) {
        return this.me.invoices(header);
    }
    link(header, body) {
        return this.money.link(header, body);
    }
    referral(header) {
        return this.money.referral(header);
    }
    promo(header, body) {
        return this.money.checkPromo(header, body);
    }
    tickets(header) {
        return this.account.tickets(header);
    }
    openTicket(header, body) {
        return this.account.openTicket(header, body);
    }
    ticket(header, id) {
        return this.account.ticket(header, id);
    }
    replyTicket(header, id, body) {
        return this.account.replyTicket(header, id, body);
    }
    family(header) {
        return this.me.family(header);
    }
    addFamily(header, body) {
        return this.me.addFamily(header, body);
    }
    patchFamily(header, id, body) {
        return this.me.patchFamily(header, id, body);
    }
    removeFamily(header, id) {
        return this.me.removeFamily(header, id);
    }
};
__decorate([
    Public(),
    Get(),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "home", null);
__decorate([
    Public(),
    Get('profile'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "profile", null);
__decorate([
    Public(),
    Patch(),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "update", null);
__decorate([
    Public(),
    Post('photo'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "photo", null);
__decorate([
    Public(),
    Post('pin'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "pin", null);
__decorate([
    Public(),
    Get('notify'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "topics", null);
__decorate([
    Public(),
    Patch('notify'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "setTopic", null);
__decorate([
    Public(),
    Get('notifications'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "notifications", null);
__decorate([
    Public(),
    Post('notifications/read'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "markRead", null);
__decorate([
    Public(),
    Post('lead'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "lead", null);
__decorate([
    Public(),
    Get('addresses'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "addresses", null);
__decorate([
    Public(),
    Post('addresses'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "addAddress", null);
__decorate([
    Public(),
    Patch('addresses/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "patchAddress", null);
__decorate([
    Public(),
    Delete('addresses/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "removeAddress", null);
__decorate([
    Public(),
    Get('subscriptions'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "subscriptions", null);
__decorate([
    Public(),
    Post('subscriptions'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "addSubscription", null);
__decorate([
    Public(),
    Patch('subscriptions/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "patchSubscription", null);
__decorate([
    Public(),
    Post('subscriptions/:id/pause'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "pause", null);
__decorate([
    Public(),
    Post('subscriptions/:id/resume'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "resume", null);
__decorate([
    Public(),
    Post('subscriptions/:id/skip'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "skip", null);
__decorate([
    Public(),
    Post('subscriptions/:id/cancel'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "cancel", null);
__decorate([
    Public(),
    Post('vacation'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "vacation", null);
__decorate([
    Public(),
    Get('deliveries'),
    __param(0, Headers('authorization')),
    __param(1, Query('from')),
    __param(2, Query('to')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "deliveries", null);
__decorate([
    Public(),
    Get('map-tiles/:z/:x/:y'),
    __param(0, Headers('authorization')),
    __param(1, Param('z')),
    __param(2, Param('x')),
    __param(3, Param('y')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", Promise)
], MeController.prototype, "mapTile", null);
__decorate([
    Public(),
    Get('deliveries/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "delivery", null);
__decorate([
    Public(),
    Post('deliveries/:id/call'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "callRider", null);
__decorate([
    Public(),
    Post('deliveries/:id/rating'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "rate", null);
__decorate([
    Public(),
    Get('orders'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "orders", null);
__decorate([
    Public(),
    Post('orders'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "placeOrder", null);
__decorate([
    Public(),
    Post('orders/:id/cancel'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "cancelOrder", null);
__decorate([
    Public(),
    Get('wallet'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "wallet", null);
__decorate([
    Public(),
    Patch('wallet'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "autoTopUp", null);
__decorate([
    Public(),
    Get('wallet/transactions'),
    __param(0, Headers('authorization')),
    __param(1, Query('kind')),
    __param(2, Query('before')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "transactions", null);
__decorate([
    Public(),
    Post('wallet/topups'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "topUp", null);
__decorate([
    Public(),
    Post('wallet/topups/bank'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "bank", null);
__decorate([
    Public(),
    Get('wallet/topups/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "topUpStatus", null);
__decorate([
    Public(),
    Get('wallet/statement'),
    Header('content-type', 'text/csv; charset=utf-8'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "statement", null);
__decorate([
    Public(),
    Get('statements'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "statements", null);
__decorate([
    Public(),
    Get('invoices'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "invoices", null);
__decorate([
    Public(),
    Post('links'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "link", null);
__decorate([
    Public(),
    Get('referral'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "referral", null);
__decorate([
    Public(),
    Post('promo'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "promo", null);
__decorate([
    Public(),
    Get('support'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "tickets", null);
__decorate([
    Public(),
    Post('support'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "openTicket", null);
__decorate([
    Public(),
    Get('support/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "ticket", null);
__decorate([
    Public(),
    Post('support/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "replyTicket", null);
__decorate([
    Public(),
    Get('family'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "family", null);
__decorate([
    Public(),
    Post('family'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "addFamily", null);
__decorate([
    Public(),
    Patch('family/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "patchFamily", null);
__decorate([
    Public(),
    Delete('family/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "removeFamily", null);
MeController = __decorate([
    Controller('me'),
    __param(0, Inject(MeService)),
    __param(1, Inject(PlansService)),
    __param(2, Inject(MoneyService)),
    __param(3, Inject(AccountService)),
    __metadata("design:paramtypes", [MeService,
        PlansService,
        MoneyService,
        AccountService])
], MeController);
export { MeController };
//# sourceMappingURL=me.controller.js.map