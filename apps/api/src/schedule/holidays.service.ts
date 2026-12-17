import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { inQuietHours, parseClock } from '../notify/rules.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { NOTICE_DAYS, noticeDue, noticeState, noticeValues, type NoticeState } from './holidays.js';
import { addIsoDays, isoWeekday, type SlotName } from './plan.js';
import { ScheduleService } from './schedule.service.js';

export const HOLIDAY_TEMPLATE = 'holiday_notice';

export type HolidayInput = { date: string; name: string; zoneIds: string[]; slots: SlotName[]; notify: boolean };

export type HolidayView = HolidayInput & {
  id: string;
  zones: string[];
  notice: NoticeState;
  noticeOn: string;
  past: boolean;
};

const asDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const isoOf = (value: Date): string => value.toISOString().slice(0, 10);

@Injectable()
export class HolidaysService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
    @Inject(WhatsAppOutbound) private readonly whatsapp: WhatsAppOutbound,
  ) {}

  async list(now = new Date()): Promise<{ today: string; rows: HolidayView[]; zones: { id: string; name: string }[]; templateReady: boolean }> {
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

  async get(id: string): Promise<HolidayInput> {
    const row = await this.prisma.holiday.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException('Holiday not found');
    }
    return { date: isoOf(row.date), name: row.name, zoneIds: row.zoneIds, slots: row.slots, notify: row.notify };
  }

  async save(input: HolidayInput, id: string | null, now = new Date()): Promise<{ id: string }> {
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

  async remove(id: string, now = new Date()): Promise<{ id: string }> {
    await this.get(id);
    await this.prisma.holiday.delete({ where: { id } });
    await this.schedule.generate(now);
    return { id };
  }

  /** Runs every hour. Waits for quiet hours to end and for the template to be approved. */
  async notifyDue(now = new Date()): Promise<{ sent: number }> {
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

  private async tell(
    row: { date: Date; name: string; zoneIds: string[]; slots: SlotName[] },
    templates: readonly { language: 'EN' | 'UR'; variables: unknown }[],
    now: Date,
  ): Promise<number> {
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
        await this.whatsapp.send(
          {
            kind: 'template',
            to: customer.phone,
            name: HOLIDAY_TEMPLATE,
            language: template.language === 'UR' ? 'ur' : 'en',
            variables: noticeValues(count, [customer.name.split(' ')[0] ?? customer.name, row.name, date]),
          },
          now,
        );
        sent += 1;
      } catch (error) {
        console.error(`Holiday notice: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
    return sent;
  }

  /** A new date is news, so a moved holiday is told again. */
  private async change(id: string, data: Omit<HolidayInput, 'date'> & { date: Date }, date: string): Promise<{ id: string }> {
    const before = await this.get(id);
    return this.prisma.holiday.update({ where: { id }, data: { ...data, ...(before.date === date ? {} : { notifiedAt: null }) } });
  }

  private async quiet(now: Date): Promise<boolean> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: ['notify.quietStart', 'notify.quietEnd'] } } });
    const clock = (key: string, fallback: string): string => {
      const value = rows.find((row) => row.key === key)?.value;
      return typeof value === 'string' && parseClock(value) !== null ? value : fallback;
    };
    return inQuietHours(now, clock('notify.quietStart', '21:00'), clock('notify.quietEnd', '08:00'));
  }
}
