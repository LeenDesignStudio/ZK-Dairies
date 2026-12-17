/** Hosted-checkout integrity hash. Empty fields are left out. The hash field is left out. */
export declare function integrityHash(secret: string, fields: Record<string, string>): string;
export declare function hashMatches(secret: string, fields: Record<string, string>, provided: string): boolean;
//# sourceMappingURL=payment-hash.d.ts.map