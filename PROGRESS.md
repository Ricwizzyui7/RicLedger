# RicLedger progress

## Balance check-in (21 December 2026)

- Account cards show the last local reconciliation date, **Not reconciled yet** for an account without a reconciliation, or an unavailable-date message for an incomplete older record. The date comes from the stored local day, with the existing timestamp fallback for older records. Known opening balances alone are not labeled reconciled. No migration or existing balance data changed.
- The dashboard shows how many accounts have been reconciled at least once and links directly to one account's reconciliation form. It suggests an unreconciled account first, then the account with the oldest available reconciliation date. The action only opens the form; saving remains a separate step.
- Lint, the TypeScript checked production build, 49 unit tests and all 12 Playwright browser tests passed. The reconciliation browser test covers the Dar es Salaam date across a UTC boundary, later transactions, reload, and the direct dashboard action. Lint now ignores generated `.qa-artifacts` files.
- On the offline Android 37 emulator, the separate `.qa` app opened the form from the dashboard, saved a synthetic reconciliation in `ricledger_test_android`, displayed **Last reconciled 21 Dec 2026**, and retained that date after force-stop and relaunch. The emulator was shut down afterward. The Galaxy release installation remains untested.
- Rebuilt the signed production APK after QA: `android/app/build/outputs/apk/release/app-release.apk` (SHA-256 `30EE71EDBE0A04B58BCFA1A37F6AAEC0A1585A2B2CC07EB95008E72866540637`). The offline Gradle release build passed, `apksigner` verified the existing release certificate, and all 79 packaged web assets matched the production build. The package is `io.ionic.starter`, version code 2 and version name 1.0.0. This APK supersedes the Backup Safety build below; follow `RELEASE.md` before replacing the installed Galaxy debug app.

## Backup Safety Check (21 December 2026)

- Added a separate read-only **Check backup file** action. It decrypts and validates a selected backup, shows the compatible ledger version and account, transaction and transfer counts, and does not open the restore confirmation or change the ledger. **Review for restore** remains a separate action.
- Added a dashboard Backup safety card with direct Save and Check links. It shows the last successful check date on this device and prompts another check after 30 days or when none has been recorded. Only the timestamp is stored locally; neither the passphrase nor decrypted backup data is kept as check status. The date does not claim the file still exists.
- Lint, the TypeScript checked production build, 49 unit tests and all 12 Playwright browser tests passed. Browser tests used isolated `ricledger_test_*` databases. The new browser coverage checks a wrong passphrase, a successful check without a restore prompt on a nonempty ledger, an unchanged balance and a check date that survives reload. The card and check form were visually reviewed at narrow phone width.
- On the offline Android 37 emulator, the separate `.qa` app opened a synthetic encrypted backup through Android's file picker. It showed the version and record counts without changing the existing test balance, and the check date remained after force-stop and relaunch. QA used only `ricledger_test_android`; the emulator was shut down afterward.
- Rebuilt and signed the production APK after QA: `android/app/build/outputs/apk/release/app-release.apk` (SHA-256 `DCF57DF7D6A8C938E704F6AAC87C057E09B8A4326E79814C4E48DDEB154AA660`). The offline Gradle build passed, `apksigner` verified the existing release certificate, and all 79 packaged web assets matched the current production build. The APK has application ID `io.ionic.starter`, version code 2 and version name 1.0.0. This APK replaces the one recorded in the pre-install section below. It has not been installed on the Galaxy; follow `RELEASE.md` to protect the existing ledger before switching signing certificates.

## Pre-install release verification (21 December 2026)

