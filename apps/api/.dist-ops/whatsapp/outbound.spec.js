import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { WhatsAppOutbound as Outbound } from './outbound.js';
import { SERVICE_WINDOW_MS } from './window.js';
class MemoryStore {
    lastInbound = null;
    templates = new Map();
    outbound = [];
    ensureCustomer() {
        return Promise.resolve('customer');
    }
    ensureConversation() {
        return Promise.resolve('conversation');
    }
    insertInbound() {
        return Promise.resolve('created');
    }
    applyStatus(_update) {
        return Promise.resolve();
    }
    latestInboundAt() {
        return Promise.resolve(this.lastInbound);
    }
    findTemplate(name, language) {
        const approved = this.templates.get(`${name}:${language}`);
        return Promise.resolve(approved === undefined ? null : { approved });
    }
    createOutbound(input) {
        const id = `out_${this.outbound.length + 1}`;
        this.outbound.push({ id, body: input.body });
        return Promise.resolve(id);
    }
    outboundStatus() {
        return Promise.resolve('PENDING');
    }
    markSent() {
        return Promise.resolve();
    }
    markFailed() {
        return Promise.resolve();
    }
}
function jobsOf() {
    const sent = [];
    return {
        sent,
        jobs: {
            enqueue(job) {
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
        await expect(outbound.send({ kind: 'text', to: '+923001112222', body: 'Too late' }, now)).rejects.toThrow(/Outside the 24-hour window/);
        expect(sent).toHaveLength(1);
    });
    it('allows an approved template outside the window and rejects an unapproved one', async () => {
        const store = new MemoryStore();
        const { jobs, sent } = jobsOf();
        const outbound = new Outbound(store, jobs);
        store.lastInbound = null;
        store.templates.set('invoice_ready:EN', true);
        const template = {
            kind: 'template',
            to: '+923001112222',
            name: 'invoice_ready',
            language: 'en',
            variables: ['1200'],
        };
        await expect(outbound.send(template, now)).resolves.toMatchObject({ messageId: 'out_1' });
        await expect(outbound.send({ ...template, name: 'not_approved' }, now)).rejects.toBeInstanceOf(BadRequestException);
        expect(sent.map((job) => job.payload.kind)).toEqual(['template']);
    });
});
