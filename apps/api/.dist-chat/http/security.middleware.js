var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { limitGroup, take } from './limit.js';
const WINDOW_MS = 60_000;
let RateLimitMiddleware = class RateLimitMiddleware {
    buckets = new Map();
    env = loadEnv();
    use(req, res, next) {
        const raw = req.originalUrl || req.url || req.path;
        const path = raw.split('?')[0] ?? raw;
        const group = limitGroup(req.method, path.startsWith('/') ? path : `/${path}`);
        if (!group) {
            next();
            return;
        }
        const limit = group === 'auth' ? this.env.RATE_LIMIT_AUTH : this.env.RATE_LIMIT_WEBHOOK;
        const decision = take(this.buckets, `${group}:${req.ip ?? 'unknown'}`, Date.now(), limit, WINDOW_MS);
        res.setHeader('RateLimit-Remaining', String(decision.remaining));
        if (!decision.allowed) {
            res.setHeader('Retry-After', String(decision.retryAfterSeconds));
            res.status(429).json({ statusCode: 429, message: 'Too many requests', error: 'Too Many Requests' });
            return;
        }
        next();
    }
};
RateLimitMiddleware = __decorate([
    Injectable()
], RateLimitMiddleware);
export { RateLimitMiddleware };
//# sourceMappingURL=security.middleware.js.map