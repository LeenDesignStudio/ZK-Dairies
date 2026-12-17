/** {{1}}, {{2}} in order with no gaps, as WhatsApp requires. Null when the numbering is wrong. */
export declare function placeholderCount(body: string): number | null;
/** Only an approved template may be sent, and any change to its words goes back to review. */
export declare function nextStatus<T extends string>(input: {
    current: T | 'PENDING';
    wanted: T | undefined;
    contentChanged: boolean;
}): T | 'PENDING';
//# sourceMappingURL=template-rules.d.ts.map