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
import { BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { nextStatus, placeholderCount } from './template-rules.js';
const statusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
const content = {
    category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION']),
    variables: z.array(z.string().trim().min(1).max(80)).max(20),
    body: z.string().trim().max(1024),
    buttons: z.array(z.string().trim().min(1).max(25)).max(3),
    metaId: z.string().trim().max(64),
};
const createSchema = z.object({
    name: z
        .string()
        .trim()
        .regex(/^[a-z0-9_]{1,512}$/, 'Use small letters, numbers and underscores'),
    language: z.enum(['EN', 'UR']),
    category: content.category.default('UTILITY'),
    variables: content.variables.default([]),
    body: content.body.default(''),
    buttons: content.buttons.default([]),
    metaId: content.metaId.default(''),
    status: statusSchema.optional(),
    approved: z.boolean().optional(),
});
const updateSchema = z.object({
    category: content.category.optional(),
    variables: content.variables.optional(),
    body: content.body.optional(),
    buttons: content.buttons.optional(),
    metaId: content.metaId.optional(),
    status: statusSchema.optional(),
    approved: z.boolean().optional(),
});
function textList(value) {
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}
let MessageTemplatesController = class MessageTemplatesController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list() {
        const rows = await this.prisma.messageTemplate.findMany({ orderBy: [{ name: 'asc' }, { language: 'asc' }] });
        const used = await this.prisma.message.groupBy({
            by: ['body'],
            where: { direction: 'OUTBOUND', body: { in: rows.map((row) => `[template] ${row.name}`) } },
            _max: { createdAt: true },
        });
        const lastUsed = new Map(used.map((row) => [row.body, row._max.createdAt]));
        return rows.map((row) => view(row, lastUsed.get(`[template] ${row.name}`) ?? null));
    }
    async create(body) {
        const { approved, ...input } = parseBody(createSchema, body);
        const status = input.status ?? (approved ? 'APPROVED' : 'PENDING');
        const row = await this.prisma.messageTemplate.findUnique({
            where: { name_language: { name: input.name, language: input.language } },
            select: { id: true },
        });
        if (row) {
            throw new BadRequestException('There is already a template with this name and language');
        }
        checkBody(input.body, input.variables);
        return view(await this.prisma.messageTemplate.create({ data: { ...input, metaId: input.metaId || null, status, approved: status === 'APPROVED' } }), null);
    }
    async update(id, body, request) {
        const { approved, ...input } = parseBody(updateSchema, body);
        const before = await this.prisma.messageTemplate.findUnique({ where: { id } });
        if (!before) {
            throw new NotFoundException('Template not found');
        }
        request.auditBefore = view(before, null);
        checkBody(input.body ?? before.body ?? '', input.variables ?? textList(before.variables));
        const status = nextStatus({
            current: before.status,
            wanted: input.status ?? (approved === undefined || approved === before.approved ? undefined : approved ? 'APPROVED' : 'PENDING'),
            contentChanged: (input.body !== undefined && input.body !== (before.body ?? '')) ||
                (input.buttons !== undefined && input.buttons.join('\n') !== textList(before.buttons).join('\n')) ||
                (input.category !== undefined && input.category !== before.category),
        });
        return view(await this.prisma.messageTemplate.update({
            where: { id },
            data: { ...input, ...(input.metaId === undefined ? {} : { metaId: input.metaId || null }), status, approved: status === 'APPROVED' },
        }), null);
    }
};
__decorate([
    Get(),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MessageTemplatesController.prototype, "list", null);
__decorate([
    Post(),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], MessageTemplatesController.prototype, "create", null);
__decorate([
    Patch(':id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], MessageTemplatesController.prototype, "update", null);
MessageTemplatesController = __decorate([
    Controller('message-templates'),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], MessageTemplatesController);
export { MessageTemplatesController };
function checkBody(body, variables) {
    if (body.length === 0) {
        return;
    }
    const count = placeholderCount(body);
    if (count === null) {
        throw new BadRequestException('Number the values in order: {{1}}, {{2}}, {{3}}');
    }
    if (count !== variables.length) {
        throw new BadRequestException(`The message uses ${count} values but ${variables.length} are named`);
    }
}
function view(row, usedAt) {
    return {
        id: row.id,
        name: row.name,
        language: row.language,
        category: row.category,
        // Rows from before the review status existed only carry the approved flag.
        status: row.approved ? 'APPROVED' : row.status === 'APPROVED' ? 'PENDING' : row.status,
        approved: row.approved,
        variables: textList(row.variables),
        body: row.body ?? '',
        buttons: textList(row.buttons),
        metaId: row.metaId ?? '',
        lastUsedAt: (usedAt ?? row.lastUsedAt)?.toISOString() ?? null,
    };
}
//# sourceMappingURL=templates.controller.js.map