import type { WriteRequest } from '../auth/audit.interceptor.js';
import { UsersService, type PublicUser } from './users.service.js';
export declare class UsersController {
    private readonly users;
    constructor(users: UsersService);
    list(): Promise<PublicUser[]>;
    create(body: unknown): Promise<PublicUser>;
    invite(body: unknown): Promise<PublicUser>;
    inviteAgain(id: string): Promise<PublicUser>;
    update(id: string, body: unknown, request: WriteRequest): Promise<PublicUser>;
}
//# sourceMappingURL=users.controller.d.ts.map