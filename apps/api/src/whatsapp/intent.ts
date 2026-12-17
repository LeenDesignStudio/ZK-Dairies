import { plainText, readDates } from './dates.js';
import { say, type ChatKey, type Voice } from './voice.js';

/**
 * What the customer wants, as a name and plain arguments. The same text goes into button ids, so a
 * tapped button carries everything needed to finish the change.
 */
export const ACTIONS = [
  'menu', 'yes', 'no', 'date',
  'pause', 'pause-pick', 'pause-ask', 'pause-set',
  'resume', 'resume-pick', 'resume-ask', 'resume-set',
  'qty', 'qty-ask', 'qty-day', 'qty-every', 'qty-limit',
  'slot', 'slot-ask', 'slot-set',
  'skip', 'skip-ask', 'skip-set',
  'missed', 'missed-ask', 'missed-pick', 'missed-set',
  'invoice', 'invoice-send', 'statement', 'pay', 'proof', 'proof-no',
  'stop', 'cancel', 'cancel-set',
  'support', 'quality', 'register', 'prices', 'areas',
] as const;

export type ActionName = (typeof ACTIONS)[number];
export type Action = { name: ActionName; args: string[] };
export type Tapped = { action: Action; planId: string | null; roman: boolean };

export const MAX_QTY = 10;

export function act(name: ActionName, ...args: (string | number)[]): Action {
  return { name, args: args.map(String) };
}

export function encode(action: Action, planId: string | null, voice: Voice): string {
  return [action.name, ...action.args].join(':') + (planId ? `@${planId}` : '') + (voice === 'roman' ? '~r' : '');
}

export function decode(replyId: string): Tapped | null {
  const roman = replyId.endsWith('~r');
  const [command = '', planId] = (roman ? replyId.slice(0, -2) : replyId).split('@');
  const [name = '', ...args] = command.split(':');
  const known = ACTIONS.find((item) => item === name);
  if (!known || !validArgs(known, args)) {
    return null;
  }
  return { action: { name: known, args }, planId: planId ?? null, roman };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function validArgs(name: ActionName, args: readonly string[]): boolean {
  const date = (index: number) => ISO.test(args[index] ?? '');
  const qty = () => /^([1-9]|10)$/.test(args[0] ?? '');
  switch (name) {
    case 'qty-ask':
      return qty() && (args.length === 1 || date(1));
    case 'qty-day':
    case 'qty-every':
      return qty() && date(1);
    case 'slot-ask':
    case 'slot-set':
      return args[0] === 'MORNING' || args[0] === 'EVENING';
    case 'pause-ask':
    case 'pause-set':
      return date(0) && (args.length === 1 || date(1));
    case 'date':
    case 'resume-ask':
    case 'resume-set':
    case 'skip-ask':
    case 'skip-set':
    case 'missed-ask':
    case 'missed-set':
      return date(0);
    case 'proof':
    case 'invoice-send':
    case 'cancel-set':
      return (args[0] ?? '').length > 0;
    default:
      return true;
  }
}

function words(list: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, 'u');
}

