import { SetMetadata } from '@nestjs/common';
export const IS_PUBLIC = 'zk:public';
export const PERMISSION = 'zk:permission';
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const RequirePermission = (permission) => SetMetadata(PERMISSION, permission);
//# sourceMappingURL=metadata.js.map