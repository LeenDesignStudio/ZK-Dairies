import { addIsoDays } from './plan.js';

export const NOTICE_DAYS = 2;

export type NoticeState = 'NONE' | 'SCHEDULED' | 'SENT' | 'MISSED';

/** Two days before, or as soon as it is added when less time is left. Never on the day itself. */
export function noticeDue(row: { date: string; notify: boolean; notified: boolean }, today: string): boolean {
  return row.notify && !row.notified && row.date > today && row.date <= addIsoDays(today, NOTICE_DAYS);
}

export function noticeState(row: { date: string; notify: boolean; notified: boolean }, today: string): NoticeState {
  if (row.notified) {
    return 'SENT';
  }
  if (!row.notify) {
    return 'NONE';
  }
  return row.date > today ? 'SCHEDULED' : 'MISSED';
}

/** A template may ask for fewer values than we have. */
export function noticeValues(count: number, values: readonly [name: string, holiday: string, date: string]): string[] {
  return values.slice(0, count);
}
