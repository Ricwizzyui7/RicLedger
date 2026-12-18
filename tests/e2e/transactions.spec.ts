import { expect, test } from '@playwright/test';

test('records income and expenses, searches, edits and confirms deletion', async ({ page }) => {
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Add account', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill('Synthetic cash');
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic cash' })).toBeVisible();

  await page.getByRole('tab', { name: 'Transactions' }).click();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(page.getByText('No transactions yet.')).toBeVisible();

  const amount = page.getByLabel('Amount (whole TZS)', { exact: true });
  const note = page.getByLabel('Note (optional)', { exact: true });
  const save = page.getByRole('button', { name: 'Save transaction' });
  await page.getByRole('button', { name: 'Add income' }).click();
  await amount.fill('175000');
  await page.getByLabel('Date', { exact: true }).fill('2026-11-30');
  await note.fill('Monthly salary');
  await save.click();
  const salary = page.getByRole('listitem').filter({ hasText: 'Monthly salary' });
  await expect(salary).toContainText('+TZS 175,000');

  await page.getByRole('button', { name: 'Add expense' }).click();
  await amount.fill('1.5');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('Enter a positive amount in whole TZS.');
  await amount.fill('2500');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('Choose an expense category.');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Transport' });
  await page.getByLabel('Date', { exact: true }).fill('2026-12-01');
  await note.fill('Bus fare');
  await save.click();
  const bus = page.getByRole('listitem').filter({ hasText: 'Bus fare' });
  await expect(bus).toContainText('−TZS 2,500');
  await expect(page.getByRole('listitem').first()).toContainText('Bus fare');

  const search = page.getByLabel('Search transactions');
  await search.fill('tRaNsPoRt');
  await expect(bus).toBeVisible();
  await expect(salary).toHaveCount(0);
  await bus.getByRole('button', { name: 'Edit' }).click();
  await expect(amount).toHaveValue('2500');
  await amount.fill('3000');
  await save.click();
  await expect(bus).toContainText('−TZS 3,000');
  await page.reload();
  await expect(bus).toContainText('−TZS 3,000');

  await bus.getByRole('button', { name: 'Delete' }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(bus).toBeVisible();
  await bus.getByRole('button', { name: 'Delete' }).click();
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(bus).toHaveCount(0);
  await page.reload();
  await expect(salary).toBeVisible();
  await expect(bus).toHaveCount(0);
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await expect(page.locator('ion-card').filter({ hasText: 'Synthetic cash' })).toContainText('TZS 175,000');
});
