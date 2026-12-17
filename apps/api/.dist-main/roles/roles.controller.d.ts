import type { WriteRequest } from '../auth/audit.interceptor.js';
import { RolesService, type PublicRole } from './roles.service.js';
export declare class RolesController {
    private readonly roles;
    constructor(roles: RolesService);
    list(): Promise<PublicRole[]>;
    setPermissions(code: string, body: unknown, request: WriteRequest): Promise<PublicRole>;
}
//# sourceMappingURL=roles.controller.d.ts.map