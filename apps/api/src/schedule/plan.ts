export const WINDOW_DAYS = 7;
export const MAX_WINDOW_DAYS = 14;

const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);

export type SlotName = 'MORNING' | 'EVENING';
export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';

/** An empty zone list closes every zone. Only the listed slots stop. */
export type PlanHoliday = { date: string; zoneIds: readonly string[]; slots: readonly SlotName[] };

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
  /** ISO weekdays, 1 is Monday. Left out means every day. */
  days?: readonly number[];
  /** A quantity for one date only. */
  dayQty?: ReadonlyMap<string, number>;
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

export function windowDates(today: string, days = WINDOW_DAYS): string[] {
  return Array.from({ length: days }, (_, index) => addIsoDays(today, index));
}

function keyOf(subscriptionId: string, date: string, slot: string): string {
  return `${subscriptionId}|${date}|${slot}`;
}

export function isoWeekday(iso: string): number {
  return new Date(`${iso}T00:00:00.000Z`).getUTCDay() || 7;
}

export function closedFor(holidays: readonly PlanHoliday[], place: { date: string; slot: SlotName; zoneId: string }): boolean {
  return holidays.some(
    (holiday) =>
      holiday.date === place.date &&
      holiday.slots.includes(place.slot) &&
      (holiday.zoneIds.length === 0 || holiday.zoneIds.includes(place.zoneId)),
  );
}

function covered(subscription: PlanSubscription, date: string, holidays: readonly PlanHoliday[]): boolean {
  if (subscription.status === 'PAUSED' || closedFor(holidays, { date, slot: subscription.slot, zoneId: subscription.zoneId })) {
    return true;
  }
  return subscription.pauses.some((pause) => date >= pause.fromDate && date <= pause.toDate);
}

/** Deliveries the nightly job should write. Locked rows are left out so they are not overwritten. */
export function planSchedule(input: {
  today: string;
  holidays: readonly PlanHoliday[];
  subscriptions: readonly PlanSubscription[];
  existing: readonly ExistingDelivery[];
  /** Rows before this date are past the change cut-off, so they keep their quantity and slot. */
  frozenBefore?: string;
  /** Days to build ahead, today included. */
  windowDays?: number;
}): PlannedRow[] {
  const dates = new Set(windowDates(input.today, input.windowDays));
  const existing = new Map(input.existing.map((row) => [keyOf(row.subscriptionId, row.date, row.slot), row]));
  const frozen = new Map(
    input.existing
      .filter((row) => input.frozenBefore !== undefined && row.date < input.frozenBefore && row.status === 'SCHEDULED')
      .map((row) => [`${row.subscriptionId}|${row.date}`, row]),
  );
  const wanted = new Set<string>();
  const planned: PlannedRow[] = [];

  for (const subscription of input.subscriptions) {
    if (subscription.status === 'CANCELLED' || !subscription.zoneSlots.includes(subscription.slot)) {
      continue;
    }
    for (const date of dates) {
      if (date < subscription.startDate || (subscription.days && !subscription.days.includes(isoWeekday(date)))) {
        continue;
      }
      const held = frozen.get(`${subscription.id}|${date}`);
      const slot = held?.slot ?? subscription.slot;
      const key = keyOf(subscription.id, date, slot);
      wanted.add(key);
      const current = existing.get(key);
      if (current && LOCKED.has(current.status)) {
        continue;
      }
      planned.push({
        subscriptionId: subscription.id,
        date,
        slot,
        zoneId: subscription.zoneId,
        qty: held?.qty ?? subscription.dayQty?.get(date) ?? subscription.qtyPerDay,
        status: covered({ ...subscription, slot }, date, input.holidays) ? 'SKIPPED' : 'SCHEDULED',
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
