import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { HolidaysController } from './holidays.controller.js';
import { HolidaysJob } from './holidays.job.js';
import { HolidaysService } from './holidays.service.js';
import { ScheduleModule } from './schedule.module.js';

@Module({
  imports: [DatabaseModule, ScheduleModule, WhatsAppModule],
  controllers: [HolidaysController],
  providers: [HolidaysService, HolidaysJob],
})
export class HolidaysModule {}