- The previous signed release APK was built before the 19 December data reliability fixes. Rebuilt the production web assets, synced Capacitor Android and assembled a signed release APK offline from the current source. That APK had SHA-256 `587597EF4896120D1109BA1199487FC7DFF27BA41F23136CA24F67B14431DC1B` and was later replaced by the Backup Safety build above.
- Lint, the TypeScript checked production build and 47 unit tests passed. All 12 Playwright browser tests passed using one worker and a separately started `e2e` Vite server. The default parallel Playwright run reported 12 successful cases but stalled during server shutdown, so it was interrupted and rerun with a clean exit. All automated database tests used names beginning `ricledger_test_`.
- Rebuilt the separate `.qa` Android APK from current source and ran it on an Android 37 emulator in read-only mode with airplane mode enabled. The QA app used `ricledger_test_android`, opened offline, saved a synthetic expense, updated the displayed balance and retained both after force-stop and relaunch. Its database file did not have a plaintext SQLite header. The emulator was shut down after testing.
- Rebuilt the signed production APK again after QA. The offline Gradle release build passed; `apksigner` verified its signature, certificate SHA-256 `AA:04:14:A4:C0:47:37:92:FB:58:2E:91:EE:0B:99:F4:B0:15:56:01:55:D3:EA:70:66:1C:83:80:83:53:04:5C`, application ID `io.ionic.starter`, version code 2 and version name 1.0.0. The QA emulator check does not replace testing installation, backup restore and persistence on the Galaxy. Follow `RELEASE.md` before replacing the installed debug app; the signed release has not been installed on the Galaxy.

## Data reliability follow-up (19 December 2026)

- Account edits and reconciliations now check whether SQLite actually updated a row. If the account no longer exists, saving stays open and shows a clear error instead of appearing successful.
- Historical balance requests before a reconciliation date now use the confirmed opening balance and movements through the requested date. Legacy opening balances remain unknown.
- The Accounts screen shows a retry action when account data fails to load, without presenting an empty ledger or raw database errors.
- Verification: 47 unit tests, 12 isolated browser tests, and the production web build passed. Android saving was not retested because no device was connected. The production `ricledger` database was not opened by tests.

## Current phase — Release preparation (17 December 2026)

- Added a monthly salary allocation plan for existing accounts. Plans store whole-TZS amounts as integer minor units, show allocated and remaining amounts, and never change ledger balances or create transactions. Additive migration 10 adds only the plan tables. Encrypted version 9 backups remain restorable after this migration.
- Replaced the default Capacitor launcher, splash and favicon artwork with RicLedger branding. The Android 12+ system splash now uses the same deep green theme.
- Android database startup now reconciles stale native SQLite handles after a WebView reload and reuses an open connection. The production database remains `ricledger`; Android QA uses only `ricledger_test_android` in the separate `.qa` package.
- Configured release signing from process environment variables, retained application ID `io.ionic.starter`, and set version code 2 / version name 1.0.0. A new private signing key and its recovery credentials are stored outside the repository under `%USERPROFILE%\.ricledger\signing`. The signed APK is `android/app/build/outputs/apk/release/app-release.apk` (SHA-256 `B5F4F01B88FE7220857191CCAD932A2E30CE585757F177FD73F12CEABA348B4E`).
- Lint, the production web build, 45 unit tests and 12 Playwright tests passed. Capacitor Android sync and the offline Gradle release build passed. `apksigner` verified the signed APK; its package ID is `io.ionic.starter`, version code 2, and certificate SHA-256 is `AA:04:14:A4:C0:47:37:92:FB:58:2E:91:EE:0B:99:F4:B0:15:56:01:55:D3:EA:70:66:1C:83:80:83:53:04:5C`.
- On an Android 37 emulator, the isolated QA APK opened an encrypted test database, saved salary allocations without changing balances, and retained an offline expense, its balance and the salary plan after force-stop and relaunch. Full WebView reload also retained the data. Backgrounding displayed the PIN lock. The Android document picker saved a synthetic encrypted backup; both version 10 and version 9 synthetic backups restored account balances and history through the picker. No production data was used in QA.
- Before the Galaxy moves from its debug signing certificate to the new release certificate, the user must export and review an encrypted backup, keep the backup passphrase and release signing credentials safe, then uninstall the debug app, install the signed APK, restore and compare the ledger. The signed release has not been installed on the Galaxy. Follow `RELEASE.md` for the sequence.

## Previous phase — Card and navigation redesign

