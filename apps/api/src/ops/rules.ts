export type SettlementLine = { ref: string; amount: number };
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
export function polygonFromPoints(points: readonly { lat: number; lng: number }[]): { type: 'Polygon'; coordinates: number[][][] } | null {
  if (points.length < 3 || points.length > 40) {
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
    if (ref.length === 0 || !Number.isSafeInteger(amount) || amount <= 0) {
      errors.push(`Row ${index + 2} is not a reference and a whole paisa amount`);
      continue;
    }
    lines.push({ ref, amount });
  }
  if (rows.length > 2001) {
    errors.push('Only the first 2000 rows were read');
  }
  return { lines, errors };
}

/** Compare a settlement file with recorded top-ups. The file does not mark a top-up paid. */
export function matchSettlement(lines: readonly SettlementLine[], topups: readonly RecordedTopUp[]): SettlementHit[] {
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
