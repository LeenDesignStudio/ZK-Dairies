import { UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';

export type StaffRequest = { user?: AuthUser };

export function actor(request: StaffRequest): string {
  if (!request.user) {
    throw new UnauthorizedException('Sign in required');
  }
  return request.user.id;
}
