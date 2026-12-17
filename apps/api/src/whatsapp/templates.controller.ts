import { BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { PrismaClient, type Prisma } from '@zk/db';
import { z } from 'zod';
import type { WriteRequest } from '../auth/audit.interceptor.js';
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

export type TemplateView = {
  id: string;
  name: string;
  language: 'EN' | 'UR';
  category: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approved: boolean;
  variables: string[];
  body: string;
  buttons: string[];
  metaId: string;
  lastUsedAt: string | null;
};

type Stored = Prisma.MessageTemplateGetPayload<object>;

function textList(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

@Controller('message-templates')
export class MessageTemplatesController {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  @Get()
  @RequirePermission('support.read')
  async list(): Promise<TemplateView[]> {
    const rows = await this.prisma.messageTemplate.findMany({ orderBy: [{ name: 'asc' }, { language: 'asc' }] });
    const used = await this.prisma.message.groupBy({
      by: ['body'],
      where: { direction: 'OUTBOUND', body: { in: rows.map((row) => `[template] ${row.name}`) } },
      _max: { createdAt: true },
    });
    const lastUsed = new Map(used.map((row) => [row.body, row._max.createdAt]));
    return rows.map((row) => view(row, lastUsed.get(`[template] ${row.name}`) ?? null));
  }

  @Post()
  @RequirePermission('support.write')
  async create(@Body() body: unknown): Promise<TemplateView> {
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

  @Patch(':id')
  @RequirePermission('support.write')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: WriteRequest): Promise<TemplateView> {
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
      contentChanged:
        (input.body !== undefined && input.body !== (before.body ?? '')) ||
        (input.buttons !== undefined && input.buttons.join('\n') !== textList(before.buttons).join('\n')) ||
        (input.category !== undefined && input.category !== before.category),
    });
    return view(
      await this.prisma.messageTemplate.update({
        where: { id },
        data: { ...input, ...(input.metaId === undefined ? {} : { metaId: input.metaId || null }), status, approved: status === 'APPROVED' },
      }),
      null,
    );
  }
}

function checkBody(body: string, variables: readonly string[]): void {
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

function view(row: Stored, usedAt: Date | null): TemplateView {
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
