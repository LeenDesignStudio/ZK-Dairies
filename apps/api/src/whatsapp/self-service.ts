import { businessDateIso } from '@zk/shared';
import type { WhatsAppOutbound } from '../providers/types.js';
import { DEFAULT_SLOTS, hoursText, type SlotHours } from '../schedule/slots.js';
import { addIsoDays, earliestChangeDate } from './cutoff.js';
import { clockLabel, dateLabel, dayLabel, periodLabel, spanOf } from './dates.js';
import { act, decode, looksLikePayment, looksLikeProblem, promptOf, readText, type Action, type ActionName } from './intent.js';
import type { InboundMessage } from './parse-webhook.js';
import {
  CHANGE_DAYS,
  MAX_PAUSE_DAYS,
  OPEN_PAUSE,
  addPause,
  currentPause,
  deliveryDay,
  isOpen,
  nextDelivery,
  pausedOn,
  qtyFrom,
  reschedule,
  resumeOn,
  unitLabel,
  unitMl,
  type Plan,
} from './plan-change.js';
import type { SlotName } from './register.js';
import { Talk, type Choice } from './talk.js';
import { invoiceRef, receiptRef, rupees, ticketRef, voiceOf, type ChatKey, type Voice } from './voice.js';

export type { Plan } from './plan-change.js';

/** Days a customer has to pay after an invoice period ends. */
export const DUE_DAYS = 7;

export type InvoiceSnap = {
  id: string;
  number: number;
  periodStart: string;
  periodEnd: string;
  total: number;
  /** Still to pay. Zero once it is settled or carried into a later invoice. */
  remaining: number;
  delivered: number;
  missed: number;
};

export type Account = {
  customerId: string;
  name: string;
  language: 'EN' | 'UR';
  /** The delivery hours set in the dashboard. */
  hours?: SlotHours;
  plans: Plan[];
  /** Newest first. */
  invoices: InvoiceSnap[];
  payments: { number: number; amount: number; date: string }[];
  balance: number;
  /** Null for a customer who pays by invoice. */
  wallet: number | null;
  bankDetails: string | null;
};

export type TicketInput = {
  customerId: string;
  subject: string;
  body: string;
  category: 'MISSED_DELIVERY' | 'QUALITY' | 'BILLING' | 'OTHER';
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  deliveryId?: string;
};

export type Arrival = { stopsBefore: number; at: Date | null };

export interface SelfStore {
  changeCutoff(): Promise<string>;
  account(phone: string): Promise<Account | null>;
  savePlan(before: Plan, after: Plan): Promise<void>;
  /** One open ticket for each missed delivery. Asking again returns the same number. */
  openTicket(input: TicketInput): Promise<{ number: number; created: boolean }>;
  saveCancelReason(planId: string, reason: string): Promise<void>;
  setHandoff(customerId: string): Promise<void>;
  handoff(phone: string): Promise<'BOT' | 'HUMAN'>;
  /** What was said just before this message. */
  recent(phone: string, messageId: string): Promise<{ lastOutbound: string | null; previousInbound: string | null }>;
  arrival(deliveryId: string, now: Date): Promise<Arrival | null>;
  invoiceLink(invoiceId: string): Promise<string | null>;
  /** Attach a stored payment picture to an invoice as a payment waiting for billing. */
  attachProof(input: { customerId: string; invoiceId: string; amount: number; proofKey: string }): Promise<void>;
}

type Deps = { store: SelfStore; send: (input: WhatsAppOutbound) => Promise<unknown>; now: Date };

type Scene = {
  account: Account;
  store: SelfStore;
  talk: Talk;
  now: Date;
  today: string;
  effective: string;
  cutoff: string;
  words: string;
};

type PlanScene = Scene & { plan: Plan };

const PLAN_ACTIONS: ReadonlySet<ActionName> = new Set<ActionName>([
  'pause', 'pause-ask', 'pause-set', 'resume', 'resume-ask', 'resume-set', 'qty-ask', 'qty-day', 'qty-every',
  'slot', 'slot-ask', 'slot-set', 'skip', 'skip-ask', 'skip-set', 'missed', 'missed-ask', 'missed-set', 'cancel-set', 'date',
]);

/** What "yes" means after each question. Questions left out have no single yes. */
const AFFIRM: Partial<Record<ActionName, ActionName>> = {
  'pause-ask': 'pause-set',
  'resume-ask': 'resume-set',
  'slot-ask': 'slot-set',
  'skip-ask': 'skip-set',
  'missed-ask': 'missed-set',
  'qty-ask': 'qty-day',
};

function quantity(qty: number, plan: Plan): string {
  return `${qty} × ${unitLabel(plan.unit)}`;
}

function slotKey(slot: SlotName): 'slot.morning' | 'slot.evening' {
  return slot === 'EVENING' ? 'slot.evening' : 'slot.morning';
}

/** "morning, 6–9 am", with the hours set in the dashboard. */
function slotHours(scene: PlanScene, slot: SlotName): string {
  return scene.talk.say(slot === 'EVENING' ? 'slot.eveningHours' : 'slot.morningHours', { hours: hoursText(scene.account.hours ?? DEFAULT_SLOTS, slot, scene.talk.voice) });
}

function slotEnd(date: string, slot: SlotName): Date {
  return new Date(`${date}T${slot === 'EVENING' ? '20' : '09'}:00:00+05:00`);
}

