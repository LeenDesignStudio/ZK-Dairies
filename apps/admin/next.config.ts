import { config as loadDotenv } from 'dotenv';
import type { NextConfig } from 'next';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(process.cwd(), '../../.env') });

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const rewriteUrl = process.env.API_INTERNAL_URL ?? apiUrl;

const nextConfig: NextConfig = {
  output: 'standalone',
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  transpilePackages: ['@zk/ui', '@zk/i18n', '@zk/shared'],
  agentRules: false,
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${rewriteUrl}/:path*` }];
  },
};

export default nextConfig;
