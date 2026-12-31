import { HttpException, Logger } from '@nestjs/common';
import type { SmsProvider, WhatsAppProvider } from '../providers/types.js';

export type CodeChannels = { sms: SmsProvider; whatsapp?: WhatsAppProvider | undefined; template: string };

const log = new Logger('SignInCode');

/**
 * Send a sign-in code by SMS and by WhatsApp at the same time. One channel failing is fine; the person still gets
 * the code on the other. Only when both fail does the request fail.
 */
export async function sendCode(channels: CodeChannels, input: { to: string; code: string; smsBody: string; language: 'en' | 'ur' }): Promise<void> {
  const sends: Promise<unknown>[] = [channels.sms.send({ to: input.to, body: input.smsBody })];
  if (channels.whatsapp) {
    sends.push(
      channels.whatsapp.sendTemplate({ to: input.to, name: channels.template, language: input.language === 'ur' ? 'ur' : 'en', variables: [input.code], copyCode: input.code }),
    );
  }
  const results = await Promise.allSettled(sends);
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      log.warn(`${index === 0 ? 'SMS' : 'WhatsApp'} code to ${input.to.slice(0, 6)}… failed: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
    }
  });
  if (results.every((result) => result.status === 'rejected')) {
    throw new HttpException('We could not send the code. Try again in a minute.', 503);
  }
}
