export const CATEGORIES = ['MISSED_DELIVERY', 'QUALITY', 'BILLING', 'RIDER', 'ADDRESS', 'DELIVERY', 'COMPLAINT', 'OTHER'] as const;
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const;
export const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'] as const;

export type TicketCategory = (typeof CATEGORIES)[number];
export type TicketPriority = (typeof PRIORITIES)[number];
export type TicketStatus = (typeof STATUSES)[number];

export const DONE: readonly TicketStatus[] = ['RESOLVED', 'CLOSED'];

type StatRow = { status: TicketStatus; createdAt: Date; updatedAt: Date; slaDueAt: Date | null };

/** A finished ticket is not edited again, so its last update is when it was resolved. */
export function ticketStats(rows: readonly StatRow[], now: Date, dayStart: Date) {
  const open = rows.filter((row) => !DONE.includes(row.status));
  const done = rows.filter((row) => DONE.includes(row.status));
  const minutes = done.map((row) => (row.updatedAt.getTime() - row.createdAt.getTime()) / 60_000);
  return {
    open: open.length,
    breaching: open.filter((row) => row.slaDueAt !== null && row.slaDueAt.getTime() < now.getTime()).length,
    resolvedToday: done.filter((row) => row.updatedAt.getTime() >= dayStart.getTime()).length,
    averageMinutes: minutes.length > 0 ? Math.round(minutes.reduce((sum, value) => sum + value, 0) / minutes.length) : null,
  };
}

/** After a staff answer the ticket waits for the customer, unless staff say it does not. */
export function statusAfterReply(status: TicketStatus, wait: boolean): TicketStatus {
  if (DONE.includes(status)) {
    return status;
  }
  return wait ? 'WAITING' : status === 'WAITING' ? 'IN_PROGRESS' : status;
}
