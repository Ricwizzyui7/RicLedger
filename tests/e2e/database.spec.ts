import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    runSqliteIntegration: () => Promise<void>;
    sqliteIntegrationResult?: {
      ok: boolean;
      error?: string;
      databaseName?: string;
      connectionClosed?: boolean;
      stage?: string;
    };
  }
}

test('web SQLite initializes and persists an isolated synthetic record', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/tests/browser/database.html');
  await page.waitForFunction(() => typeof window.runSqliteIntegration === 'function');
  await page.evaluate(() => {
    void window.runSqliteIntegration();
  });
  await page.waitForFunction(
    () => window.sqliteIntegrationResult?.stage === 'complete' || Boolean(window.sqliteIntegrationResult?.error),
    undefined,
    { timeout: 30_000 },
  );

  const result = await page.evaluate(() => window.sqliteIntegrationResult);
  expect(result?.ok, `${result?.error ?? 'failed at stage: ' + result?.stage}`).toBe(true);
  expect(result?.connectionClosed).toBe(true);
  await expect(page.locator('#result')).toHaveText(JSON.stringify(result));
  // Each Playwright test has a disposable browser context; its IndexedDB store
  // is removed when the test context closes.
});
