import type { Response } from 'express';
import type { Env } from '../env.js';
export declare function readCookie(header: string | string[] | undefined, name: string): string | undefined;
export declare function setRefreshCookie(res: Response, token: string, env: Env): void;
export declare function setTrustCookie(res: Response, token: string, env: Env): void;
export declare function clearRefreshCookie(res: Response, env: Env): void;
//# sourceMappingURL=cookies.d.ts.map