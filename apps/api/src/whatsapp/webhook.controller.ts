import { Controller, ForbiddenException, Get, Inject, Post, Req, UnauthorizedException } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { Public } from '../auth/metadata.js';
import { recordWebhook } from './inbox.js';
import { hubField } from './phone.js';
import { signatureValid } from './signature.js';
import { PrismaWhatsAppStore } from './store.js';

type WebhookRequest = {
  query: Record<string, unknown>;
  rawBody?: Buffer;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};

function header(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  constructor(@Inject(PrismaWhatsAppStore) private readonly store: PrismaWhatsAppStore) {}

  @Get()
  @Public()
  verify(@Req() request: WebhookRequest): string {
    const token = loadEnv().WHATSAPP_VERIFY_TOKEN;
    const mode = hubField(request.query, 'mode');
    const given = hubField(request.query, 'verify_token');
    const challenge = hubField(request.query, 'challenge');
    if (token && mode === 'subscribe' && given === token && challenge.length > 0) {
      return challenge;
    }
    throw new ForbiddenException('Verification failed');
  }

  @Post()
  @Public()
  async receive(@Req() request: WebhookRequest): Promise<{ received: true }> {
    const secret = loadEnv().WHATSAPP_APP_SECRET;
    const raw = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}));
    if (!secret || !signatureValid(secret, raw, header(request.headers['x-hub-signature-256']))) {
      throw new UnauthorizedException('Invalid signature');
    }
    const payload: unknown = JSON.parse(raw.toString('utf8'));
    await recordWebhook(this.store, payload);
    return { received: true };
  }
}
