export type StopPoint = {
    id: string;
    lat: number;
    lng: number;
};
export type Point = {
    lat: number;
    lng: number;
};
export declare function distanceKm(from: Point, to: Point): number;
/** Visit the closest remaining stop, starting from the depot. */
export declare function nearestNeighbour(origin: Point, stops: readonly StopPoint[]): string[];
export declare function orderStops(origin: Point, stops: readonly StopPoint[], optimised: string[] | null): string[];
export type AssignDelivery = {
    id: string;
    zoneId: string;
    qty: number;
    riderId: string | null;
    status: string;
};
export type AssignRider = {
    id: string;
    zoneIds: string[];
};
/** Fill unassigned scheduled deliveries with the lightest rider who covers the zone. */
export declare function autoAssign(deliveries: readonly AssignDelivery[], riders: readonly AssignRider[]): {
    id: string;
    riderId: string;
}[];
export type TotalRow = {
    productId: string;
    name: string;
    unit: string;
    qty: number;
    status: string;
};
export declare function pouchTotals(rows: readonly TotalRow[]): {
    productId: string;
    name: string;
    unit: string;
    qty: number;
}[];
//# sourceMappingURL=route-order.d.ts.map