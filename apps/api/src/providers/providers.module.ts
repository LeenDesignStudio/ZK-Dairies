import { Module } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { createProviders } from './factory.js';
import { MAPS, PUSH, SMS, STORAGE, WHATSAPP } from './tokens.js';

const providers = createProviders(loadEnv());

@Module({
  providers: [
    { provide: WHATSAPP, useValue: providers.whatsapp },
    { provide: SMS, useValue: providers.sms },
    { provide: MAPS, useValue: providers.maps },
    { provide: STORAGE, useValue: providers.storage },
    { provide: PUSH, useValue: providers.push },
  ],
  exports: [WHATSAPP, SMS, MAPS, STORAGE, PUSH],
})
export class ProvidersModule {}
