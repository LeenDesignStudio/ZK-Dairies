import { Body, Controller, Get, Headers, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { loadEnv } from '../env.js';
import { parseBody } from '../parse.js';
import type { AuthUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { clearRefreshCookie, readCookie, setRefreshCookie, setTrustCookie } from './cookies.js';
import { RequirePermission, Public } from './metadata.js';
import { REFRESH_COOKIE, TRUST_COOKIE } from './policy.js';
import { RecoveryService } from './recovery.service.js';

const loginSchema = z.object({
  email: z.string().trim().min(3),
  password: z.string().min(1),
  totp: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value.length === 0 ? undefined : value)),
  backupCode: z.string().trim().min(8).max(20).optional(),
  trustDevice: z.boolean().optional(),
  keep: z.boolean().optional(),
});

const forgotSchema = z.object({ email: z.string().trim().min(3).max(200) });

const resetSchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: z.string().min(8).max(200),
});

const codeSchema = z.object({
  code: z.string().trim().min(6).max(8),
});

type AuthedRequest = { user: AuthUser };
type ClientRequest = { ip?: string; headers: Record<string, string | string[] | undefined> };

function clientOf(request: ClientRequest): { ip?: string; userAgent?: string } {
  const agent = request.headers['user-agent'];
  return { ip: request.ip, userAgent: Array.isArray(agent) ? agent[0] : agent };
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(RecoveryService) private readonly recovery: RecoveryService,
  ) {}

  @Public()
  @Post('login')
  async login(
    @Body() body: unknown,
    @Req() request: ClientRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: AuthUser }> {
    const input = parseBody(loginSchema, body);
    const result = await this.auth.login(input.email, input.password, input.totp, {
      ...clientOf(request),
      backupCode: input.backupCode,
      trustDevice: input.trustDevice,
      keep: input.keep,
      trustToken: readCookie(request.headers.cookie, TRUST_COOKIE),
    });
    setRefreshCookie(res, result.refreshToken, loadEnv());
    if (result.trustToken) {
      setTrustCookie(res, result.trustToken, loadEnv());
    }
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Headers('cookie') cookie: string | undefined,
    @Req() request: ClientRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: AuthUser }> {
    const result = await this.auth.refresh(readCookie(cookie, REFRESH_COOKIE), clientOf(request));
    setRefreshCookie(res, result.refreshToken, loadEnv());
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Post('logout')
  async logout(
    @Headers('cookie') cookie: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    await this.auth.logout(readCookie(cookie, REFRESH_COOKIE));
    clearRefreshCookie(res, loadEnv());
    return { ok: true };
  }

  /** Always the same answer, given before the email goes out, so it cannot be used to find accounts. */
  @Public()
  @Post('password/forgot')
  forgot(@Body() body: unknown): { ok: true } {
    const input = parseBody(forgotSchema, body);
    void this.recovery.requestReset(input.email).catch((error: unknown) => {
      console.error(`Password reset: ${error instanceof Error ? error.message : 'failed'}`);
    });
    return { ok: true };
  }

  @Public()
  @Post('password/reset')
  async reset(@Body() body: unknown): Promise<{ ok: true }> {
    const input = parseBody(resetSchema, body);
    await this.recovery.resetPassword(input.token, input.password);
    return { ok: true };
  }

  @Get('security')
  @RequirePermission('dashboard.read')
  async security(@Req() request: AuthedRequest): Promise<{ totpEnabled: boolean; backupCodesLeft: number }> {
    return {
      totpEnabled: await this.auth.totpOn(request.user.id),
      backupCodesLeft: await this.recovery.backupCodesLeft(request.user.id),
    };
  }

  @Post('backup-codes')
  @RequirePermission('dashboard.read')
  backupCodes(@Req() request: AuthedRequest, @Body() body: unknown): Promise<{ codes: string[] }> {
    return this.recovery.createBackupCodes(request.user.id, parseBody(codeSchema, body).code);
  }

  @Get('me')
  @RequirePermission('dashboard.read')
  me(@Req() request: AuthedRequest): AuthUser {
    return request.user;
  }

  @Post('totp/setup')
  @RequirePermission('dashboard.read')
  setupTotp(@Req() request: AuthedRequest): Promise<{ secret: string; url: string }> {
    return this.auth.beginTotp(request.user.id, request.user.email);
  }

  @Post('totp/confirm')
  @RequirePermission('dashboard.read')
  async confirmTotp(@Req() request: AuthedRequest, @Body() body: unknown): Promise<{ ok: true }> {
    const input = parseBody(codeSchema, body);
    await this.auth.confirmTotp(request.user.id, input.code);
    return { ok: true };
  }

  @Post('totp/disable')
  @RequirePermission('dashboard.read')
  async disableTotp(@Req() request: AuthedRequest, @Body() body: unknown): Promise<{ ok: true }> {
    const input = parseBody(codeSchema, body);
    await this.auth.disableTotp(request.user.id, input.code);
    return { ok: true };
  }
}
