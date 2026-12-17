import { Body, Controller, Get, Headers, Inject, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { CustomerAuthService, type CustomerView } from './customer-auth.service.js';

const phoneSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  /** The app sends this so a new number can open an account after the code is checked. */
  signUp: z.boolean().optional(),
});

const verifySchema = phoneSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

type RequestIp = { ip?: string };

@Controller('auth')
export class CustomerAuthController {
  constructor(@Inject(CustomerAuthService) private readonly auth: CustomerAuthService) {}

  @Public()
  @Post('otp')
  requestCode(@Body() body: unknown, @Req() req: RequestIp): Promise<{ sent: true }> {
    const input = parseBody(phoneSchema, body);
    return this.auth.requestCode(input.phone, clientIp(req), input.signUp);
  }

  @Public()
  @Post('otp/verify')
  verify(@Body() body: unknown) {
    const input = parseBody(verifySchema, body);
    return input.signUp ? this.auth.verifyOrSignUp(input.phone, input.code) : this.auth.verify(input.phone, input.code);
  }

  @Public()
  @Post('otp/refresh')
  refresh(@Body() body: unknown) {
    const input = parseBody(refreshSchema, body);
    return this.auth.refresh(input.refreshToken);
  }

  @Public()
  @Get('customer')
  profile(@Headers('authorization') header?: string): Promise<CustomerView> {
    return this.auth.profile(header);
  }

  @Public()
  @Post('customer/deletion')
  deleteAccount(@Headers('authorization') header?: string): Promise<{ id: string; status: 'PENDING' }> {
    return this.auth.requestDeletion(header);
  }

  @Public()
  @Post('customer/export')
  exportAccount(@Headers('authorization') header?: string): Promise<{ id: string; status: 'PENDING' }> {
    return this.auth.requestExport(header);
  }
}

function clientIp(req: RequestIp): string {
  return req.ip && req.ip.length > 0 ? req.ip : 'unknown';
}