const NEGATIVE = words("nahi|nahin|nai|nhi|mat|no|not|don't|dont|didn't|didnt|never|without|نہیں|مت");
const ARRIVED = words('aya|aaya|ayi|aayi|mila|mili|pohncha|pohnchi|pahuncha|come|came|arrive|arrived|received|receive|got|get|delivered|آیا|آئی|ملا|ملی|پہنچا');
const MISSED = words('missed|miss|missing');
const QUALITY = words('sour|spoiled|spoilt|rotten|smell|smells|kharab|khatta|khatti|badbu|expired|leak|leaking|leaked|خراب|کھٹا|بدبو');
const SUPPORT = words('support|agent|complaint|complain|shikayat|help|madad|human|person|talk to us|talk to someone|baat karni|baat karo|سپورٹ|شکایت|مدد');
const PACKETS = 'packets?|packs?|pkts?|pouch(?:es)?|thaili|thailiyan|bottles?|پیکٹ|پاؤچ';
const LITRES = 'litres?|liters?|ltrs?|ltr|kilo|kg|l|لیٹر|کلو';
const COUNT = new RegExp(`(?<![\\p{L}\\p{N}.])(\\d+(?:\\.\\d+)?|ek|do|teen|char|chaar|panch|paanch|ایک|دو|تین|چار|پانچ)\\s*(?:x\\s*)?(?:(${PACKETS})|(${LITRES}))(?![\\p{L}\\p{N}])`, 'u');
const RELATIVE = words('extra|zyada|ziyada|mazeed|more|additional|kam|less|fewer|زیادہ|مزید|کم');
const EVERY_DAY = words('daily|every day|everyday|roz|rozana|har roz|روزانہ|ہر روز');
const SKIP = words('skip|chhor|chor|chutti|چھٹی|ناغہ|nagha|naga');
const STOP = words('stop|cancel|khatam|unsubscribe|band kar|band karo|band kardo|band kar dein|band krdo|بند کر|بند کریں|ختم|منسوخ');
const PAUSE = words('pause|hold|band|ruk|rok|roko|vacation|away|travel|travelling|روک|روکیں|بند');
const RESUME = words('resume|restart|start again|chalu|shuru|dobara|دوبارہ|شروع|چالو');
const MORNING = words('morning|subah|subha|صبح');
const EVENING = words('evening|sham|shaam|شام');
const GREETING = words('good morning|good evening|subah bakhair|subha bakhair|صبح بخیر|شب بخیر');
const PAY = words('pay now|pay|paid|payment|transfer|bank details|account number|ادائیگی');
const INVOICE = words('invoice|bill|balance|hisab|hisaab|baqaya|baqi|kitna|kitne|due|بل|بیلنس|حساب|بقایا');
const AMOUNT = words('quantity|qty|miqdar|miqdaar|مقدار');
const SLOT = words('slot|timing|timings|waqt|وقت');
const PRICES = words('price|prices|pricing|rate|rates|cost|qeemat|qimat|قیمت|ریٹ');
const AREAS = words('areas?|ilaqa|ilaqay|where do you deliver|علاقہ|علاقے');
const REGISTER = words('register|registration|sign up|signup|subscribe|join|رجسٹر');
const STATEMENT = words('statement|اسٹیٹمنٹ');
const YES = /^(?:yes|yeah|yep|y|ok|okay|sure|haan|han|haa|ji|jee|ji haan|theek|theek hai|جی|ہاں|جی ہاں|ٹھیک ہے)[.!]?$/u;
const NO = /^(?:no|nope|n|no thanks|nahi|nahin|nai|ji nahi|rehne dein|rehne do|نہیں|رہنے دیں)[.!]?$/u;

const NUMBER_WORDS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, ایک: 1, دو: 2, تین: 3, چار: 4, پانچ: 5,
};

/** Titles a customer may type back instead of tapping. */
const TITLES: readonly (readonly [ChatKey, Action])[] = [
  ['menu.pause', act('pause')],
  ['menu.resume', act('resume')],
  ['menu.qty', act('qty')],
  ['menu.slot', act('slot')],
  ['menu.skip', act('skip')],
  ['menu.missed', act('missed')],
  ['menu.invoice', act('invoice')],
  ['menu.support', act('support')],
  ['stop.pause', act('pause')],
  ['stop.cancel', act('cancel')],
  ['button.payNow', act('pay')],
  ['button.myInvoice', act('invoice')],
  ['button.talk', act('support')],
  ['button.statement', act('statement')],
  ['register.cta', act('register')],
  ['register.prices', act('prices')],
  ['register.areas', act('areas')],
];

const VOICES: readonly Voice[] = ['en', 'ur', 'roman'];

function titleAction(text: string): Action | null {
  for (const [key, action] of TITLES) {
    if (VOICES.some((voice) => say(voice, key).toLowerCase() === text)) {
      return action;
    }
  }
  return null;
}

export type Prompt = 'pause-pick' | 'resume-pick' | 'missed-pick' | null;

/** Which open question the last message asked, if it asked for typed text. */
export function promptOf(lastOutbound: string | null): Prompt {
  if (lastOutbound === null) {
    return null;
  }
  const asked = (key: ChatKey) => VOICES.some((voice) => say(voice, key) === lastOutbound);
  // These carry a time or a date, so the words before it are compared.
  const opened = (key: ChatKey) => VOICES.some((voice) => lastOutbound.startsWith(say(voice, key, { time: '{', date: '{', from: '{' }).split('{')[0] ?? ''));
  if (asked('pause.pick') || opened('pause.ask') || opened('pause.askLate')) {
    return 'pause-pick';
  }
  if (asked('resume.pick') || asked('resume.askPlain') || opened('resume.ask') || opened('resume.askFrom') || opened('resume.askRange')) {
    return 'resume-pick';
  }
  return asked('missed.pick') ? 'missed-pick' : null;
}

