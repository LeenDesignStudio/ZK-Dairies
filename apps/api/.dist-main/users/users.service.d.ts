import { PrismaClient } from '@zk/db';
import { type StaffRole } from '@zk/shared';
import { type Passwords } from '../auth/passwords.js';
import { RecoveryService } from '../auth/recovery.service.js';
export type PublicUser = {
    id: string;
    email: string;
    name: string;
    active: boolean;
    totpEnabled: boolean;
    /** Set until the person picks a password from the invite email. */
    invited: boolean;
    lastActive: string | null;
    roles: StaffRole[];
    team: string | null;
    branch: string | null;
};
export declare class UsersService {
    private readonly prisma;
    private readonly passwords;
    private readonly recovery;
    constructor(prisma: PrismaClient, passwords: Passwords, recovery: RecoveryService);
    list(): Promise<PublicUser[]>;
    get(id: string): Promise<PublicUser>;
    create(input: {
        email: string;
        name: string;
        password: string;
        role: StaffRole;
        invitedAt?: Date;
    }): Promise<PublicUser>;
    /** The account gets a password nobody knows. The email link lets the person choose their own. */
    invite(input: {
        email: string;
        name: string;
        role: StaffRole;
    }): Promise<PublicUser>;
    inviteAgain(id: string): Promise<PublicUser>;
    private sendInvite;
    update(id: string, input: {
        name?: string;
        active?: boolean;
        role?: StaffRole;
        team?: string | null;
        branch?: string | null;
    }): Promise<PublicUser>;
    private roleByCode;
}
//# sourceMappingURL=users.service.d.ts.map