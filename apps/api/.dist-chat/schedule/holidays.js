import { addIsoDays } from './plan.js';
export const NOTICE_DAYS = 2;
/** Two days before, or as soon as it is added when less time is left. Never on the day itself. */
export function noticeDue(row, today) {
    return row.notify && !row.notified && row.date > today && row.date <= addIsoDays(today, NOTICE_DAYS);
}
export function noticeState(row, today) {
    if (row.notified) {
        return 'SENT';
    }
    if (!row.notify) {
        return 'NONE';
    }
    return row.date > today ? 'SCHEDULED' : 'MISSED';
}
/** A template may ask for fewer values than we have. */
export function noticeValues(count, values) {
    return values.slice(0, count);
}
//# sourceMappingURL=holidays.js.map