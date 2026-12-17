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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { t } from '@zk/i18n';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { parseBody } from '../parse.js';
import { PUSH, SMS } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { SEND_BATCH, QUIET_END, QUIET_START, inQuietHours, limitTo, parseClock, parseSendAt, pickChannel, prefFor, referralWhere, templateName, templateValues, winBackWhere, } from './rules.js';
import { segmentFilter } from './segments.js';
const eventSchema = z.object({
    customerId: z.string().trim().min(1),
    event: z.enum(['ORDER', 'DELIVERY', 'WALLET', 'PAYMENT', 'LOW_BALANCE', 'REMINDER']),
    detail: z.string().trim().max(80).optional(),
});
const campaignSchema = z.object({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(['MESSAGE', 'WINBACK', 'REFERRAL']),
    body: z.string().trim().min(1).max(1000),
    segmentId: z.string().trim().min(1).optional(),
    sendAt: z.string().trim().max(40).optional(),
    channels: z.array(z.enum(['PUSH', 'SMS', 'WHATSAPP'])).max(3).optional(),
    templateName: z.string().trim().min(1).max(80).optional(),
    draft: z.boolean().optional(),
});
const reachSchema = z.object({
    kind: z.enum(['MESSAGE', 'WINBACK', 'REFERRAL']),
    segmentId: z.string().trim().min(1).optional(),
    channels: z.array(z.enum(['PUSH', 'SMS', 'WHATSAPP'])).max(3).optional(),
});
const RESULT_DAYS = 7;
const copy = {
    ORDER: { title: 'notify.orderTitle', body: 'notify.orderBody' },
    DELIVERY: { title: 'notify.deliveryTitle', body: 'notify.deliveryBody' },
    WALLET: { title: 'notify.walletTitle', body: 'notify.walletBody' },
    PAYMENT: { title: 'notify.paymentTitle', body: 'notify.paymentBody' },
    LOW_BALANCE: { title: 'notify.lowTitle', body: 'notify.lowBody' },
    REMINDER: { title: 'notify.reminderTitle', body: 'notify.reminderBody' },
    DELAY: { title: 'notify.delayTitle', body: 'notify.delayBody' },
};
let NotifyService = class NotifyService {
    prisma;
    push;
    sms;
    whatsapp;
    constructor(prisma, push, sms, whatsapp) {
        this.prisma = prisma;
        this.push = push;
        this.sms = sms;
        this.whatsapp = whatsapp;
    }
    async campaigns() {
        const rows = await this.prisma.campaign.findMany({
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: { segment: true, notifications: { select: { status: true, channel: true, readAt: true, customerId: true } } },
        });
        return Promise.all(rows.map(async (row) => {
            const sent = row.notifications.filter((note) => note.status === 'SENT');
            const readable = sent.filter((note) => note.channel === 'PUSH');
            return {
                id: row.id,
                name: row.name,
                kind: row.kind,
                status: row.status,
                sendAt: row.sendAt ? row.sendAt.toISOString() : null,
                segment: row.segment?.name ?? null,
                segmentId: row.segmentId,
                body: row.body,
                channels: row.channels,
                templateName: row.templateName,
                sent: sent.length,
                failed: row.notifications.filter((note) => note.status === 'FAILED').length,
                queued: row.notifications.filter((note) => note.status === 'QUEUED').length,
                read: readable.filter((note) => note.readAt !== null).length,
                readable: readable.length,
                result: await this.outcome(row.kind, row.sendAt ?? row.createdAt, sent.flatMap((note) => (note.customerId ? [note.customerId] : []))),
            };
        }));
    }
    /** Approved WhatsApp templates, one line per name with the languages it is approved in. */
    async templates() {
        const rows = await this.prisma.messageTemplate.findMany({ where: { approved: true }, orderBy: [{ name: 'asc' }, { language: 'asc' }] });
        const byName = new Map();
        for (const row of rows) {
            const line = byName.get(row.name) ?? { name: row.name, languages: [], body: row.body };
            line.languages.push(row.language);
            byName.set(row.name, line);
        }
        return [...byName.values()];
    }
    /** How many people each channel would reach. Nothing is sent. */
    async reach(query) {
        const input = parseBody(reachSchema, query);
        const where = await this.audience(input.kind, input.segmentId);
        const customers = await this.prisma.customer.findMany({
            where,
            select: { whatsappOptIn: true, notifyPref: true, _count: { select: { deviceTokens: true } } },
        });
        const reach = { push: 0, sms: 0, whatsapp: 0, none: 0, total: customers.length };
        for (const customer of customers) {
            const pref = prefFor(prefOf({ ...customer, deviceTokens: customer._count.deviceTokens > 0 ? [{ token: '' }] : [] }), customer.notifyPref?.topics, 'CAMPAIGN');
            const channel = pickChannel(limitTo(pref, input.channels ?? []));
            reach[channel === 'PUSH' ? 'push' : channel === 'SMS' ? 'sms' : channel === 'WHATSAPP' ? 'whatsapp' : 'none'] += 1;
        }
        return reach;
    }
    async create(body, now = new Date()) {
        const { data, future } = await this.campaignData(body, now);
        const campaign = await this.prisma.campaign.create({ data });
        if (data.status === 'DRAFT' && !future && !isDraft(body)) {
            await this.fanOut(campaign.id, now);
        }
        return { id: campaign.id };
    }
    /** Change a campaign that has not gone out. Saving it without the draft flag schedules or sends it. */
    async update(id, body, now = new Date()) {
        const campaign = await this.prisma.campaign.findUnique({ where: { id }, include: { _count: { select: { notifications: true } } } });
        if (!campaign) {
            throw new NotFoundException('Not found');
        }
        if (campaign.status === 'SENT' || campaign._count.notifications > 0) {
            throw new BadRequestException('This campaign has already gone out');
        }
        const { data, future } = await this.campaignData(body, now);
        await this.prisma.campaign.update({ where: { id }, data });
        if (data.status === 'DRAFT' && !future && !isDraft(body)) {
            await this.fanOut(id, now);
        }
        return { id };
    }
    async campaignData(body, now) {
        const input = parseBody(campaignSchema, body);
        const draft = input.draft === true;
        if (input.kind === 'MESSAGE' && !input.segmentId && !draft) {
            throw new BadRequestException('Choose a segment');
        }
        const sendAt = input.sendAt ? parseSendAt(input.sendAt) : null;
        if (input.sendAt && !sendAt) {
            throw new BadRequestException('Enter a send time');
        }
        if (input.kind === 'MESSAGE' && input.segmentId) {
            const segment = await this.prisma.segment.findUnique({ where: { id: input.segmentId } });
            if (!segment) {
                throw new NotFoundException('Not found');
            }
        }
        if (input.templateName) {
            const approved = await this.prisma.messageTemplate.count({ where: { name: input.templateName, approved: true } });
            if (approved === 0) {
                throw new BadRequestException('Template is not approved');
            }
        }
        const future = sendAt !== null && sendAt.getTime() > now.getTime();
        return {
            future,
            data: {
                name: input.name,
                kind: input.kind,
                body: input.body,
                segmentId: input.kind === 'MESSAGE' ? (input.segmentId ?? null) : null,
                sendAt,
                status: future && !draft ? 'SCHEDULED' : 'DRAFT',
                ...(input.channels ? { channels: input.channels } : {}),
                ...(input.templateName ? { templateName: input.templateName } : {}),
            },
        };
    }
    async audience(kind, segmentId) {
        if (kind === 'WINBACK') {
            return winBackWhere();
        }
        if (kind === 'REFERRAL') {
            return referralWhere();
        }
        const segment = segmentId ? await this.prisma.segment.findUnique({ where: { id: segmentId } }) : null;
        return segmentFilter(this.prisma, segment?.rule);
    }
    async outcome(kind, from, customerIds) {
        if (customerIds.length === 0) {
            return 0;
        }
        const window = { gte: from, lte: new Date(from.getTime() + RESULT_DAYS * 24 * 60 * 60 * 1000) };
        if (kind === 'REFERRAL') {
            return this.prisma.referral.count({ where: { referrerId: { in: customerIds }, referee: { is: { createdAt: window } } } });
        }
        if (kind === 'WINBACK') {
            const rows = await this.prisma.subscriptionChange.findMany({
                where: { status: 'ACTIVE', createdAt: window, subscription: { customerId: { in: customerIds } } },
                select: { subscription: { select: { customerId: true } } },
            });
            return new Set(rows.map((row) => row.subscription.customerId)).size;
        }
        return this.prisma.wallet.count({
            where: { customerId: { in: customerIds }, topUps: { some: { status: 'CONFIRMED', createdAt: window } } },
        });
    }
    async run(now = new Date()) {
        const quiet = await this.quiet(now);
        if (quiet) {
            return { sent: 0 };
        }
        const due = await this.prisma.campaign.findMany({
            where: { status: 'SCHEDULED', OR: [{ sendAt: null }, { sendAt: { lte: now } }] },
        });
        for (const campaign of due) {
            const existing = await this.prisma.notification.count({ where: { campaignId: campaign.id } });
            if (existing === 0) {
                await this.fanOut(campaign.id, now);
            }
        }
        const queued = await this.prisma.notification.findMany({ where: { status: 'QUEUED' }, orderBy: { id: 'asc' }, take: SEND_BATCH });
        let sent = 0;
        for (const row of queued) {
            const status = await this.dispatchStored(row, now);
            if (status === 'SENT') {
                sent += 1;
            }
        }
        const waiting = await this.prisma.notification.findMany({
            where: { status: 'QUEUED', campaignId: { not: null } },
            select: { campaignId: true },
        });
        const held = new Set(waiting.map((row) => row.campaignId));
        for (const campaign of due) {
            if (!held.has(campaign.id)) {
                await this.prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'SENT' } });
            }
        }
        return { sent };
    }
    event(body, now = new Date()) {
        const input = parseBody(eventSchema, body);
        return this.sendEvent({ customerId: input.customerId, event: input.event, detail: input.detail, now });
    }
    /** `chat` is a fuller WhatsApp message for the same event. It is tried before SMS and answers whether it went out. */
    async sendEvent(input) {
        const now = input.now ?? new Date();
        const customer = await this.loadOne(input.customerId);
        if (!customer) {
            return { id: '', status: 'FAILED' };
        }
        const locale = customer.language === 'UR' ? 'ur' : 'en';
        const text = copy[input.event];
        const detail = input.detail?.trim() ?? '';
        const body = detail.length > 0 ? `${t(locale, text.body)} ${detail}` : t(locale, text.body);
        const saved = await this.deliver({
            customer,
            event: input.event,
            title: t(locale, text.title),
            body,
            campaignId: null,
            now,
            chat: input.chat,
        });
        return saved;
    }
    async fanOut(campaignId, now) {
        const campaign = await this.prisma.campaign.findUnique({ where: { id: campaignId }, include: { segment: true } });
        if (!campaign) {
            return;
        }
        const kind = campaignKind(campaign.kind);
        const where = kind === 'MESSAGE' ? await segmentFilter(this.prisma, campaign.segment?.rule, now) : await this.audience(kind, null);
        let cursor;
        for (;;) {
            const customers = await this.prisma.customer.findMany({
                where,
                orderBy: { id: 'asc' },
                take: SEND_BATCH,
                ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
                include: {
                    notifyPref: true,
                    deviceTokens: { select: { token: true } },
                    referralsMade: { where: { refereeId: null }, select: { code: true }, take: 1 },
                },
            });
            if (customers.length === 0) {
                break;
            }
            for (const customer of customers) {
                const code = customer.referralsMade[0]?.code;
                const body = kind === 'REFERRAL' && code ? `${campaign.body} ${code}` : campaign.body;
                await this.deliver({ customer, event: 'CAMPAIGN', title: campaign.name, body, campaignId: campaign.id, now, channels: campaign.channels, templateName: campaign.templateName });
            }
            const last = customers[customers.length - 1];
            if (!last || customers.length < SEND_BATCH) {
                break;
            }
            cursor = last.id;
        }
        const quiet = await this.quiet(now);
        const waiting = await this.prisma.notification.count({ where: { campaignId: campaign.id, status: 'QUEUED' } });
        await this.prisma.campaign.update({
            where: { id: campaign.id },
            data: { status: quiet || waiting > 0 ? 'SCHEDULED' : 'SENT' },
        });
    }
    async deliver(input) {
        const picked = pickChannel(limitTo(prefFor(prefOf(input.customer), input.customer.notifyPref?.topics, input.event), input.channels ?? []));
        const quiet = picked !== null && (await this.quiet(input.now));
        const chatted = picked !== 'PUSH' && !quiet && input.chat !== undefined && (await input.chat());
        const channel = chatted ? 'WHATSAPP' : picked;
        const status = chatted ? 'SENT' : channel === null ? 'FAILED' : quiet ? 'QUEUED' : await this.send(input.customer, channel, input.event, input.title, input.body, input.now, input.templateName);
        const saved = await this.prisma.notification.create({
            data: {
                customerId: input.customer.id,
                campaignId: input.campaignId,
                channel,
                event: input.event,
                title: input.title,
                body: input.body,
                status,
            },
        });
        return { id: saved.id, status };
    }
    async dispatchStored(row, now) {
        if (!row.customerId || !isChannel(row.channel)) {
            await this.prisma.notification.update({ where: { id: row.id }, data: { status: 'FAILED' } });
            return 'FAILED';
        }
        const customer = await this.loadOne(row.customerId);
        const event = isEvent(row.event) ? row.event : 'CAMPAIGN';
        const campaign = row.campaignId ? await this.prisma.campaign.findUnique({ where: { id: row.campaignId }, select: { channels: true, templateName: true } }) : null;
        const allowed = customer ? pickChannel(limitTo(prefFor(prefOf(customer), customer.notifyPref?.topics, event), campaign?.channels ?? [])) : null;
        if (!customer || allowed !== row.channel) {
            await this.prisma.notification.update({ where: { id: row.id }, data: { status: 'FAILED' } });
            return 'FAILED';
        }
        const status = await this.send(customer, row.channel, event, row.title, row.body, now, campaign?.templateName);
        await this.prisma.notification.update({ where: { id: row.id }, data: { status } });
        return status;
    }
    async send(customer, channel, event, title, body, now, template) {
        try {
            if (channel === 'PUSH') {
                let delivered = false;
                for (const device of customer.deviceTokens) {
                    await this.push.send({ token: device.token, title, body });
                    delivered = true;
                }
                return delivered ? 'SENT' : 'FAILED';
            }
            if (channel === 'SMS') {
                await this.sms.send({ to: customer.phone, body });
                return 'SENT';
            }
            const locale = customer.language === 'UR' ? 'ur' : 'en';
            const name = template ?? templateName(event);
            const stored = template ? await this.prisma.messageTemplate.findFirst({ where: { name: template, language: customer.language } }) : null;
            const variables = stored ? templateValues(stored.variables, customer.name.split(' ')[0] ?? customer.name, body) : [body];
            await this.whatsapp.send({ kind: 'template', to: customer.phone, name, language: locale, variables }, now);
            return 'SENT';
        }
        catch (error) {
            console.error(`Notify ${channel}: ${error instanceof Error ? error.message : 'failed'}`);
            return 'FAILED';
        }
    }
    async quiet(now) {
        const start = await this.clock('notify.quietStart', QUIET_START);
        const end = await this.clock('notify.quietEnd', QUIET_END);
        return inQuietHours(now, start, end);
    }
    async clock(key, fallback) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        return typeof row?.value === 'string' && parseClock(row.value) !== null ? row.value : fallback;
    }
    loadOne(id) {
        return this.prisma.customer.findUnique({
            where: { id },
            include: {
                notifyPref: true,
                deviceTokens: { select: { token: true } },
                referralsMade: { where: { refereeId: null }, select: { code: true }, take: 1 },
            },
        });
    }
};
NotifyService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(PUSH)),
    __param(2, Inject(SMS)),
    __param(3, Inject(WhatsAppOutbound)),
    __metadata("design:paramtypes", [PrismaClient, Object, Object, WhatsAppOutbound])
], NotifyService);
export { NotifyService };
function prefOf(customer) {
    return {
        push: customer.notifyPref?.push ?? true,
        sms: customer.notifyPref?.sms ?? true,
        whatsapp: customer.notifyPref?.whatsapp ?? true,
        whatsappOptIn: customer.whatsappOptIn,
        hasPushToken: customer.deviceTokens.length > 0,
    };
}
function campaignKind(value) {
    if (value === 'WINBACK' || value === 'REFERRAL') {
        return value;
    }
    return 'MESSAGE';
}
function isChannel(value) {
    return value === 'PUSH' || value === 'SMS' || value === 'WHATSAPP';
}
function isEvent(value) {
    return value === 'ORDER' || value === 'DELIVERY' || value === 'WALLET' || value === 'PAYMENT' || value === 'LOW_BALANCE' || value === 'REMINDER' || value === 'DELAY' || value === 'CAMPAIGN';
}
function isDraft(body) {
    return typeof body === 'object' && body !== null && 'draft' in body && body.draft === true;
}
//# sourceMappingURL=notify.service.js.map