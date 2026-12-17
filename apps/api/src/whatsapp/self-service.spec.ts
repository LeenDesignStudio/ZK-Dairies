import { describe, expect, it } from 'vitest';
import type { WhatsAppOutbound } from '../providers/types.js';
import { addIsoDays } from './cutoff.js';
import type { InboundMessage } from './parse-webhook.js';
import type { DeliverySnap, Plan } from './plan-change.js';
import { captionPaisa, serveAccount, type Account, type Arrival, type InvoiceSnap, type SelfStore, type TicketInput } from './self-service.js';

/** Saturday 5 December 2026, 8:14 pm in Karachi, as in the design. */
const evening = new Date('2026-12-05T15:14:00.000Z');
const phone = '+923009991111';

function week(from: string, count = 8): DeliverySnap[] {
  return Array.from({ length: count }, (_, step) => {
    const date = addIsoDays(from, step);
    return { id: `del_${date}`, date, slot: 'MORNING' as const, qty: 2, status: 'SCHEDULED' as const };
  });
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: 'sub_1',
    product: 'Fresh milk',
    unit: '1L',
    qtyPerDay: 2,
    slot: 'MORNING',
    status: 'ACTIVE',
    startDate: '2026-11-01',
    days: [1, 2, 3, 4, 5, 6, 7],
    zoneId: 'zone_dha',
    zoneSlots: ['MORNING', 'EVENING'],
    closures: [],
    deliveries: week('2026-12-05'),
    pauses: [],
    dayQty: {},
    heldByWallet: false,
    ...overrides,
  };
}

function bill(overrides: Partial<InvoiceSnap> = {}): InvoiceSnap {
  return { id: 'inv_b', number: 142, periodStart: '2026-11-29', periodEnd: '2026-12-05', total: 336_000, remaining: 336_000, delivered: 12, missed: 2, ...overrides };
}

const olderBill = bill({ id: 'inv_a', number: 117, periodStart: '2026-11-21', periodEnd: '2026-11-27', total: 392_000, remaining: 392_000, delivered: 14, missed: 0 });

function account(overrides: Partial<Account> = {}): Account {
  return {
    customerId: 'cus_1',
    name: 'Ayesha Khan',
    language: 'EN',
    plans: [plan()],
    invoices: [],
    payments: [],
    balance: 0,
    wallet: null,
    bankDetails: null,
    ...overrides,
  };
}

/** Keeps one customer and the chat, the way the database does. */
class Chat implements SelfStore {
  saves = 0;
  state: 'BOT' | 'HUMAN' = 'BOT';
  cancelReason: string | null = null;
  ride: Arrival | null = null;
  readonly tickets: (TicketInput & { number: number })[] = [];
  readonly proofs: { invoiceId: string; amount: number; proofKey: string }[] = [];
  private readonly log: { id: string; from: 'customer' | 'bot'; body: string }[] = [];
  private count = 0;

  constructor(
    readonly person: Account = account(),
    public now = evening,
  ) {}

  get plan(): Plan {
    const first = this.person.plans[0];
    if (!first) {
      throw new Error('No plan');
    }
    return first;
  }

  changeCutoff(): Promise<string> {
    return Promise.resolve('21:00');
  }
  account(): Promise<Account> {
    return Promise.resolve(structuredClone(this.person));
  }
  savePlan(before: Plan, after: Plan): Promise<void> {
    this.saves += 1;
    this.person.plans = this.person.plans.map((row) => (row.id === before.id ? structuredClone(after) : row));
    return Promise.resolve();
  }
  openTicket(input: TicketInput): Promise<{ number: number; created: boolean }> {
    const open = this.tickets.find((row) => (input.deliveryId ? row.deliveryId === input.deliveryId : row.subject === input.subject));
    if (open) {
      return Promise.resolve({ number: open.number, created: false });
    }
    const number = 381 + this.tickets.length;
    this.tickets.push({ ...input, number });
    return Promise.resolve({ number, created: true });
  }
  saveCancelReason(_planId: string, reason: string): Promise<void> {
    this.cancelReason = reason;
    return Promise.resolve();
  }
  setHandoff(): Promise<void> {
    this.state = 'HUMAN';
    return Promise.resolve();
  }
  handoff(): Promise<'BOT' | 'HUMAN'> {
    return Promise.resolve(this.state);
  }
  recent(_phone: string, messageId: string): Promise<{ lastOutbound: string | null; previousInbound: string | null }> {
    const last = (from: 'customer' | 'bot') => [...this.log].reverse().find((row) => row.from === from && row.id !== messageId)?.body ?? null;
    return Promise.resolve({ lastOutbound: last('bot'), previousInbound: last('customer') });
  }
  arrival(): Promise<Arrival | null> {
    return Promise.resolve(this.ride);
  }
  invoiceLink(invoiceId: string): Promise<string | null> {
    return Promise.resolve(`https://files.example/${invoiceId}.pdf`);
  }
  attachProof(input: { invoiceId: string; amount: number; proofKey: string }): Promise<void> {
    if (!this.proofs.some((row) => row.proofKey === input.proofKey)) {
      this.proofs.push({ invoiceId: input.invoiceId, amount: input.amount, proofKey: input.proofKey });
    }
    return Promise.resolve();
  }

