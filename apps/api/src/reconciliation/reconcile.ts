/** Handed cash minus the cash the rider was expected to collect. */
export function cashVariance(expected: number, handed: number): number {
  return handed - expected;
}

/** True when the three cash figures are not the same number. */
export function needsExplanation(expected: number, collected: number, handed: number): boolean {
  return handed !== expected || collected !== expected;
}

/** A variance can be closed only with both a reason and a note. */
export function closeAllowed(input: {
  expected: number;
  collected: number;
  handed: number;
  reason: string;
  note: string;
}): boolean {
  if (!needsExplanation(input.expected, input.collected, input.handed)) {
    return true;
  }
  return input.reason.trim().length > 0 && input.note.trim().length > 0;
}

/** A closed day can be changed only by an operations manager. */
export function closedDayEditable(roles: readonly string[]): boolean {
  return roles.includes('OPS_MANAGER');
}

/** Pouches loaded out that were neither delivered nor returned. */
export function stockGap(loaded: number, delivered: number, returned: number): number {
  return loaded - delivered - returned;
}

/** Customers with a confirmed bank or other payment are not collected in cash. */
export function paysCash(methods: readonly string[]): boolean {
  return !methods.some((method) => method === 'BANK_TRANSFER' || method === 'OTHER');
}
