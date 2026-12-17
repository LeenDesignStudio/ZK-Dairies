import { Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import type { InboundMessage, StatusUpdate } from './parse-webhook.js';
import { normalizePhone } from './phone.js';

export type TemplateLanguage = 'EN' | 'UR';

export interface WhatsAppStore {
  ensureCustomer(phone: string): Promise<string>;
  ensureConversation(customerId: string): Promise<string>;
  insertInbound(message: InboundMessage): Promise<'created' | 'duplicate'>;
  applyStatus(update: StatusUpdate): Promise<void>;
  latestInboundAt(customerId: string): Promise<Date | null>;
  findTemplate(name: string, language: TemplateLanguage): Promise<{ approved: boolean } | null>;
  createOutbound(input: { customerId: string; body: string }): Promise<string>;
  outboundStatus(messageId: string): Promise<string | null>;
  markSent(messageId: string, providerMessageId: string): Promise<void>;
  markFailed(messageId: string): Promise<void>;
}

/** Messages written in our own app are kept in the same thread, but they do not open the 24-hour window. */
export const FROM_WHATSAPP = {
  direction: 'INBOUND',
  OR: [{ providerMessageId: null }, { NOT: { providerMessageId: { startsWith: 'app-' } } }],
} satisfies Prisma.MessageWhereInput;

export function isDuplicateError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** WhatsApp gives whole seconds. A message that just came in takes the clock time, so it sorts after the reply it answers. */
function sentAt(timestamp: number, now: Date): Date {
  const sent = timestamp * 1000;
  return Math.abs(now.getTime() - sent) < 5_000 ? now : new Date(sent);
}

@Injectable()
export class PrismaWhatsAppStore implements WhatsAppStore {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async ensureCustomer(phone: string): Promise<string> {
    const normalized = normalizePhone(phone);
    const existing = await this.prisma.customer.findUnique({ where: { phone: normalized } });
    if (existing) {
      return existing.id;
    }
    try {
      const created = await this.prisma.customer.create({
        data: { name: normalized, phone: normalized, whatsappOptIn: true, language: 'EN' },
      });
      return created.id;
    } catch (error) {
      if (!isDuplicateError(error)) {
        throw error;
      }
      const again = await this.prisma.customer.findUnique({ where: { phone: normalized } });
      if (!again) {
        throw error;
      }
      return again.id;
    }
  }

  async ensureConversation(customerId: string): Promise<string> {
    const existing = await this.prisma.conversation.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) {
      return existing.id;
    }
    const created = await this.prisma.conversation.create({ data: { customerId } });
    return created.id;
  }

  async insertInbound(message: InboundMessage): Promise<'created' | 'duplicate'> {
    const existing = await this.prisma.message.findUnique({ where: { providerMessageId: message.id } });
    if (existing) {
      return 'duplicate';
    }
    const customerId = await this.ensureCustomer(message.from);
    const conversationId = await this.ensureConversation(customerId);
    try {
      await this.prisma.message.create({
        data: {
          conversationId,
          direction: 'INBOUND',
          body: message.body,
          providerMessageId: message.id,
          status: 'DELIVERED',
          createdAt: sentAt(message.timestamp, new Date()),
        },
      });
      return 'created';
    } catch (error) {
      if (isDuplicateError(error)) {
        return 'duplicate';
      }
      throw error;
    }
  }

  async applyStatus(update: StatusUpdate): Promise<void> {
    await this.prisma.message.updateMany({
      where: { providerMessageId: update.id },
      data: { status: update.status },
    });
  }

  async latestInboundAt(customerId: string): Promise<Date | null> {
    const row = await this.prisma.message.findFirst({
      where: { ...FROM_WHATSAPP, conversation: { customerId } },
      orderBy: { createdAt: 'desc' },
    });
    return row?.createdAt ?? null;
  }

  async findTemplate(name: string, language: TemplateLanguage): Promise<{ approved: boolean } | null> {
    return this.prisma.messageTemplate.findUnique({
      where: { name_language: { name, language } },
      select: { approved: true },
    });
  }

  async createOutbound(input: { customerId: string; body: string }): Promise<string> {
    const conversationId = await this.ensureConversation(input.customerId);
    const row = await this.prisma.message.create({
      data: {
        conversationId,
        direction: 'OUTBOUND',
        body: input.body,
        status: 'PENDING',
      },
    });
    return row.id;
  }

  async outboundStatus(messageId: string): Promise<string | null> {
    const row = await this.prisma.message.findUnique({ where: { id: messageId }, select: { status: true } });
    return row?.status ?? null;
  }

  async markSent(messageId: string, providerMessageId: string): Promise<void> {
    await this.prisma.message.update({
      where: { id: messageId },
      data: { providerMessageId, status: 'SENT' },
    });
  }

  async markFailed(messageId: string): Promise<void> {
    await this.prisma.message.update({ where: { id: messageId }, data: { status: 'FAILED' } });
  }
}