  async hear(message: Partial<InboundMessage>): Promise<WhatsAppOutbound[]> {
    this.count += 1;
    const full: InboundMessage = { from: phone.slice(1), id: `wamid.${this.count}`, timestamp: 1, body: '', ...message };
    this.log.push({ id: full.id, from: 'customer', body: full.body });
    const sent: WhatsAppOutbound[] = [];
    await serveAccount(full, phone, await this.account(), {
      store: this,
      now: this.now,
      proofKey: full.mediaId ? `payments/${full.id}` : null,
      send: (out) => {
        sent.push(out);
        this.log.push({ id: 'out', from: 'bot', body: out.kind === 'template' ? out.name : out.body });
        return Promise.resolve({ id: 'wa' });
      },
    });
    return sent;
  }

  type(body: string): Promise<WhatsAppOutbound[]> {
    return this.hear({ body });
  }

  /** Tap the button or row with this title on the messages just received. */
  tap(sent: readonly WhatsAppOutbound[], title: string): Promise<WhatsAppOutbound[]> {
    const options = sent.flatMap((out) => (out.kind === 'buttons' ? out.buttons : out.kind === 'list' ? out.sections.flatMap((part) => part.rows) : []));
    const option = options.find((row) => row.title === title);
    if (!option) {
      throw new Error(`No "${title}" in: ${options.map((row) => row.title).join(', ')}`);
    }
    return this.hear({ body: title, replyId: option.id });
  }

  on(date: string): DeliverySnap | undefined {
    return this.plan.deliveries.find((row) => row.date === date);
  }
}

function body(sent: readonly WhatsAppOutbound[], index = 0): string {
  const out = sent[index];
  return out && out.kind !== 'template' ? out.body.replaceAll('\u00a0', ' ') : '';
}

function titles(out: WhatsAppOutbound | undefined): string[] {
  return out?.kind === 'buttons' ? out.buttons.map((row) => row.title) : out?.kind === 'list' ? out.sections.flatMap((part) => part.rows.map((row) => row.title)) : [];
}

describe('3:199 menu', () => {
  it('greets by name with the plan and eight choices', async () => {
    const sent = await new Chat().type('Menu');
    expect(body(sent)).toBe('Hi Ayesha, what would you like to do? Your plan: *2 × 1 L*, morning.');
    expect(titles(sent[0])).toEqual([
      'Pause deliveries', 'Resume deliveries', 'Change quantity', 'Change slot', 'Skip tomorrow', 'Report missed delivery', 'My invoice and balance', 'Talk to support',
    ]);
  });

  it('keeps every title inside the WhatsApp limits in all three voices', async () => {
    for (const text of ['menu', 'مینو', 'doodh menu']) {
      const [list] = await new Chat().type(text);
      expect(titles(list).every((title) => [...title].length <= 24 && !title.endsWith('…'))).toBe(true);
    }
  });

  it('asks which plan when there is more than one, then changes only that one', async () => {
    const chat = new Chat(account({ plans: [plan(), plan({ id: 'sub_2', qtyPerDay: 1, slot: 'EVENING' })] }));
    const which = await chat.type('skip tomorrow');
    expect(titles(which[0])).toEqual(['2 × 1 L morning', '1 × 1 L evening']);
    const asked = await chat.tap(which, '1 × 1 L evening');
    await chat.tap(asked, 'Yes, skip');
    expect(chat.person.plans.map((row) => row.pauses.length)).toEqual([0, 1]);
  });
});

