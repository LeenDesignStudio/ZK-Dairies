import { Body, Controller, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import type { WhatsAppOutbound } from '../providers/types.js';
import { WhatsAppOutbound as OutboundService } from './outbound.js';

const phone = z.string().trim().min(8).max(20);
const bodyText = z.string().trim().min(1).max(4096);
const button = z.object({ id: z.string().trim().min(1).max(256), title: z.string().trim().min(1).max(20) });

const sendSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), to: phone, body: bodyText }),
  z.object({
    kind: z.literal('template'),
    to: phone,
    name: z.string().trim().min(1).max(512),
    language: z.string().trim().min(2).max(10),
    variables: z.array(z.string().max(1024)).max(20),
  }),
  z.object({ kind: z.literal('buttons'), to: phone, body: bodyText, buttons: z.array(button).min(1).max(3) }),
  z.object({
    kind: z.literal('list'),
    to: phone,
    body: bodyText,
    button: z.string().trim().min(1).max(20),
    sections: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(24),
          rows: z
            .array(
              z.object({
                id: z.string().trim().min(1).max(200),
                title: z.string().trim().min(1).max(24),
                description: z.string().trim().max(72).optional(),
              }),
            )
            .min(1)
            .max(10),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({
    kind: z.literal('flow'),
    to: phone,
    body: bodyText,
    flowId: z.string().trim().min(1).max(64),
    flowToken: z.string().trim().min(1).max(256),
    cta: z.string().trim().min(1).max(30),
  }),
]);

@Controller('whatsapp/messages')
export class WhatsAppMessagesController {
  constructor(@Inject(OutboundService) private readonly outbound: OutboundService) {}

  @Post()
  @RequirePermission('support.write')
  send(@Body() body: unknown): Promise<{ messageId: string }> {
    return this.outbound.send(parseBody(sendSchema, body) as WhatsAppOutbound);
  }
}
