import { BadRequestException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { loadEnv } from '../env.js';
import { parseOrigins } from '../http/origins.js';
import type { EmailProvider } from '../providers/types.js';
import { EMAIL } from '../providers/tokens.js';
import { NOW } from './now.js';
import { PASSWORDS, type Passwords } from './passwords.js';
import { BACKUP_CODE_COUNT, INVITE_TTL_MS, RESET_TTL_MS, TRUST_TTL_MS } from './policy.js';
import { totpValid } from './totp.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EXPIRED = 'This link has expired. Ask for a new one.';

/** Password links, backup codes, and trusted computers. Only a keyed hash of each secret is stored. */
@Injectable()
export class RecoveryService {
  private readonly secret: string;
  private readonly origin: string;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PASSWORDS) private readonly passwords: Passwords,
    @Inject(EMAIL) private readonly email: EmailProvider,
    @Inject(NOW) private readonly now: () => Date,
  ) {
    const env = loadEnv();
    this.secret = env.JWT_REFRESH_SECRET;
    this.origin = parseOrigins(env.ADMIN_ORIGIN)[0] ?? 'http://localhost:3000';
  }

  /** The caller answers the same way whether or not the account exists. */
  async requestReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, email: true, active: true } });
    if (!user?.active) {
      return;
    }
    await this.sendLink(user, 'reset');
  }

  async invite(user: { id: string; email: string }): Promise<void> {
    await this.sendLink(user, 'invite');
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const now = this.now();
    const row = await this.prisma.passwordReset.findUnique({ where: { tokenHash: this.hash('reset', token) } });
    if (!row || row.usedAt || row.expiresAt.getTime() <= now.getTime()) {
      throw new BadRequestException(EXPIRED);
    }
    const passwordHash = await this.passwords.hash(password);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordReset.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
      if (claimed.count !== 1) {
        throw new BadRequestException(EXPIRED);
      }
      await tx.passwordReset.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
      await tx.user.update({
        where: { id: row.userId },
        data: { passwordHash, failedAttempts: 0, lockedUntil: null, invitedAt: null },
      });
      await tx.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.trustedDevice.deleteMany({ where: { userId: row.userId } });
    });
  }

  /** New codes replace the old ones. They are returned once. */
  async createBackupCodes(userId: string, code: string): Promise<{ codes: string[] }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.totpEnabled || !user.totpSecret) {
      throw new BadRequestException('Sign-in code is not on');
    }
    if (!totpValid(user.totpSecret, code)) {
      throw new UnauthorizedException('Invalid sign-in code');
    }
    const codes = Array.from({ length: BACKUP_CODE_COUNT }, newCode);
    await this.prisma.$transaction([
      this.prisma.backupCode.deleteMany({ where: { userId } }),
      this.prisma.backupCode.createMany({ data: codes.map((item) => ({ userId, codeHash: this.codeHash(userId, item) })) }),
    ]);
    return { codes };
  }

  backupCodesLeft(userId: string): Promise<number> {
    return this.prisma.backupCode.count({ where: { userId, usedAt: null } });
  }

  async useBackupCode(userId: string, code: string): Promise<boolean> {
    const used = await this.prisma.backupCode.updateMany({
      where: { userId, codeHash: this.codeHash(userId, code), usedAt: null },
      data: { usedAt: this.now() },
    });
    return used.count === 1;
  }

  async trust(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.trustedDevice.create({
      data: { userId, tokenHash: this.hash('trust', token), expiresAt: new Date(this.now().getTime() + TRUST_TTL_MS) },
    });
    return token;
  }

  async trusted(userId: string, token: string | undefined): Promise<boolean> {
    if (!token) {
      return false;
    }
    const row = await this.prisma.trustedDevice.findUnique({ where: { tokenHash: this.hash('trust', token) } });
    return row !== null && row.userId === userId && row.expiresAt.getTime() > this.now().getTime();
  }

  /** Called when the second step is turned off. */
  async forgetSecondStep(userId: string): Promise<void> {
    await this.prisma.trustedDevice.deleteMany({ where: { userId } });
    await this.prisma.backupCode.deleteMany({ where: { userId } });
  }

  private async sendLink(user: { id: string; email: string }, kind: 'reset' | 'invite'): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: this.hash('reset', token),
        expiresAt: new Date(this.now().getTime() + (kind === 'invite' ? INVITE_TTL_MS : RESET_TTL_MS)),
      },
    });
    // The token sits after the #, so it never reaches a server log or a referrer header.
    const link = `${this.origin}/login/reset#${token}`;
    const body = t('en', kind === 'invite' ? 'desk.mail.inviteBody' : 'desk.mail.resetBody').replaceAll('{link}', link);
    const subject = t('en', kind === 'invite' ? 'desk.mail.inviteSubject' : 'desk.mail.resetSubject');
    await this.email.send({ to: user.email, subject, body });
  }

  private codeHash(userId: string, code: string): string {
    return this.hash('backup', `${userId}:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`);
  }

  private hash(purpose: 'reset' | 'trust' | 'backup', value: string): string {
    return createHmac('sha256', this.secret).update(`${purpose}\0${value}`).digest('hex');
  }
}

function newCode(): string {
  const letters = Array.from({ length: 10 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)] ?? 'A');
  return `${letters.slice(0, 5).join('')}-${letters.slice(5).join('')}`;
}
