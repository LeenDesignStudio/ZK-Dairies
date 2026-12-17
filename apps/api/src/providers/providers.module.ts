import { Module } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { createProviders } from './factory.js';
import { EMAIL, MAPS, MASK, PAYMENTS, PUSH, SMS, STORAGE, WHATSAPP } from './tokens.js';

const providers = createProviders(loadEnv());

@Module({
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
export class ProvidersModule {}
