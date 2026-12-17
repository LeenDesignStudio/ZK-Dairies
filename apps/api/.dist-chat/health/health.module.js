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
import { Inject, Injectable, Module } from '@nestjs/common';
import { Redis } from 'ioredis';
import { DatabaseModule } from '../database.module.js';
import { loadEnv } from '../env.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { REDIS } from './redis.js';
let Connections = class Connections {
    redis;
    constructor(redis) {
        this.redis = redis;
    }
    async onModuleDestroy() {
        try {
            await this.redis.quit();
        }
        catch {
            this.redis.disconnect();
        }
    }
};
Connections = __decorate([
    Injectable(),
    __param(0, Inject(REDIS)),
    __metadata("design:paramtypes", [Redis])
], Connections);
let HealthModule = class HealthModule {
};
HealthModule = __decorate([
    Module({
        imports: [DatabaseModule],
        controllers: [HealthController],
        providers: [
            HealthService,
            {
                provide: REDIS,
                useFactory: () => {
                    const redis = new Redis(loadEnv().REDIS_URL, {
                        maxRetriesPerRequest: 1,
                        connectTimeout: 2_000,
                        retryStrategy: () => null,
                        enableReadyCheck: false,
                        disableClientInfo: true,
                        maintNotifications: 'disabled',
                    });
                    redis.on('error', () => undefined);
                    return redis;
                },
            },
            Connections,
        ],
    })
], HealthModule);
export { HealthModule };
//# sourceMappingURL=health.module.js.map