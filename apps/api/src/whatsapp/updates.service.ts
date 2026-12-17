import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { readTopics, type Topic } from '../notify/rules.js';
import { clockLabel } from './dates.js';
import { WhatsAppOutbound } from './outbound.js';
import { unitLabel } from './plan-change.js';
import { firstName, invoiceBody } from './self-service.js';
import { PrismaSelfStore } from './self-service.store.js';
import { Talk } from './talk.js';
import { invoiceRef, receiptRef, rupees, say, type ChatKey, type Voice } from './voice.js';
import { serviceWindowOpen } from './window.js';

const REPEAT_MS = 12 * 60 * 60 * 1000;

const REASONS: Record<string, ChatKey> = {
  nobody_home: 'fail.nobodyHome',
  refused: 'fail.refused',
  wrong_address: 'fail.address',
  gate_closed: 'fail.gate',
  short_stock: 'fail.stock',
  unsafe: 'fail.unsafe',
};

type Person = {
  id: string;
  phone: string;
  language: 'EN' | 'UR';
  whatsappOptIn: boolean;
  notifyPref: { whatsapp: boolean; topics: unknown } | null;
};

function allowed(person: Person, topic: Topic): boolean {
  return person.whatsappOptIn && person.notifyPref?.whatsapp !== false && readTopics(person.notifyPref?.topics)[topic]?.whatsapp !== false;
}

/**
 * Messages the business starts: the rider leaving, a delivery done or failed, a payment confirmed, an
 * invoice ready. Each is sent once. Outside the 24-hour window the approved template carries it, and
 * without one nothing is sent. Every method answers whether a message went out, and never throws.
 */
