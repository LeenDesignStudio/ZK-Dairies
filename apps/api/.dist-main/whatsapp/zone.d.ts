export type ZoneShape = {
    id: string;
    name: string;
    active: boolean;
    slots: readonly ('MORNING' | 'EVENING')[];
    polygon: unknown;
};
export declare function polygonContains(polygon: unknown, lat: number, lng: number): boolean;
/** First active zone whose polygon contains the point, ordered by name. */
export declare function zoneForPoint(zones: readonly ZoneShape[], lat: number, lng: number): ZoneShape | null;
//# sourceMappingURL=zone.d.ts.map