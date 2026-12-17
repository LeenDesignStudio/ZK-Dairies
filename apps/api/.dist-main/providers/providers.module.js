var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { createProviders } from './factory.js';
import { EMAIL, MAPS, MASK, PAYMENTS, PUSH, SMS, STORAGE, WHATSAPP } from './tokens.js';
const providers = createProviders(loadEnv());
let ProvidersModule = class ProvidersModule {
};
ProvidersModule = __decorate([
    Module({
        providers: [
            { provide: WHATSAPP, useValue: providers.whatsapp },
            { provide: SMS, useValue: providers.sms },
            { provide: EMAIL, useValue: providers.email },
            { provide: MAPS, useValue: providers.maps },
            { provide: STORAGE, useValue: providers.storage },
            { provide: PUSH, useValue: providers.push },
            { provide: PAYMENTS, useValue: providers.payments },
            { provide: MASK, useValue: providers.mask },
        ],
        exports: [WHATSAPP, SMS, EMAIL, MAPS, STORAGE, PUSH, PAYMENTS, MASK],
    })
], ProvidersModule);
export { ProvidersModule };
//# sourceMappingURL=providers.module.js.map