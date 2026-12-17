var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Inject, Injectable, } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { catchError, tap, throwError } from 'rxjs';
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
let AuditInterceptor = class AuditInterceptor {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    intercept(context, next) {
        const request = context.switchToHttp().getRequest();
        if (!WRITE_METHODS.has(request.method) || request.path.startsWith('/webhooks') || request.path === '/auth/refresh') {
            return next.handle();
        }
        return next.handle().pipe(tap((body) => {
            void this.record(request, body);
        }), catchError((error) => {
            const message = error instanceof Error ? error.message : 'Request failed';
            void this.record(request, { error: message });
            return throwError(() => error);
        }));
    }
    async record(request, body) {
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
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error(`Audit log failed: ${message}`);
        }
    }
};
AuditInterceptor = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], AuditInterceptor);
export { AuditInterceptor };
const VERB = /^[a-z]+(-[a-z]+)*$/;
/** `POST billing/payments/approve` becomes `POST payments.approve`. Record ids are left out. */
function actionOf(request) {
    const ids = new Set(Object.values(request.params ?? {}).flat());
    const words = request.path
        .split('/')
        .filter((part) => part.length > 0)
        .slice(1)
        .filter((part) => VERB.test(part) && !ids.has(part));
    return words.length === 0 ? request.method : `${request.method} ${words.join('.')}`;
}
function entityOf(request) {
    const segments = request.path.split('/').filter((part) => part.length > 0);
    const param = request.params?.id ?? request.params?.code;
    const fromParam = Array.isArray(param) ? param[0] : param;
    return {
        entity: segments[0] ?? 'unknown',
        entityId: fromParam ?? segments[1] ?? '',
    };
}
function actorId(request, body) {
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
function header(value) {
    if (typeof value === 'string') {
        return value;
    }
    if (Array.isArray(value)) {
        return value[0] ?? null;
    }
    return null;
}
function redact(value) {
    if (typeof value !== 'object' || value === null) {
        return undefined;
    }
    if (Array.isArray(value)) {
        return value;
    }
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
        if (HIDDEN.has(key)) {
            continue;
        }
        if (entry === null ||
            typeof entry === 'string' ||
            typeof entry === 'number' ||
            typeof entry === 'boolean') {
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
//# sourceMappingURL=audit.interceptor.js.map