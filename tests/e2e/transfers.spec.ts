import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function addAccount(page: Page, name: string, opening: string) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill(name);
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.locator('input[type=number]').fill(opening);
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('transfers money between accounts and reflects the movement once on each side', async ({ page }) => {
  await page.goto('/accounts');
  await addAccount(page, 'Synthetic cash', '50000');
  await addAccount(page, 'Synthetic wallet', '10000');

  await page.getByRole('tab', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Transfer', exact: true }).click();
  const amount = page.getByLabel('Amount (whole TZS)', { exact: true });
  const save = page.getByRole('button', { name: 'Save transfer' });
  await amount.fill('7000');
  await page.getByLabel('From account').selectOption({ label: 'Synthetic cash' });
  const destination = page.getByLabel('To account');
  await expect(destination.locator('option')).toHaveText(['Choose a destination account', 'Synthetic wallet']);
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('Choose a destination account.');
  await destination.selectOption({ label: 'Synthetic wallet' });
  await page.getByLabel('Date', { exact: true }).fill('2020-04-01');
  await save.click();
  const transfer = page.getByRole('listitem').filter({ hasText: 'Synthetic cash → Synthetic wallet' });
  await expect(transfer).toContainText('TZS 7,000');
  await page.reload();
  await expect(transfer).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(1);

  await transfer.getByRole('button', { name: 'Edit' }).click();
  await amount.fill('8000');
  await save.click();
  await expect(transfer).toContainText('TZS 8,000');

  await page.getByRole('tab', { name: 'Accounts' }).click();
  const cash = page.locator('ion-card').filter({ hasText: 'Synthetic cash' });
  const wallet = page.locator('ion-card').filter({ hasText: 'Synthetic wallet' });
  await expect(cash).toContainText('Recorded balance');
  await expect(cash).toContainText('TZS 42,000');
  await expect(wallet).toContainText('TZS 18,000');
});
