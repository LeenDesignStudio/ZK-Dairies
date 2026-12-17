var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { NOW } from './now.js';
import { ArgonPasswords, PASSWORDS } from './passwords.js';
import { PermissionGuard } from './permission.guard.js';
import { RecoveryService } from './recovery.service.js';
let AuthModule = class AuthModule {
};
AuthModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule],
        controllers: [AuthController],
        providers: [
            AuthService,
            RecoveryService,
            ArgonPasswords,
            { provide: PASSWORDS, useExisting: ArgonPasswords },
            { provide: NOW, useValue: () => new Date() },
            { provide: APP_GUARD, useClass: JwtAuthGuard },
            { provide: APP_GUARD, useClass: PermissionGuard },
        ],
        exports: [AuthService, RecoveryService, PASSWORDS],
    })
], AuthModule);
export { AuthModule };
//# sourceMappingURL=auth.module.js.map