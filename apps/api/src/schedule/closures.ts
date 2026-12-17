import type { PrismaClient } from '@zk/db';
import { MAX_WINDOW_DAYS, isoWeekday, windowDates, type PlanHoliday } from './plan.js';
import { SLOT_SETTING, readSlots, type SlotSettings } from './slots.js';

type Rows = readonly { date: Date; zoneIds: string[]; slots: string[] }[];
const SUNDAY = 7;

export async function slotSettings(prisma: PrismaClient): Promise<SlotSettings> {
  return readSlots((await prisma.setting.findUnique({ where: { key: SLOT_SETTING } }))?.value);
}

/** Every day something is closed: the holiday list, and Sundays when the dairy does not deliver on them. */
export function closedDays(rows: Rows, settings: SlotSettings, from: string): PlanHoliday[] {
  const listed: PlanHoliday[] = settings.holidays
    ? []
    : rows.map((row) => ({
        date: row.date.toISOString().slice(0, 10),
        zoneIds: row.zoneIds,
        slots: row.slots.map((slot) => (slot === 'EVENING' ? 'EVENING' : 'MORNING')),
      }));
  if (settings.sundays) {
    return listed;
  }
  // Customers can plan two windows ahead, so look further than one.
  const sundays = windowDates(from, MAX_WINDOW_DAYS * 2).filter((date) => isoWeekday(date) === SUNDAY);
  return [...listed, ...sundays.map((date): PlanHoliday => ({ date, zoneIds: [], slots: ['MORNING', 'EVENING'] }))].sort((a, b) => a.date.localeCompare(b.date));
}

export async function closuresFrom(prisma: PrismaClient, from: string): Promise<PlanHoliday[]> {
  const [rows, settings] = await Promise.all([
    prisma.holiday.findMany({ where: { date: { gte: new Date(`${from}T00:00:00.000Z`) } }, orderBy: { date: 'asc' } }),
    slotSettings(prisma),
  ]);
  return closedDays(rows, settings, from);
}
