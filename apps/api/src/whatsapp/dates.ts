import type { Voice } from './voice.js';
import { addIsoDays } from './cutoff.js';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const MONTHS: readonly (readonly string[])[] = [
  ['january', 'jan', 'janwari', 'جنوری'],
  ['february', 'feb', 'farwari', 'فروری'],
  ['march', 'mar', 'مارچ'],
  ['april', 'apr', 'اپریل'],
  ['may', 'mai', 'مئی'],
  ['june', 'jun', 'جون'],
  ['july', 'jul', 'julai', 'جولائی'],
  ['august', 'aug', 'agast', 'اگست'],
  ['september', 'sept', 'sep', 'sitambar', 'ستمبر'],
  ['october', 'oct', 'aktoobar', 'اکتوبر'],
  ['november', 'nov', 'نومبر'],
  ['december', 'dec', 'disambar', 'دسمبر'],
];

/** Sunday first. "Hafta" is left out because it also means a week. */
const DAYS: readonly (readonly string[])[] = [
  ['sunday', 'sun', 'itwar', 'اتوار'],
  ['monday', 'mon', 'peer', 'پیر'],
  ['tuesday', 'tues', 'tue', 'mangal', 'منگل'],
  ['wednesday', 'wed', 'budh', 'بدھ'],
  ['thursday', 'thurs', 'thu', 'jumerat', 'جمعرات'],
  ['friday', 'fri', 'jumma', 'juma', 'جمعہ'],
  ['saturday', 'sat'],
];

const EDGE_BEFORE = '(?<![\\p{L}\\p{N}])';
const EDGE_AFTER = '(?![\\p{L}\\p{N}])';

const monthWords = MONTHS.flat().sort((a, b) => b.length - a.length).join('|');
const dayWords = DAYS.flat().sort((a, b) => b.length - a.length).join('|');
const JOIN = '(?:to|se|till|until|tak|سے|-|–)';
const DATE_WORD = '(?:tareekh|tarikh|tareeq|date|تاریخ)';

const SHARED_MONTH = new RegExp(`${EDGE_BEFORE}(\\d{1,2})\\s*${JOIN}\\s*(\\d{1,2})\\s*(${monthWords}|${DATE_WORD})${EDGE_AFTER}`, 'gu');

const DATE = new RegExp(
  `${EDGE_BEFORE}(?:` +
    [
      '(?<iso>\\d{4}-\\d{2}-\\d{2})',
      `(?:(?:${dayWords}),?\\s+)?(?<day>\\d{1,2})(?:st|nd|rd|th)?\\s*(?:(?<month>${monthWords})|(?<plain>${DATE_WORD}))(?:\\s+(?<year>\\d{4}))?`,
      `(?<month2>${monthWords})\\s+(?<day2>\\d{1,2})(?:st|nd|rd|th)?`,
      '(?<day3>\\d{1,2})/(?<month3>\\d{1,2})(?:/(?<year3>\\d{4}))?',
      '(?<after>day after tomorrow|parson|parso|پرسوں)',
      '(?<today>today|tonight|aaj|aj|آج)',
      '(?<yesterday>yesterday)',
      '(?<tomorrow>tomorrow|tmrw)',
      '(?<kal>kal|کل)',
      `(?<weekday>${dayWords})`,
    ].join('|') +
    `)${EDGE_AFTER}`,
  'gu',
);

/** Lower case, Latin digits, single spaces. */
export function plainText(body: string): string {
  return body
    .trim()
    .toLowerCase()
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ');
}

