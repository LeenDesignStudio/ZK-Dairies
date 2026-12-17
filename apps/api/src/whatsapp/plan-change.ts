import { closedFor, isoWeekday, planSchedule, type PlanHoliday } from '../schedule/plan.js';
import { addIsoDays } from './cutoff.js';
import { spanOf } from './dates.js';
import type { SlotName } from './register.js';

export const OPEN_PAUSE = '2099-12-31';
export const MAX_PAUSE_DAYS = 30;
export const CHANGE_DAYS = 30;
/** The app writes a far date for a pause with no end, and no planned absence runs this long. */
const OPEN_DAYS = 180;
const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);

export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';
export type DeliverySnap = { id: string; date: string; slot: SlotName; qty: number; status: DeliveryStatusName };
export type PauseSnap = { id: string; fromDate: string; toDate: string };

/** One milk plan with the days around today. */
export type Plan = {
  id: string;
  product: string;
  unit: string;
  qtyPerDay: number;
  slot: SlotName;
  status: 'ACTIVE' | 'PAUSED';
  startDate: string;
  days: number[];
  zoneId: string;
  zoneSlots: SlotName[];
  closures: PlanHoliday[];
  deliveries: DeliverySnap[];
  pauses: PauseSnap[];
  /** One-day quantities by date. */
  dayQty: Record<string, number>;
  /** The wallet ran out, so only a top-up starts it again. */
  heldByWallet: boolean;
};

/** A pause that runs until the customer resumes. */
export function isOpen(pause: PauseSnap): boolean {
  return spanOf(pause.fromDate, pause.toDate) > OPEN_DAYS;
}

/** Rework the coming week from `effective` on. Days that are out or finished stay as they are. */
export function reschedule(plan: Plan, today: string, effective: string): Plan {
  const next = structuredClone(plan);
  const planned = planSchedule({
    today,
    holidays: plan.closures,
    subscriptions: [{ ...plan, dayQty: new Map(Object.entries(plan.dayQty)) }],
    existing: plan.deliveries.map((row) => ({ ...row, subscriptionId: plan.id, zoneId: plan.zoneId, riderId: null })),
  });
  // The plan's own slot first: rows it leaves behind are then only closed, never moved.
  const ordered = [...planned.filter((row) => row.slot === plan.slot), ...planned.filter((row) => row.slot !== plan.slot)];
  for (const row of ordered) {
    if (row.date < effective) {
      continue;
    }
    const same = next.deliveries.find((item) => item.date === row.date && item.slot === row.slot);
    if (same) {
      same.qty = row.qty;
      same.status = row.status;
      continue;
    }
    if (row.slot !== plan.slot) {
      continue;
    }
    // A slot change moves the day's row, so the day is not listed twice.
    const other = next.deliveries.find((item) => item.date === row.date && !LOCKED.has(item.status));
    if (other) {
      Object.assign(other, { slot: row.slot, qty: row.qty, status: row.status });
    } else if (!next.deliveries.some((item) => item.date === row.date)) {
      next.deliveries.push({ id: `new-${row.date}-${row.slot}`, date: row.date, slot: row.slot, qty: row.qty, status: row.status });
    }
  }
  return next;
}

/** Whether the plan normally brings milk on this date, before any pause. */
export function deliveryDay(plan: Plan, date: string): boolean {
  return date >= plan.startDate && plan.days.includes(isoWeekday(date)) && !closedFor(plan.closures, { date, slot: plan.slot, zoneId: plan.zoneId });
}

export function pausedOn(plan: Plan, date: string): boolean {
  return plan.status === 'PAUSED' || plan.pauses.some((pause) => pause.fromDate <= date && pause.toDate >= date);
}

/** The first day with milk on or after this date. Null when nothing is due in the next two months. */
export function nextDelivery(plan: Plan, from: string): string | null {
  for (let step = 0; step < 60; step += 1) {
    const date = addIsoDays(from, step);
    if (deliveryDay(plan, date) && !pausedOn(plan, date)) {
      return date;
    }
  }
  return null;
}

/** The pause the customer means by "resume": one that is open, running now, or a longer one still to come. */
export function currentPause(plan: Plan, effective: string): PauseSnap | null {
  const live = plan.pauses.filter((pause) => pause.toDate >= effective).sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  return (
    live.find(isOpen) ??
    live.find((pause) => pause.fromDate <= effective) ??
    live.find((pause) => pause.fromDate !== pause.toDate) ??
    null
  );
}

export function addPause(plan: Plan, from: string, to: string): Plan {
  const next = structuredClone(plan);
  if (!next.pauses.some((pause) => pause.fromDate <= from && pause.toDate >= to)) {
    next.pauses.push({ id: `new-pause-${from}-${to}`, fromDate: from, toDate: to });
  }
  return next;
}

export function resumeOn(plan: Plan, date: string, effective: string, today: string): Plan {
  const next = structuredClone(plan);
  const before = addIsoDays(date, -1);
  const target = currentPause(next, effective);
  if (target) {
    if (target.fromDate >= date) {
      next.pauses = next.pauses.filter((pause) => pause.id !== target.id);
    } else {
      target.toDate = before;
    }
  } else if (next.status === 'PAUSED') {
    // The status alone held the plan, so the days before the new start still need a pause.
    next.pauses.push({ id: `new-pause-${today}-${before}`, fromDate: today, toDate: before });
  }
  next.status = 'ACTIVE';
  return next;
}

/** Change the usual quantity from a date. Planned days before it keep the old quantity. */
export function qtyFrom(plan: Plan, qty: number, date: string, today: string): Plan {
  const next = structuredClone(plan);
  for (let day = today; day < date; day = addIsoDays(day, 1)) {
    if (deliveryDay(plan, day)) {
      next.dayQty[day] ??= plan.qtyPerDay;
    }
  }
  for (const day of Object.keys(next.dayQty)) {
    if (day >= date) {
      delete next.dayQty[day];
    }
  }
  next.qtyPerDay = qty;
  return next;
}

/** Millilitres in "1L", "0.5 L" or "500 ml". */
export function unitMl(unit: string): number | null {
  const match = /^([\d.]+)\s*(ml|l)$/i.exec(unit.trim());
  if (!match) {
    return null;
  }
  const size = Number(match[1]) * (match[2]?.toLowerCase() === 'l' ? 1000 : 1);
  return Number.isFinite(size) && size > 0 ? size : null;
}

/** "1L" reads as "1 L" in a sentence. */
export function unitLabel(unit: string): string {
  return unit.trim().replace(/^([\d.]+)\s*([a-z]+)$/i, '$1 $2');
}
