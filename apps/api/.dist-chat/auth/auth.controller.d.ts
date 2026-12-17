import type { Response } from 'express';
import type { AuthUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { RecoveryService } from './recovery.service.js';
type AuthedRequest = {
    user: AuthUser;
};
type ClientRequest = {
    ip?: string;
    headers: Record<string, string | string[] | undefined>;
};
export declare class AuthController {
    private readonly auth;
    private readonly recovery;
    constructor(auth: AuthService, recovery: RecoveryService);
    login(body: unknown, request: ClientRequest, res: Response): Promise<{
        accessToken: string;
        expiresIn: number;
        user: AuthUser;
    }>;
    refresh(cookie: string | undefined, request: ClientRequest, res: Response): Promise<{
        accessToken: string;
        expiresIn: number;
        user: AuthUser;
    }>;
    logout(cookie: string | undefined, res: Response): Promise<{
        ok: true;
    }>;
    /** Always the same answer, given before the email goes out, so it cannot be used to find accounts. */
    forgot(body: unknown): {
        ok: true;
    };
    reset(body: unknown): Promise<{
        ok: true;
    }>;
    security(request: AuthedRequest): Promise<{
        totpEnabled: boolean;
        backupCodesLeft: number;
    }>;
    backupCodes(request: AuthedRequest, body: unknown): Promise<{
        codes: string[];
    }>;
    me(request: AuthedRequest): AuthUser;
    setupTotp(request: AuthedRequest): Promise<{
        secret: string;
        url: string;
    }>;
    confirmTotp(request: AuthedRequest, body: unknown): Promise<{
        ok: true;
    }>;
    disableTotp(request: AuthedRequest, body: unknown): Promise<{
        ok: true;
    }>;
}
export {};
//# sourceMappingURL=auth.controller.d.ts.map