export function firstName(name: string): string {
  return /^\+?\d+$/.test(name) ? '' : (name.trim().split(/\s+/)[0] ?? '');
}

function cutoffLabel(cutoff: string): string {
  return clockLabel(new Date(`2026-01-01T${cutoff}:00+05:00`)).replace(':00', '');
}

function day(scene: Scene, iso: string): string {
  return dayLabel(iso, scene.talk.voice);
}

function tooLate(scene: Scene, date: string): WhatsAppOutbound[] {
  return [
    scene.talk.text('late', { date: day(scene, date), earliest: day(scene, scene.effective), cutoff: cutoffLabel(scene.cutoff) }),
    scene.talk.more(),
  ];
}

/** A date the customer may still change, or the reply that explains why not. */
function refuseDate(scene: Scene, date: string): WhatsAppOutbound[] | null {
  if (date < scene.effective) {
    return tooLate(scene, date);
  }
  if (date > addIsoDays(scene.today, CHANGE_DAYS)) {
    return [scene.talk.text('far', { days: String(CHANGE_DAYS) })];
  }
  return null;
}

async function save(scene: PlanScene, next: Plan): Promise<Plan> {
  const after = reschedule(next, scene.today, scene.effective);
  if (JSON.stringify(after) !== JSON.stringify(scene.plan)) {
    await scene.store.savePlan(scene.plan, after);
  }
  return after;
}

function menuMessage({ account, talk, effective }: Scene): WhatsAppOutbound {
  const plan = account.plans.length === 1 ? account.plans[0] : undefined;
  const name = firstName(account.name);
  const hello = name ? talk.say('menu.hello', { name }) : talk.say('menu.helloPlain');
  const pause = plan ? currentPause(plan, effective) : null;
  const paused = plan?.status === 'PAUSED' || (pause !== null && pause.fromDate <= effective && pause.fromDate !== pause.toDate);
  const about = plan
    ? ` ${talk.say(paused ? 'menu.planPaused' : 'menu.plan', { plan: quantity(plan.qtyPerDay, plan), slot: talk.say(slotKey(plan.slot)) })}`
    : '';
  const rows: readonly (readonly [ActionName, ChatKey])[] = [
    ['pause', 'menu.pause'],
    ['resume', 'menu.resume'],
    ['qty', 'menu.qty'],
    ['slot', 'menu.slot'],
    ['skip', 'menu.skip'],
    ['missed', 'menu.missed'],
    ['invoice', 'menu.invoice'],
    ['support', 'menu.support'],
  ];
  return new Talk(talk.to, talk.voice).list(`${hello}${about}`, 'button.menu', 'menu.section', rows.map(([action, key]) => ({ action: act(action), title: talk.say(key) })));
}

function askPause(scene: PlanScene): WhatsAppOutbound[] {
  const { plan, talk, effective } = scene;
  const running = plan.status === 'PAUSED' || plan.pauses.some((pause) => isOpen(pause));
  if (running) {
    const since = currentPause(plan, effective)?.fromDate;
    return [
      talk.ask(since ? talk.say('pause.already', { date: day(scene, since) }) : talk.say('pause.alreadyPlain'), [
        { action: act('resume'), key: 'button.resume' },
        { action: act('menu'), key: 'button.menu' },
      ]),
    ];
  }
  const tomorrow = addIsoDays(scene.today, 1);
  const first: Choice =
    effective === tomorrow
      ? { action: act('pause-set', effective), key: 'button.tomorrow' }
      : { action: act('pause-set', effective), key: 'button.date', values: { date: day(scene, effective) } };
  const body = talk.say(effective === tomorrow ? 'pause.ask' : 'pause.askLate', { time: clockLabel(scene.now), date: day(scene, effective) });
  return [talk.ask(body, [first, { action: act('pause-pick'), key: 'button.pickDates' }])];
}

function confirmPause(scene: PlanScene, from: string, to: string | undefined): WhatsAppOutbound[] {
  const { talk } = scene;
  const start = from < scene.effective && (to === undefined || to >= scene.effective) ? scene.effective : from;
  const refusal = refuseDate(scene, start);
  if (refusal) {
    return refusal;
  }
  const late = start === from ? '' : `${talk.say('earliest', { date: day(scene, scene.effective) })} `;
  if (to !== undefined) {
    return [
      talk.ask(`${late}${talk.say('pause.confirmRange', { from: day(scene, start), to: day(scene, to) })}`, [
        { action: act('pause-set', start, to), key: 'button.yesPause' },
        { action: act('no'), key: 'button.no' },
      ]),
    ];
  }
  return [
    talk.ask(`${late}${talk.say('pause.confirmFrom', { date: day(scene, start) })}`, [
      { action: act('pause-set', start), key: 'button.yesPause' },
      { action: act('skip-set', start), key: 'button.onlyThatDay' },
      { action: act('no'), key: 'button.no' },
    ]),
  ];
}

