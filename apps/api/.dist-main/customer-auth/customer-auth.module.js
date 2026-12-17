var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { NOW } from '../auth/now.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { CustomerAuthController } from './customer-auth.controller.js';
import { CustomerAuthService, OTP_CODE } from './customer-auth.service.js';
import { sixDigitCode } from './otp.js';
let CustomerAuthModule = class CustomerAuthModule {
};
CustomerAuthModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule],
        controllers: [CustomerAuthController],
        providers: [
            CustomerAuthService,
            { provide: NOW, useValue: () => new Date() },
            { provide: OTP_CODE, useValue: () => sixDigitCode((max) => randomInt(max)) },
        ],
        exports: [CustomerAuthService],
    })
], CustomerAuthModule);
export { CustomerAuthModule };
//# sourceMappingURL=customer-auth.module.js.map