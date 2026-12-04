import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { Prisma } from '@zk/db';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { PrismaWhatsAppStore } from './store.js';

const languageSchema = z.enum(['EN', 'UR']);

const createSchema = z.object({
  name: z.string().trim().min(1).max(512),
  language: languageSchema,
  variables: z.array(z.string().trim().min(1).max(80)).max(20),
  approved: z.boolean(),
});

const updateSchema = z.object({
  variables: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  approved: z.boolean().optional(),
});

export type TemplateView = {
  id: string;
  name: string;
  language: 'EN' | 'UR';
  variables: string[];
  approved: boolean;
};

function variablesOf(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

@Controller('message-templates')
export class MessageTemplatesController {
  constructor(@Inject(PrismaWhatsAppStore) private readonly store: PrismaWhatsAppStore) {}

  @Get()
  @RequirePermission('support.read')
  async list(): Promise<TemplateView[]> {
    const rows = await this.store.listTemplates();
    return rows.map((row) => ({ ...row, variables: variablesOf(row.variables) }));
  }

  @Post()
  @RequirePermission('support.write')
  async create(@Body() body: unknown): Promise<TemplateView> {
    const input = parseBody(createSchema, body);
    const row = await this.store.saveTemplate(input);
    return { ...row, variables: variablesOf(row.variables) };
  }

  @Patch(':id')
  @RequirePermission('support.write')
  async update(@Param('id') id: string, @Body() body: unknown): Promise<TemplateView> {
    const input = parseBody(updateSchema, body);
    const row = await this.store.updateTemplate(id, input);
    return { ...row, variables: variablesOf(row.variables) };
  }
}
