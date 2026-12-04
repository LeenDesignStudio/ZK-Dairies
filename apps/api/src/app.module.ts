import './load-dotenv.js';
import { Module } from '@nestjs/common';
import { loadEnv } from './env.js';
import { HealthModule } from './health/health.module.js';

loadEnv();

@Module({
  imports: [HealthModule],
})
export class AppModule {}
