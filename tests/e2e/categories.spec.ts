import { expect, test } from '@playwright/test';

test('manages categories and persists edits across app reloads', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Categories' }).click();
  await expect(page).toHaveURL(/\/categories$/);
  const expenses = page.locator('section').filter({ hasText: 'Expense categories' });
  await expect(expenses.locator('li > span')).toHaveText([
    'Betting',
    'Entertainment and leisure',
    'Family support',
    'Food and groceries',
    'Mobile bundles and airtime',
    'Other expenses',
    'Personal care',
    'Savings and investments',
    'Transport',
  ]);

  await page.getByRole('button', { name: 'Add category' }).click();
  const name = page.getByLabel('Category name');
  const save = page.getByRole('button', { name: 'Save category' });
  await name.fill('   ');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('Enter a category name.');

  await name.fill('  transport  ');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('A category with this name already exists.');

  await page.getByLabel('Type', { exact: true }).selectOption('income');
  await name.fill('  Consulting  ');
  await save.click();
  const income = page.locator('section').filter({ hasText: 'Income categories' });
  const consulting = income.getByRole('listitem').filter({ hasText: 'Consulting' });
  await expect(consulting).toBeVisible();

  await consulting.getByRole('button', { name: 'Rename Consulting' }).click();
  await expect(name).toHaveValue('Consulting');
  await name.fill('Transport');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('A category with this name already exists.');
  await name.fill('Freelance work');
  await save.click();
  await expect(income.getByText('Freelance work')).toBeVisible();

  await page.reload();
  await expect(income.getByText('Freelance work')).toBeVisible();
  await expect(consulting).toHaveCount(0);
  await expect(expenses.getByRole('listitem')).toHaveCount(9);
});
