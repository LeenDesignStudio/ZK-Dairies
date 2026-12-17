var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { normalizePhone } from './phone.js';
/** Messages written in our own app are kept in the same thread, but they do not open the 24-hour window. */
export const FROM_WHATSAPP = {
    direction: 'INBOUND',
    OR: [{ providerMessageId: null }, { NOT: { providerMessageId: { startsWith: 'app-' } } }],
};
export function isDuplicateError(error) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
/** WhatsApp gives whole seconds. A message that just came in takes the clock time, so it sorts after the reply it answers. */
function sentAt(timestamp, now) {
    const sent = timestamp * 1000;
    return Math.abs(now.getTime() - sent) < 5_000 ? now : new Date(sent);
}
let PrismaWhatsAppStore = class PrismaWhatsAppStore {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async ensureCustomer(phone) {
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
        }
        catch (error) {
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
    async ensureConversation(customerId) {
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
    async insertInbound(message) {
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
        }
        catch (error) {
            if (isDuplicateError(error)) {
                return 'duplicate';
            }
            throw error;
        }
    }
    async applyStatus(update) {
        await this.prisma.message.updateMany({
            where: { providerMessageId: update.id },
            data: { status: update.status },
        });
    }
    async latestInboundAt(customerId) {
        const row = await this.prisma.message.findFirst({
            where: { ...FROM_WHATSAPP, conversation: { customerId } },
            orderBy: { createdAt: 'desc' },
        });
        return row?.createdAt ?? null;
    }
    async findTemplate(name, language) {
        return this.prisma.messageTemplate.findUnique({
            where: { name_language: { name, language } },
            select: { approved: true },
        });
    }
    async createOutbound(input) {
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
    async outboundStatus(messageId) {
        const row = await this.prisma.message.findUnique({ where: { id: messageId }, select: { status: true } });
        return row?.status ?? null;
    }
    async markSent(messageId, providerMessageId) {
        await this.prisma.message.update({
            where: { id: messageId },
            data: { providerMessageId, status: 'SENT' },
        });
    }
    async markFailed(messageId) {
        await this.prisma.message.update({ where: { id: messageId }, data: { status: 'FAILED' } });
    }
};
PrismaWhatsAppStore = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], PrismaWhatsAppStore);
export { PrismaWhatsAppStore };
//# sourceMappingURL=store.js.map