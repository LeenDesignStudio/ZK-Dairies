export type AppVariant = 'development' | 'staging' | 'production';

export function appVariant(value: string | undefined): AppVariant;

export function bundleId(kind: 'customer' | 'rider', variant: AppVariant): string;