async function pauseFrom(scene: PlanScene, from: string, to: string | undefined): Promise<WhatsAppOutbound[]> {
  const { plan, talk } = scene;
  if (from < scene.effective) {
    return to !== undefined && to >= scene.effective ? confirmPause(scene, from, to) : tooLate(scene, from);
  }
  const refusal = refuseDate(scene, from);
  if (refusal) {
    return refusal;
  }
  if (to !== undefined && (to < from || spanOf(from, to) > MAX_PAUSE_DAYS)) {
    return [talk.text('pause.long', { days: String(MAX_PAUSE_DAYS) })];
  }
  // The plan stays active and the pause row holds it, so days already closed for changes still come.
  const next = addPause(plan, from, to ?? OPEN_PAUSE);
  const saved = await save(scene, next);
  const back = to === undefined ? null : nextDelivery(saved, addIsoDays(to, 1));
  const body = to === undefined
    ? talk.say('pause.open', { date: day(scene, from) })
    : talk.say(back ? 'pause.done' : 'pause.doneOnly', { from: day(scene, from), to: day(scene, to), back: back ? day(scene, back) : '', slot: talk.say(slotKey(plan.slot)) });
  return [{ kind: 'text', to: talk.to, body }, talk.more()];
}

function askResume(scene: PlanScene): WhatsAppOutbound[] {
  const { plan, talk, effective } = scene;
  if (plan.heldByWallet) {
    return [talk.text('resume.wallet'), talk.more()];
  }
  const pause = currentPause(plan, effective);
  if (!pause && plan.status === 'ACTIVE') {
    const next = nextDelivery(plan, effective);
    return [next ? talk.text('resume.notPaused', { date: day(scene, next) }) : talk.text('resume.notPausedPlain'), talk.more()];
  }
  const body = !pause
    ? talk.say('resume.askPlain')
    : pause.fromDate > scene.today || !isOpen(pause)
      ? isOpen(pause)
        ? talk.say('resume.askFrom', { date: day(scene, pause.fromDate) })
        : talk.say('resume.askRange', { from: day(scene, pause.fromDate), to: day(scene, pause.toDate) })
      : talk.say('resume.ask', { date: dateLabel(pause.fromDate, talk.voice) });
  const tomorrow = effective === addIsoDays(scene.today, 1);
  return [
    talk.ask(body, [
      tomorrow
        ? { action: act('resume-set', effective), key: 'button.tomorrow' }
        : { action: act('resume-set', effective), key: 'button.date', values: { date: day(scene, effective) } },
      { action: act('resume-pick'), key: 'button.pickDate' },
    ]),
  ];
}

async function resumeFrom(scene: PlanScene, date: string): Promise<WhatsAppOutbound[]> {
  const { plan, talk } = scene;
  if (plan.heldByWallet || (plan.status === 'ACTIVE' && !currentPause(plan, scene.effective))) {
    return askResume(scene);
  }
  const refusal = refuseDate(scene, date);
  if (refusal) {
    return refusal;
  }
  const saved = await save(scene, resumeOn(plan, date, scene.effective, scene.today));
  const next = nextDelivery(saved, date) ?? date;
  return [
    talk.text('resume.done', { plan: quantity(saved.qtyPerDay, saved), product: saved.product, slot: talk.say(slotKey(saved.slot)), date: day(scene, next) }),
    talk.more(),
  ];
}

function askQuantity(scene: PlanScene, qty: number, asked: string | undefined): WhatsAppOutbound[] {
  const { plan, talk } = scene;
  const date = asked ?? scene.effective;
  const refusal = refuseDate(scene, date);
  if (refusal) {
    return refusal;
  }
  if (!asked && qty === plan.qtyPerDay) {
    return [talk.text('qty.same', { qty: quantity(qty, plan) }), talk.more()];
  }
  const values = { date: day(scene, date), qty: quantity(qty, plan), usual: String(plan.qtyPerDay) };
  return [
    talk.ask(talk.say(asked ? 'qty.askDay' : 'qty.ask', values), [
      { action: act('qty-day', qty, date), key: 'button.onlyThatDay' },
      { action: act('qty-every', qty, date), key: 'button.everyDayFrom', values: { date: dateLabel(date, talk.voice) } },
      { action: act('no'), key: 'button.no' },
    ]),
  ];
}

async function setQuantity(scene: PlanScene, qty: number, date: string, every: boolean): Promise<WhatsAppOutbound[]> {
  const { plan, talk } = scene;
  const refusal = refuseDate(scene, date);
  if (refusal) {
    return refusal;
  }
  if (every) {
    await save(scene, qtyFrom(plan, qty, date, scene.today));
    return [talk.text('qty.doneEvery', { date: day(scene, date), qty: quantity(qty, plan) }), talk.more()];
  }
  if (!deliveryDay(plan, date) || pausedOn(plan, date)) {
    return [talk.text('noDelivery', { date: day(scene, date) }), talk.more()];
  }
  const saved = await save(scene, { ...structuredClone(plan), dayQty: { ...plan.dayQty, [date]: qty } });
  const back = nextDelivery(saved, addIsoDays(date, 1)) ?? addIsoDays(date, 1);
  return [
    talk.text('qty.doneDay', { date: day(scene, date), qty: quantity(qty, plan), back: day(scene, back), usual: quantity(saved.dayQty[back] ?? plan.qtyPerDay, plan) }),
    talk.more(),
  ];
}

