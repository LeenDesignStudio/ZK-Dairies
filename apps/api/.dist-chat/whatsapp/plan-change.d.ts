import { type PlanHoliday } from '../schedule/plan.js';
import type { SlotName } from './register.js';
export declare const OPEN_PAUSE = "2099-12-31";
export declare const MAX_PAUSE_DAYS = 30;
export declare const CHANGE_DAYS = 30;
export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';
export type DeliverySnap = {
    id: string;
    date: string;
    slot: SlotName;
    qty: number;
    status: DeliveryStatusName;
};
export type PauseSnap = {
    id: string;
    fromDate: string;
    toDate: string;
};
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
export declare function isOpen(pause: PauseSnap): boolean;
/** Rework the coming week from `effective` on. Days that are out or finished stay as they are. */
export declare function reschedule(plan: Plan, today: string, effective: string): Plan;
/** Whether the plan normally brings milk on this date, before any pause. */
export declare function deliveryDay(plan: Plan, date: string): boolean;
export declare function pausedOn(plan: Plan, date: string): boolean;
/** The first day with milk on or after this date. Null when nothing is due in the next two months. */
export declare function nextDelivery(plan: Plan, from: string): string | null;
/** The pause the customer means by "resume": one that is open, running now, or a longer one still to come. */
export declare function currentPause(plan: Plan, effective: string): PauseSnap | null;
export declare function addPause(plan: Plan, from: string, to: string): Plan;
export declare function resumeOn(plan: Plan, date: string, effective: string, today: string): Plan;
/** Change the usual quantity from a date. Planned days before it keep the old quantity. */
export declare function qtyFrom(plan: Plan, qty: number, date: string, today: string): Plan;
/** Millilitres in "1L", "0.5 L" or "500 ml". */
export declare function unitMl(unit: string): number | null;
/** "1L" reads as "1 L" in a sentence. */
export declare function unitLabel(unit: string): string;
//# sourceMappingURL=plan-change.d.ts.map