import './load-dotenv.js';
import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { loadEnv } from './env.js';
import { HealthModule } from './health/health.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { RolesModule } from './roles/roles.module.js';
import { UsersModule } from './users/users.module.js';

loadEnv();

@Module({
  imports: [ProvidersModule, HealthModule, AuthModule, UsersModule, RolesModule, AuditModule],
})
export class AppModule {}
