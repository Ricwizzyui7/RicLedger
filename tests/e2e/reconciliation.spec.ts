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
  await expect(account).toContainText('Not reconciled yet');
  await account.getByRole('button', { name: 'Reconcile balance' }).click();
  const reconciliationDialog = page.getByRole('dialog', { name: 'Reconcile Reconciled cash' });
  await expect(reconciliationDialog).toContainText('1 Dec 2026');
  await expect(reconciliationDialog).toContainText('Ledger balance now');
  await expect(reconciliationDialog).toContainText('TZS 0');
  await expect(reconciliationDialog.getByLabel('Observed balance (whole TZS)')).toHaveValue('');
  await expect(reconciliationDialog.getByRole('heading', { name: 'Reconcile Reconciled cash' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(reconciliationDialog.getByRole('button', { name: 'Save balance' })).toBeFocused();
  await page.locator('input[type=number]').fill('100000');
  await expect(reconciliationDialog).toContainText('Observed balance is TZS 100,000 higher than the ledger.');
  await page.getByRole('button', { name: 'Save balance' }).click();
  await expect(account).toContainText('Reconciled balance');
  await expect(account).toContainText('TZS 100,000');
  await expect(account.getByText('1 Dec 2026')).toHaveAttribute('datetime', '2026-12-01');

  await page.getByRole('tab', { name: 'Transactions' }).click();
  await addExpense(page, '2026-11-30', 'Backdated fare');
  await addExpense(page, '2026-12-01', 'Reconciliation day fare');
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(account).toContainText('TZS 95,000');

  await page.clock.setFixedTime(new Date('2026-12-03T09:00:00Z'));
  await page.getByRole('tab', { name: 'Transactions' }).click();
  await addExpense(page, '2026-12-02', 'Later fare');
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(account).toContainText('Recorded balance');
  await expect(account).toContainText('TZS 90,000');
  await expect(account).toContainText('Last reconciled 1 Dec 2026');
  await page.reload();
  await expect(account).toContainText('TZS 90,000');
  await expect(account).toContainText('Last reconciled 1 Dec 2026');

  await page.getByRole('tab', { name: 'Dashboard' }).click();
  const checkIn = page.getByRole('region', { name: 'Balance check-in' });
  await expect(checkIn).toContainText('1 of 1 account reconciled at least once.');
  await expect(checkIn).toContainText('Last reconciled 1 Dec 2026');
  await checkIn.getByRole('link', { name: 'Reconcile Reconciled cash' }).click();
  await expect(page.getByRole('heading', { name: 'Reconcile Reconciled cash' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(page.getByRole('heading', { name: 'Reconcile Reconciled cash' })).toHaveCount(0);
});
