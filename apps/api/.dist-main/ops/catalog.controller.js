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
import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor } from './actor.js';
import { CatalogService } from './catalog.service.js';
let CatalogController = class CatalogController {
    catalog;
    constructor(catalog) {
        this.catalog = catalog;
    }
    products() {
        return this.catalog.products();
    }
    addProduct(body) {
        return this.catalog.addProduct(body);
    }
    editProduct(id, body) {
        return this.catalog.editProduct(id, body);
    }
    stock(id, body) {
        return this.catalog.receiveStock(id, body);
    }
    schedulePrice(id, body, request) {
        return this.catalog.schedulePrice(id, body, actor(request));
    }
    cancelPrice(id, priceId) {
        return this.catalog.cancelPrice(id, priceId);
    }
    zones() {
        return this.catalog.zones();
    }
    slots() {
        return this.catalog.slots();
    }
    saveSlots(body) {
        return this.catalog.saveSlots(body);
    }
    inside(corners) {
        return this.catalog.inside(corners ?? '');
    }
    addZone(body) {
        return this.catalog.addZone(body);
    }
    editZone(id, body) {
        return this.catalog.editZone(id, body);
    }
    deleteZone(id) {
        return this.catalog.deleteZone(id);
    }
};
__decorate([
    Get('products'),
    RequirePermission('inventory.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "products", null);
__decorate([
    Post('products'),
    RequirePermission('inventory.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "addProduct", null);
__decorate([
    Patch('products/:id'),
    RequirePermission('inventory.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "editProduct", null);
__decorate([
    Post('products/:id/stock'),
    RequirePermission('inventory.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "stock", null);
__decorate([
    Post('products/:id/prices'),
    RequirePermission('inventory.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "schedulePrice", null);
__decorate([
    Delete('products/:id/prices/:priceId'),
    RequirePermission('inventory.write'),
    __param(0, Param('id')),
    __param(1, Param('priceId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "cancelPrice", null);
__decorate([
    Get('zones'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "zones", null);
__decorate([
    Get('slots'),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "slots", null);
__decorate([
    Put('slots'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "saveSlots", null);
__decorate([
    Get('zones/inside'),
    RequirePermission('deliveries.read'),
    __param(0, Query('corners')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "inside", null);
__decorate([
    Post('zones'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "addZone", null);
__decorate([
    Patch('zones/:id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "editZone", null);
__decorate([
    Delete('zones/:id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "deleteZone", null);
CatalogController = __decorate([
    Controller('ops'),
    __param(0, Inject(CatalogService)),
    __metadata("design:paramtypes", [CatalogService])
], CatalogController);
export { CatalogController };
//# sourceMappingURL=catalog.controller.js.map