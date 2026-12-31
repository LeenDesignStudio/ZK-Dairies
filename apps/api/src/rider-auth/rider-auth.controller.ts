import { Body, Controller, Headers, Inject, Param, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission, Public } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RiderAuthService } from './rider-auth.service.js';

const phoneSchema = z.object({ phone: z.string().trim().min(8).max(20) });
const verifySchema = phoneSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/),
  deviceId: z.string().trim().min(8).max(64),
  model: z.string().trim().min(1).max(80).optional(),
  platform: z.string().trim().min(1).max(40).optional(),
});
const checkSchema = z.object({ pendingToken: z.string().min(20).max(2000) });
const pinSchema = phoneSchema.extend({ pin: z.string().trim().regex(/^\d{4}$/), deviceId: z.string().trim().min(8).max(64) });
const setPinSchema = z.object({ pin: z.string().trim().regex(/^\d{4}$/) });
const refreshSchema = z.object({ refreshToken: z.string().min(20), deviceId: z.string().trim().min(8).max(64).optional() });

type StaffRequest = { user: AuthUser };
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
    return this.auth.verify(input.phone, input.code, input.deviceId, {
      ...(input.model ? { model: input.model } : {}),
      ...(input.platform ? { platform: input.platform } : {}),
    });
  }

  @Public()
  @Post('auth/rider/pin')
  pinSignIn(@Body() body: unknown) {
    const input = parseBody(pinSchema, body);
    return this.auth.pinSignIn(input.phone, input.pin, input.deviceId);
  }

  /** Signed in by the rider's own token, not a staff session. */
  @Public()
  @Post('auth/rider/pin/set')
  setPin(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    return this.auth.setPin(authorization, parseBody(setPinSchema, body).pin);
  }

  @Public()
  @Post('auth/rider/device')
  checkDevice(@Body() body: unknown) {
    const input = parseBody(checkSchema, body);
    return this.auth.checkDevice(input.pendingToken);
  }

  @Public()
  @Post('auth/rider/refresh')
  refresh(@Body() body: unknown) {
    const input = parseBody(refreshSchema, body);
    return this.auth.refresh(input.refreshToken, input.deviceId);
  }

  @RequirePermission('deliveries.write')
  @Post('riders/devices/:id/approve')
  approve(@Param('id') id: string, @Req() request: StaffRequest) {
    return this.auth.approve(id, request.user.id);
  }
}
