import { Module } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { NOW } from '../auth/now.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { CustomerAuthController } from './customer-auth.controller.js';
import { CustomerAuthService, OTP_CODE } from './customer-auth.service.js';
import { sixDigitCode } from './otp.js';

@Module({
  imports: [DatabaseModule, ProvidersModule],
  controllers: [CustomerAuthController],
  providers: [
    CustomerAuthService,
    { provide: NOW, useValue: () => new Date() },
    { provide: OTP_CODE, useValue: () => sixDigitCode((max) => randomInt(max)) },
  ],
  exports: [CustomerAuthService],
})
export class CustomerAuthModule {}
