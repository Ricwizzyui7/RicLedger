# RicLedger requirements

## Product and platform

RicLedger is an offline-first personal finance application for Android, built with Ionic Vue, Vue 3, TypeScript, Vite, Vue Router, Capacitor 8 and SQLite. Core financial features must work locally without a remote backend. English is the application language, and the interface should be practical, modern and simple to use.

## Money and data

- Currency is Tanzanian Shillings (TZS), displayed as whole amounts without decimals.
- Persist new balances as integer minor units using 100 units per whole TZS.
- Preserve existing financial records and undocumented legacy amounts. Do not infer the unit of the legacy `opening_balance` field or automatically convert it.
- Keep SQLite migrations additive and versioned. Use parameterized queries and validate user input.
- Keep automated tests isolated from production database `ricledger`.
- Provide PIN authentication, balance hiding and manual backup functionality. Do not expose sensitive financial information in logs or silently delete financial data.

## Account Management

- Provide HaloPesa, cash and user-created accounts with flexible names and types.
- Support account creation, listing, editing, opening balances, balance tracking and reconciliation.
- Allow money to be distributed across accounts. Transfers move one amount from a source to a different destination account and stay separate from income and expenses.
- Existing legacy accounts retain their original `opening_balance` values. Their current balance is unknown until the user supplies a confirmed opening or reconciled balance.
- For accounts with a confirmed opening balance, include recorded income, expenses and both sides of transfers through the current local date.
- A reconciled balance covers activity through the local reconciliation day. Only entries dated after that day change the displayed balance. Earlier entries remain available in history and future reports.
- Show each account's last reconciliation date, or clearly indicate when it has never been reconciled. A known opening balance alone does not count as a reconciliation. Show a dashboard balance check-in summary with a direct action to reconcile an account.

## Category Management

- List categories by type and let users create and rename income and expense categories.
- Require a name and reject names already in use after trimming spaces and comparing case. The existing schema uses one name namespace for both types.
- Add the default expense categories during migration and preserve existing categories.

## Income and expenses

- Record monthly salary and occasional additional income manually; provide salary reminders, history and analysis.
- Record expenses manually with amount, category and account. Provide quick entry, editing, deletion with confirmation, search and history.
- Record a date and an optional note for each entry. An income category is optional. An expense category is required.
- Do not support receipt attachments.
- Initial expense categories: food and groceries; transport; mobile bundles and airtime; family support; personal care; entertainment and leisure; savings and investments; betting; other expenses.

## Budgets, savings, debts and reminders

- Support overall and category budgets, spending alerts and progress tracking.
- Budgets use monthly limits. Spending alerts appear in the app when spending reaches 80% of a limit or more.
- Support multiple savings goals, contributions and progress tracking, including general savings.
- Track money owed by and to the user, repayments, outstanding balances and reminders.
- Savings activity and debt repayments update their own trackers. Users record any account movement separately in Transactions.
- Support recurring income and expenses and in-app salary, expense and debt reminders. Reminders prompt the user and do not automatically deduct money.
- Support a monthly salary allocation plan with whole-TZS amounts assigned to existing accounts. Show allocated and unallocated totals. The plan does not change balances; the user records account movements separately. A broader financial planning feature and remaining-balance forecasting are not currently required.

## Reports

Provide daily, weekly and monthly financial summaries; income versus expenses; category breakdowns; monthly trends and comparisons; savings progress; debt summaries; individual and combined account balances; betting expenditure; and monthly performance. Use charts and numerical summaries where useful. The default reporting period is weekly.

## User experience

- Use system-controlled light and dark themes, bottom navigation, consistent typography and spacing, clear validation, and useful empty states.
- Prioritize account balances on the dashboard and provide quick income and expense actions with simple transaction entry.
- Show individual balances and their total on the dashboard. Label partial totals and identify accounts with an unknown balance.
- Ask for confirmation before destructive user actions.

## Privacy and recovery

- Offer a six digit app PIN with a retry delay and lock when the app opens or moves to the background.
- Offer amount hiding in summaries and transaction history.
- Export passphrase encrypted backups on demand. Restore after a preview and confirmation into an empty ledger with only default categories.
- Let users check an encrypted backup file and passphrase without restoring it or changing their ledger. Show the compatible ledger version and record counts after a successful check.
- Show the last successful backup check date on the dashboard and prompt another check when none has been recorded or 30 days have passed. Keep only the check timestamp on this device; never store the passphrase or decrypted backup data as check status, and do not imply the file still exists.

## Delivery sequence

The roadmap proceeds through project setup, database foundation, account management, category management, income and expense transactions, transfers and balance calculations, dashboard and navigation, budgets, savings, debts and loans, recurring transactions and reminders, reports, PIN and privacy, backup and recovery, interface refinement, Android integration and device testing, and final testing and release preparation. The user authorized incremental progress through the roadmap and will be consulted for consequential decisions that require their input.