function askSlot(scene: PlanScene): WhatsAppOutbound[] {
  const hours = scene.account.hours ?? DEFAULT_SLOTS;
  return [
    scene.talk.ask(scene.talk.say('slot.ask', { slot: slotHours(scene, scene.plan.slot) }), [
      { action: act('slot-ask', 'MORNING'), key: 'button.morning', values: { hours: hoursText(hours, 'MORNING', scene.talk.voice) } },
      { action: act('slot-ask', 'EVENING'), key: 'button.evening', values: { hours: hoursText(hours, 'EVENING', scene.talk.voice) } },
    ]),
  ];
}

async function changeSlot(scene: PlanScene, slot: SlotName, confirmed: boolean): Promise<WhatsAppOutbound[]> {
  const { plan, talk } = scene;
  const values = { slot: slotHours(scene, slot), date: day(scene, scene.effective) };
  if (!plan.zoneSlots.includes(slot)) {
    return [talk.text('slot.unavailable', values), talk.more()];
  }
  if (plan.slot === slot) {
    return [talk.text('slot.same', values), talk.more()];
  }
  if (!confirmed) {
    return [
      talk.ask(talk.say('slot.confirm', values), [
        { action: act('slot-set', slot), key: 'button.yes' },
        { action: act('no'), key: 'button.no' },
      ]),
    ];
  }
  await save(scene, { ...structuredClone(plan), slot });
  return [talk.text('slot.done', values), talk.more()];
}

function askSkip(scene: PlanScene, wanted: string): WhatsAppOutbound[] {
  const { plan, talk } = scene;
  const late = wanted < scene.effective && wanted > scene.today;
  const date = late ? scene.effective : wanted;
  const refusal = refuseDate(scene, date);
  if (refusal) {
    return refusal;
  }
  if (!deliveryDay(plan, date) || pausedOn(plan, date)) {
    return [talk.text('noDelivery', { date: day(scene, date) }), talk.more()];
  }
  const next = nextDelivery(plan, addIsoDays(date, 1));
  const tomorrow = date === addIsoDays(scene.today, 1);
  const question = talk.say(tomorrow ? 'skip.askTomorrow' : 'skip.ask', { date: day(scene, date) });
  const before = late ? `${talk.say('skip.late', { date: day(scene, wanted), cutoff: cutoffLabel(scene.cutoff) })} ` : '';
  const after = next ? ` ${talk.say('skip.next', { date: day(scene, next) })}` : '';
  return [
    talk.ask(`${before}${question}${after}`, [
      { action: act('skip-set', date), key: 'button.yesSkip' },
      { action: act('no'), key: 'button.keep' },
    ]),
  ];
}

async function skipDay(scene: PlanScene, date: string): Promise<WhatsAppOutbound[]> {
  const { plan, talk } = scene;
  const refusal = refuseDate(scene, date);
  if (refusal) {
    return refusal;
  }
  if (!deliveryDay(plan, date)) {
    return [talk.text('noDelivery', { date: day(scene, date) }), talk.more()];
  }
  const saved = await save(scene, addPause(plan, date, date));
  const next = nextDelivery(saved, addIsoDays(date, 1));
  const done = talk.say(date === addIsoDays(scene.today, 1) ? 'skip.doneTomorrow' : 'skip.done', { date: day(scene, date) });
  return [{ kind: 'text', to: talk.to, body: next ? `${done} ${talk.say('skip.next', { date: day(scene, next) })}` : done }, talk.more()];
}

function pickMissed(scene: PlanScene): WhatsAppOutbound[] {
  const { plan, talk } = scene;
  const past = plan.deliveries
    .filter((row) => row.date <= scene.today && row.status !== 'SKIPPED')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);
  if (past.length === 0) {
    return [talk.text('missed.pick')];
  }
  return [
    talk.list(talk.say('missed.which'), 'button.pickDate', 'missed.section', past.map((row) => ({
      action: act('missed-set', row.date),
      title: day(scene, row.date),
      description: `${quantity(row.qty, plan)} · ${talk.say(slotKey(row.slot))}`,
    }))),
  ];
}

function askMissed(scene: PlanScene, wanted: string | undefined): WhatsAppOutbound[] {
  const { plan, talk } = scene;
  const date = wanted ?? scene.today;
  if (date > scene.today) {
    return [talk.text('missed.future', { date: day(scene, date) })];
  }
  const row = plan.deliveries.find((item) => item.date === date && item.status !== 'SKIPPED');
  if (!row) {
    return wanted ? [talk.text('missed.none', { date: day(scene, date) }), ...pickMissed(scene)] : pickMissed(scene);
  }
  const values = { date: day(scene, date), slot: talk.say(slotKey(row.slot)), qty: quantity(row.qty, plan) };
  const isToday = date === scene.today;
  return [
    talk.ask(talk.say(isToday ? 'missed.askToday' : 'missed.ask', values), [
      { action: act('missed-set', date), key: isToday ? (row.slot === 'EVENING' ? 'button.todayEvening' : 'button.todayMorning') : 'button.yesReport' },
      { action: act('missed-pick'), key: 'button.anotherDay' },
    ]),
  ];
}

