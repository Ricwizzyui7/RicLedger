import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function addAccount(page: Page, name: string, openingBalance: string) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill(name);
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.locator('input[type=number]').fill(openingBalance);
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('labels partial balances and refreshes the dashboard after quick entry', async ({ page }) => {
  await page.goto('/accounts');
  await addAccount(page, 'Test cash', '50000');
  await addAccount(page, 'Test wallet', '10000');

  const dashboardTab = page.getByRole('tab', { name: 'Dashboard' });
  const completeTotal = page.getByRole('region', { name: 'Total balance' });
  await dashboardTab.click();
  await expect(completeTotal).toContainText('TZS 60,000');
  await page.getByRole('link', { name: 'Manage accounts' }).click();
  const wallet = page.locator('ion-card').filter({ hasText: 'Test wallet' });
  await wallet.getByRole('button', { name: 'Edit' }).click();
  await page.locator('input[type=number]').fill('');
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(wallet).toContainText('Balance not set');
  await dashboardTab.click();

  const knownTotal = page.getByRole('region', { name: 'Known balances' });
  await expect(knownTotal).toContainText('TZS 50,000');
  await expect(knownTotal).toContainText('1 account needs a confirmed balance.');
  await expect(page.getByRole('listitem').filter({ hasText: 'Test wallet' })).toContainText('Balance not set');

  await page.getByRole('button', { name: 'Add income' }).click();
  await expect(page.getByRole('heading', { name: 'Add income', exact: true })).toBeVisible();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('20000');
  await page.getByLabel('Account', { exact: true }).selectOption({ label: 'Test cash' });
  await page.getByRole('button', { name: 'Save transaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Income' })).toContainText('TZS 20,000');
  await dashboardTab.click();
  await expect(knownTotal).toContainText('TZS 70,000');

  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByRole('heading', { name: 'Add expense', exact: true })).toBeVisible();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('5000');
  await page.getByLabel('Account', { exact: true }).selectOption({ label: 'Test cash' });
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Transport' });
  await page.getByRole('button', { name: 'Save transaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Transport' })).toContainText('TZS 5,000');
  await dashboardTab.click();
  await expect(knownTotal).toContainText('TZS 65,000');
});