describe('3:235 pause', () => {
  it('offers tomorrow before the cut-off and pauses the typed dates', async () => {
    const chat = new Chat();
    const asked = await chat.type('pause');
    expect(body(asked)).toBe("From which date? It's 8:14 pm, so the earliest is *tomorrow, Sun 6 Dec*.");
    expect(titles(asked[0])).toEqual(['Tomorrow', 'Pick dates']);
    await chat.tap(asked, 'Pick dates');
    const done = await chat.type('6 Dec to 9 Dec');
    expect(body(done)).toBe('*Paused*\nNo deliveries *Sun 6 Dec to Wed 9 Dec*. Your milk starts again *Thu 10 Dec, morning*.');
    expect(titles(done[1])).toEqual(['Menu']);
    expect(chat.plan.status).toBe('ACTIVE');
    expect(chat.plan.pauses).toMatchObject([{ fromDate: '2026-12-06', toDate: '2026-12-09' }]);
    expect(chat.on('2026-12-09')?.status).toBe('SKIPPED');
    expect(chat.on('2026-12-10')?.status).toBe('SCHEDULED');
  });

  it('starts a day later from 9 pm on', async () => {
    const chat = new Chat(account(), new Date('2026-12-05T16:00:00.000Z'));
    const asked = await chat.type('pause');
    expect(titles(asked[0])).toEqual(['Mon 7 Dec', 'Pick dates']);
    await chat.tap(asked, 'Mon 7 Dec');
    expect(chat.on('2026-12-06')?.status).toBe('SCHEDULED');
    expect(chat.on('2026-12-07')?.status).toBe('SKIPPED');
  });

  it('asks before pausing dates that were typed out of the blue', async () => {
    const chat = new Chat();
    const asked = await chat.type('pause from 7 Dec to 9 Dec');
    expect(chat.saves).toBe(0);
    await chat.tap(asked, 'Yes, pause');
    expect(chat.plan.pauses).toHaveLength(1);
  });

  it('refuses more than 30 days and a button kept past its cut-off', async () => {
    const chat = new Chat();
    const asked = await chat.type('pause');
    await chat.tap(asked, 'Pick dates');
    expect(body(await chat.type('6 Dec to 20 Jan'))).toContain('Pick up to 30 days');
    chat.now = new Date('2026-12-08T10:00:00.000Z');
    expect(body(await chat.tap(asked, 'Tomorrow'))).toContain("It's too late to change Sun 6 Dec");
    expect(chat.saves).toBe(0);
  });

  it('changes nothing the second time the same button arrives', async () => {
    const chat = new Chat();
    const asked = await chat.type('pause');
    await chat.tap(asked, 'Tomorrow');
    await chat.tap(asked, 'Tomorrow');
    expect(chat.saves).toBe(1);
    expect(chat.plan.pauses).toHaveLength(1);
  });

  it('leaves a delivery that is already out alone', async () => {
    const days = week('2026-12-05').map((row) => (row.date === '2026-12-06' ? { ...row, status: 'OUT' as const } : row));
    const chat = new Chat(account({ plans: [plan({ deliveries: days })] }));
    await chat.tap(await chat.type('pause'), 'Tomorrow');
    expect(chat.on('2026-12-06')?.status).toBe('OUT');
  });
});

describe('3:269 quantity and slot in free text', () => {
  it('changes one day and goes back after', async () => {
    const chat = new Chat();
    const asked = await chat.type('bhai 10 tareekh ko 3 packet chahiye');
    expect(body(asked)).toContain('*Thu 10 Dec* ko *3 × 1 L* kar dein?');
    expect(titles(asked[0])).toEqual(['Haan, sirf us din', '10 Dec se roz', 'Nahi']);
    expect(chat.saves).toBe(0);
    const done = await chat.tap(asked, 'Haan, sirf us din');
    expect(body(done)).toContain('Thu 10 Dec: *3 × 1 L*. Fri 11 Dec se: *2 × 1 L*.');
    expect(chat.plan).toMatchObject({ qtyPerDay: 2, dayQty: { '2026-12-10': 3 } });
    expect(chat.on('2026-12-10')?.qty).toBe(3);
    expect(chat.on('2026-12-11')?.qty).toBe(2);
  });

  it('changes every day from a date and keeps the days before it', async () => {
    const chat = new Chat();
    const asked = await chat.type('3 packets on 10 Dec');
    expect(body(asked)).toBe('Change *Thu 10 Dec* to *3 × 1 L*? Only that day; back to 2 after.');
    await chat.tap(asked, 'Daily from 10 Dec');
    expect(chat.plan.qtyPerDay).toBe(3);
    expect(chat.on('2026-12-09')?.qty).toBe(2);
    expect(chat.on('2026-12-11')?.qty).toBe(3);
  });

  it('asks for the total when the number is unclear, and refuses more than ten', async () => {
    const chat = new Chat();
    expect(body(await chat.type('2 packet extra kal'))).toContain('Roz total kitne packet?');
    expect(body(await chat.type('20 packets'))).toBe('The quantity must be from 1 to 10.');
    expect(chat.saves).toBe(0);
  });

  it('switches the slot after a yes, unless the area has no such slot', async () => {
    const chat = new Chat();
    const asked = await chat.type('evening mein bhej dein please');
    expect(titles(asked[0])).toEqual(['Haan', 'Nahi']);
    await chat.tap(asked, 'Haan');
    expect(chat.plan.slot).toBe('EVENING');
    expect(chat.on('2026-12-05')?.slot).toBe('MORNING');
    expect(chat.plan.deliveries.filter((row) => row.date === '2026-12-06')).toMatchObject([{ slot: 'EVENING' }]);

    const morningOnly = new Chat(account({ plans: [plan({ zoneSlots: ['MORNING'] })] }));
    expect(body(await morningOnly.type('evening please'))).toContain("We don't deliver in the evening");
    expect(morningOnly.saves).toBe(0);
  });
});

