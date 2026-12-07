import { businessDateIso } from '@zk/shared';

export function todayIso(): string {
  return businessDateIso(new Date());
}

export function shiftIso(iso: string, days: number): string {
  const parts = iso.split('-').map((part) => Number(part));
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}
