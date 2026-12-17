import type { StopDetail } from './client';

const NEAR_SECONDS = 5 * 60;

/** Which of the four steps (loaded, on the way, near you, delivered) is current. -1 when none has started. */
export function stepOf(stop: Pick<StopDetail, 'status' | 'stopsAway' | 'loadedAt'> & { rider: { etaSeconds: number | null } | null }): number {
  if (stop.status === 'DELIVERED') {
    return 3;
  }
  if (stop.status === 'OUT') {
    const eta = stop.rider?.etaSeconds ?? null;
    // A short drive can still have several doors before this one, so the stop count wins when it is known.
    const near = stop.stopsAway === null ? eta !== null && eta <= NEAR_SECONDS : stop.stopsAway <= 1;
    return near ? 2 : 1;
  }
  return stop.loadedAt ? 0 : -1;
}
