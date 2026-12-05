import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { SupportService } from './support.service.js';

const category = z.enum(['COMPLAINT', 'DELIVERY', 'BILLING', 'OTHER']);
const priority = z.enum(['LOW', 'NORMAL', 'HIGH']);
const status = z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);

const ticketSchema = z.object({
  customerId: z.string().trim().min(1),
  subject: z.string().trim().min(1).max(200),
  category,
  priority,
  body: z.string().trim().min(1).max(4000),
});

const patchSchema = z.object({
  status: status.optional(),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  priority: priority.optional(),
  category: category.optional(),
});

const noteSchema = z.object({ body: z.string().trim().min(1).max(4000) });

const replySchema = z.object({
  body: z.string().trim().min(1).max(4096).optional(),
  templateName: z.string().trim().min(1).max(512).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  variables: z.array(z.string().max(1024)).max(20).optional(),
});

@Controller('support')
export class SupportController {
  constructor(@Inject(SupportService) private readonly support: SupportService) {}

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
  reply(@Param('id') id: string, @Body() body: unknown) {
    return this.support.reply(id, parseBody(replySchema, body));
  }

  @Post('conversations/:id/return')
  @RequirePermission('support.write')
  returnToBot(@Param('id') id: string) {
    return this.support.returnToBot(id);
  }

  @Post('tickets')
  @RequirePermission('support.write')
  createTicket(@Body() body: unknown) {
    return this.support.createTicket(parseBody(ticketSchema, body));
  }

  @Patch('tickets/:id')
  @RequirePermission('support.write')
  updateTicket(@Param('id') id: string, @Body() body: unknown) {
    return this.support.updateTicket(id, parseBody(patchSchema, body));
  }

  @Get('tickets/:id')
  @RequirePermission('support.read')
  notes(@Param('id') id: string) {
    return this.support.notes(id);
  }

  @Post('tickets/:id/notes')
  @RequirePermission('support.write')
  addNote(@Param('id') id: string, @Body() body: unknown, @Req() request: { user: AuthUser }) {
    return this.support.addNote(id, parseBody(noteSchema, body).body, request.user.id);
  }
}
