import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { CustomersController } from './customers.controller.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [CustomersController],
})
export class CustomersModule {}
