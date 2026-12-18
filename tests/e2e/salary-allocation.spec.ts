import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function addAccount(page: Page, name: string, opening: string) {
  await page.goto('/accounts');
  await page.locator('ion-header').getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill(name);
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.locator('input[type=number]').fill(opening);
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

test('plans salary across accounts without moving ledger money', async ({ page }) => {
  await addAccount(page, 'Salary cash', '100000');
  await addAccount(page, 'Savings wallet', '0');
  await page.goto('/more/salary-allocation');
  await page.getByLabel('Month').fill('2026-12');
  await page.getByLabel('Salary amount (whole TZS)').fill('100000');
  await page.getByRole('button', { name: 'Save salary plan' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toContainText(
    'Remaining to allocate: TZS 100,000',
  );

  await page.getByLabel('Account', { exact: true }).selectOption({ label: 'Salary cash' });
  await page.getByLabel('Planned amount (whole TZS)').fill('60000');
  await page.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toContainText(
    'Remaining to allocate: TZS 40,000',
  );
  await page.getByLabel('Account', { exact: true }).selectOption({ label: 'Savings wallet' });
  await page.getByLabel('Planned amount (whole TZS)').fill('50000');
  await page.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByRole('alert')).toHaveText('Allocations cannot exceed the monthly salary.');
  await page.getByLabel('Planned amount (whole TZS)').fill('40000');
  await page.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toContainText('Remaining to allocate: TZS 0');
  await page.reload();
  const savings = page.getByRole('article').filter({ hasText: 'Savings wallet' });
  await expect(savings).toContainText('TZS 40,000 planned');
  await savings.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Planned amount (whole TZS)').fill('30000');
  await page.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toContainText(
    'Remaining to allocate: TZS 10,000',
  );
  await savings.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(savings).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove monthly plan' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page.getByRole('region', { name: 'Total balance' })).toContainText('TZS 100,000');
  await page.getByRole('tab', { name: 'Transactions' }).click();
  await expect(page.getByText('No transactions yet.')).toBeVisible();
});
