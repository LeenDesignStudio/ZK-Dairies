import { Module } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { NOW } from '../auth/now.js';
import { ArgonPasswords, PASSWORDS } from '../auth/passwords.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { sixDigitCode } from '../customer-auth/otp.js';
import { RiderAuthController } from './rider-auth.controller.js';
import { RIDER_CODE, RiderAuthService } from './rider-auth.service.js';

@Module({
  imports: [DatabaseModule, ProvidersModule],
  controllers: [RiderAuthController],
  providers: [
    RiderAuthService,
    { provide: PASSWORDS, useClass: ArgonPasswords },
    { provide: NOW, useValue: () => new Date() },
    { provide: RIDER_CODE, useValue: () => sixDigitCode((max) => randomInt(max)) },
  ],
  exports: [RiderAuthService],
})
export class RiderAuthModule {}
