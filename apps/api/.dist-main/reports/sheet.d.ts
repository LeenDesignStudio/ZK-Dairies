export declare function toCsv(headers: readonly string[], rows: readonly (readonly string[])[]): string;
/** A text table. A standard font cannot draw Urdu, so those characters become a question mark. */
export declare function toPdf(title: string, headers: readonly string[], rows: readonly (readonly string[])[]): Buffer;
export declare function toXlsx(headers: readonly string[], rows: readonly (readonly string[])[]): Buffer;
//# sourceMappingURL=sheet.d.ts.map