async function reportMissed(scene: PlanScene, date: string): Promise<WhatsAppOutbound[]> {
  const { plan, talk, account, store } = scene;
  const row = date > scene.today ? undefined : plan.deliveries.find((item) => item.date === date && item.status !== 'SKIPPED');
  if (!row) {
    return [talk.text(date > scene.today ? 'missed.future' : 'missed.none', { date: day(scene, date) }), talk.more()];
  }
  if (row.status === 'FAILED') {
    return [talk.text('missed.failed', { date: day(scene, date) }), talk.more()];
  }
  const over = scene.now >= slotEnd(date, row.slot);
  if (row.status === 'SCHEDULED' && over) {
    const after = structuredClone(plan);
    for (const item of after.deliveries) {
      if (item.id === row.id) {
        item.status = 'MISSED';
      }
    }
    await store.savePlan(plan, after);
  }
  const ticket = await store.openTicket({
    customerId: account.customerId,
    subject: `Missed delivery ${date}`,
    body: scene.words || date,
    category: 'MISSED_DELIVERY',
    priority: 'NORMAL',
    deliveryId: row.id,
  });
  const opened = talk.say(ticket.created ? 'missed.ticket' : 'missed.ticketAlready', { ticket: ticketRef(ticket.number) });
  const body = [opened, await missedDetail(scene, row.id, row.status, date, over), talk.say('missed.notified')].join(' ');
  return [{ kind: 'text', to: talk.to, body }, talk.more()];
}

async function missedDetail(scene: PlanScene, deliveryId: string, status: string, date: string, over: boolean): Promise<string> {
  const { talk } = scene;
  if (status === 'DELIVERED') {
    return talk.say('missed.shownDelivered', { date: day(scene, date) });
  }
  if (status === 'OUT') {
    const arrival = await scene.store.arrival(deliveryId, scene.now);
    if (arrival?.at) {
      const late = Math.round((arrival.at.getTime() - slotEnd(date, scene.plan.slot).getTime()) / 60_000);
      return `${talk.say(late > 0 ? 'missed.riderLate' : 'missed.riderBy', { minutes: String(late), time: clockLabel(arrival.at) })} ${talk.say('missed.notCharged')}`;
    }
    return `${arrival && arrival.stopsBefore > 0 ? talk.say('missed.stops', { stops: String(arrival.stopsBefore) }) : talk.say('missed.onRoute')} ${talk.say('missed.notCharged')}`;
  }
  return status === 'SCHEDULED' && !over ? `${talk.say('missed.notYet')} ${talk.say('missed.notCharged')}` : talk.say('missed.marked', { date: day(scene, date) });
}

function dueOn(invoice: InvoiceSnap): string {
  return addIsoDays(invoice.periodEnd, DUE_DAYS);
}

function unpaid(account: Account): InvoiceSnap[] {
  return account.invoices.filter((invoice) => invoice.remaining > 0).sort((a, b) => a.periodStart.localeCompare(b.periodStart));
}

export function invoiceFile(invoice: InvoiceSnap): string {
  return `${invoiceRef(invoice.number)}.pdf`;
}

function balanceReply(scene: Scene): WhatsAppOutbound[] {
  const { account, talk } = scene;
  const open = unpaid(account);
  const lines = open.slice(-5).map((invoice) => {
    const due = dueOn(invoice);
    const state = due < scene.today ? talk.say('invoice.overdue') : talk.say('invoice.due', { date: dateLabel(due, talk.voice) });
    return `${invoiceRef(invoice.number)} · ${periodLabel(invoice.periodStart, invoice.periodEnd, talk.voice)} · ${state}`;
  });
  if (account.wallet !== null) {
    lines.unshift(talk.say('invoice.wallet', { amount: rupees(account.wallet, talk.voice) }));
  }
  const newest = open[0] ?? account.invoices[0];
  if (!newest && account.wallet === null) {
    return [talk.text('invoice.none'), talk.more()];
  }
  const total = account.balance > 0 ? talk.say('invoice.total', { amount: rupees(account.balance, talk.voice) }) : talk.say('invoice.clear');
  const body = [talk.say('invoice.title'), ...lines, '', total].join('\n');
  if (!newest) {
    return [{ kind: 'text', to: talk.to, body }, talk.more()];
  }
  return [
    { kind: 'text', to: talk.to, body },
    talk.ask(talk.say('invoice.copy'), [
      { action: act('invoice-send', newest.id), key: 'button.sendInvoice', values: { invoice: invoiceRef(newest.number) } },
      { action: act('statement'), key: 'button.statement' },
    ]),
  ];
}

/** The invoice with its file. `link` is left out when the file store cannot give a web address. */
export function invoiceBody(account: Account, invoice: InvoiceSnap, talk: Talk, link: string | null): string {
  const lines = [
    `*${invoiceFile(invoice)}* · ${periodLabel(invoice.periodStart, invoice.periodEnd, talk.voice)}`,
    talk.say(invoice.missed > 0 ? 'invoice.bodyMissed' : 'invoice.body', { delivered: String(invoice.delivered), missed: String(invoice.missed), total: rupees(invoice.total, talk.voice) }),
    invoice.remaining > 0
      ? talk.say('invoice.pay', { amount: rupees(invoice.remaining, talk.voice), date: dayLabel(dueOn(invoice), talk.voice) })
      : talk.say('invoice.paid'),
  ];
  if (invoice.remaining > 0) {
    lines.push(account.bankDetails ? talk.say('invoice.bank', { bank: account.bankDetails }) : talk.say('invoice.cash'));
  }
  return [...lines, ...(link ? [link] : [])].join('\n');
}

