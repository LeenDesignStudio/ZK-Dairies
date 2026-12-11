/** Paisa owed for delivered stops at the rider's per-delivery rate. */
export function payoutAmount(deliveries: number, ratePaisa: number): number | null {
  if (!Number.isInteger(deliveries) || deliveries < 0 || !Number.isInteger(ratePaisa) || ratePaisa <= 0) {
    return null;
  }
  return deliveries * ratePaisa;
}

export function canMarkPaid(status: string): boolean {
  return status === 'OPEN';
}
