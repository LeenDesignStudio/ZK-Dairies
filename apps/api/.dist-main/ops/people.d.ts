import type { PrismaClient } from '@zk/db';
export type StaffName = {
    name: string;
    role: string;
};
/** Names and first roles for a set of staff ids. */
export declare function staffNames(prisma: PrismaClient, ids: readonly (string | null)[]): Promise<Map<string, StaffName>>;
/** One CSV cell. A leading sign or formula mark is quoted so a spreadsheet reads it as text. */
export declare function csvCell(value: string | number | null): string;
export declare function csvOf(rows: readonly (readonly (string | number | null)[])[]): string;
//# sourceMappingURL=people.d.ts.map