@Injectable()
export class WhatsAppUpdates {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
    @Inject(PrismaSelfStore) private readonly self: PrismaSelfStore,
  ) {}

  async onTheWay(deliveryId: string, now = new Date()): Promise<boolean> {
    return this.forDelivery(deliveryId, 'OUT', now, async (row, voice) => {
      const arrival = await this.self.arrival(deliveryId, now);
      const eta = arrival?.at ? ` ${say(voice, 'update.eta', { time: clockLabel(arrival.at) })}` : '';
      return `${say(voice, row.rider ? 'update.onTheWay' : 'update.onTheWayPlain', { rider: firstName(row.rider ?? ''), plan: row.plan })}${eta}`;
    });
  }

  async delivered(deliveryId: string, now = new Date()): Promise<boolean> {
    return this.forDelivery(deliveryId, 'DELIVERED', now, async (row, voice) => {
      const photo = row.photoKey ? await this.self.webLink(row.photoKey) : null;
      return [
        say(voice, 'update.delivered', { plan: row.plan, product: row.product, time: clockLabel(row.deliveredAt) }),
        ...(photo ? [`${say(voice, 'update.photo')} ${photo}`] : []),
        say(voice, 'update.wrong'),
      ].join('\n');
    });
  }

  async failed(deliveryId: string, now = new Date()): Promise<boolean> {
    return this.forDelivery(deliveryId, 'FAILED', now, (row, voice) => {
      const reason = REASONS[row.failureReason ?? ''];
      return Promise.resolve(say(voice, reason ? 'update.failedReason' : 'update.failed', { reason: reason ? say(voice, reason) : '' }));
    });
  }

  async paymentConfirmed(paymentId: string, now = new Date()): Promise<boolean> {
    return this.quietly(async () => {
      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: { invoice: true, customer: { include: { notifyPref: true } } },
      });
      if (payment?.status !== 'CONFIRMED') {
        return false;
      }
      const voice: Voice = payment.customer.language === 'UR' ? 'ur' : 'en';
      const method: ChatKey = payment.method === 'CASH' ? 'method.cash' : payment.method === 'BANK_TRANSFER' ? 'method.bank' : 'method.other';
      const settled = payment.invoice?.status === 'PAID' ? ` ${say(voice, 'update.invoicePaid', { invoice: invoiceRef(payment.invoice.number) })}` : '';
      const body = `${say(voice, 'update.payment', { amount: rupees(payment.amount, voice), method: say(voice, method), receipt: receiptRef(payment.number) })}${settled}`;
      return this.send(payment.customer, 'WALLET', 'payment_alert', body, now);
    });
  }

  async invoiceReady(invoiceId: string, now = new Date()): Promise<boolean> {
    return this.quietly(async () => {
      const row = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, include: { customer: { include: { notifyPref: true } } } });
      const account = row ? await this.self.account(row.customer.phone) : null;
      const invoice = account?.invoices.find((item) => item.id === invoiceId);
      if (!row || !account || !invoice) {
        return false;
      }
      const talk = new Talk(row.customer.phone, row.customer.language === 'UR' ? 'ur' : 'en');
      const body = invoiceBody(account, invoice, talk, await this.self.invoiceLink(invoiceId));
      return this.send(row.customer, 'BILLS', 'weekly_invoice', body, now);
    });
  }

  private async forDelivery(deliveryId: string, status: 'OUT' | 'DELIVERED' | 'FAILED', now: Date, write: (row: DeliveryFacts, voice: Voice) => Promise<string>): Promise<boolean> {
    return this.quietly(async () => {
      const row = await this.prisma.delivery.findUnique({
        where: { id: deliveryId },
        include: { rider: true, proof: true, subscription: { include: { product: true, customer: { include: { notifyPref: true } } } } },
      });
      if (row?.status !== status) {
        return false;
      }
      const { customer, product } = row.subscription;
      const facts: DeliveryFacts = {
        plan: `${row.qty} × ${unitLabel(product.unit)}`,
        product: product.name,
        rider: row.rider?.name ?? null,
        deliveredAt: row.proof?.createdAt ?? now,
        photoKey: row.proof?.type === 'PHOTO' ? row.proof.fileId : null,
        failureReason: row.failureReason,
      };
      return this.send(customer, 'DELIVERY', 'delivery_update', await write(facts, customer.language === 'UR' ? 'ur' : 'en'), now);
    });
  }

  private async send(person: Person, topic: Topic, template: string, body: string, now: Date): Promise<boolean> {
    if (!allowed(person, topic)) {
      return false;
    }
    // Template variables cannot hold a line break, so both forms are looked for.
    const line = body.replace(/\s*\n\s*/g, ' ');
    const conversation = { customerId: person.id };
    const since = new Date(now.getTime() - REPEAT_MS);
    const sentBefore = await this.prisma.message.findFirst({
      where: { conversation, direction: 'OUTBOUND', OR: [{ body }, { body: { contains: line } }], createdAt: { gte: since } },
    });
    if (sentBefore) {
      return false;
    }
    const last = await this.prisma.message.findFirst({ where: { conversation, direction: 'INBOUND' }, orderBy: { createdAt: 'desc' } });
    if (serviceWindowOpen(last?.createdAt ?? null, now)) {
      await this.outbound.send({ kind: 'text', to: person.phone, body }, now);
      return true;
    }
    const row = await this.prisma.messageTemplate.findUnique({ where: { name_language: { name: template, language: person.language } } });
    if (!row?.approved) {
      return false;
    }
    const takesText = Array.isArray(row.variables) && row.variables.length === 1;
    const variables = takesText ? [line] : [];
    await this.outbound.send({ kind: 'template', to: person.phone, name: template, language: person.language.toLowerCase(), variables }, now);
    return true;
  }

  private async quietly(work: () => Promise<boolean>): Promise<boolean> {
    try {
      return await work();
    } catch (error) {
      console.error(`WhatsApp update: ${error instanceof Error ? error.message : 'failed'}`);
      return false;
    }
  }
}

type DeliveryFacts = {
  plan: string;
  product: string;
  rider: string | null;
  deliveredAt: Date;
  photoKey: string | null;
  failureReason: string | null;
};
