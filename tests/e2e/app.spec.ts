import { expect, test } from '@playwright/test';

test('opens the dashboard and provides bottom navigation after startup', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Set up your first account' })).toBeVisible();
  const navigation = page.getByRole('tablist', { name: 'Main navigation' });
  await expect(navigation.locator('ion-label')).toHaveText([
    'Dashboard',
    'Accounts',
    'Transactions',
    'Categories',
    'More',
  ]);
  await expect(navigation.getByRole('tab', { name: 'Dashboard' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: 'Set up an account' }).click();
  await expect(page.getByRole('heading', { name: 'Accounts', level: 1 })).toBeVisible();
  await expect(navigation.getByRole('tab', { name: 'Accounts' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Add account', exact: true })).toBeVisible();
});
