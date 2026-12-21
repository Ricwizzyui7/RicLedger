import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function createSampleAccount(page: Page) {
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Add account', exact: true }).click();
  await page.getByPlaceholder('e.g. HaloPesa').fill('Private test wallet');
  await page.getByPlaceholder('e.g. Mobile wallet or Cash').fill('Cash');
  await page.locator('input[type=number]').fill('123456');
  await page.getByRole('button', { name: 'Save account' }).click();
  await expect(page.getByRole('heading', { name: 'Private test wallet' })).toBeVisible();
}

test('hides amounts and requires the PIN after locking and reloading', async ({ page }) => {
  await createSampleAccount(page);
  await page.goto('/more/privacy');
  await page.getByText('Hide amounts in summaries and history', { exact: true }).click();
  await page.getByLabel('New PIN (six digits)', { exact: true }).fill('291630');
  await page.getByLabel('Confirm new PIN', { exact: true }).fill('291630');
  await page.getByRole('button', { name: 'Save PIN', exact: true }).click();
  await expect(page.getByText('PIN saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Lock now' }).click();
  await expect(page.getByRole('heading', { name: 'Unlock RicLedger' })).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await page.getByLabel('PIN', { exact: true }).fill('291630');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page.getByRole('region', { name: 'Total balance' })).toContainText('Amount hidden');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Unlock RicLedger' })).toBeVisible();
  await page.getByLabel('PIN', { exact: true }).fill('291631');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Incorrect PIN.');
});

test('opens encrypted backups only with the passphrase and restores only to an empty ledger', async ({
  page,
  browser,
}, testInfo) => {
  await createSampleAccount(page);
  await page.goto('/categories');
  await page.getByRole('button', { name: 'Rename Transport' }).click();
  await page.getByLabel('Category name', { exact: true }).fill('Local travel');
  await page.getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByText('Local travel', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel('Amount (whole TZS)', { exact: true }).fill('3456');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Local travel' });
  await page.getByRole('button', { name: 'Save transaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Local travel' })).toBeVisible();
  await page.goto('/more/salary-allocation');
  await page.getByLabel('Month').fill('2026-12');
  await page.getByLabel('Salary amount (whole TZS)').fill('20000');
  await page.getByRole('button', { name: 'Save salary plan' }).click();
  await page.getByLabel('Account', { exact: true }).selectOption({ label: 'Private test wallet' });
  await page.getByLabel('Planned amount (whole TZS)').fill('15000');
  await page.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByRole('region', { name: 'Allocation summary' })).toContainText(
    'Remaining to allocate: TZS 5,000',
  );
  await page.goto('/more/backup');
  const passphrase = 'Synthetic backup phrase';
  await page.getByLabel('Backup passphrase (at least 12 characters)', { exact: true }).fill(passphrase);
  await page.getByLabel('Repeat backup passphrase').fill(passphrase);
  const downloadReady = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save backup file' }).click();
  const download = await downloadReady;
  const filename = testInfo.outputPath('backup.ricledger.json');
  await download.saveAs(filename);

  async function review(target: Page, password: string) {
    await target.getByLabel('Backup file', { exact: true }).setInputFiles(filename);
    await target.getByLabel('Backup file passphrase').fill(password);
    await target.getByRole('button', { name: 'Review for restore' }).click();
  }

  async function checkBackup(target: Page, password: string) {
    await target.getByLabel('Backup file', { exact: true }).setInputFiles(filename);
    await target.getByLabel('Backup file passphrase').fill(password);
    await target.getByRole('button', { name: 'Check backup file' }).click();
  }

  await checkBackup(page, 'Wrong test passphrase');
  await expect(page.getByRole('alert')).toHaveText('Could not open this backup. Check the file and passphrase.');
  await expect(page.getByText('Backup file checked.', { exact: false })).toHaveCount(0);
  await checkBackup(page, passphrase);
  await expect(page.getByRole('status')).toContainText('Backup file checked.');
  await expect(page.getByRole('status')).toContainText('1 account');
  await expect(page.getByRole('status')).toContainText('1 transaction');
  await expect(page.getByRole('status')).toContainText('0 transfer');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await expect(page.getByRole('region', { name: 'Total balance' })).toContainText('TZS 120,000');
  await expect(page.getByRole('region', { name: 'Backup safety' })).toContainText('Last checked on this device');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Backup safety' })).toContainText('Last checked on this device');
  await expect(page.getByRole('region', { name: 'Total balance' })).toContainText('TZS 120,000');

  await page.getByRole('region', { name: 'Backup safety' }).getByRole('link', { name: 'Check backup file' }).click();
  await expect(page).toHaveURL(/\/more\/backup\?action=check/);
  await expect(page.getByRole('button', { name: 'Check backup file' })).toBeInViewport();

  await page.goto('/more/backup');
  await review(page, passphrase);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Restore requires an empty ledger with only default categories.');

  const target = await browser.newPage({ baseURL: 'http://127.0.0.1:4173' });
  try {
    await target.goto('/more/backup');
    await review(target, 'Wrong test passphrase');
    await expect(target.getByRole('alert')).toHaveText('Could not open this backup. Check the file and passphrase.');
    await review(target, passphrase);
    await target.getByRole('alertdialog').getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(target.getByText('Backup restored.')).toBeVisible();
    await target.getByRole('tab', { name: 'Dashboard' }).click();
    await expect(target.getByRole('region', { name: 'Total balance' })).toContainText('TZS 120,000');
    await target.getByRole('tab', { name: 'Transactions' }).click();
    await expect(target.getByRole('listitem').filter({ hasText: 'Local travel' })).toContainText('TZS 3,456');
    await target.getByRole('tab', { name: 'Categories' }).click();
    await expect(target.getByText('Transport', { exact: true })).toHaveCount(0);
    await target.goto('/more/salary-allocation');
    await target.getByLabel('Month').fill('2026-12');
    await expect(target.getByRole('region', { name: 'Allocation summary' })).toContainText(
      'Remaining to allocate: TZS 5,000',
    );
    await expect(target.getByRole('article').filter({ hasText: 'Private test wallet' })).toContainText(
      'TZS 15,000 planned',
    );
  } finally {
    await target.close();
  }
});
