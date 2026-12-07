import { t, type Locale } from '@zk/i18n';

const STATUS = {
  SCHEDULED: 'app.scheduled',
  OUT: 'app.out',
  DELIVERED: 'app.delivered',
  FAILED: 'app.failed',
  SKIPPED: 'app.skipped',
  MISSED: 'app.missed',
  PAUSED: 'app.paused',
  ACTIVE: 'app.active',
  CONFIRMED: 'app.delivered',
  PENDING: 'app.scheduled',
  OPEN: 'app.out',
  CLOSED: 'app.skipped',
} as const;

export function statusLabel(locale: Locale, status: string): string {
  if (Object.prototype.hasOwnProperty.call(STATUS, status)) {
    return t(locale, STATUS[status as keyof typeof STATUS]);
  }
  return status;
}