async function sendInvoice(scene: Scene, invoiceId: string): Promise<WhatsAppOutbound[]> {
  const invoice = scene.account.invoices.find((row) => row.id === invoiceId);
  if (!invoice) {
    return balanceReply(scene);
  }
  const link = await scene.store.invoiceLink(invoice.id);
  return [{ kind: 'text', to: scene.talk.to, body: invoiceBody(scene.account, invoice, scene.talk, link) }, scene.talk.more()];
}

function statementReply(scene: Scene): WhatsAppOutbound[] {
  const { account, talk } = scene;
  if (account.invoices.length === 0 && account.payments.length === 0) {
    return [talk.text('invoice.none'), talk.more()];
  }
  const lines = [
    talk.say('statement.title'),
    ...account.invoices.slice(0, 6).map((row) => `${invoiceRef(row.number)} · ${periodLabel(row.periodStart, row.periodEnd, talk.voice)} · ${rupees(row.total, talk.voice)}`),
    ...account.payments.slice(0, 6).map((row) => `${receiptRef(row.number)} · ${dateLabel(row.date, talk.voice)} · −${rupees(row.amount, talk.voice)}`),
    '',
    account.balance > 0 ? talk.say('invoice.total', { amount: rupees(account.balance, talk.voice) }) : talk.say('invoice.clear'),
  ];
  return [{ kind: 'text', to: talk.to, body: lines.join('\n') }, talk.more()];
}

function payReply(scene: Scene): WhatsAppOutbound[] {
  const { account, talk } = scene;
  if (account.balance <= 0) {
    return [talk.text('invoice.clear'), talk.more()];
  }
  const total = talk.say('invoice.total', { amount: rupees(account.balance, talk.voice) });
  const how = account.bankDetails ? talk.say('pay.bank', { bank: account.bankDetails }) : talk.say('pay.cash');
  return [{ kind: 'text', to: talk.to, body: `${total}\n${how}` }];
}

async function handOver(scene: Scene, ticket: Omit<TicketInput, 'customerId'>, opening: string | null): Promise<WhatsAppOutbound[]> {
  const { store, talk, account } = scene;
  const opened = await store.openTicket({ ...ticket, customerId: account.customerId });
  await store.setHandoff(account.customerId);
  const line = opening ?? talk.say('support.connecting');
  return [{ kind: 'text', to: talk.to, body: `${line}\n\n${talk.say('support.person', { ticket: ticketRef(opened.number) })}` }];
}

function stopReply(scene: Scene): WhatsAppOutbound[] {
  return [
    scene.talk.ask(scene.talk.say('stop.ask'), [
      { action: act('pause'), key: 'stop.pause' },
      { action: act('qty'), key: 'stop.qty' },
      { action: act('cancel'), key: 'stop.cancel' },
    ]),
  ];
}

const REASONS: Record<string, { key: ChatKey; label: string }> = {
  price: { key: 'button.price', label: 'Price' },
  quality: { key: 'button.quality', label: 'Quality' },
  moving: { key: 'button.moving', label: 'Moving away' },
};

function askReason(scene: Scene): WhatsAppOutbound[] {
  return [
    scene.talk.ask(
      scene.talk.say('cancel.ask'),
      Object.entries(REASONS).map(([code, reason]) => ({ action: act('cancel-set', code), key: reason.key })),
    ),
  ];
}

/** The plan keeps running. A person settles the last day and the bill, then closes it. */
async function cancelPlan(scene: PlanScene, code: string): Promise<WhatsAppOutbound[]> {
  const reason = REASONS[code];
  if (!reason) {
    return askReason(scene);
  }
  await scene.store.saveCancelReason(scene.plan.id, reason.label);
  return handOver(
    scene,
    { subject: `Cancel plan: ${reason.label}`, body: scene.words || reason.label, category: 'OTHER', priority: 'HIGH' },
    scene.talk.say('cancel.thanks'),
  );
}

function askPlan(scene: Scene, action: Action): WhatsAppOutbound[] {
  return [
    scene.talk.list(scene.talk.say('plan.which'), 'button.plans', 'plan.section', scene.account.plans.map((plan) => ({
      action,
      planId: plan.id,
      title: `${quantity(plan.qtyPerDay, plan)} ${scene.talk.say(slotKey(plan.slot))}`,
      description: plan.product,
    }))),
  ];
}

function askDate(scene: PlanScene, date: string): WhatsAppOutbound[] {
  const { talk } = scene;
  if (date <= scene.today) {
    return askMissed(scene, date);
  }
  return [
    talk.ask(talk.say('date.ask', { date: day(scene, date) }), [
      { action: act('skip-ask', date), key: 'button.skipThatDay' },
      { action: act('pause-ask', date), key: 'button.pauseFrom' },
      { action: act('menu'), key: 'button.menu' },
    ]),
  ];
}

