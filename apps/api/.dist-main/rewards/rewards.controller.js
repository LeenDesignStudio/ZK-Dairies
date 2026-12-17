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
import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import { Public, RequirePermission } from '../auth/metadata.js';
import { RewardsService } from './rewards.service.js';
let RewardsController = class RewardsController {
    rewards;
    constructor(rewards) {
        this.rewards = rewards;
    }
    issue(header) {
        return this.rewards.issue(header);
    }
    claim(header, body) {
        return this.rewards.claim(header, body);
    }
    createPromo(body) {
        return this.rewards.createPromo(body);
    }
    listPromos() {
        return this.rewards.listPromos();
    }
    /** The areas a code can be kept to. Billing staff cannot open the zone settings. */
    promoZones() {
        return this.rewards.promoZones();
    }
    summary() {
        return this.rewards.summary();
    }
    referrals() {
        return this.rewards.referrals();
    }
    setPromo(id, body) {
        return this.rewards.setPromoActive(id, body);
    }
    createRule(body) {
        return this.rewards.createRule(body);
    }
    listRules() {
        return this.rewards.listRules();
    }
    setRule(id, body) {
        return this.rewards.setRuleActive(id, body);
    }
    settings() {
        return this.rewards.settings();
    }
    updateSettings(body) {
        return this.rewards.updateSettings(body);
    }
    reviews() {
        return this.rewards.listReviews();
    }
    decide(id, body, request) {
        if (!request.user) {
            throw new UnauthorizedException('Sign in required');
        }
        return this.rewards.decide(id, body, request.user.id);
    }
};
__decorate([
    Public(),
    Post('wallet/referral'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "issue", null);
__decorate([
    Public(),
    Post('wallet/referral/claim'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "claim", null);
__decorate([
    Post('promos'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "createPromo", null);
__decorate([
    Get('promos'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "listPromos", null);
__decorate([
    Get('promos/zones'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "promoZones", null);
__decorate([
    Get('rewards/summary'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "summary", null);
__decorate([
    Get('rewards/referrals'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "referrals", null);
__decorate([
    Patch('promos/:id'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "setPromo", null);
__decorate([
    Post('loyalty/rules'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "createRule", null);
__decorate([
    Get('loyalty/rules'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "listRules", null);
__decorate([
    Patch('loyalty/rules/:id'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "setRule", null);
__decorate([
    Get('rewards/settings'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "settings", null);
__decorate([
    Patch('rewards/settings'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "updateSettings", null);
__decorate([
    Get('rewards/reviews'),
    RequirePermission('billing.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "reviews", null);
__decorate([
    Post('rewards/reviews/:id'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], RewardsController.prototype, "decide", null);
RewardsController = __decorate([
    Controller(),
    __param(0, Inject(RewardsService)),
    __metadata("design:paramtypes", [RewardsService])
], RewardsController);
export { RewardsController };
//# sourceMappingURL=rewards.controller.js.map