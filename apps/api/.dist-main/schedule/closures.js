import { MAX_WINDOW_DAYS, isoWeekday, windowDates } from './plan.js';
import { SLOT_SETTING, readSlots } from './slots.js';
const SUNDAY = 7;
export async function slotSettings(prisma) {
    return readSlots((await prisma.setting.findUnique({ where: { key: SLOT_SETTING } }))?.value);
}
/** Every day something is closed: the holiday list, and Sundays when the dairy does not deliver on them. */
export function closedDays(rows, settings, from) {
    const listed = settings.holidays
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
    return [...listed, ...sundays.map((date) => ({ date, zoneIds: [], slots: ['MORNING', 'EVENING'] }))].sort((a, b) => a.date.localeCompare(b.date));
}
export async function closuresFrom(prisma, from) {
    const [rows, settings] = await Promise.all([
        prisma.holiday.findMany({ where: { date: { gte: new Date(`${from}T00:00:00.000Z`) } }, orderBy: { date: 'asc' } }),
        slotSettings(prisma),
    ]);
    return closedDays(rows, settings, from);
}
//# sourceMappingURL=closures.js.map