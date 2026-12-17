import { PrismaClient } from '@zk/db';
import type { AuthUser } from './auth-user.js';
import { type Passwords } from './passwords.js';
import { RecoveryService } from './recovery.service.js';
export type SignInClient = {
    ip?: string;
    userAgent?: string;
};
export type SignInOptions = SignInClient & {
    backupCode?: string;
    trustToken?: string;
    trustDevice?: boolean;
    /** Off means the session ends when the browser closes. */
    keep?: boolean;
};
export type SignedIn = {
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
    trustToken?: string;
    user: AuthUser;
};
export declare class AuthService {
    private readonly prisma;
    private readonly passwords;
    private readonly now;
    private readonly recovery?;
    private readonly accessKey;
    private readonly refreshSecret;
    constructor(prisma: PrismaClient, passwords: Passwords, now: () => Date, recovery?: RecoveryService | undefined);
    login(email: string, password: string, totp: string | undefined, options?: SignInOptions): Promise<SignedIn>;
    refresh(raw: string | undefined, client?: SignInClient): Promise<SignedIn>;
    logout(raw: string | undefined): Promise<void>;
    authenticate(header: string | undefined): Promise<AuthUser>;
    totpOn(userId: string): Promise<boolean>;
    beginTotp(userId: string, email: string): Promise<{
        secret: string;
        url: string;
    }>;
    confirmTotp(userId: string, code: string): Promise<void>;
    disableTotp(userId: string, code: string): Promise<void>;
    private issue;
    private issueRefresh;
    private signAccess;
    private hashRefresh;
    private recordFailure;
    private toAuthUser;
    private permissionsFor;
}
//# sourceMappingURL=auth.service.d.ts.map