import { PrismaClient } from '@zk/db';
import type { EmailProvider } from '../providers/types.js';
import { type Passwords } from './passwords.js';
/** Password links, backup codes, and trusted computers. Only a keyed hash of each secret is stored. */
export declare class RecoveryService {
    private readonly prisma;
    private readonly passwords;
    private readonly email;
    private readonly now;
    private readonly secret;
    private readonly origin;
    constructor(prisma: PrismaClient, passwords: Passwords, email: EmailProvider, now: () => Date);
    /** The caller answers the same way whether or not the account exists. */
    requestReset(email: string): Promise<void>;
    invite(user: {
        id: string;
        email: string;
    }): Promise<void>;
    resetPassword(token: string, password: string): Promise<void>;
    /** New codes replace the old ones. They are returned once. */
    createBackupCodes(userId: string, code: string): Promise<{
        codes: string[];
    }>;
    backupCodesLeft(userId: string): Promise<number>;
    useBackupCode(userId: string, code: string): Promise<boolean>;
    trust(userId: string): Promise<string>;
    trusted(userId: string, token: string | undefined): Promise<boolean>;
    /** Called when the second step is turned off. */
    forgetSecondStep(userId: string): Promise<void>;
    private sendLink;
    private codeHash;
    private hash;
}
//# sourceMappingURL=recovery.service.d.ts.map