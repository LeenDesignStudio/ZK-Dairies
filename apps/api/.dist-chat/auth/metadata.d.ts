import type { Permission } from '@zk/shared';
export declare const IS_PUBLIC = "zk:public";
export declare const PERMISSION = "zk:permission";
export declare const Public: () => MethodDecorator & ClassDecorator;
export declare const RequirePermission: (permission: Permission) => MethodDecorator & ClassDecorator;
//# sourceMappingURL=metadata.d.ts.map