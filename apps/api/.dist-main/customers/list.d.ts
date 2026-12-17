export type PersonStatus = 'ACTIVE' | 'PAUSED' | 'NEW' | 'OVERDUE' | 'STOPPED' | 'LEAD';
export type Person = {
    id: string;
    name: string;
    phone: string;
    address: string;
    zoneId: string | null;
    zone: string;
    plan: {
        qty: number;
        unit: string;
        slot: 'MORNING' | 'EVENING';
    } | null;
    balance: number;
    since: string;
    status: PersonStatus;
};
export type PersonFilter = {
    q?: string;
    status?: PersonStatus;
    zoneId?: string;
    slot?: 'MORNING' | 'EVENING';
    due?: boolean;
};
export declare function daysBetween(from: string, to: string): number;
/** Money owed past its date matters most, then a pause, then a recent start. */
export declare function personStatus(input: {
    plan: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | null;
    overdue: boolean;
    since: string;
    today: string;
}): PersonStatus;
export declare function filterPeople(rows: readonly Person[], filter: PersonFilter): Person[];
//# sourceMappingURL=list.d.ts.map