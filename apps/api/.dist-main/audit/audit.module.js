var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from '../auth/audit.interceptor.js';
import { DatabaseModule } from '../database.module.js';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';
let AuditModule = class AuditModule {
};
AuditModule = __decorate([
    Module({
        imports: [DatabaseModule],
        controllers: [AuditController],
        providers: [AuditService, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
    })
], AuditModule);
export { AuditModule };
//# sourceMappingURL=audit.module.js.map