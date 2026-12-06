import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: { baseURL: process.env.E2E_ADMIN_URL ?? 'http://localhost:3000' },
  reporter: 'line',
});
