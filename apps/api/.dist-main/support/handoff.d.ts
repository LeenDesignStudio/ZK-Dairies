export type Handoff = 'BOT' | 'HUMAN';
export type HandoffAction = 'support' | 'return' | 'stay';
export declare const DEFAULT_SLA_HOURS = 24;
/** Talk to support gives the chat to a person. Return to bot gives it back. */
export declare function handoffAfter(current: Handoff, action: HandoffAction): Handoff;
export declare function slaDueAt(hours: number, now: Date): Date;
export declare function slaOverdue(dueAt: Date | null, now: Date): boolean;
//# sourceMappingURL=handoff.d.ts.map