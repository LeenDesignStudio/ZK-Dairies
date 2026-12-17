import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { WhatsAppOutbound as OutboundPayload } from '../providers/types.js';
import { normalizePhone } from './phone.js';
import type { WhatsAppStore } from './store.js';
import { PrismaWhatsAppStore } from './store.js';
import { serviceWindowOpen, templateLanguage } from './window.js';

export type OutboundJob = {
  messageId: string;
  payload: OutboundPayload;
};

export interface OutboundJobs {
  enqueue(job: OutboundJob): Promise<void>;
}

export const OUTBOUND_JOBS = Symbol('OUTBOUND_JOBS');

const WINDOW_CLOSED = 'Outside the 24-hour window; only an approved template can be sent';

function describe(input: OutboundPayload): string {
  switch (input.kind) {
    case 'text':
    case 'buttons':
    case 'list':
    case 'flow':
      return input.body;
    case 'template':
      // The wording goes into the inbox too, so staff can read what the customer got.
      return [`[template] ${input.name}`, ...input.variables].join('\n');
  }
}

function assertShape(input: OutboundPayload): void {
  if (input.kind === 'buttons' && (input.buttons.length < 1 || input.buttons.length > 3)) {
    throw new BadRequestException('A button message needs 1 to 3 buttons');
  }
  if (input.kind === 'buttons' && input.buttons.some((button) => button.title.length > 20)) {
    throw new BadRequestException('Button titles can be at most 20 characters');
  }
  if (input.kind === 'list' && input.button.length > 20) {
    throw new BadRequestException('The list button can be at most 20 characters');
  }
}

@Injectable()
export class WhatsAppOutbound {
  constructor(
    @Inject(PrismaWhatsAppStore) private readonly store: WhatsAppStore,
    @Inject(OUTBOUND_JOBS) private readonly jobs: OutboundJobs,
  ) {}

  async send(input: OutboundPayload, now = new Date()): Promise<{ messageId: string }> {
    assertShape(input);
    const phone = normalizePhone(input.to);
    const customerId = await this.store.ensureCustomer(phone);
    if (input.kind === 'template') {
      const language = templateLanguage(input.language);
      const template = language ? await this.store.findTemplate(input.name, language) : null;
      if (!template?.approved) {
        throw new BadRequestException('Template is not approved');
      }
    } else {
      const lastInbound = await this.store.latestInboundAt(customerId);
      if (!serviceWindowOpen(lastInbound, now)) {
        throw new BadRequestException(WINDOW_CLOSED);
      }
    }
    const messageId = await this.store.createOutbound({ customerId, body: describe(input) });
    await this.jobs.enqueue({ messageId, payload: { ...input, to: phone } });
    return { messageId };
  }
}
