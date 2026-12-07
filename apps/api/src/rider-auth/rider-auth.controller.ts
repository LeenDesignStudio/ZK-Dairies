import { Body, Controller, Inject, Param, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission, Public } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RiderAuthService } from './rider-auth.service.js';

const phoneSchema = z.object({ phone: z.string().trim().min(8).max(20) });
const verifySchema = phoneSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/),
  deviceId: z.string().trim().min(8).max(64),
});
const refreshSchema = z.object({ refreshToken: z.string().min(20) });

type RequestIp = { ip?: string };

@Controller()
export class RiderAuthController {
  constructor(@Inject(RiderAuthService) private readonly auth: RiderAuthService) {}

  @Public()
  @Post('auth/rider/otp')
  requestCode(@Body() body: unknown, @Req() req: RequestIp) {
    const input = parseBody(phoneSchema, body);
    return this.auth.requestCode(input.phone, req.ip && req.ip.length > 0 ? req.ip : 'unknown');
  }

  @Public()
  @Post('auth/rider/otp/verify')
  verify(@Body() body: unknown) {
    const input = parseBody(verifySchema, body);
    return this.auth.verify(input.phone, input.code, input.deviceId);
  }

  @Public()
  @Post('auth/rider/refresh')
  refresh(@Body() body: unknown) {
    const input = parseBody(refreshSchema, body);
    return this.auth.refresh(input.refreshToken);
  }

  @RequirePermission('deliveries.write')
  @Post('riders/devices/:id/approve')
  approve(@Param('id') id: string) {
    return this.auth.approve(id);
  }
}