export type Reading = { today: string; prompt: Prompt; unitMl: number | null };

function answerTo(prompt: Prompt, body: string, today: string): Action | null {
  const { dates } = readDates(body, today, prompt === 'missed-pick');
  const [first, second] = dates;
  if (!first) {
    return null;
  }
  if (prompt === 'pause-pick') {
    return second && second >= first ? act('pause-set', first, second) : act('pause-ask', first);
  }
  return act(prompt === 'resume-pick' ? 'resume-set' : 'missed-set', first);
}

function quantityIn(rest: string, unitMl: number | null): number | 'unclear' | null {
  const match = COUNT.exec(rest);
  const raw = match?.[1];
  if (!match || !raw) {
    return null;
  }
  const count = NUMBER_WORDS[raw] ?? Number(raw);
  const packs = match[3] ? (unitMl ? (count * 1000) / unitMl : Number.NaN) : count;
  return Number.isInteger(packs) && packs >= 1 ? packs : 'unclear';
}

/** Read typed text. Anything that would change a delivery comes back as a question, never as the change. */
export function readText(body: string, reading: Reading): Action {
  const text = plainText(body);
  if (YES.test(text)) {
    return act('yes');
  }
  if (NO.test(text)) {
    return act('no');
  }
  const title = titleAction(text);
  if (title) {
    return title;
  }
  const missed = MISSED.test(text) || (NEGATIVE.test(text) && ARRIVED.test(text));
  if (reading.prompt && !missed) {
    const answer = answerTo(reading.prompt, body, reading.today);
    if (answer) {
      return answer;
    }
  }
  const { dates, rest } = readDates(body, reading.today, missed);
  const [first, second] = dates;
  if (missed) {
    return first ? act('missed-ask', first) : act('missed');
  }
  if (QUALITY.test(rest)) {
    return act('quality');
  }
  if (SUPPORT.test(rest)) {
    return act('support');
  }
  const negative = NEGATIVE.test(rest);
  const quantity = quantityIn(rest, reading.unitMl);
  if (quantity !== null && !negative) {
    if (quantity === 'unclear' || RELATIVE.test(rest)) {
      return act('qty');
    }
    if (quantity > MAX_QTY) {
      return act('qty-limit');
    }
    return first && !EVERY_DAY.test(rest) ? act('qty-ask', quantity, first) : act('qty-ask', quantity);
  }
  if (AMOUNT.test(rest) && !negative) {
    return act('qty');
  }
  const stopping = negative || STOP.test(rest) || SKIP.test(rest);
  if (stopping || PAUSE.test(rest)) {
    if (first && second && second > first) {
      return act('pause-ask', first, second);
    }
    if (first) {
      return stopping ? act('skip-ask', first) : act('pause-ask', first);
    }
    if (SKIP.test(rest)) {
      return act('skip');
    }
    if (!stopping) {
      return act('pause');
    }
    return STOP.test(rest) || words('doodh|dudh|milk|deliver|delivery|دودھ').test(rest) ? act('stop') : act('menu');
  }
  if (RESUME.test(rest)) {
    return first ? act('resume-ask', first) : act('resume');
  }
  const morning = MORNING.test(rest);
  const evening = EVENING.test(rest);
  if ((morning || evening) && !GREETING.test(rest)) {
    return morning && evening ? act('slot') : act('slot-ask', morning ? 'MORNING' : 'EVENING');
  }
  if (SLOT.test(rest)) {
    return act('slot');
  }
  if (PRICES.test(rest)) {
    return act('prices');
  }
  if (STATEMENT.test(rest)) {
    return act('statement');
  }
  if (PAY.test(rest)) {
    return act('pay');
  }
  if (INVOICE.test(rest)) {
    return act('invoice');
  }
  if (/^\d{1,3}$/.test(rest)) {
    const value = Number(rest);
    return value >= 1 && value <= MAX_QTY ? act('qty-ask', value, ...(first ? [first] : [])) : act('qty-limit');
  }
  if (AREAS.test(rest)) {
    return act('areas');
  }
  if (REGISTER.test(rest)) {
    return act('register');
  }
  return first && rest.length === 0 ? act('date', first) : act('menu');
}

/** Money or billing words in a photo caption. */
export function looksLikePayment(caption: string): boolean {
  const text = plainText(caption);
  return PAY.test(text) || INVOICE.test(text) || words('receipt|slip|raseed|rasid|رسید').test(text);
}

export function looksLikeProblem(caption: string): boolean {
  return QUALITY.test(plainText(caption));
}
