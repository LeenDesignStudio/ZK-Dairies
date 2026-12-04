import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '../database.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { NOW } from './now.js';
import { ArgonPasswords, PASSWORDS } from './passwords.js';
import { PermissionGuard } from './permission.guard.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    ArgonPasswords,
    { provide: PASSWORDS, useExisting: ArgonPasswords },
    { provide: NOW, useValue: () => new Date() },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
  exports: [AuthService, PASSWORDS],
})
export class AuthModule {}
