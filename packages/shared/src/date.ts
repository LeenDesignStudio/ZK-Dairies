export const BUSINESS_TIME_ZONE = 'Asia/Karachi';

/** Calendar date in Asia/Karachi for a UTC instant, as YYYY-MM-DD. */
export function businessDateIso(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error('Could not format business date');
  }
  return `${year}-${month}-${day}`;
}
