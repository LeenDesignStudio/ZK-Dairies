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
import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { NotifyService } from './notify.service.js';
let NotifyController = class NotifyController {
    notify;
    constructor(notify) {
        this.notify = notify;
    }
    campaigns() {
        return this.notify.campaigns();
    }
    templates() {
        return this.notify.templates();
    }
    reach(kind, segmentId, channels) {
        return this.notify.reach({
            kind: kind ?? 'MESSAGE',
            ...(segmentId ? { segmentId } : {}),
            ...(channels ? { channels: channels.split(',') } : {}),
        });
    }
    create(body) {
        return this.notify.create(body);
    }
    update(id, body) {
        return this.notify.update(id, body);
    }
    run() {
        return this.notify.run();
    }
    event(body) {
        return this.notify.event(body);
    }
};
__decorate([
    Get('campaigns'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "campaigns", null);
__decorate([
    Get('templates'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], NotifyController.prototype, "templates", null);
__decorate([
    Get('reach'),
    RequirePermission('support.read'),
    __param(0, Query('kind')),
    __param(1, Query('segmentId')),
    __param(2, Query('channels')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "reach", null);
__decorate([
    Post('campaigns'),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "create", null);
__decorate([
    Patch('campaigns/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "update", null);
__decorate([
    Post('run'),
    RequirePermission('support.write'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "run", null);
__decorate([
    Post('events'),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], NotifyController.prototype, "event", null);
NotifyController = __decorate([
    Controller('notify'),
    __param(0, Inject(NotifyService)),
    __metadata("design:paramtypes", [NotifyService])
], NotifyController);
export { NotifyController };
//# sourceMappingURL=notify.controller.js.map