- The dashboard highlights the total balance in a deep green card and gives each account a separate balance card. Income and expense shortcuts have larger tap targets.
- Accounts use icons for cash, bank, and mobile wallets. The cards group the balance and its status while keeping Edit and Reconcile balance easy to reach.
- Transaction history uses distinct icons for income, expenses, and transfers. Categories and finance tools share the same card styling, and the selected bottom tab has a highlighted icon.
- The production build, lint, 35 unit tests, and 11 Playwright tests passed. Browser checks used isolated databases and covered the design in light and dark mode, including navigation and scrolling at 320 pixels wide.
- The debug APK was rebuilt offline and verified against the previous APK's package ID and signing certificate. The redesigned build has yet to be tried on the Galaxy S10+.
- Refined card typography with the device's system font, smaller shared text sizes, and aligned amounts. Long names can wrap and wide amounts move below the description when needed. Reconcile buttons align across two-column rows.
- The typography update passed lint, the production build, 35 unit tests, and 11 Playwright tests. Visual checks covered light and dark layouts, long names and 14-digit TZS amounts at 320 pixels, and equal button alignment at 760 pixels. The rebuilt APK matches the previous package ID and signing certificate.

## Previous phase — Finance tools, privacy and recovery

- More opens Budgets, Savings, Debts, Reminders, Reports, Privacy and Backup and restore.
- Migration 7 adds monthly overall and expense category budgets. Spending progress uses posted expenses through today, and the dashboard alerts at 80% or above.
- Migration 8 adds savings goals, including general savings without a target, and debts owed in either direction. Contributions, withdrawals and repayments are tracked separately from account transactions as requested.
- Migration 9 adds one time, weekly and monthly reminders for income and expenses. Outstanding debts appear as reminders on their due date. The app can open transaction entry from a reminder. Only saving the form creates a transaction.
- Reports default to the current week. Daily and monthly views, category breakdowns, six month comparisons, betting expenses, balances, savings and debts use the current local ledger.
- Privacy settings offer a six digit PIN and amount hiding. The PIN locks the app interface on startup and when backgrounded. Backups use a separate passphrase.
- Backup exports protect the ledger with AES-GCM and a passphrase. Restore checks the backup before writing, requires confirmation, and runs in one transaction on an empty ledger with only default categories. PIN and display preferences are device settings.

### Verification and release status

- 35 unit tests and 11 Playwright tests passed. Browser coverage includes budget alerts, savings and debt isolation, reminder scheduling, reports, PIN locking and an encrypted backup round trip with a renamed category.
- The production web build, full lint and Capacitor Android asset sync passed. Gradle downloaded the approved dependencies and built the normal and QA debug APKs. The normal APK also rebuilt offline from the cache and its signature verified.
- The normal debug APK is at `android/app/build/outputs/apk/ricledger/RicLedger-debug.apk`. Release signing remains open.
- Android emulator testing used a separate `.qa` app package and the `ricledger_test_android` database. With airplane mode on and Wi-Fi disabled, SQLCipher opened schema version 9, a test expense updated the balance, and both values persisted after force-stopping and relaunching the app. The test database file had no plaintext SQLite header.
- The Android system document picker saved an encrypted backup on the QA emulator and the app confirmed the write. Backup restore remains verified by the browser round trip.
- On a physical Galaxy S10+ running Android 12, installation from the phone's file manager stalled. The verified debug APK subsequently installed successfully over USB, and the user confirmed RicLedger opened.
- The user also confirmed that both account balances from a test transfer persisted after closing and reopening RicLedger on the Galaxy.

## Previous phase — Dashboard and navigation

- The app opens on a dashboard with a total and individual account balances. If an account balance is unknown, the dashboard identifies the displayed total as known balances only and shows which accounts need confirmation.
- Dashboard shortcuts open the existing income or expense form. Balances refresh when returning to the dashboard.
- Bottom tabs connect Dashboard, Accounts, Transactions and Categories. The earlier direct URLs remain available.
- The dashboard, tabs and account cards follow the system light or dark theme.

### Verification

- 32 unit tests and 7 Playwright tests passed. Browser coverage verifies startup, selected tabs, partial totals and balance refresh after both quick entry actions.
- The production build, e2e type check and focused lint passed. The mobile dashboard was visually checked in light and dark mode using isolated browser data.
- Android device verification remains open.

## Previous phase — Transactions, transfers and account balances

