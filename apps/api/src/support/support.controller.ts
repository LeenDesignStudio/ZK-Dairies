import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RemediesService } from './remedies.service.js';
import { SupportService } from './support.service.js';
import { CATEGORIES, PRIORITIES, STATUSES } from './tickets.js';
import { TicketsService } from './tickets.service.js';

const category = z.enum(CATEGORIES);
const priority = z.enum(PRIORITIES);
const text = z.string().trim().min(1).max(4000);

const ticketSchema = z.object({
  customerId: z.string().trim().min(1),
  subject: z.string().trim().min(1).max(200),
  category,
  priority,
  body: text,
  assigneeId: z.string().trim().min(1).optional(),
});

const patchSchema = z.object({
  status: z.enum(STATUSES).optional(),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  priority: priority.optional(),
  category: category.optional(),
});

const noteSchema = z.object({ body: text });
const answerSchema = z.object({ body: text, wait: z.boolean().default(true) });
const moveSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

const replySchema = z.object({
  body: z.string().trim().min(1).max(4096).optional(),
  templateName: z.string().trim().min(1).max(512).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  variables: z.array(z.string().max(1024)).max(20).optional(),
});

type AuthedRequest = { user: AuthUser };

@Controller('support')
export class SupportController {
  constructor(
    @Inject(SupportService) private readonly support: SupportService,
    @Inject(TicketsService) private readonly tickets: TicketsService,
    @Inject(RemediesService) private readonly remedies: RemediesService,
  ) {}

  @Get()
  @RequirePermission('support.read')
  inbox() {
    return this.support.inbox();
  }

  @Get('conversations/:id')
  @RequirePermission('support.read')
  thread(@Param('id') id: string) {
    return this.support.thread(id);
  }

  @Post('conversations/:id/reply')
  @RequirePermission('support.write')
  reply(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthedRequest) {
    return this.support.reply(id, parseBody(replySchema, body), request.user.id);
  }

  @Post('conversations/:id/return')
  @RequirePermission('support.write')
  returnToBot(@Param('id') id: string) {
    return this.support.returnToBot(id);
  }

  @Post('conversations/:id/resolve')
  @RequirePermission('support.write')
  resolve(@Param('id') id: string) {
    return this.support.resolve(id);
  }

  @Get('customers/:id/deliveries')
  @RequirePermission('support.read')
  deliveries(@Param('id') id: string) {
    return this.remedies.recent(id);
  }

  @Post('deliveries/:id/credit')
  @RequirePermission('support.write')
  credit(@Param('id') id: string) {
    return this.remedies.credit(id);
  }

  @Post('deliveries/:id/reschedule')
  @RequirePermission('support.write')
  reschedule(@Param('id') id: string, @Body() body: unknown) {
    return this.remedies.reschedule(id, parseBody(moveSchema, body).date);
  }

  @Get('tickets')
  @RequirePermission('support.read')
  board() {
    return this.tickets.board();
  }

  @Post('tickets')
  @RequirePermission('support.write')
  createTicket(@Body() body: unknown, @Req() request: AuthedRequest) {
    return this.tickets.create(parseBody(ticketSchema, body), request.user.id);
  }

  @Patch('tickets/:id')
  @RequirePermission('support.write')
  async updateTicket(@Param('id') id: string, @Body() body: unknown, @Req() request: WriteRequest) {
    const patch = parseBody(patchSchema, body);
    request.auditBefore = await this.tickets.summary(id);
    return this.tickets.update(id, patch);
  }

  @Get('tickets/:id')
  @RequirePermission('support.read')
  ticket(@Param('id') id: string) {
    return this.tickets.detail(id);
  }

  @Post('tickets/:id/notes')
  @RequirePermission('support.write')
  addNote(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthedRequest) {
    return this.tickets.note(id, parseBody(noteSchema, body).body, request.user.id);
  }

  @Post('tickets/:id/replies')
  @RequirePermission('support.write')
  answer(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthedRequest) {
    const input = parseBody(answerSchema, body);
    return this.tickets.reply(id, input.body, input.wait, request.user.id);
  }
}
