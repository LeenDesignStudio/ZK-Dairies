import type { Voice } from './voice.js';
/** Lower case, Latin digits, single spaces. */
export declare function plainText(body: string): string;
/** Every date named in the text, in order, and the text without them. */
export declare function readDates(body: string, today: string, past?: boolean): {
    dates: string[];
    rest: string;
};
/** "Sun 6 Dec", or the same in Urdu. */
export declare function dayLabel(iso: string, voice: Voice): string;
/** "6 Dec", or the same in Urdu. */
export declare function dateLabel(iso: string, voice: Voice): string;
/** "22–28 Nov" in one month, "29 Nov–5 Dec" across two. */
export declare function periodLabel(from: string, to: string, voice: Voice): string;
/** "8:14 pm" on the Karachi clock. */
export declare function clockLabel(at: Date): string;
export declare function spanOf(from: string, to: string): number;
//# sourceMappingURL=dates.d.ts.map