import { z } from 'zod';
export declare const businessSchema: z.ZodObject<{
    cutoffMorning: z.ZodString;
    cutoffEvening: z.ZodString;
    cutoffChanges: z.ZodString;
    windowDays: z.ZodNumber;
    billingWeekday: z.ZodNumber;
    billingHour: z.ZodNumber;
    reminderDays: z.ZodPipe<z.ZodArray<z.ZodNumber>, z.ZodTransform<number[], number[]>>;
    reminderHour: z.ZodNumber;
    statementWeekday: z.ZodNumber;
    quietStart: z.ZodString;
    quietEnd: z.ZodString;
    bankName: z.ZodString;
    bankTitle: z.ZodString;
    bankIban: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    invoiceFooter: z.ZodString;
    supportPhone: z.ZodString;
    supportWhatsapp: z.ZodString;
}, z.core.$strip>;
export type BusinessSettings = z.infer<typeof businessSchema>;
/** The Setting row behind each field, with the value a job falls back to. Bank and contact details start empty. */
export declare const SETTING_KEYS: {
    readonly cutoffMorning: readonly ["cutoff.morning", "05:00"];
    readonly cutoffEvening: readonly ["cutoff.evening", "14:00"];
    readonly cutoffChanges: readonly ["cutoff.changes", "21:00"];
    readonly windowDays: readonly ["schedule.windowDays", 7];
    readonly billingWeekday: readonly ["billing.weekday", 1];
    readonly billingHour: readonly ["billing.hour", 6];
    readonly reminderDays: readonly ["billing.reminderDays", readonly [2, 5, 7]];
    readonly reminderHour: readonly ["billing.reminderHour", 9];
    readonly statementWeekday: readonly ["billing.statementWeekday", 1];
    readonly quietStart: readonly ["notify.quietStart", "21:00"];
    readonly quietEnd: readonly ["notify.quietEnd", "08:00"];
    readonly bankName: readonly ["bank.name", ""];
    readonly bankTitle: readonly ["bank.title", ""];
    readonly bankIban: readonly ["bank.iban", ""];
    readonly invoiceFooter: readonly ["billing.invoiceFooter", ""];
    readonly supportPhone: readonly ["support.phone", ""];
    readonly supportWhatsapp: readonly ["support.whatsapp", ""];
};
export declare function readSettings(rows: readonly {
    key: string;
    value: unknown;
}[]): BusinessSettings;
/** Pakistani IBAN: PK, two check digits, four letters, sixteen letters or digits, and the standard mod 97 check. */
export declare function ibanOk(value: string): boolean;
//# sourceMappingURL=rules.d.ts.map