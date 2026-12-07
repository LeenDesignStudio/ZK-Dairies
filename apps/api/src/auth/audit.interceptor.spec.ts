import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { lastValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuditInterceptor, type WriteRequest } from './audit.interceptor.js';

function context(request: WriteRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function request(method: string, bodyFields?: Partial<WriteRequest>): WriteRequest {
  return {
    method,
    path: '/users/user_2',
    ip: '127.0.0.1',
    params: { id: 'user_2' },
    headers: { 'user-agent': 'vitest' },
    user: { id: 'actor_1' },
    auditBefore: { name: 'Old', password: 'hidden' },
    ...bodyFields,
  };
}

describe('AuditInterceptor', () => {
  it('records a write and drops secrets', async () => {
    const create = vi.fn().mockResolvedValue({});
    const interceptor = new AuditInterceptor({ auditLog: { create } } as unknown as PrismaClient);
    const next: CallHandler = {
      handle: () => of({ id: 'user_2', name: 'A', password: 'hidden', accessToken: 'token', phone: '+923001110001' }),
    };

    await lastValueFrom(interceptor.intercept(context(request('POST')), next));

    expect(create).toHaveBeenCalledWith({
      data: {
        actorId: 'actor_1',
        action: 'POST',
        entity: 'users',
        entityId: 'user_2',
        before: { name: 'Old' },
        after: { id: 'user_2', name: 'A' },
        ip: '127.0.0.1',
        userAgent: 'vitest',
      },
    });
  });

  it('does not record a read', async () => {
    const create = vi.fn();
    const interceptor = new AuditInterceptor({ auditLog: { create } } as unknown as PrismaClient);
    const next: CallHandler = { handle: () => of({ ok: true }) };

    await lastValueFrom(interceptor.intercept(context(request('GET')), next));

    expect(create).not.toHaveBeenCalled();
  });

  it('records a failed write and still throws', async () => {
    const create = vi.fn().mockResolvedValue({});
    const interceptor = new AuditInterceptor({ auditLog: { create } } as unknown as PrismaClient);
    const next: CallHandler = { handle: () => throwError(() => new Error('nope')) };

    await expect(
      lastValueFrom(interceptor.intercept(context(request('DELETE')), next)),
    ).rejects.toThrow('nope');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'DELETE', after: { error: 'nope' } }),
      }),
    );
  });
});
