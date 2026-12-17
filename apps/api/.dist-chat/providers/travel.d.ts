export declare function distanceMeters(from: {
    lat: number;
    lng: number;
}, to: {
    lat: number;
    lng: number;
}): number;
/** Straight-line time at city speed. Used when the maps provider has no road API. */
export declare function etaFromPoints(origin: {
    lat: string;
    lng: string;
}, destination: {
    lat: string;
    lng: string;
}): {
    seconds: number;
    meters: number;
} | null;
//# sourceMappingURL=travel.d.ts.map