export type SettlementLine = {
    ref: string;
    amount: number;
    fee: number;
};
export type SettlementStatus = 'NONE' | 'WAITING' | 'MATCHED' | 'UNMATCHED' | 'HANDED_OVER' | 'WITH_RIDERS';
export type SettlementFlag = 'matched' | 'amount' | 'missing' | 'extra';
export type SettlementHit = {
    ref: string;
    flag: SettlementFlag;
    topUpId: string | null;
    fileAmount: number | null;
    recordedAmount: number | null;
};
export type RecordedTopUp = {
    id: string;
    gatewayRef: string | null;
    amount: number;
    status: string;
};
export declare function canDecide(requestedBy: string, actorId: string, status: string): 'ok' | 'self' | 'closed';
/** GeoJSON polygon. The ring is closed. At least three corners are required. */
export declare function polygonFromPoints(points: readonly {
    lat: number;
    lng: number;
}[]): {
    type: 'Polygon';
    coordinates: number[][][];
} | null;
/** A provider with top-ups but no file yet is waiting, not unmatched. */
export declare function settlementStatus(input: {
    count: number;
    imported: boolean;
    unmatched: number;
}): SettlementStatus;
/** The file needs gatewayRef and amount. A third column named fee is read when it is there. Both are in paisa. */
export declare function parseSettlement(csv: string): {
    lines: SettlementLine[];
    errors: string[];
};
/** Compare a settlement file with recorded top-ups. The file does not mark a top-up paid. */
export declare function matchSettlement(lines: readonly Pick<SettlementLine, 'ref' | 'amount'>[], topups: readonly RecordedTopUp[]): SettlementHit[];
/** Minutes past the end of the slot for the earliest slot with stops left. Null while there is still time. */
export declare function lateMinutes(openSlots: readonly string[], now: Date): number | null;
//# sourceMappingURL=rules.d.ts.map