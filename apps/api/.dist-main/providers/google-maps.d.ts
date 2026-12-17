import type { TravelEstimate } from './types.js';
type FetchLike = typeof fetch;
export declare function orderFromDirections(body: unknown, stopIds: readonly string[]): string[] | null;
export declare function etaFromMatrix(body: unknown): TravelEstimate | null;
export declare function pointFromGeocode(body: unknown): {
    lat: string;
    lng: string;
    formatted: string;
} | null;
export declare function sessionFromBody(body: unknown): string | null;
export declare function readJson(response: Response): Promise<unknown>;
export type GoogleFetch = FetchLike;
export {};
//# sourceMappingURL=google-maps.d.ts.map