- The Transactions screen supports recording, searching, editing and deleting income, expenses and transfers. Deletion asks for confirmation.
- Migration 4 adds dated income and expense records. Migration 5 adds a separate transfers table with a source and destination. Migration 6 adds a local reconciliation date. Each migration commits its schema change and version marker together.
- Accounts with a confirmed opening balance show that opening plus recorded activity through today. The source loses the transfer amount and the destination gains it. Unconfirmed legacy balances remain unknown.
- Reconciliation uses the confirmed balance as the starting point. Entries on or before the reconciliation day stay in history. Entries dated after that day and through today adjust the balance. Older snapshots use the local date of the existing reconciliation timestamp.

### Verification

- 32 unit tests and 6 Playwright tests passed. Browser coverage includes edit and reload, canceled and confirmed deletion, both sides of an edited transfer, and the reconciliation date cutoff in Dar es Salaam.
- The production build, e2e type check, and lint on the new ledger files passed. The build still reports the existing Vite, browser crypto and bundle size warnings.
- Android SQLite migration, encryption and persistence still need device or emulator verification.

## Previous phase — Category Management

- Added a Categories screen linked from Accounts. It groups expense and income categories and supports creating and renaming them.
- Migration 3 adds the nine default expense categories and retains existing rows. A default with a matching existing name is skipped to preserve the existing category and its type.
- Category saves trim names and reject blanks and duplicates. Renames keep category IDs and types.
- Web SQLite now saves writes to the browser store so edits persist after reload. Browser tests keep a unique test database through reloads and use a separate Vite port.

### Verification

- `npm.cmd run test:unit` passed all 12 tests. `npm.cmd run build` and `npm.cmd run typecheck:e2e` also passed.
- Playwright passed all 3 browser tests. The category test covers all nine defaults, name validation, creation, rename and reload. The database test covers preservation of existing category names, IDs and types through migration 3.
- Playwright hung during automatic Vite shutdown in this Windows environment. For a clean run, start Vite separately with `npm.cmd run dev -- --mode e2e --host 127.0.0.1 --port 4173 --strictPort`. In the test shell set `$env:RICLEDGER_E2E_REUSE_SERVER = '1'` and run `npm.cmd run test:e2e -- --workers=1`.

### Remaining work

- Verify SQLite migration, encryption and persistence on Android.

## Previous phase: Account Management

### Implemented

- SQLite setup uses explicit production and isolated test database purposes. Production remains named `ricledger`.
- Schema migrations are additive through version 2, adding nullable account details, opening minor balance and reconciliation fields while retaining legacy `opening_balance`.
- Account repository and service support create, list, edit and reconcile with 100 integer minor units per whole TZS.
- The Accounts screen has add/edit/reconcile forms, whole-TZS formatting, empty and error states, and form validation.
- The screen obtains the database through a lazily resolved service and application startup awaits production initialization before mounting.
- Playwright runs Vite in explicit `e2e` mode; app startup there uses a unique `ricledger_test_app_...` name rather than the production database name.
- Account unit coverage includes creation, listing, editing, minor-unit conversion, reconciliation, invalid names and amounts, and legacy unknown balances.
- Browser integration uses a unique `ricledger_test_` database, exercises account create/list/edit/reconcile and persistence after close/reopen, and closes the connection. The per-test Playwright browser context isolates and discards its IndexedDB store on teardown.

### Verification so far

- `npm.cmd run test:unit`: passed, 11 tests across 3 files.
- `npm.cmd run build`: passed. Existing Vite config, browser crypto externalization and large bundle warnings remain.
- `npm.cmd run test:e2e -- tests/e2e/app.spec.ts tests/e2e/database.spec.ts --workers=1 --reporter=line`: passed, 2 tests. Vite was started separately in `e2e` mode so Playwright could reuse it and exit cleanly.
- `npm.cmd run typecheck:e2e`: passed.
- Android-specific encryption and persistence are unverified.

### Remaining work

- Review the standalone `removeTestDatabase()` helper before reusing it; web tests currently rely on isolated Playwright-context teardown because the SQLite web delete API reported a missing-connection error when invoked after closing that connection.
- Verify Android-specific encryption and persistence on an Android device or emulator.
