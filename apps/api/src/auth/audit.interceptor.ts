import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { Observable, catchError, tap, throwError } from 'rxjs';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const HIDDEN = new Set([
  'password',
  'passwordHash',
  'accessToken',
  'totpSecret',
  'secret',
  'url',
  'refreshToken',
  'pendingToken',
  'code',
  'codes',
  'phone',
  'reference',
  'gatewayRef',
  'addressText',
]);

export type WriteRequest = {
  method: string;
  path: string;
  ip?: string;
  params?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  user?: { id: string };
  auditBefore?: unknown;
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<WriteRequest>();
    if (!WRITE_METHODS.has(request.method) || request.path.startsWith('/webhooks') || request.path === '/auth/refresh') {
      return next.handle();
    }
    return next.handle().pipe(
      tap((body: unknown) => {
        void this.record(request, body);
      }),
      catchError((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Request failed';
        void this.record(request, { error: message });
        return throwError(() => error);
      }),
    );
  }

  private async record(request: WriteRequest, body: unknown): Promise<void> {
    const { entity, entityId } = entityOf(request);
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: actorId(request, body),
          action: actionOf(request),
          entity,
          entityId,
          before: redact(request.auditBefore),
          after: redact(body),
          ip: request.ip ?? null,
          userAgent: header(request.headers['user-agent']),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Audit log failed: ${message}`);
    }
  }
}

const VERB = /^[a-z]+(-[a-z]+)*$/;

/** `POST billing/payments/approve` becomes `POST payments.approve`. Record ids are left out. */
function actionOf(request: WriteRequest): string {
  const ids = new Set(Object.values(request.params ?? {}).flat());
  const words = request.path
    .split('/')
    .filter((part) => part.length > 0)
    .slice(1)
    .filter((part) => VERB.test(part) && !ids.has(part));
  return words.length === 0 ? request.method : `${request.method} ${words.join('.')}`;
}

function entityOf(request: WriteRequest): { entity: string; entityId: string } {
  const segments = request.path.split('/').filter((part) => part.length > 0);
  const param = request.params?.id ?? request.params?.code;
  const fromParam = Array.isArray(param) ? param[0] : param;
  return {
    entity: segments[0] ?? 'unknown',
    entityId: fromParam ?? segments[1] ?? '',
  };
}

function actorId(request: WriteRequest, body: unknown): string | null {
  if (request.user) {
    return request.user.id;
  }
  if (typeof body !== 'object' || body === null || !('user' in body)) {
    return null;
  }
  const user = body.user;
  if (typeof user !== 'object' || user === null || !('id' in user) || typeof user.id !== 'string') {
    return null;
  }
  return user.id;
}

function header(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return null;
}

function redact(value: unknown): Prisma.InputJsonValue | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value as Prisma.InputJsonValue;
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (HIDDEN.has(key)) {
      continue;
    }
    if (
      entry === null ||
      typeof entry === 'string' ||
      typeof entry === 'number' ||
      typeof entry === 'boolean'
    ) {
      out[key] = entry;
      continue;
    }
    if (typeof entry === 'object') {
      const nested = redact(entry);
      if (nested !== undefined) {
        out[key] = nested;
      }
    }
  }
  return out;
}
