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
import { Body, Controller, Headers, Inject, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { Public, RequirePermission } from '../auth/metadata.js';
import { TopUpService } from './topup.service.js';
let TopUpController = class TopUpController {
    topups;
    constructor(topups) {
        this.topups = topups;
    }
    start(header, body) {
        return this.topups.start(header, body);
    }
    bank(header, body) {
        return this.topups.startBank(header, body);
    }
    review(id, body, request) {
        if (!request.user) {
            throw new UnauthorizedException('Sign in required');
        }
        return this.topups.review(id, body, request.user.id);
    }
};
__decorate([
    Public(),
    Post('wallet/topups'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], TopUpController.prototype, "start", null);
__decorate([
    Public(),
    Post('wallet/topups/bank'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], TopUpController.prototype, "bank", null);
__decorate([
    Post('wallet/topups/:id/verify'),
    RequirePermission('billing.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], TopUpController.prototype, "review", null);
TopUpController = __decorate([
    Controller(),
    __param(0, Inject(TopUpService)),
    __metadata("design:paramtypes", [TopUpService])
], TopUpController);
export { TopUpController };
let PaymentWebhookController = class PaymentWebhookController {
    topups;
    constructor(topups) {
        this.topups = topups;
    }
    callback(gateway, body) {
        return this.topups.callback(gateway, body);
    }
};
__decorate([
    Public(),
    Post(':gateway'),
    __param(0, Param('gateway')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], PaymentWebhookController.prototype, "callback", null);
PaymentWebhookController = __decorate([
    Controller('webhooks/payments'),
    __param(0, Inject(TopUpService)),
    __metadata("design:paramtypes", [TopUpService])
], PaymentWebhookController);
export { PaymentWebhookController };
//# sourceMappingURL=topup.controller.js.map