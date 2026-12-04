import { Body, Controller, Get, Headers, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { loadEnv } from '../env.js';
import { parseBody } from '../parse.js';
import type { AuthUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { clearRefreshCookie, readCookie, setRefreshCookie } from './cookies.js';
import { RequirePermission, Public } from './metadata.js';
import { REFRESH_COOKIE } from './policy.js';

const loginSchema = z.object({
  email: z.string().trim().min(3),
  password: z.string().min(1),
  totp: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value.length === 0 ? undefined : value)),
});

const codeSchema = z.object({
  code: z.string().trim().min(6).max(8),
});

type AuthedRequest = { user: AuthUser };

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: AuthUser }> {
    const input = parseBody(loginSchema, body);
    const result = await this.auth.login(input.email, input.password, input.totp);
    setRefreshCookie(res, result.refreshToken, loadEnv());
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Headers('cookie') cookie: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: AuthUser }> {
    const result = await this.auth.refresh(readCookie(cookie, REFRESH_COOKIE));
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
