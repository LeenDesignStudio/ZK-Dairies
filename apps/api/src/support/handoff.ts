export type Handoff = 'BOT' | 'HUMAN';
export type HandoffAction = 'support' | 'return' | 'stay';

export const DEFAULT_SLA_HOURS = 24;

/** Talk to support gives the chat to a person. Return to bot gives it back. */
export function handoffAfter(current: Handoff, action: HandoffAction): Handoff {
  if (action === 'support') {
    return 'HUMAN';
  }
  if (action === 'return') {
    return 'BOT';
  }
  return current;
}

export function slaDueAt(hours: number, now: Date): Date {
  const safe = Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_SLA_HOURS;
  return new Date(now.getTime() + safe * 60 * 60 * 1000);
}

export function slaOverdue(dueAt: Date | null, now: Date): boolean {
  return dueAt !== null && dueAt.getTime() < now.getTime();
}
