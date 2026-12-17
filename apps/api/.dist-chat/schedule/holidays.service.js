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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { inQuietHours, parseClock } from '../notify/rules.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { NOTICE_DAYS, noticeDue, noticeState, noticeValues } from './holidays.js';
import { addIsoDays, isoWeekday } from './plan.js';
import { ScheduleService } from './schedule.service.js';
export const HOLIDAY_TEMPLATE = 'holiday_notice';
const asDate = (iso) => new Date(`${iso}T00:00:00.000Z`);
const isoOf = (value) => value.toISOString().slice(0, 10);
let HolidaysService = class HolidaysService {
    prisma;
    schedule;
    whatsapp;
    constructor(prisma, schedule, whatsapp) {
        this.prisma = prisma;
        this.schedule = schedule;
        this.whatsapp = whatsapp;
    }
    async list(now = new Date()) {
        const today = businessDateIso(now);
        const [rows, zones, approved] = await Promise.all([
            this.prisma.holiday.findMany({ where: { date: { gte: asDate(today) } }, orderBy: { date: 'asc' } }),
            this.prisma.zone.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
            this.prisma.messageTemplate.count({ where: { name: HOLIDAY_TEMPLATE, approved: true } }),
        ]);
        const names = new Map(zones.map((zone) => [zone.id, zone.name]));
        return {
            today,
            zones,
            templateReady: approved > 0,
            rows: rows.map((row) => {
                const date = isoOf(row.date);
                const base = { date, notify: row.notify, notified: row.notifiedAt !== null };
                return {
                    id: row.id,
                    date,
                    name: row.name,
                    zoneIds: row.zoneIds,
                    zones: row.zoneIds.flatMap((id) => names.get(id) ?? []),
                    slots: row.slots,
                    notify: row.notify,
                    notice: noticeState(base, today),
                    noticeOn: row.notifiedAt ? businessDateIso(row.notifiedAt) : addIsoDays(date, -NOTICE_DAYS),
                    past: date < today,
                };
            }),
        };
    }
    async get(id) {
        const row = await this.prisma.holiday.findUnique({ where: { id } });
        if (!row) {
            throw new NotFoundException('Holiday not found');
        }
        return { date: isoOf(row.date), name: row.name, zoneIds: row.zoneIds, slots: row.slots, notify: row.notify };
    }
    async save(input, id, now = new Date()) {
        if (input.date < businessDateIso(now)) {
            throw new BadRequestException('A holiday cannot be in the past');
        }
        if (input.zoneIds.length > 0 && (await this.prisma.zone.count({ where: { id: { in: input.zoneIds } } })) !== input.zoneIds.length) {
            throw new BadRequestException('Unknown zone');
        }
        const data = { ...input, date: asDate(input.date) };
        const row = id ? await this.change(id, data, input.date) : await this.prisma.holiday.create({ data });
        await this.schedule.generate(now);
        await this.notifyDue(now);
        return { id: row.id };
    }
    async remove(id, now = new Date()) {
        await this.get(id);
        await this.prisma.holiday.delete({ where: { id } });
        await this.schedule.generate(now);
        return { id };
    }
    /** Runs every hour. Waits for quiet hours to end and for the template to be approved. */
    async notifyDue(now = new Date()) {
        const today = businessDateIso(now);
        if (await this.quiet(now)) {
            return { sent: 0 };
        }
        const [rows, templates] = await Promise.all([
            this.prisma.holiday.findMany({
                where: { notify: true, notifiedAt: null, date: { gt: asDate(today), lte: asDate(addIsoDays(today, NOTICE_DAYS)) } },
            }),
            this.prisma.messageTemplate.findMany({ where: { name: HOLIDAY_TEMPLATE, approved: true } }),
        ]);
        const due = rows.filter((row) => noticeDue({ date: isoOf(row.date), notify: row.notify, notified: false }, today));
        if (due.length === 0) {
            return { sent: 0 };
        }
        if (templates.length === 0) {
            console.warn(`Holiday notice: the ${HOLIDAY_TEMPLATE} template is not approved`);
            return { sent: 0 };
        }
        let sent = 0;
        for (const row of due) {
            // Claimed first, so two workers never message the same people.
            const claimed = await this.prisma.holiday.updateMany({ where: { id: row.id, notifiedAt: null }, data: { notifiedAt: now } });
            if (claimed.count === 1) {
                sent += await this.tell(row, templates, now);
            }
        }
        return { sent };
    }
    async tell(row, templates, now) {
        const weekday = isoWeekday(isoOf(row.date));
        const customers = await this.prisma.customer.findMany({
            where: {
                whatsappOptIn: true,
                subscriptions: {
                    some: {
                        status: 'ACTIVE',
                        startDate: { lte: row.date },
                        slot: { in: row.slots },
                        days: { has: weekday },
                        pauses: { none: { fromDate: { lte: row.date }, toDate: { gte: row.date } } },
                        ...(row.zoneIds.length > 0 ? { address: { zoneId: { in: row.zoneIds } } } : {}),
                    },
                },
            },
            select: { name: true, phone: true, language: true },
        });
        let sent = 0;
        for (const customer of customers) {
            const template = templates.find((item) => item.language === customer.language) ?? templates[0];
            if (!template) {
                continue;
            }
            const date = new Intl.DateTimeFormat(template.language === 'UR' ? 'ur-PK' : 'en-GB', {
                timeZone: 'UTC',
                weekday: 'long',
                day: 'numeric',
                month: 'long',
            }).format(row.date);
            const count = Array.isArray(template.variables) ? template.variables.length : 0;
            try {
                await this.whatsapp.send({
                    kind: 'template',
                    to: customer.phone,
                    name: HOLIDAY_TEMPLATE,
                    language: template.language === 'UR' ? 'ur' : 'en',
                    variables: noticeValues(count, [customer.name.split(' ')[0] ?? customer.name, row.name, date]),
                }, now);
                sent += 1;
            }
            catch (error) {
                console.error(`Holiday notice: ${error instanceof Error ? error.message : 'failed'}`);
            }
        }
        return sent;
    }
    /** A new date is news, so a moved holiday is told again. */
    async change(id, data, date) {
        const before = await this.get(id);
        return this.prisma.holiday.update({ where: { id }, data: { ...data, ...(before.date === date ? {} : { notifiedAt: null }) } });
    }
    async quiet(now) {
        const rows = await this.prisma.setting.findMany({ where: { key: { in: ['notify.quietStart', 'notify.quietEnd'] } } });
        const clock = (key, fallback) => {
            const value = rows.find((row) => row.key === key)?.value;
            return typeof value === 'string' && parseClock(value) !== null ? value : fallback;
        };
        return inQuietHours(now, clock('notify.quietStart', '21:00'), clock('notify.quietEnd', '08:00'));
    }
};
HolidaysService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(ScheduleService)),
    __param(2, Inject(WhatsAppOutbound)),
    __metadata("design:paramtypes", [PrismaClient,
        ScheduleService,
        WhatsAppOutbound])
], HolidaysService);
export { HolidaysService };
//# sourceMappingURL=holidays.service.js.map