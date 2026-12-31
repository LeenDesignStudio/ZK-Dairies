import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { loadEnv } from '../env.js';
import { limitGroup, take, type Bucket } from './limit.js';

const WINDOW_MS = 60_000;

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, Bucket>();
  private readonly env = loadEnv();

  use(req: Request, res: Response, next: NextFunction): void {
    const raw = req.originalUrl || req.url || req.path;
    const path = raw.split('?')[0] ?? raw;
    const group = limitGroup(req.method, path.startsWith('/') ? path : `/${path}`);
    if (!group) {
      next();
      return;
    }
    const limit = group === 'auth' ? this.env.RATE_LIMIT_AUTH : group === 'places' ? this.env.RATE_LIMIT_PLACES : this.env.RATE_LIMIT_WEBHOOK;
    const decision = take(this.buckets, `${group}:${req.ip ?? 'unknown'}`, Date.now(), limit, WINDOW_MS);
    res.setHeader('RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({ statusCode: 429, message: 'Too many requests', error: 'Too Many Requests' });
      return;
    }
    next();
  }
}
