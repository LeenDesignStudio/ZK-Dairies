import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Permission } from '@zk/shared';
import type { AuthUser } from './auth-user.js';
import { IS_PUBLIC, PERMISSION } from './metadata.js';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }
    const required = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION, targets);
    if (!required) {
      return true;
    }
    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!request.user) {
      throw new UnauthorizedException('Sign in required');
    }
    if (!request.user.permissions.includes(required)) {
      throw new ForbiddenException('Not allowed');
    }
    return true;
  }
}
