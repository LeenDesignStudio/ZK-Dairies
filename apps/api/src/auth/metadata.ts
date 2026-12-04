import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@zk/shared';

export const IS_PUBLIC = 'zk:public';
export const PERMISSION = 'zk:permission';

export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);

export const RequirePermission = (permission: Permission): MethodDecorator & ClassDecorator =>
  SetMetadata(PERMISSION, permission);
