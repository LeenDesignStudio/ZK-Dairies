var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { BillingJob } from '../billing/billing.job.js';
import { PaymentsJob } from '../billing/payments.job.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { SETTING_KEYS, ibanOk, readSettings } from './rules.js';
let BusinessService = class BusinessService {
    prisma;
    billing;
    payments;
    schedule;
    constructor(prisma, billing, payments, schedule) {
        this.prisma = prisma;
        this.billing = billing;
        this.payments = payments;
        this.schedule = schedule;
    }
    async read() {
        const keys = Object.values(SETTING_KEYS).map(([key]) => key);
        return readSettings(await this.prisma.setting.findMany({ where: { key: { in: keys } } }));
    }
    async save(input) {
        // An account number that is not an IBAN is fine. One that looks like an IBAN must be right.
        if (/^PK/i.test(input.bankIban) && !ibanOk(input.bankIban)) {
            throw new BadRequestException('Check the IBAN. It should have 24 characters and one of them looks wrong.');
        }
        const before = await this.read();
        await this.prisma.$transaction(Object.keys(SETTING_KEYS).map((field) => {
            const key = SETTING_KEYS[field][0];
            return this.prisma.setting.upsert({ where: { key }, create: { key, value: input[field] }, update: { value: input[field] } });
        }));
        if (before.billingWeekday !== input.billingWeekday || before.billingHour !== input.billingHour) {
            await this.billing.reschedule();
        }
        if (before.reminderHour !== input.reminderHour) {
            await this.payments.reschedule();
        }
        if (before.windowDays !== input.windowDays) {
            await this.schedule.generate();
        }
        return this.read();
    }
};
BusinessService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(BillingJob)),
    __param(2, Inject(PaymentsJob)),
    __param(3, Inject(ScheduleService)),
    __metadata("design:paramtypes", [PrismaClient,
        BillingJob,
        PaymentsJob,
        ScheduleService])
], BusinessService);
export { BusinessService };
//# sourceMappingURL=business.service.js.map