describe('3:310 missed delivery', () => {
  const morning = new Date('2026-12-05T04:10:00.000Z');

  it('opens one ticket for the delivery and says when the rider arrives', async () => {
    const days = week('2026-12-05').map((row) => (row.date === '2026-12-05' ? { ...row, status: 'OUT' as const } : row));
    const chat = new Chat(account({ plans: [plan({ deliveries: days })] }), morning);
    chat.ride = { stopsBefore: 0, at: new Date('2026-12-05T04:20:00.000Z') };
    const asked = await chat.type('my milk has not arrived');
    expect(body(asked)).toBe("Sorry about that. Was it today's *morning delivery* (2 × 1 L)?");
    expect(titles(asked[0])).toEqual(['Yes, today morning', 'Another day']);
    expect(chat.tickets).toHaveLength(0);
    const done = await chat.tap(asked, 'Yes, today morning');
    expect(body(done)).toBe("Ticket *T-0381* is open. Your rider is running *20 minutes late* and will be there by *9:20 am*. If it doesn't arrive, you won't be charged. Support has been notified.");
    expect(body(await chat.tap(asked, 'Yes, today morning'))).toContain('Ticket *T-0381* is already open');
    expect(chat.tickets).toMatchObject([{ category: 'MISSED_DELIVERY', deliveryId: 'del_2026-12-05' }]);
    expect(chat.on('2026-12-05')?.status).toBe('OUT');
  });

  it('marks a day nobody served as missed once the slot is over, and not before', async () => {
    const over = new Chat(account(), morning);
    await over.tap(await over.type('missed'), 'Yes, today morning');
    expect(over.on('2026-12-05')?.status).toBe('MISSED');
    const early = new Chat(account(), new Date('2026-12-05T02:00:00.000Z'));
    expect(body(await early.tap(await early.type('missed'), 'Yes, today morning'))).toContain('has not left yet');
    expect(early.on('2026-12-05')?.status).toBe('SCHEDULED');
  });

  it('lets the customer pick another day, and leaves a delivered one for a person', async () => {
    const days = week('2026-12-03', 3).map((row) => ({ ...row, status: 'DELIVERED' as const }));
    const chat = new Chat(account({ plans: [plan({ deliveries: days })] }), morning);
    const list = await chat.tap(await chat.type('missed'), 'Another day');
    expect(titles(list[0])).toEqual(['Sat 5 Dec', 'Fri 4 Dec', 'Thu 3 Dec']);
    expect(body(await chat.tap(list, 'Fri 4 Dec'))).toContain('a person will check');
    expect(chat.on('2026-12-04')?.status).toBe('DELIVERED');
  });
});

