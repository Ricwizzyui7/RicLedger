import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ timezoneId: 'Africa/Dar_es_Salaam' });

async function setupWallet(page: Page) {
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Add account', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill('Test wallet');
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.locator('input[type=number]').fill('100000');
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name: 'Test wallet' })).toBeVisible();
}

test('tracks budget limits, shows dashboard alerts and reports real expenses', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00:00Z'));
  await setupWallet(page);
  await page.getByRole('tab', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Budgets' }).click();
  await expect(page.getByRole('heading', { name: 'Budgets', level: 1 })).toBeVisible();
  await page.getByLabel('Limit (whole TZS)', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Save limit' }).click();
  const overall = page.getByRole('article').filter({ hasText: 'All expenses' });
  await expect(overall).toContainText('TZS 0 spent of TZS 10,000');
  await page.getByLabel('Budget', { exact: true }).selectOption({ label: 'Transport' });
  await page.getByLabel('Limit (whole TZS)', { exact: true }).fill('8000');
  await page.getByRole('button', { name: 'Save limit' }).click();
  const transit = page.getByRole('article').filter({ hasText: 'Transport' });
  await expect(transit).toContainText('TZS 0 spent of TZS 8,000');

  await page.getByRole('tab', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('8500');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Transport' });
  await page.getByRole('button', { name: 'Save transaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Transport' })).toBeVisible();
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByRole('link', { name: '2 budgets are near or at a spending limit' }).click();
  await expect(overall).toContainText('Near limit');
  await expect(transit).toContainText('Over limit by TZS 500');
  await overall.getByRole('button', { name: 'Edit limit' }).click();
  await page.getByLabel('Limit (whole TZS)', { exact: true }).fill('12000');
  await page.getByRole('button', { name: 'Save limit' }).click();
  await expect(overall).toContainText('TZS 8,500 spent of TZS 12,000');
  await expect(overall).toHaveCount(1);

  await page.goto('/more/reports');
  await expect(page.getByLabel('Period', { exact: true })).toHaveValue('weekly');
  await expect(page.getByText('2026-11-30 to 2026-12-06')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Transport' })).toContainText('TZS 8,500');
  await page.getByLabel('Period', { exact: true }).selectOption('monthly');
  await expect(page.getByText('2026-12-01 to 2026-12-31')).toBeVisible();
});

test('keeps savings, repayments and reminders separate from account transactions', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00:00Z'));
  await setupWallet(page);
  await page.goto('/more/savings');
  await page.getByRole('button', { name: 'Add savings goal' }).click();
  await page.getByLabel('Goal name').fill('Emergency fund');
  await page.getByLabel('Target amount (TZS, optional)', { exact: true }).fill('50000');
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.getByRole('button', { name: 'Record activity' }).click();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText('TZS 10,000 saved')).toBeVisible();

  await page.goto('/more/debts');
  await page.getByRole('button', { name: 'Add debt' }).click();
  await page.getByLabel('Person or debt name').fill('Test loan');
  await page.getByLabel('Original amount (TZS)', { exact: true }).fill('20000');
  await page.getByLabel('Due date (optional)', { exact: true }).fill('2026-11-30');
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.getByRole('button', { name: 'Record repayment' }).click();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('25000');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('alert')).toHaveText('The payment exceeds the outstanding amount.');
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('7000');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText('TZS 13,000 outstanding')).toBeVisible();

  await page.goto('/more/reminders');
  await expect(page.getByText('Test loan')).toBeVisible();
  await page.getByRole('button', { name: 'Add reminder' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Monthly salary');
  await page.getByLabel('Type', { exact: true }).selectOption('income');
  await page.getByLabel('Next date').fill('2026-11-30');
  await page.getByLabel('Repeat', { exact: true }).selectOption('monthly');
  await page.getByLabel('Amount (TZS, optional)', { exact: true }).fill('60000');
  await page.getByRole('button', { name: 'Save reminder' }).click();
  await page.getByRole('button', { name: 'Record income' }).click();
  await expect(page.getByLabel('Amount (whole TZS)', { exact: true })).toHaveValue('60000');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('No transactions yet.')).toBeVisible();
  await page.goto('/more/reminders');
  await page.getByRole('button', { name: 'Mark done' }).click();
  await expect(page.getByText('Next 2026-12-30')).toBeVisible();
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page.getByRole('region', { name: 'Total balance' })).toContainText('TZS 100,000');
});
