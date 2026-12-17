import type { Prisma, PrismaClient } from '@zk/db';
import { z } from 'zod';
/** One line of a segment. A customer has to match every line. */
declare const ruleSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    field: z.ZodLiteral<"status">;
    value: z.ZodEnum<{
        ACTIVE: "ACTIVE";
        INACTIVE: "INACTIVE";
        PAUSED: "PAUSED";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"pausedDays">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"wallet">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"zone">;
    value: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"slot">;
    value: z.ZodEnum<{
        MORNING: "MORNING";
        EVENING: "EVENING";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"app">;
    value: z.ZodEnum<{
        NONE: "NONE";
        SIGNED_IN: "SIGNED_IN";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"spend">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"language">;
    value: z.ZodEnum<{
        EN: "EN";
        UR: "UR";
    }>;
}, z.core.$strip>], "field">;
export declare const segmentRulesSchema: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
    field: z.ZodLiteral<"status">;
    value: z.ZodEnum<{
        ACTIVE: "ACTIVE";
        INACTIVE: "INACTIVE";
        PAUSED: "PAUSED";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"pausedDays">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"wallet">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"zone">;
    value: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"slot">;
    value: z.ZodEnum<{
        MORNING: "MORNING";
        EVENING: "EVENING";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"app">;
    value: z.ZodEnum<{
        NONE: "NONE";
        SIGNED_IN: "SIGNED_IN";
    }>;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"spend">;
    value: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    field: z.ZodLiteral<"language">;
    value: z.ZodEnum<{
        EN: "EN";
        UR: "UR";
    }>;
}, z.core.$strip>], "field">>;
export type SegmentRule = z.infer<typeof ruleSchema>;
/** Read what is stored. An older segment holds a status and a language instead of lines. */
export declare function readRules(stored: unknown): SegmentRule[];
/** The database filter for one line. Spend needs a sum, so it is resolved to ids first. */
export declare function ruleWhere(rule: Exclude<SegmentRule, {
    field: 'spend';
}>, now: Date): Prisma.CustomerWhereInput;
/** Everyone who matches. No readable line matches nobody, so a broken segment cannot message everyone. */
export declare function segmentFilter(prisma: PrismaClient, stored: unknown, now?: Date): Promise<Prisma.CustomerWhereInput>;
export {};
//# sourceMappingURL=segments.d.ts.map