describe('3:340 and 42:56 invoice and payment proof', () => {
  const owing = () => account({ invoices: [bill(), olderBill], balance: 728_000, bankDetails: 'Test Bank 0001' });

  it('sends the invoice with its file, total, due date and how to pay', async () => {
    const chat = new Chat(owing());
    const sent = await chat.hear({ body: 'Send INV-0142', replyId: 'invoice-send:inv_b' });
    expect(body(sent)).toBe(
      '*INV-0142.pdf* · 29 Nov–5 Dec\nYour invoice: *12 delivered*, 2 missed (not billed). Total *PKR 3,360*.\nBalance due: *PKR 3,360* by *Sat 12 Dec*.\nPay cash to your rider or transfer to Test Bank 0001.\nhttps://files.example/inv_b.pdf',
    );
  });

  it('attaches a captioned receipt to the invoice it names, once', async () => {
    const chat = new Chat(owing());
    const photo = { id: 'wamid.photo', mediaId: 'media_1', caption: 'Paid 3,360 for INV-0142', body: '[image] Paid 3,360 for INV-0142' };
    const sent = await chat.hear(photo);
    expect(body(sent)).toBe("Thanks Ayesha. We received your payment proof for PKR 3,360 and attached it to INV-0142. We'll confirm within a few hours.");
    await chat.hear(photo);
    expect(chat.proofs).toEqual([{ invoiceId: 'inv_b', amount: 336_000, proofKey: 'payments/wamid.photo' }]);
  });

  it('asks about a photo with no words, then uses the oldest unpaid invoice', async () => {
    const chat = new Chat(owing());
    const asked = await chat.hear({ mediaId: 'media_2', body: '[image]' });
    expect(titles(asked[0])).toEqual(["It's a payment", 'A milk problem']);
    expect(chat.proofs).toHaveLength(0);
    await chat.tap(asked, "It's a payment");
    expect(chat.proofs).toMatchObject([{ invoiceId: 'inv_a', amount: 392_000 }]);
  });

  it('takes an amount from a caption only when it reads like money', () => {
    expect(captionPaisa('Paid 1,960 for last week')).toBe(196_000);
    expect(captionPaisa('Rs. 2500')).toBe(250_000);
    expect(captionPaisa('INV-0142 receipt')).toBeNull();
    expect(captionPaisa('paid 12/12')).toBeNull();
  });
});

describe('3:370 and 42:167 reminder and balance', () => {
  it('lists unpaid invoices with the total and offers copies', async () => {
    const chat = new Chat(account({ invoices: [bill(), olderBill], balance: 728_000 }));
    const sent = await chat.hear({ body: 'My invoice', replyId: 'My invoice' });
    expect(body(sent)).toBe('*Your balance*\nINV-0117 · 21–27 Nov · Overdue\nINV-0142 · 29 Nov–5 Dec · Due 12 Dec\n\nTotal due *PKR 7,280*');
    expect(titles(sent[1])).toEqual(['Send INV-0117', 'Send statement']);
    expect(body(await chat.tap(sent, 'Send INV-0117'))).toContain('INV-0117.pdf');
    expect(body(await chat.tap(sent, 'Send statement'))).toContain('*Your statement*');
  });

  it('answers the three buttons of the reminder template', async () => {
    const chat = new Chat(account({ invoices: [bill()], balance: 336_000, bankDetails: 'Test Bank 0001' }));
    expect(body(await chat.type('Pay now'))).toContain('Transfer to Test Bank 0001');
    const receipt = await chat.hear({ mediaId: 'media_3', body: '[image]' });
    expect(body(receipt)).toContain('attached to INV-0142');
    expect(body(await chat.type('Talk to us'))).toContain('Connecting you to our team');
  });

  it('says so when there is no invoice', async () => {
    expect(body(await new Chat().type('bill'))).toBe('You have no invoice yet.');
  });
});

describe('3:407 a person takes over', () => {
  it('opens a ticket, then the bot stays quiet', async () => {
    const chat = new Chat();
    const sent = await chat.type('I need help');
    expect(body(sent)).toBe("Connecting you to our team. Usual reply time is under 5 minutes, 7 am to 10 pm.\n\nYou're now chatting with a person · ticket T-0381");
    expect(await chat.type('pause')).toEqual([]);
    expect(chat.saves).toBe(0);
  });

  it('hands a quality complaint to a person', async () => {
    const chat = new Chat();
    await chat.type('the milk was sour today');
    expect(chat.tickets).toMatchObject([{ category: 'QUALITY', priority: 'HIGH' }]);
    expect(chat.state).toBe('HUMAN');
  });
});

