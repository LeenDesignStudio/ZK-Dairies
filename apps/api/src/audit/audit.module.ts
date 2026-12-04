import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from '../auth/audit.interceptor.js';
import { DatabaseModule } from '../database.module.js';
import { AuditController } from './audit.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AuditController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
})
export class AuditModule {}