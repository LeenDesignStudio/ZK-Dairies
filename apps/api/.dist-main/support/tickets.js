export const CATEGORIES = ['MISSED_DELIVERY', 'QUALITY', 'BILLING', 'RIDER', 'ADDRESS', 'DELIVERY', 'COMPLAINT', 'OTHER'];
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH'];
export const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'];
export const DONE = ['RESOLVED', 'CLOSED'];
/** A finished ticket is not edited again, so its last update is when it was resolved. */
export function ticketStats(rows, now, dayStart) {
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
export function statusAfterReply(status, wait) {
    if (DONE.includes(status)) {
        return status;
    }
    return wait ? 'WAITING' : status === 'WAITING' ? 'IN_PROGRESS' : status;
}
//# sourceMappingURL=tickets.js.map