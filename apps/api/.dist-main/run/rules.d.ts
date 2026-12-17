export declare const FAIL_REASONS: readonly ["nobody_home", "refused", "wrong_address", "short_stock", "unsafe", "gate_closed", "other"];
export type FailReason = (typeof FAIL_REASONS)[number];
export declare const REPORT_CATEGORIES: readonly ["VEHICLE", "ACCIDENT", "SHORT_STOCK", "UNSAFE_AREA", "OTHER"];
/** Why the cash handed over differs from the cash collected. */
export declare const CASH_REASONS: readonly ["CUSTOMER_SHORT", "NO_CHANGE", "FUEL_OR_REPAIR", "LOST", "OTHER"];
export declare const STOP_CODE_ATTEMPTS = 5;
export declare const STOP_CODE_SENDS = 5;
/** A saved action older than this is stamped with the time it arrived. */
export declare const OFFLINE_MAX_MS: number;
export declare const LOCATION_MIN_MS = 30000;
export declare const LOCATION_GAP_MS = 45000;
export type CountLine = {
    productId: string;
    qty: number;
};
export declare function isFailReason(value: string): value is FailReason;
export declare function countsMatch(expected: readonly CountLine[], given: readonly CountLine[]): boolean;
export declare function locationDue(last: Date | null, now: Date): boolean;
/** Morning is on time before 12:00 Karachi. Evening is on time before 21:00. */
export declare function onTime(slot: 'MORNING' | 'EVENING', at: Date): boolean;
export declare function variance(handed: number, expected: number): number;
/** What was planned for each product but not taken, when nothing extra was taken. Null when the count does not fit the route. */
export declare function loadShortage(expected: readonly CountLine[], given: readonly CountLine[]): CountLine[] | null;
/** The time an action happened on the phone. A time the server cannot trust is replaced by now. */
export declare function actionTime(at: string | undefined, now: Date): Date;
export declare function percent(part: number, whole: number): number | null;
/** One decimal, so 4.75 shows as 4.8. */
export declare function averageStars(stars: readonly number[]): number | null;
/** Monday to Sunday of the week that holds this instant in Karachi. */
export declare function weekDays(now: Date): string[];
/** A short number the rider and the customer can both read out. */
export declare function receiptNumber(id: string): string;
//# sourceMappingURL=rules.d.ts.map