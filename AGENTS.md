# RicLedger development instructions

## Working style

- Continue the existing Ionic Vue, Vue 3, TypeScript, Vite, Vue Router and Capacitor 8 application. Inspect the current implementation before making changes.
- Keep UI, business services, repositories, migrations and type definitions separated.
- Use safe TypeScript, parameterized SQL and clear validation. Avoid `any` and unrelated dependencies.
- Work incrementally and explain important design choices in plain language.
- Continue the approved roadmap incrementally. The user authorized routine development. Ask for specific approval when a consequential requirement needs their decision or an action needs explicit authorization.

## Data protection

- Preserve all existing user data and unrelated Git changes.
- The production SQLite database is `ricledger`. Automated tests must use an explicitly named database beginning `ricledger_test_`; never open, alter, reset or delete production data from a test.
- Keep schema changes additive and versioned. Never silently drop tables or rewrite undocumented legacy monetary values.
- Keep the legacy `opening_balance` column and its original value intact. Treat its units as unknown. Legacy account balances remain unknown until confirmed by the user.
- Store current TZS balances as integer minor units at 100 units per whole TZS. Display whole TZS amounts without decimal places. Validate amounts before conversion and avoid floating-point arithmetic for persisted money.
- Do not expose financial data in logs. Do not commit, push or install packages without the user's approval.

## Verification

- Run the checks requested for the current task and report their actual result. Do not describe a running, stalled or interrupted test as passed.
- Android encryption and persistence require Android-specific verification; do not infer those results from browser tests.
- Keep `REQUIREMENTS.md` aligned with approved product requirements and update `PROGRESS.md` after each development milestone.
