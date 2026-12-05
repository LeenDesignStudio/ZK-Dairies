export const WINDOW_DAYS = 7;

const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);

export type SlotName = 'MORNING' | 'EVENING';
export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';

export type PlanPause = { fromDate: string; toDate: string };

export type PlanSubscription = {
  id: string;
  slot: SlotName;
  qtyPerDay: number;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  startDate: string;
  zoneId: string;
  zoneSlots: SlotName[];
  pauses: PlanPause[];
};

export type ExistingDelivery = {
  id: string;
  subscriptionId: string;
  date: string;
  slot: SlotName;
  qty: number;
  status: DeliveryStatusName;
  zoneId: string;
  riderId: string | null;
};

export type PlannedRow = {
  subscriptionId: string;
  date: string;
  slot: SlotName;
  zoneId: string;
  qty: number;
  status: 'SCHEDULED' | 'SKIPPED';
  riderId: string | null;
};

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error('Invalid date');
  }
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function windowDates(today: string): string[] {
  return Array.from({ length: WINDOW_DAYS }, (_, index) => addIsoDays(today, index));
}

function keyOf(subscriptionId: string, date: string, slot: string): string {
  return `${subscriptionId}|${date}|${slot}`;
}

function covered(subscription: PlanSubscription, date: string, holidays: ReadonlySet<string>): boolean {
  if (subscription.status === 'PAUSED' || holidays.has(date)) {
    return true;
  }
  return subscription.pauses.some((pause) => date >= pause.fromDate && date <= pause.toDate);
}

/** Deliveries the nightly job should write. Locked rows are left out so they are not overwritten. */
export function planSchedule(input: {
  today: string;
  holidays: readonly string[];
  subscriptions: readonly PlanSubscription[];
  existing: readonly ExistingDelivery[];
}): PlannedRow[] {
  const dates = new Set(windowDates(input.today));
  const holidays = new Set(input.holidays);
  const existing = new Map(input.existing.map((row) => [keyOf(row.subscriptionId, row.date, row.slot), row]));
  const wanted = new Set<string>();
  const planned: PlannedRow[] = [];

  for (const subscription of input.subscriptions) {
    if (subscription.status === 'CANCELLED' || !subscription.zoneSlots.includes(subscription.slot)) {
      continue;
    }
    for (const date of dates) {
      if (date < subscription.startDate) {
        continue;
      }
      const key = keyOf(subscription.id, date, subscription.slot);
      wanted.add(key);
      const current = existing.get(key);
      if (current && LOCKED.has(current.status)) {
        continue;
      }
      planned.push({
        subscriptionId: subscription.id,
        date,
        slot: subscription.slot,
        zoneId: subscription.zoneId,
        qty: subscription.qtyPerDay,
        status: covered(subscription, date, holidays) ? 'SKIPPED' : 'SCHEDULED',
        riderId: current?.riderId ?? null,
      });
    }
  }

  for (const current of input.existing) {
    if (!dates.has(current.date) || LOCKED.has(current.status)) {
      continue;
    }
    const key = keyOf(current.subscriptionId, current.date, current.slot);
    if (wanted.has(key)) {
      continue;
    }
    planned.push({
      subscriptionId: current.subscriptionId,
      date: current.date,
      slot: current.slot,
      zoneId: current.zoneId,
      qty: current.qty,
      status: 'SKIPPED',
      riderId: current.riderId,
    });
  }

  return planned.sort((a, b) => keyOf(a.subscriptionId, a.date, a.slot).localeCompare(keyOf(b.subscriptionId, b.date, b.slot)));
}
