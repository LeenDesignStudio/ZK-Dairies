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
import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { REDIS } from './redis.js';
let HealthService = class HealthService {
    prisma;
    redis;
    constructor(prisma, redis) {
        this.prisma = prisma;
        this.redis = redis;
    }
    async check() {
        const [db, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);
        const status = db === 'ok' && redis === 'ok' ? 'ok' : 'error';
        return { status, checks: { db, redis } };
    }
    async checkDb() {
        try {
            await this.prisma.$queryRaw `SELECT 1`;
            return 'ok';
        }
        catch {
            return 'error';
        }
    }
    async checkRedis() {
        try {
            const result = await this.redis.ping();
            return result === 'PONG' ? 'ok' : 'error';
        }
        catch {
            return 'error';
        }
    }
};
HealthService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(REDIS)),
    __metadata("design:paramtypes", [PrismaClient, Object])
], HealthService);
export { HealthService };
//# sourceMappingURL=health.service.js.map