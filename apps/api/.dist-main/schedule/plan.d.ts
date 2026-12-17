export declare const WINDOW_DAYS = 7;
export declare const MAX_WINDOW_DAYS = 14;
export type SlotName = 'MORNING' | 'EVENING';
export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';
/** An empty zone list closes every zone. Only the listed slots stop. */
export type PlanHoliday = {
    date: string;
    zoneIds: readonly string[];
    slots: readonly SlotName[];
};
export type PlanPause = {
    fromDate: string;
    toDate: string;
};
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
export declare function addIsoDays(iso: string, days: number): string;
export declare function windowDates(today: string, days?: number): string[];
export declare function isoWeekday(iso: string): number;
export declare function closedFor(holidays: readonly PlanHoliday[], place: {
    date: string;
    slot: SlotName;
    zoneId: string;
}): boolean;
/** Deliveries the nightly job should write. Locked rows are left out so they are not overwritten. */
export declare function planSchedule(input: {
    today: string;
    holidays: readonly PlanHoliday[];
    subscriptions: readonly PlanSubscription[];
    existing: readonly ExistingDelivery[];
    /** Rows before this date are past the change cut-off, so they keep their quantity and slot. */
    frozenBefore?: string;
    /** Days to build ahead, today included. */
    windowDays?: number;
}): PlannedRow[];
//# sourceMappingURL=plan.d.ts.map