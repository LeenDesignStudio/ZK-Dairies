import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { WhatsAppOutbound } from '../providers/types.js';
import { WhatsAppOutbound as Outbound } from './outbound.js';
import type { OutboundJob, OutboundJobs } from './outbound.js';
import type { StatusUpdate } from './parse-webhook.js';
import type { TemplateLanguage, WhatsAppStore } from './store.js';
import { SERVICE_WINDOW_MS } from './window.js';

class MemoryStore implements WhatsAppStore {
  lastInbound: Date | null = null;
  templates = new Map<string, boolean>();
  outbound: { id: string; body: string }[] = [];

  ensureCustomer(): Promise<string> {
    return Promise.resolve('customer');
  }
  ensureConversation(): Promise<string> {
    return Promise.resolve('conversation');
  }
  insertInbound(): Promise<'created' | 'duplicate'> {
    return Promise.resolve('created');
  }
  applyStatus(_update: StatusUpdate): Promise<void> {
    return Promise.resolve();
  }
  latestInboundAt(): Promise<Date | null> {
    return Promise.resolve(this.lastInbound);
  }
  findTemplate(name: string, language: TemplateLanguage): Promise<{ approved: boolean } | null> {
    const approved = this.templates.get(`${name}:${language}`);
    return Promise.resolve(approved === undefined ? null : { approved });
  }
  createOutbound(input: { customerId: string; body: string }): Promise<string> {
    const id = `out_${this.outbound.length + 1}`;
    this.outbound.push({ id, body: input.body });
    return Promise.resolve(id);
  }
  outboundStatus(): Promise<string | null> {
    return Promise.resolve('PENDING');
  }
  markSent(): Promise<void> {
    return Promise.resolve();
  }
  markFailed(): Promise<void> {
    return Promise.resolve();
  }
}

function jobsOf(): { jobs: OutboundJobs; sent: OutboundJob[] } {
  const sent: OutboundJob[] = [];
  return {
    sent,
    jobs: {
      enqueue(job: OutboundJob) {
        sent.push(job);
        return Promise.resolve();
      },
    },
  };
}

describe('outbound 24-hour rule', () => {
  const now = new Date('2026-03-02T12:00:00.000Z');

  it('sends free text inside the window and refuses it once the window has closed', async () => {
    const store = new MemoryStore();
    const { jobs, sent } = jobsOf();
    const outbound = new Outbound(store, jobs);
    store.lastInbound = new Date(now.getTime() - SERVICE_WINDOW_MS + 1);
    await expect(outbound.send({ kind: 'text', to: '923001112222', body: 'On the way' }, now)).resolves.toEqual({
      messageId: 'out_1',
    });
    expect(sent).toHaveLength(1);

    store.lastInbound = new Date(now.getTime() - SERVICE_WINDOW_MS);
    await expect(outbound.send({ kind: 'text', to: '+923001112222', body: 'Too late' }, now)).rejects.toThrow(
      /Outside the 24-hour window/,
    );
    expect(sent).toHaveLength(1);
  });

  it('allows an approved template outside the window and rejects an unapproved one', async () => {
    const store = new MemoryStore();
    const { jobs, sent } = jobsOf();
    const outbound = new Outbound(store, jobs);
    store.lastInbound = null;
    store.templates.set('invoice_ready:EN', true);
    const template: WhatsAppOutbound = {
      kind: 'template',
      to: '+923001112222',
      name: 'invoice_ready',
      language: 'en',
      variables: ['1200'],
    };
    await expect(outbound.send(template, now)).resolves.toMatchObject({ messageId: 'out_1' });
    await expect(
      outbound.send({ ...template, name: 'not_approved' }, now),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(sent.map((job) => job.payload.kind)).toEqual(['template']);
  });
});
