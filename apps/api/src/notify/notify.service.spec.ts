import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PushProvider, SmsProvider } from '../providers/types.js';
import type { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { NotifyService } from './notify.service.js';

type Note = { id: string; customerId: string | null; campaignId: string | null; channel: string | null; event: string | null; title: string; body: string; status: string };
type Campaign = { id: string; name: string; kind: string; body: string; segmentId: string | null; sendAt: Date | null; status: string; segment?: { rule: unknown } | null };

function harness() {
  const notes: Note[] = [];
  const campaigns: Campaign[] = [];
  const pushes: string[] = [];
  const texts: string[] = [];
  const templates: string[] = [];
  const customer = {
    id: 'cus_1',
    phone: '+923001110001',
    language: 'EN' as const,
    whatsappOptIn: true,
    status: 'ACTIVE' as const,
    notifyPref: { push: true, sms: true, whatsapp: true },
    deviceTokens: [{ token: 'device-1' }],
    referralsMade: [{ code: 'ZK1234' }],
  };
  const prisma = {
    setting: { findUnique: async () => null },
    customer: {
      findUnique: async () => customer,
      findMany: async () => [customer],
    },
    segment: { findUnique: async () => ({ id: 'seg_1', rule: { status: 'PAUSED' } }) },
    campaign: {
      create: async ({ data }: { data: Omit<Campaign, 'id'> }) => {
        const row = { id: 'cmp_1', ...data };
        campaigns.push(row);
        return row;
      },
      findUnique: async () => campaigns[0] ?? null,
      findMany: async () => campaigns,
      update: async ({ data }: { data: { status: string } }) => {
        const row = campaigns[0];
        if (row) {
          row.status = data.status;
        }
        return row;
      },
    },
    notification: {
      create: async ({ data }: { data: Omit<Note, 'id'> }) => {
        const row = { id: `note_${notes.length + 1}`, ...data };
        notes.push(row);
        return row;
      },
      count: async ({ where }: { where: { campaignId?: string; status?: string } }) =>
        notes.filter((note) => (where.campaignId === undefined || note.campaignId === where.campaignId) && (where.status === undefined || note.status === where.status)).length,
      findMany: async ({ where }: { where?: { status?: string } }) => notes.filter((note) => !where?.status || note.status === where.status),
      update: async ({ where, data }: { where: { id: string }; data: { status: string } }) => {
        const row = notes.find((note) => note.id === where.id);
        if (row) {
          row.status = data.status;
        }
        return row;
      },
    },
  };
  const push: PushProvider = { name: 'fake', send: async (input) => { pushes.push(input.token); return { id: 'push' }; } };
  const sms: SmsProvider = { name: 'fake', send: async (input) => { texts.push(input.to); return { id: 'sms' }; } };
  const whatsapp = { send: async (input: { name?: string }) => { templates.push(input.name ?? ''); return { messageId: 'wa' }; } };
  const service = new NotifyService(prisma as never, push, sms, whatsapp as unknown as WhatsAppOutbound);
  return { service, notes, campaigns, pushes, texts, templates, customer };
}

describe('notifications', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sends push when a device is allowed and holds the same event during quiet hours', async () => {
    const day = harness();
    const sent = await day.service.sendEvent({ customerId: 'cus_1', event: 'ORDER', now: new Date('2026-06-01T07:00:00.000Z') });
    expect(sent.status).toBe('SENT');
    expect(day.pushes).toEqual(['device-1']);
    expect(day.texts).toHaveLength(0);
    expect(day.templates).toHaveLength(0);

    const night = harness();
    const held = await night.service.sendEvent({ customerId: 'cus_1', event: 'DELIVERY', detail: 'DELIVERED', now: new Date('2026-01-01T16:00:00.000Z') });
    expect(held.status).toBe('QUEUED');
    expect(night.pushes).toHaveLength(0);
    const flushed = await night.service.run(new Date('2026-06-01T07:00:00.000Z'));
    expect(flushed.sent).toBe(1);
    expect(night.notes[0]?.status).toBe('SENT');
  });

  it('does not send when every channel is off, and uses an approved WhatsApp template when that is the only channel', async () => {
    const off = harness();
    off.customer.notifyPref = { push: false, sms: false, whatsapp: false };
    const missed = await off.service.sendEvent({ customerId: 'cus_1', event: 'PAYMENT', now: new Date('2026-06-01T07:00:00.000Z') });
    expect(missed.status).toBe('FAILED');
    expect(off.pushes).toHaveLength(0);

    const chat = harness();
    chat.customer.notifyPref = { push: false, sms: false, whatsapp: true };
    chat.customer.deviceTokens = [];
    const sent = await chat.service.sendEvent({ customerId: 'cus_1', event: 'WALLET', now: new Date('2026-06-01T07:00:00.000Z') });
    expect(sent.status).toBe('SENT');
    expect(chat.templates).toEqual(['wallet_alert']);
  });

  it('schedules a win-back and sends a referral code once', async () => {
    const { service, notes, campaigns, pushes } = harness();
    const later = await service.create(
      { name: 'Come back', kind: 'WINBACK', body: 'We saved your milk' },
      new Date('2026-01-01T16:00:00.000Z'),
    );
    expect(later).toEqual({ id: 'cmp_1' });
    expect(campaigns[0]?.status).toBe('SCHEDULED');
    expect(notes[0]?.status).toBe('QUEUED');
    expect(pushes).toHaveLength(0);

    await service.run(new Date('2026-06-01T07:00:00.000Z'));
    expect(notes[0]?.status).toBe('SENT');
    expect(pushes).toHaveLength(1);

    const referral = harness();
    await referral.service.create(
      { name: 'Share', kind: 'REFERRAL', body: 'Share your code' },
      new Date('2026-06-01T07:00:00.000Z'),
    );
    expect(referral.notes[0]?.body).toBe('Share your code ZK1234');
    expect(referral.campaigns[0]?.status).toBe('SENT');
    await referral.service.run(new Date('2026-06-01T08:00:00.000Z'));
    expect(referral.pushes).toHaveLength(1);
  });

  it('queues every matching customer in batches instead of stopping at 500', async () => {
    const people = Array.from({ length: 250 }, (_, index) => ({
      id: `cus_${String(index).padStart(3, '0')}`,
      phone: `+92300${String(index).padStart(7, '0')}`,
      language: 'EN' as const,
      whatsappOptIn: false,
      status: 'ACTIVE' as const,
      notifyPref: { push: false, sms: true, whatsapp: false },
      deviceTokens: [],
      referralsMade: [],
    }));
    const notes: { id: string; customerId: string }[] = [];
    const campaigns: { id: string; name: string; kind: string; body: string; segmentId: null; sendAt: null; status: string }[] = [];
    const prisma = {
      setting: { findUnique: async () => null },
      customer: {
        findMany: async (args: { take: number; cursor?: { id: string }; skip?: number }) => {
          const start = args.cursor ? people.findIndex((person) => person.id === args.cursor?.id) + (args.skip ?? 0) : 0;
          return people.slice(start, start + args.take);
        },
      },
      campaign: {
        create: async ({ data }: { data: Omit<(typeof campaigns)[number], 'id'> }) => {
          const row = { id: 'cmp_batch', ...data };
          campaigns.push(row);
          return row;
        },
        findUnique: async () => campaigns[0] ?? null,
        update: async ({ data }: { data: { status: string } }) => {
          const row = campaigns[0];
          if (row) {
            row.status = data.status;
          }
          return row;
        },
      },
      notification: {
        create: async ({ data }: { data: { customerId: string } }) => {
          const row = { id: `note_${notes.length + 1}`, customerId: data.customerId };
          notes.push(row);
          return row;
        },
        count: async () => notes.filter(() => false).length,
      },
    };
    const sms: SmsProvider = { name: 'fake', send: async () => ({ id: 'sms' }) };
    const push: PushProvider = { name: 'fake', send: async () => ({ id: 'push' }) };
    const service = new NotifyService(prisma as never, push, sms, { send: async () => ({ messageId: 'wa' }) } as unknown as WhatsAppOutbound);
    await service.create({ name: 'All', kind: 'WINBACK', body: 'Milk is waiting' }, new Date('2026-06-01T07:00:00.000Z'));
    expect(notes).toHaveLength(250);
    expect(campaigns[0]?.status).toBe('SENT');
  });

  it('sends the fuller chat message instead of SMS, and never beside a push', async () => {
    const { service, notes, texts, pushes, customer } = harness();
    const now = new Date('2026-12-07T07:00:00.000Z');
    const chat = vi.fn(async () => true);
    await service.sendEvent({ customerId: 'cus_1', event: 'DELIVERY', now, chat });
    expect(chat).not.toHaveBeenCalled();
    expect(pushes).toHaveLength(1);
    customer.deviceTokens = [];
    await service.sendEvent({ customerId: 'cus_1', event: 'DELIVERY', now, chat });
    expect(texts).toHaveLength(0);
    expect(notes.at(-1)).toMatchObject({ channel: 'WHATSAPP', status: 'SENT' });
    await service.sendEvent({ customerId: 'cus_1', event: 'DELIVERY', now, chat: async () => false });
    expect(texts).toHaveLength(1);
  });
});
