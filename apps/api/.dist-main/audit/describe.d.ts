export type AuditChange = {
    key: string;
    from: string | number | boolean | null;
    to: string | number | boolean | null;
};
/** What a person reads in the log. With a before state only the fields that moved are shown. */
export declare function auditChanges(before: unknown, after: unknown): AuditChange[];
//# sourceMappingURL=describe.d.ts.map