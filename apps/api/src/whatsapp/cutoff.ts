import { businessDateIso } from '@zk/shared';

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseCutoff(value: string): number | null {
  const match = TIME.exec(value);
  if (!match?.[1] || !match[2]) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function businessMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  const normalized = hour === 24 ? 0 : hour;
  return normalized * 60 + minute;
}

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error('Invalid date');
  }
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** First calendar date in Asia/Karachi that is still before the slot cutoff. */
export function earliestStartDate(now: Date, cutoff: string): string {
  const minutes = parseCutoff(cutoff);
  if (minutes === null) {
    throw new Error('Cutoff is not a time');
  }
  const today = businessDateIso(now);
  if (businessMinutes(now) < minutes) {
    return today;
  }
  return addIsoDays(today, 1);
}

export function startDateAllowed(startDate: string, earliest: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(startDate) && startDate >= earliest;
}

/** First delivery date a customer can still change. Before the cutoff, that is tomorrow. */
export function earliestChangeDate(now: Date, cutoff: string): string {
  const minutes = parseCutoff(cutoff);
  if (minutes === null) {
    throw new Error('Cutoff is not a time');
  }
  const tomorrow = addIsoDays(businessDateIso(now), 1);
  if (businessMinutes(now) < minutes) {
    return tomorrow;
  }
  return addIsoDays(tomorrow, 1);
}
