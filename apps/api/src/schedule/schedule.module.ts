import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ScheduleController } from './schedule.controller.js';
import { ScheduleJob } from './schedule.job.js';
import { ScheduleService } from './schedule.service.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ScheduleController],
  providers: [ScheduleService, ScheduleJob],
  exports: [ScheduleService],
})
export class ScheduleModule {}
