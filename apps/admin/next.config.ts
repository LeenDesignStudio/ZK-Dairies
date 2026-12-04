import { config as loadDotenv } from 'dotenv';
import type { NextConfig } from 'next';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(process.cwd(), '../../.env') });

const nextConfig: NextConfig = {
  transpilePackages: ['@zk/ui', '@zk/i18n'],
  agentRules: false,
};

export default nextConfig;
