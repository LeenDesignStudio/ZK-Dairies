import { Inject, Injectable, NotFoundException } from '@nestjs/common';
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

export function isDuplicateError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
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
          createdAt: new Date(message.timestamp * 1000),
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
      where: { direction: 'INBOUND', conversation: { customerId } },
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

  listTemplates(): Promise<
    { id: string; name: string; language: 'EN' | 'UR'; variables: Prisma.JsonValue; approved: boolean }[]
  > {
    return this.prisma.messageTemplate.findMany({
      orderBy: [{ name: 'asc' }, { language: 'asc' }],
      select: { id: true, name: true, language: true, variables: true, approved: true },
    });
  }

  saveTemplate(input: {
    name: string;
    language: 'EN' | 'UR';
    variables: string[];
    approved: boolean;
  }): Promise<{ id: string; name: string; language: 'EN' | 'UR'; variables: Prisma.JsonValue; approved: boolean }> {
    const data = { variables: input.variables, approved: input.approved };
    return this.prisma.messageTemplate.upsert({
      where: { name_language: { name: input.name, language: input.language } },
      create: { name: input.name, language: input.language, ...data },
      update: data,
      select: { id: true, name: true, language: true, variables: true, approved: true },
    });
  }

  async updateTemplate(
    id: string,
    input: { variables?: string[]; approved?: boolean },
  ): Promise<{ id: string; name: string; language: 'EN' | 'UR'; variables: Prisma.JsonValue; approved: boolean }> {
    try {
      return await this.prisma.messageTemplate.update({
        where: { id },
        data: {
          ...(input.variables ? { variables: input.variables } : {}),
          ...(input.approved === undefined ? {} : { approved: input.approved }),
        },
        select: { id: true, name: true, language: true, variables: true, approved: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Template not found');
      }
      throw error;
    }
  }
}
