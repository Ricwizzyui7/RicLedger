import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ timezoneId: 'Africa/Dar_es_Salaam' });

async function addExpense(page: Page, date: string, note: string) {
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('5000');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Transport' });
  await page.getByLabel('Date', { exact: true }).fill(date);
  await page.getByLabel('Note (optional)', { exact: true }).fill(note);
  await page.getByRole('button', { name: 'Save transaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: note })).toBeVisible();
}

test('uses the reconciliation day as the balance cutoff and retains earlier history', async ({ page }) => {
  // It is already December 1 in Dar es Salaam while the UTC date is November 30.
  await page.clock.setFixedTime(new Date('2026-11-30T22:00:00Z'));
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Add account', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill('Reconciled cash');
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.getByRole('button', { name: 'Save account' }).click();
  const account = page.locator('ion-card').filter({ hasText: 'Reconciled cash' });
  await account.getByRole('button', { name: 'Reconcile balance' }).click();
  await page.locator('input[type=number]').fill('100000');
  await page.getByRole('button', { name: 'Save balance' }).click();
  await expect(account).toContainText('Reconciled balance');
  await expect(account).toContainText('TZS 100,000');

  await page.getByRole('tab', { name: 'Transactions' }).click();
  await addExpense(page, '2026-11-30', 'Backdated fare');
  await addExpense(page, '2026-12-01', 'Reconciliation day fare');
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(account).toContainText('TZS 100,000');

  await page.clock.setFixedTime(new Date('2026-12-03T09:00:00Z'));
  await page.getByRole('tab', { name: 'Transactions' }).click();
  await addExpense(page, '2026-12-02', 'Later fare');
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(account).toContainText('Recorded balance');
  await expect(account).toContainText('TZS 95,000');
  await page.reload();
  await expect(account).toContainText('TZS 95,000');
});
