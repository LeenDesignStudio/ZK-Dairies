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
import { Body, Controller, Get, Headers, Inject, Param, Post, Query } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { RunDayService } from './day.service.js';
import { RunService } from './run.service.js';
let RunController = class RunController {
    run;
    day;
    constructor(run, day) {
        this.run = run;
        this.day = day;
    }
    home(header) {
        return this.day.home(header);
    }
    shift(header, body) {
        return this.run.shift(header, body);
    }
    route(header) {
        return this.day.route(header);
    }
    load(header, body) {
        return this.run.confirmLoad(header, body);
    }
    stop(header, id) {
        return this.day.stop(header, id);
    }
    map(header, id) {
        return this.day.map(header, id);
    }
    cashList(header) {
        return this.day.cash(header);
    }
    profile(header, device) {
        return this.day.profile(header, device);
    }
    code(header, id) {
        return this.run.sendCode(header, id);
    }
    deliver(header, id, body) {
        return this.run.deliver(header, id, body);
    }
    fail(header, id, body) {
        return this.run.fail(header, id, body);
    }
    later(header, id, body) {
        return this.run.later(header, id, body);
    }
    retry(header, id) {
        return this.run.retry(header, id);
    }
    call(header, id) {
        return this.run.call(header, id);
    }
    cash(header, body) {
        return this.run.collect(header, body);
    }
    topUp(header, body) {
        return this.run.topUp(header, body);
    }
    location(header, body) {
        return this.run.point(header, body);
    }
    handover(header, body) {
        return this.run.handover(header, body);
    }
    report(header, body) {
        return this.run.report(header, body);
    }
};
__decorate([
    Public(),
    Get(),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "home", null);
__decorate([
    Public(),
    Post('shift'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "shift", null);
__decorate([
    Public(),
    Get('route'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "route", null);
__decorate([
    Public(),
    Post('load'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "load", null);
__decorate([
    Public(),
    Get('stops/:id'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "stop", null);
__decorate([
    Public(),
    Get('stops/:id/map'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "map", null);
__decorate([
    Public(),
    Get('cash'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "cashList", null);
__decorate([
    Public(),
    Get('profile'),
    __param(0, Headers('authorization')),
    __param(1, Query('device')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "profile", null);
__decorate([
    Public(),
    Post('stops/:id/code'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "code", null);
__decorate([
    Public(),
    Post('stops/:id/deliver'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "deliver", null);
__decorate([
    Public(),
    Post('stops/:id/fail'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "fail", null);
__decorate([
    Public(),
    Post('stops/:id/later'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "later", null);
__decorate([
    Public(),
    Post('stops/:id/retry'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "retry", null);
__decorate([
    Public(),
    Post('stops/:id/call'),
    __param(0, Headers('authorization')),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "call", null);
__decorate([
    Public(),
    Post('cash'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "cash", null);
__decorate([
    Public(),
    Post('topup'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "topUp", null);
__decorate([
    Public(),
    Post('location'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "location", null);
__decorate([
    Public(),
    Post('handover'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "handover", null);
__decorate([
    Public(),
    Post('report'),
    __param(0, Headers('authorization')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunController.prototype, "report", null);
RunController = __decorate([
    Controller('run'),
    __param(0, Inject(RunService)),
    __param(1, Inject(RunDayService)),
    __metadata("design:paramtypes", [RunService,
        RunDayService])
], RunController);
export { RunController };
//# sourceMappingURL=run.controller.js.map