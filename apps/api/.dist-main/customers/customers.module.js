var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { AccountsService } from './accounts.service.js';
import { CustomersController } from './customers.controller.js';
import { ImportService } from './import.service.js';
import { LeadsService } from './leads.service.js';
import { CustomerListService } from './list.service.js';
let CustomersModule = class CustomersModule {
};
CustomersModule = __decorate([
    Module({
        imports: [DatabaseModule, AuthModule, ScheduleModule],
        controllers: [CustomersController],
        providers: [ImportService, AccountsService, LeadsService, CustomerListService],
    })
], CustomersModule);
export { CustomersModule };
//# sourceMappingURL=customers.module.js.map