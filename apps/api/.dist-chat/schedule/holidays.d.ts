export declare const NOTICE_DAYS = 2;
export type NoticeState = 'NONE' | 'SCHEDULED' | 'SENT' | 'MISSED';
/** Two days before, or as soon as it is added when less time is left. Never on the day itself. */
export declare function noticeDue(row: {
    date: string;
    notify: boolean;
    notified: boolean;
}, today: string): boolean;
export declare function noticeState(row: {
    date: string;
    notify: boolean;
    notified: boolean;
}, today: string): NoticeState;
/** A template may ask for fewer values than we have. */
export declare function noticeValues(count: number, values: readonly [name: string, holiday: string, date: string]): string[];
//# sourceMappingURL=holidays.d.ts.map