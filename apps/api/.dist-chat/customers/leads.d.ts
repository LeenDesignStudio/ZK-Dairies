export type LeadStat = {
    area: string;
    status: 'OUT_OF_ZONE' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';
    month: string;
    wantedQty: number | null;
    wantedUnit: string | null;
};
/** Pack sizes read as litres: 1L, 0.5L, 500ml. Anything that is not a volume counts as nothing. */
export declare function litres(unit: string | null): number;
export declare function previousMonth(month: string): string;
export declare function leadStats(rows: readonly LeadStat[], month: string): {
    thisMonth: number;
    change: number;
    topArea: {
        name: string;
        count: number;
    } | null;
    converted: number;
    litresPerDay: number;
    open: number;
};
//# sourceMappingURL=leads.d.ts.map