function isoOf(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

function indexOfWord(table: readonly (readonly string[])[], word: string): number {
  return table.findIndex((names) => names.includes(word));
}

/** The nearest date with this day and month: on or after today, or on or before it for something that already happened. */
function nearest(today: string, day: number, month: number | null, past: boolean): string | null {
  const [year = 0, thisMonth = 1] = today.split('-').map(Number);
  for (let step = 0; step < 24; step += 1) {
    const at = new Date(Date.UTC(year, thisMonth - 1 + (past ? -step : step), 1));
    if (month !== null && at.getUTCMonth() + 1 !== month) {
      continue;
    }
    const iso = isoOf(at.getUTCFullYear(), at.getUTCMonth() + 1, day);
    if (iso && (past ? iso <= today : iso >= today)) {
      return iso;
    }
  }
  return null;
}

function resolve(groups: Record<string, string | undefined>, today: string, past: boolean): string | null {
  const sign = past ? -1 : 1;
  if (groups.iso) {
    const [year = 0, month = 0, day = 0] = groups.iso.split('-').map(Number);
    return isoOf(year, month, day);
  }
  const day = groups.day ?? groups.day2 ?? groups.day3;
  if (day) {
    const word = groups.month ?? groups.month2;
    const month = word ? indexOfWord(MONTHS, word) + 1 : groups.month3 ? Number(groups.month3) : null;
    const year = groups.year ?? groups.year3;
    return year && month ? isoOf(Number(year), month, Number(day)) : nearest(today, Number(day), month, past);
  }
  if (groups.today) {
    return today;
  }
  if (groups.yesterday) {
    return addIsoDays(today, -1);
  }
  if (groups.tomorrow) {
    return addIsoDays(today, 1);
  }
  // "Kal" and "parson" point either way in Urdu; the rest of the sentence decides.
  if (groups.kal) {
    return addIsoDays(today, sign);
  }
  if (groups.after) {
    return addIsoDays(today, 2 * sign);
  }
  if (groups.weekday) {
    const wanted = indexOfWord(DAYS, groups.weekday);
    for (let step = past ? 0 : 1; step <= 7; step += 1) {
      const iso = addIsoDays(today, step * sign);
      if (new Date(`${iso}T00:00:00.000Z`).getUTCDay() === wanted) {
        return iso;
      }
    }
  }
  return null;
}

/** Every date named in the text, in order, and the text without them. */
export function readDates(body: string, today: string, past = false): { dates: string[]; rest: string } {
  const dates: string[] = [];
  const spread = plainText(body).replace(SHARED_MONTH, (_, from: string, to: string, month: string) => `${from} ${month} - ${to} ${month}`);
  const rest = spread.replace(DATE, (...match) => {
    const groups = match[match.length - 1] as Record<string, string | undefined>;
    const iso = resolve(groups, today, past);
    if (iso) {
      dates.push(iso);
    }
    return ' ';
  });
  return { dates, rest: rest.replace(/\s+/g, ' ').trim() };
}

function parts(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** "Sun 6 Dec", or the same in Urdu. */
export function dayLabel(iso: string, voice: Voice): string {
  const date = parts(iso);
  if (voice === 'ur') {
    return new Intl.DateTimeFormat('ur-PK-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
  }
  return `${SHORT_DAYS[date.getUTCDay()]} ${dateLabel(iso, voice)}`;
}

/** "6 Dec", or the same in Urdu. */
export function dateLabel(iso: string, voice: Voice): string {
  const date = parts(iso);
  if (voice === 'ur') {
    return new Intl.DateTimeFormat('ur-PK-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
  }
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
}

/** "22–28 Nov" in one month, "29 Nov–5 Dec" across two. */
export function periodLabel(from: string, to: string, voice: Voice): string {
  const left = from.slice(0, 7) === to.slice(0, 7) ? String(parts(from).getUTCDate()) : dateLabel(from, voice);
  return `${left}–${dateLabel(to, voice)}`;
}

/** "8:14 pm" on the Karachi clock. */
export function clockLabel(at: Date): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' })
    .format(at)
    .replace(/\s/g, ' ')
    .toLowerCase();
}

export function spanOf(from: string, to: string): number {
  return Math.round((parts(to).getTime() - parts(from).getTime()) / 86_400_000) + 1;
}
