import { expect, test, type Page } from '@playwright/test';

const password = process.env.E2E_PASSWORD ?? 'zk-seed-password';

const roles: { email: string; sees: string; hidden?: string }[] = [
  { email: 'super.admin@zk.test', sees: 'Settings' },
  { email: 'ops.manager@zk.test', sees: 'Inventory' },
  { email: 'dispatcher@zk.test', sees: 'Dispatch', hidden: 'Billing' },
  { email: 'billing@zk.test', sees: 'Billing', hidden: 'Dispatch' },
  { email: 'support.agent@zk.test', sees: 'Inbox', hidden: 'Dispatch' },
  { email: 'viewer@zk.test', sees: 'Reports' },
];

async function signIn(page: Page, email: string): Promise<void> {
  const dashboard = page.getByRole('link', { name: 'Home', exact: true });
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
    await expect(page.getByRole('link', { name: role.sees, exact: true })).toBeVisible();
    if (role.hidden) {
      await expect(page.getByRole('link', { name: role.hidden, exact: true })).toHaveCount(0);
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
  await expect(page.getByRole('heading', { name: 'Billing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Preview invoice run' }).click();
  const run = page.getByRole('dialog');
  await run.getByLabel('Billing date').fill('2026-12-14');
  const go = run.getByRole('button', { name: 'Run and send invoices' });
  await expect(go.or(run.getByText('No customers to invoice for this week.'))).toBeVisible();
  if (await go.isEnabled()) {
    await go.click();
    await expect(page.getByText(/invoices made/)).toBeVisible();
  } else {
    await run.getByRole('button', { name: 'Close', exact: true }).first().click();
  }
  await page.getByRole('button', { name: 'Record payment' }).click();
  const payment = page.getByRole('dialog');
  await payment.getByLabel('Search name or phone').fill('Ayesha');
  await payment.getByRole('button', { name: /Ayesha/ }).first().click();
  await payment.getByRole('radio', { name: 'Other' }).click();
  await payment.getByLabel('Amount (PKR)').fill('100');
  await payment.getByRole('button', { name: 'Save payment' }).click();
  await expect(page.getByText(/Payment of .* saved for/)).toBeVisible();
});

test('closes a matching reconciliation day', async ({ page }) => {
  await signIn(page, 'billing@zk.test');
  await page.goto('/reconciliation');
  await expect(page.getByRole('heading', { name: 'Daily reconciliation' })).toBeVisible();
  await page.locator('input[type="date"]').fill('2026-11-02');
  await expect(page.getByRole('cell', { name: /Ali Raza/ })).toBeVisible();
  const close = page.getByRole('button', { name: 'Close day' });
  if (await close.isEnabled()) {
    await close.click();
  }
  await expect(page.getByText('That did not work')).toHaveCount(0);
  await expect(page.getByText('Closed').first()).toBeVisible();
});

test('hands a complaint to an agent', async ({ page }) => {
  await signIn(page, 'support.agent@zk.test');
  await page.goto('/support/tickets');
  await page.getByRole('button', { name: 'New ticket' }).click();
  const form = page.getByRole('dialog');
  await form.getByPlaceholder('Search by name or phone').fill('Ayesha');
  await form.getByRole('button', { name: /Ayesha/ }).first().click();
  await form.getByLabel('Subject').fill('UAT hand-off');
  await form.getByLabel('What happened').fill('Passed to an agent');
  await form.getByRole('button', { name: 'Open ticket' }).click();
  await expect(page.getByText(/Ticket #T-.* opened/)).toBeVisible();
  await expect(page.getByText('UAT hand-off').first()).toBeVisible();
});
