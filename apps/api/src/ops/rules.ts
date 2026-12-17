import { DEFAULT_SLOTS, minutesOf, type SlotHours } from '../schedule/slots.js';

export type SettlementLine = { ref: string; amount: number; fee: number };
export type SettlementStatus = 'NONE' | 'WAITING' | 'MATCHED' | 'UNMATCHED' | 'HANDED_OVER' | 'WITH_RIDERS';
export type SettlementFlag = 'matched' | 'amount' | 'missing' | 'extra';
export type SettlementHit = {
  ref: string;
  flag: SettlementFlag;
  topUpId: string | null;
  fileAmount: number | null;
  recordedAmount: number | null;
};

export type RecordedTopUp = { id: string; gatewayRef: string | null; amount: number; status: string };

export function canDecide(requestedBy: string, actorId: string, status: string): 'ok' | 'self' | 'closed' {
  if (status !== 'PENDING') {
    return 'closed';
  }
  if (requestedBy === actorId) {
    return 'self';
  }
  return 'ok';
}

/** GeoJSON polygon. The ring is closed. At least three corners are required. */
/** Zones that follow real boundaries have well over a hundred corners. */
export const MAX_CORNERS = 300;

export function polygonFromPoints(points: readonly { lat: number; lng: number }[]): { type: 'Polygon'; coordinates: number[][][] } | null {
  if (points.length < 3 || points.length > MAX_CORNERS) {
    return null;
  }
  const ring: number[][] = [];
  for (const point of points) {
    if (!Number.isFinite(point.lat) || point.lat < -90 || point.lat > 90) {
      return null;
    }
    if (!Number.isFinite(point.lng) || point.lng < -180 || point.lng > 180) {
      return null;
    }
    ring.push([point.lng, point.lat]);
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  const lng = first?.[0];
  const lat = first?.[1];
  if (lng === undefined || lat === undefined || last?.[0] === undefined || last[1] === undefined) {
    return null;
  }
  if (lng !== last[0] || lat !== last[1]) {
    ring.push([lng, lat]);
  }
  if (ring.length < 4) {
    return null;
  }
  return { type: 'Polygon', coordinates: [ring] };
}

/** A provider with top-ups but no file yet is waiting, not unmatched. */
export function settlementStatus(input: { count: number; imported: boolean; unmatched: number }): SettlementStatus {
  if (input.unmatched > 0) {
    return 'UNMATCHED';
  }
  if (input.imported) {
    return 'MATCHED';
  }
  return input.count === 0 ? 'NONE' : 'WAITING';
}

/** The file needs gatewayRef and amount. A third column named fee is read when it is there. Both are in paisa. */
export function parseSettlement(csv: string): { lines: SettlementLine[]; errors: string[] } {
  const rows = csv.trim().split(/\r?\n/).filter((row) => row.trim().length > 0);
  const header = rows[0]?.split(',').map((cell) => cell.trim()) ?? [];
  if (header[0] !== 'gatewayRef' || header[1] !== 'amount') {
    return { lines: [], errors: ['The file needs gatewayRef and amount columns'] };
  }
  const lines: SettlementLine[] = [];
  const errors: string[] = [];
  for (const [index, row] of rows.slice(1, 2001).entries()) {
    const cells = row.split(',').map((cell) => cell.trim());
    const ref = cells[0] ?? '';
    const amount = Number(cells[1]);
    const fee = header[2] === 'fee' && cells[2] ? Number(cells[2]) : 0;
    if (ref.length === 0 || !Number.isSafeInteger(amount) || amount <= 0) {
      errors.push(`Row ${index + 2} is not a reference and a whole paisa amount`);
      continue;
    }
    if (!Number.isSafeInteger(fee) || fee < 0 || fee > amount) {
      errors.push(`Row ${index + 2} has a fee that is not a whole paisa amount`);
      continue;
    }
    lines.push({ ref, amount, fee });
  }
  if (rows.length > 2001) {
    errors.push('Only the first 2000 rows were read');
  }
  return { lines, errors };
}

/** Compare a settlement file with recorded top-ups. The file does not mark a top-up paid. */
export function matchSettlement(lines: readonly Pick<SettlementLine, 'ref' | 'amount'>[], topups: readonly RecordedTopUp[]): SettlementHit[] {
  const byRef = new Map<string, RecordedTopUp>();
  for (const topup of topups) {
    if (topup.gatewayRef) {
      byRef.set(topup.gatewayRef, topup);
    }
  }
  const seen = new Set<string>();
  const hits: SettlementHit[] = [];
  for (const line of lines) {
    seen.add(line.ref);
    const topup = byRef.get(line.ref);
    if (!topup) {
      hits.push({ ref: line.ref, flag: 'missing', topUpId: null, fileAmount: line.amount, recordedAmount: null });
      continue;
    }
    hits.push({
      ref: line.ref,
      flag: topup.amount === line.amount ? 'matched' : 'amount',
      topUpId: topup.id,
      fileAmount: line.amount,
      recordedAmount: topup.amount,
    });
  }
  for (const topup of topups) {
    if (topup.status !== 'CONFIRMED' || !topup.gatewayRef || seen.has(topup.gatewayRef)) {
      continue;
    }
    hits.push({ ref: topup.gatewayRef, flag: 'extra', topUpId: topup.id, fileAmount: null, recordedAmount: topup.amount });
  }
  return hits;
}

const KARACHI_MS = 5 * 60 * 60 * 1000;

/** Minutes past the end of the slot for the earliest slot with stops left. Null while there is still time. */
export function lateMinutes(openSlots: readonly string[], now: Date, hours: SlotHours = DEFAULT_SLOTS): number | null {
  if (openSlots.length === 0) {
    return null;
  }
  const clock = new Date(now.getTime() + KARACHI_MS);
  const minutes = clock.getUTCHours() * 60 + clock.getUTCMinutes();
  const late = minutes - minutesOf((openSlots.includes('MORNING') ? hours.morning : hours.evening).to);
  return late > 0 ? late : null;
}
