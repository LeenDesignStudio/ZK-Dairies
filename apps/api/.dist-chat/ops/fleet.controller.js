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
import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req, StreamableFile } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor } from './actor.js';
import { FleetService } from './fleet.service.js';
import { OpsService } from './ops.service.js';
let FleetController = class FleetController {
    fleet;
    ops;
    constructor(fleet, ops) {
        this.fleet = fleet;
        this.ops = ops;
    }
    async mapTile(z, x, y) {
        const tile = await this.ops.mapTile(Number(z), Number(x), Number(y));
        return new StreamableFile(Buffer.from(tile.body), { type: tile.contentType });
    }
    live() {
        return this.fleet.live();
    }
    map() {
        return this.ops.mapInfo();
    }
    riders() {
        return this.fleet.riders();
    }
    addRider(body) {
        return this.fleet.addRider(body);
    }
    rider(id) {
        return this.ops.rider(id);
    }
    editRider(id, body) {
        return this.fleet.editRider(id, body);
    }
    tellDelay(id) {
        return this.fleet.tellDelay(id);
    }
    devices() {
        return this.fleet.devices();
    }
    decideDevice(id, body, request) {
        return this.fleet.decideDevice(id, body, actor(request));
    }
    payouts(from, to) {
        return this.fleet.payouts({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
    }
    payoutExtras(body) {
        return this.fleet.setExtras(body);
    }
    pay(body, request) {
        return this.fleet.pay(body, actor(request));
    }
    reports() {
        return this.ops.reports();
    }
};
__decorate([
    Get('map-tiles/:z/:x/:y'),
    RequirePermission('deliveries.read'),
    __param(0, Param('z')),
    __param(1, Param('x')),
    __param(2, Param('y')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], FleetController.prototype, "mapTile", null);
__decorate([
    Get('live'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "live", null);
__decorate([
    Get('map'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "map", null);
__decorate([
    Get('riders'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "riders", null);
__decorate([
    Post('riders'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "addRider", null);
__decorate([
    Get('riders/:id'),
    RequirePermission('deliveries.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "rider", null);
__decorate([
    Patch('riders/:id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "editRider", null);
__decorate([
    Post('riders/:id/delay'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "tellDelay", null);
__decorate([
    Get('devices'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "devices", null);
__decorate([
    Post('devices/:id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "decideDevice", null);
__decorate([
    Get('payouts'),
    RequirePermission('billing.read'),
    __param(0, Query('from')),
    __param(1, Query('to')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "payouts", null);
__decorate([
    Post('payouts/extras'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "payoutExtras", null);
__decorate([
    Post('payouts/paid'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "pay", null);
__decorate([
    Get('reports'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], FleetController.prototype, "reports", null);
FleetController = __decorate([
    Controller('ops'),
    __param(0, Inject(FleetService)),
    __param(1, Inject(OpsService)),
    __metadata("design:paramtypes", [FleetService,
        OpsService])
], FleetController);
export { FleetController };
//# sourceMappingURL=fleet.controller.js.map