describe('42:6 skip and resume', () => {
  it('skips tomorrow after a yes and names the next delivery', async () => {
    const chat = new Chat();
    const asked = await chat.tap(await chat.type('menu'), 'Skip tomorrow');
    expect(body(asked)).toBe('Skip your delivery tomorrow, Sun 6 Dec? Your next delivery is Mon 7 Dec.');
    expect(titles(asked[0])).toEqual(['Yes, skip', 'No, keep it']);
    expect(body(await chat.tap(asked, 'No, keep it'))).toBe('No change made.');
    expect(chat.saves).toBe(0);
    await chat.tap(asked, 'Yes, skip');
    expect(chat.on('2026-12-06')?.status).toBe('SKIPPED');
    expect(chat.on('2026-12-07')?.status).toBe('SCHEDULED');
    expect(chat.plan.status).toBe('ACTIVE');
  });

  it('offers the day after when tomorrow is already closed', async () => {
    const chat = new Chat(account(), new Date('2026-12-05T17:00:00.000Z'));
    expect(body(await chat.type('skip tomorrow'))).toContain('Changes for Sun 6 Dec closed at 9 pm. Skip your delivery on Mon 7 Dec?');
  });

  it('resumes from a picked date', async () => {
    const paused = plan({ status: 'PAUSED', pauses: [{ id: 'p1', fromDate: '2026-12-03', toDate: '2099-12-31' }], deliveries: week('2026-12-05').map((row) => ({ ...row, status: 'SKIPPED' as const })) });
    const chat = new Chat(account({ plans: [paused] }));
    const asked = await chat.type('resume');
    expect(body(asked)).toBe('Your deliveries are paused since 3 Dec. When should they start again?');
    expect(titles(asked[0])).toEqual(['Tomorrow', 'Pick a date']);
    await chat.tap(asked, 'Pick a date');
    expect(body(await chat.type('8 Dec'))).toBe('*Resumed*\n2 × 1 L Fresh milk, morning, from *Tue 8 Dec*.');
    expect(chat.plan.status).toBe('ACTIVE');
    expect(chat.on('2026-12-07')?.status).toBe('SKIPPED');
    expect(chat.on('2026-12-08')?.status).toBe('SCHEDULED');
  });

  it('does not restart a plan the wallet stopped', async () => {
    const chat = new Chat(account({ plans: [plan({ status: 'PAUSED', heldByWallet: true })] }));
    expect(body(await chat.type('resume'))).toContain('top up');
    expect(chat.saves).toBe(0);
  });
});

describe('42:123 Roman Urdu', () => {
  it('skips kal after a typed haan', async () => {
    const chat = new Chat();
    const asked = await chat.type('kal doodh nahi chahiye');
    expect(body(asked)).toContain('Kal (Sun 6 Dec) ki delivery skip kar dein?');
    expect(titles(asked[0])).toEqual(['Haan, skip', 'Nahi']);
    expect(body(await chat.type('Haan'))).toContain('Ho gaya. Kal (Sun 6 Dec) doodh nahi aayega');
    expect(chat.on('2026-12-06')?.status).toBe('SKIPPED');
  });

  it('reports aaj doodh nahi aya', async () => {
    const chat = new Chat();
    const asked = await chat.type('aaj doodh nahi aya');
    expect(chat.tickets).toHaveLength(0);
    expect(body(await chat.type('haan'))).toContain('Ticket *T-0381* khul gaya hai.');
    expect(titles(asked[0])).toHaveLength(2);
  });

  it('never takes a bare yes as a change when the question is open or old', async () => {
    const chat = new Chat();
    expect((await chat.type('yes'))[0]?.kind).toBe('list');
    await chat.type('3 packets');
    expect((await chat.type('yes'))[0]?.kind).toBe('list');
    await chat.type('kal nahi chahiye');
    chat.now = new Date('2026-12-06T10:00:00.000Z');
    await chat.type('haan');
    expect(chat.saves).toBe(0);
  });

  it('answers Urdu script in Urdu', async () => {
    expect(body(await new Chat().type('کل دودھ نہیں چاہیے'))).toContain('ڈیلیوری چھوڑ دیں؟');
  });
});

describe('42:205 cancel', () => {
  it('offers other choices, keeps the reason and leaves the plan to a person', async () => {
    const chat = new Chat();
    const asked = await chat.type('I want to stop my milk');
    expect(titles(asked[0])).toEqual(['Pause for a few days', 'Change quantity', 'Cancel my plan']);
    const why = await chat.tap(asked, 'Cancel my plan');
    expect(body(why)).toBe('Sorry to see you go. Could you tell us why?');
    const done = await chat.tap(why, 'Moving away');
    expect(body(done)).toContain('ticket T-0381');
    expect(chat).toMatchObject({ cancelReason: 'Moving away', state: 'HUMAN', saves: 0 });
    expect(chat.plan.status).toBe('ACTIVE');
  });
});
