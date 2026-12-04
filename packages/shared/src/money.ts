/** Integer paisa. 100 paisa = 1 PKR. Never store or pass a float. */
export function assertPaisa(amount: number): number {
  if (!Number.isSafeInteger(amount)) {
    throw new Error('Money must be an integer number of paisa');
  }
  return amount;
}

/**
 * Format integer paisa as PKR. Splits the integer so the fraction is exact.
 * The formatted string is for display only.
 */
export function formatPaisa(amount: number, locale: 'en' | 'ur' = 'en'): string {
  const paisa = assertPaisa(amount);
  const negative = paisa < 0;
  const absolute = Math.abs(paisa);
  const whole = Math.trunc(absolute / 100);
  const fraction = absolute % 100;
  const grouped = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-PK').format(whole);
  const fractionText = String(fraction).padStart(2, '0');
  return `${negative ? '-' : ''}PKR\u00a0${grouped}.${fractionText}`;
}
