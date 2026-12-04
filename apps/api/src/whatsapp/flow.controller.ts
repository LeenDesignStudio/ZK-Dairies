import { Body, Controller, Header, Inject, Post } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { FlowExchangeService } from './flow.service.js';

@Controller('webhooks/whatsapp')
export class FlowController {
  constructor(@Inject(FlowExchangeService) private readonly exchange: FlowExchangeService) {}

  @Post('flows')
  @Public()
  @Header('Content-Type', 'text/plain')
  exchangeFlow(@Body() body: unknown): Promise<string> {
    return this.exchange.handle(body);
  }
}