async function planReply(scene: PlanScene, action: Action): Promise<WhatsAppOutbound[]> {
  const [first = '', second] = action.args;
  switch (action.name) {
    case 'pause':
      return askPause(scene);
    case 'pause-ask':
      return confirmPause(scene, first, second);
    case 'pause-set':
      return pauseFrom(scene, first, second);
    case 'resume':
      return askResume(scene);
    case 'resume-ask':
      return confirmResume(scene, first);
    case 'resume-set':
      return resumeFrom(scene, first);
    case 'qty-ask':
      return askQuantity(scene, Number(first), second);
    case 'qty-day':
      return setQuantity(scene, Number(first), second ?? scene.effective, false);
    case 'qty-every':
      return setQuantity(scene, Number(first), second ?? scene.effective, true);
    case 'slot':
      return askSlot(scene);
    case 'slot-ask':
    case 'slot-set':
      return changeSlot(scene, first === 'EVENING' ? 'EVENING' : 'MORNING', action.name === 'slot-set');
    case 'skip':
      return askSkip(scene, addIsoDays(scene.today, 1));
    case 'skip-ask':
      return askSkip(scene, first);
    case 'skip-set':
      return skipDay(scene, first);
    case 'missed':
      return askMissed(scene, undefined);
    case 'missed-ask':
      return askMissed(scene, first);
    case 'missed-set':
      return reportMissed(scene, first);
    case 'cancel-set':
      return cancelPlan(scene, first);
    default:
      return askDate(scene, first);
  }
}

function confirmResume(scene: PlanScene, date: string): WhatsAppOutbound[] {
  const { plan, talk } = scene;
  if (plan.heldByWallet || (plan.status === 'ACTIVE' && !currentPause(plan, scene.effective))) {
    return askResume(scene);
  }
  return (
    refuseDate(scene, date) ?? [
      talk.ask(talk.say('resume.confirm', { date: day(scene, date) }), [
        { action: act('resume-set', date), key: 'button.yes' },
        { action: act('no'), key: 'button.no' },
      ]),
    ]
  );
}

async function accountReply(scene: Scene, action: Action): Promise<WhatsAppOutbound[]> {
  const { talk } = scene;
  switch (action.name) {
    case 'no':
      return [talk.text('kept'), talk.more()];
    case 'pause-pick':
      return [talk.text('pause.pick')];
    case 'resume-pick':
      return [talk.text('resume.pick')];
    case 'missed-pick':
      return scene.account.plans.length === 1 && scene.account.plans[0] ? pickMissed({ ...scene, plan: scene.account.plans[0] }) : [talk.text('missed.pick')];
    case 'qty':
      return [talk.text('qty.pick')];
    case 'qty-limit':
      return [talk.text('qty.limit')];
    case 'stop':
      return stopReply(scene);
    case 'cancel':
      return askReason(scene);
    case 'invoice':
      return balanceReply(scene);
    case 'invoice-send':
      return sendInvoice(scene, action.args[0] ?? '');
    case 'statement':
      return statementReply(scene);
    case 'pay':
      return payReply(scene);
    case 'proof':
      return keepProof(scene, action.args.join(':'));
    case 'proof-no':
    case 'quality':
      return handOver(scene, { subject: 'Milk quality', body: scene.words || 'Milk quality', category: 'QUALITY', priority: 'HIGH' }, talk.say('support.sorry'));
    case 'support':
      return handOver(scene, { subject: 'Talk to support', body: scene.words || 'Talk to support', category: 'OTHER', priority: 'NORMAL' }, null);
    default:
      return [menuMessage(scene)];
  }
}

const ACCOUNT_ONLY: ReadonlySet<ActionName> = new Set<ActionName>(['invoice', 'invoice-send', 'statement', 'pay', 'support', 'quality', 'proof', 'proof-no']);

/** Whether this person is a customer the menu can help. Anyone else is offered registration. */
export function servedBySelf(account: Account | null, message: InboundMessage): account is Account {
  if (!account) {
    return false;
  }
  if (account.plans.length > 0) {
    return true;
  }
  const action = readDirect(message, businessDateIso(new Date(message.timestamp * 1000)), null);
  const owes = account.invoices.length > 0 || account.wallet !== null;
  return ACCOUNT_ONLY.has(action.name) && (owes || action.name === 'support' || action.name === 'quality');
}

function readDirect(message: Pick<InboundMessage, 'body' | 'replyId'>, today: string, lastOutbound: string | null, ml: number | null = null): Action {
  const tapped = message.replyId ? decode(message.replyId) : null;
  return tapped?.action ?? readText(message.body, { today, prompt: promptOf(lastOutbound), unitMl: ml });
}

async function replyTo(scene: Scene, action: Action, planId: string | null): Promise<WhatsAppOutbound[]> {
  if (!PLAN_ACTIONS.has(action.name)) {
    return accountReply(planId ? { ...scene, talk: scene.talk.about(planId) } : scene, action);
  }
  const { plans } = scene.account;
  const plan = planId ? plans.find((row) => row.id === planId) : plans.length === 1 ? plans[0] : undefined;
  if (!plan) {
    return plans.length > 1 && !planId ? askPlan(scene, action) : [menuMessage(scene)];
  }
  return planReply({ ...scene, plan, talk: plans.length > 1 ? scene.talk.about(plan.id) : scene.talk }, action);
}

/** Litres turn into packets only when there is one plan, so one packet size. */
function soleUnit(account: Account): number | null {
  const plan = account.plans.length === 1 ? account.plans[0] : undefined;
  return plan ? unitMl(plan.unit) : null;
}

function bodyOf(message: WhatsAppOutbound | undefined): string | null {
  return message && message.kind !== 'template' ? message.body : null;
}

/**
 * A typed "yes" counts only when the question it answers is still the same one: the customer's last
 * words are read again, and the question they lead to must match the one that was sent.
 */
