import { expect, test, type Page } from '@playwright/test';

const password = process.env.E2E_PASSWORD ?? 'zk-seed-password';

const roles: { email: string; sees: string; hidden?: string }[] = [
  { email: 'super.admin@zk.test', sees: 'Users' },
  { email: 'ops.manager@zk.test', sees: 'Inventory' },
  { email: 'dispatcher@zk.test', sees: 'Dispatch', hidden: 'Billing' },
  { email: 'billing@zk.test', sees: 'Billing', hidden: 'Dispatch' },
  { email: 'support.agent@zk.test', sees: 'Support', hidden: 'Dispatch' },
  { email: 'viewer@zk.test', sees: 'Audit log', hidden: 'Users' },
];

async function signIn(page: Page, email: string): Promise<void> {
  const dashboard = page.getByRole('heading', { name: 'Operations dashboard' });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const limited = page.getByText('Too many requests');
    await expect(dashboard.or(limited)).toBeVisible();
    if (await dashboard.isVisible()) {
      return;
    }
    await page.waitForTimeout(61_000);
  }
  await expect(dashboard).toBeVisible();
}

test('rejects a wrong password', async ({ page }) => {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill('viewer@zk.test');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect')).toBeVisible();
});

for (const role of roles) {
  test(`shows the ${role.email} menu`, async ({ page }) => {
    await signIn(page, role.email);
    await expect(page.getByRole('link', { name: role.sees })).toBeVisible();
    if (role.hidden) {
      await expect(page.getByRole('link', { name: role.hidden })).toHaveCount(0);
    }
  });
}

test('builds the dispatch board', async ({ page }) => {
  await signIn(page, 'dispatcher@zk.test');
  await page.goto('/dispatch');
  await expect(page.getByRole('heading', { name: 'Dispatch' })).toBeVisible();
  await page.getByLabel('Date').fill('2026-12-08');
  await page.getByRole('button', { name: 'Auto-assign' }).click();
  await expect(page.getByText('That did not work')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Dispatch' })).toBeVisible();
});

test('runs weekly billing and records a payment', async ({ page }) => {
  await signIn(page, 'billing@zk.test');
  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Billing' })).toBeVisible();
  const run = page.locator('form').filter({ has: page.getByRole('button', { name: 'Run weekly billing' }) });
  await run.locator('input[type="date"]').fill('2026-12-14');
  await run.getByRole('button', { name: 'Run weekly billing' }).click();
  await expect(page.getByText('That did not work')).toHaveCount(0);
  const payment = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Payment' }) });
  await payment.getByLabel('Method').selectOption('OTHER');
  await payment.getByLabel('Amount').fill('100');
  await payment.getByLabel('Reference').fill('e2e-other');
  await payment.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('That did not work')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'OTHER', exact: true })).toBeVisible();
});

test('closes a matching reconciliation day', async ({ page }) => {
  await signIn(page, 'billing@zk.test');
  await page.goto('/reconciliation');
  await expect(page.getByRole('heading', { name: 'Reconciliation' })).toBeVisible();
  await page.getByLabel('Date').fill('2026-11-02');
  await expect(page.getByRole('cell', { name: 'Ali Raza' })).toBeVisible();
  const close = page.getByRole('button', { name: 'Close day' });
  if ((await close.count()) > 0) {
    const form = page.locator('form').filter({ has: close });
    await form.getByLabel('Handed over').fill('0');
    await close.click();
  }
  await expect(page.getByText('That did not work')).toHaveCount(0);
  await expect(page.getByText('Closed').first()).toBeVisible();
});

test('hands a complaint to an agent', async ({ page }) => {
  await signIn(page, 'support.agent@zk.test');
  await page.goto('/support');
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
  const form = page.locator('form').filter({ hasText: 'New ticket' });
  await form.getByLabel('Subject').fill('UAT hand-off');
  await form.getByLabel('Internal note').fill('Passed to an agent');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('That did not work')).toHaveCount(0);
  await expect(page.getByText('UAT hand-off').first()).toBeVisible();
});
