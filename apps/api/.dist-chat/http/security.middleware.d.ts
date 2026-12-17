import { type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
export declare class RateLimitMiddleware implements NestMiddleware {
    private readonly buckets;
    private readonly env;
    use(req: Request, res: Response, next: NextFunction): void;
}
//# sourceMappingURL=security.middleware.d.ts.map