async function confirmTyped(scene: Scene, recent: { lastOutbound: string | null; previousInbound: string | null }): Promise<WhatsAppOutbound[]> {
  if (recent.lastOutbound === null || recent.previousInbound === null) {
    return [menuMessage(scene)];
  }
  const asked = readText(recent.previousInbound, { today: scene.today, prompt: null, unitMl: soleUnit(scene.account) });
  const question = asked.name === 'skip' ? act('skip-ask', addIsoDays(scene.today, 1)) : asked.name === 'missed' ? act('missed-ask', scene.today) : asked;
  const noSingleYes = question.name === 'qty-ask' && question.args.length < 2;
  if (!AFFIRM[question.name] || noSingleYes || scene.account.plans.length !== 1) {
    return [menuMessage(scene)];
  }
  const voices: Voice[] = ['en', 'ur', 'roman'];
  for (const voice of voices) {
    const again = await replyTo({ ...scene, talk: new Talk(scene.talk.to, voice) }, question, null);
    const message = again[0];
    if (message?.kind === 'buttons' && bodyOf(message) === recent.lastOutbound) {
      const yes = decode(message.buttons[0]?.id ?? '');
      if (yes && yes.action.name === AFFIRM[question.name]) {
        return replyTo(scene, yes.action, yes.planId);
      }
    }
  }
  return [menuMessage(scene)];
}

function invoiceFor(account: Account, caption: string): InvoiceSnap | null {
  const open = unpaid(account);
  const named = /inv[-\s]?0*(\d+)/i.exec(caption)?.[1];
  return open.find((invoice) => named !== undefined && invoice.number === Number(named)) ?? open[0] ?? null;
}

/** Rupees written in a caption, such as "Paid 1,960". Invoice numbers and dates are not amounts. */
export function captionPaisa(caption: string): number | null {
  const text = caption.replace(/inv[-\s]?\d+/gi, ' ').replace(/(\d),(?=\d{3})/g, '$1');
  const match = /(?:rs\.?|pkr|paid|pay|sent|bheje|diye)\s*:?\s*(\d{2,7})(?![\d/-])/i.exec(text);
  return match?.[1] ? Number(match[1]) * 100 : null;
}

async function keepProof(scene: Scene, proofKey: string, caption = ''): Promise<WhatsAppOutbound[]> {
  const { account, talk, store } = scene;
  const invoice = invoiceFor(account, caption);
  if (!invoice || !proofKey.startsWith('payments/')) {
    return handOver(scene, { subject: 'Payment proof', body: caption || 'Payment proof', category: 'BILLING', priority: 'NORMAL' }, talk.say('proof.noInvoice'));
  }
  const written = captionPaisa(caption);
  await store.attachProof({ customerId: account.customerId, invoiceId: invoice.id, amount: written ?? invoice.remaining, proofKey });
  const name = firstName(account.name);
  const key = written ? (name ? 'proof.doneAmount' : 'proof.doneAmountPlain') : name ? 'proof.done' : 'proof.donePlain';
  return [talk.text(key, { name, invoice: invoiceRef(invoice.number), amount: written ? rupees(written, talk.voice) : '' })];
}

async function photoReply(scene: Scene, message: InboundMessage, proofKey: string | null, lastOutbound: string | null): Promise<WhatsAppOutbound[]> {
  const caption = message.caption ?? '';
  if (looksLikeProblem(caption)) {
    return handOver(scene, { subject: 'Milk quality', body: caption, category: 'QUALITY', priority: 'HIGH' }, scene.talk.say('support.sorry'));
  }
  const invoice = invoiceFor(scene.account, caption);
  const askedToPay = bodyOf(payReply(scene)[0]) === lastOutbound;
  if (proofKey && (looksLikePayment(caption) || (invoice && askedToPay))) {
    return keepProof(scene, proofKey, caption);
  }
  if (!proofKey) {
    return [menuMessage(scene)];
  }
  return [
    scene.talk.ask(invoice ? scene.talk.say('proof.ask', { invoice: invoiceRef(invoice.number) }) : scene.talk.say('proof.askPlain'), [
      { action: act('proof', proofKey), key: 'button.payment' },
      { action: act('proof-no'), key: 'button.problem' },
    ]),
  ];
}

export async function serveAccount(message: InboundMessage, phone: string, account: Account, deps: Deps & { proofKey?: string | null }): Promise<void> {
  const { store, now, send } = deps;
  if ((await store.handoff(phone)) === 'HUMAN') {
    return;
  }
  const tapped = message.replyId ? decode(message.replyId) : null;
  const voice: Voice = tapped?.roman ? 'roman' : voiceOf(message.caption ?? message.body, account.language);
  const cutoff = await store.changeCutoff();
  const today = businessDateIso(now);
  const scene: Scene = {
    account,
    store,
    talk: new Talk(phone, voice),
    now,
    today,
    effective: earliestChangeDate(now, cutoff),
    cutoff,
    words: message.body.trim(),
  };
  const recent = await store.recent(phone, message.id);
  let replies: WhatsAppOutbound[];
  if (message.mediaId) {
    replies = await photoReply(scene, message, deps.proofKey ?? null, recent.lastOutbound);
  } else {
    const action = readDirect(message, today, recent.lastOutbound, soleUnit(account));
    replies = action.name === 'yes' ? await confirmTyped(scene, recent) : await replyTo(scene, action, tapped?.planId ?? null);
  }
  for (const reply of replies) {
    await send(reply);
  }
}

