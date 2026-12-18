# Android release procedure

RicLedger's Android application ID remains `io.ionic.starter`. The first release uses version code 2 and version name 1.0.0. Release APKs use a private signing key supplied at build time; no key or password belongs in this repository.

## Protect the existing Galaxy ledger

The currently installed Galaxy APK is debug signed. Android will not install an APK signed with the new private release key as an update to it, even with the same application ID. Uninstalling the debug app removes its app data.

1. In the existing app, export an encrypted backup with a passphrase of at least 12 characters. Keep the passphrase separately, save a second copy of the backup file outside the app's private storage, and note the expected account balances and record counts for comparison after restore.
2. In the existing Galaxy app, select the exported file under **Restore from a backup**, enter its passphrase, and tap **Review backup**. Check the account, transaction and transfer counts in the confirmation, then cancel. This verifies that the file can be decrypted without writing to the ledger. Keep the original app and both backup copies until this check succeeds. Test the restore flow separately in an isolated QA installation using a synthetic backup, never a copy of the real ledger.
3. After the separate QA build has been tested with synthetic data and the signed release APK's package ID and certificate have been verified, uninstall the debug app, install the signed release APK, and restore the verified backup. Compare account balances and record counts with the values noted before uninstalling, before using the new installation for additional entries.
4. Set the PIN and amount-hiding preference again. These device settings are not included in the ledger backup.

Do not uninstall the existing app until the backup and passphrase have been verified. Do not use the production `ricledger` database for automated tests.

## Build and sign

The private keystore and recovery credentials for this release are under `%USERPROFILE%\.ricledger\signing`, outside the repository. Keep secure copies of both files in separate storage before distributing the APK; future updates require the same key. The release certificate SHA-256 fingerprint is `AA:04:14:A4:C0:47:37:92:FB:58:2E:91:EE:0B:99:F4:B0:15:56:01:55:D3:EA:70:66:1C:83:80:83:53:04:5C`. The release Gradle configuration reads four environment variables in the build process:

| Variable | Value |
| --- | --- |
| `RICLEDGER_RELEASE_KEYSTORE` | Absolute path to the private keystore |
| `RICLEDGER_RELEASE_STORE_PASSWORD` | Keystore password |
| `RICLEDGER_RELEASE_KEY_ALIAS` | Signing key alias |
| `RICLEDGER_RELEASE_KEY_PASSWORD` | Signing key password |

All four variables must be set to sign the release. Without them, Gradle produces an unsigned release artifact. A partial configuration fails before building. Do not write credentials to project files, command history, logs or issue reports. On this workstation, load the ignored recovery file into a build shell without printing its contents:

```powershell
$signing = Get-Content (Join-Path $env:USERPROFILE '.ricledger\signing\release-credentials.json') -Raw | ConvertFrom-Json
$env:RICLEDGER_RELEASE_KEYSTORE = $signing.keystore
$env:RICLEDGER_RELEASE_STORE_PASSWORD = $signing.storePassword
$env:RICLEDGER_RELEASE_KEY_ALIAS = $signing.alias
$env:RICLEDGER_RELEASE_KEY_PASSWORD = $signing.keyPassword
```

From the repository root, with dependencies already installed:

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run test:unit
.\node_modules\.bin\cap.cmd sync android
cd android
.\gradlew.bat --offline assembleRelease
```

On this workstation the wrapper tried to fetch its Gradle distribution before honoring `--offline`. The successful offline build used the installed JBR 21 and the already extracted Gradle 8.14.3 executable:

```powershell
$env:JAVA_HOME = Join-Path $env:USERPROFILE '.jdks\jbr-21.0.11'
$gradle = Get-ChildItem (Join-Path $env:USERPROFILE '.gradle\wrapper\dists\gradle-8.14.3-all') -Filter gradle.bat -Recurse |
  Select-Object -First 1 -ExpandProperty FullName
if (-not $gradle) { throw 'Cached Gradle 8.14.3 is missing.' }
& $gradle --offline --no-daemon assembleRelease
```

The browser test suite should also pass using the isolated `e2e` database mode. On Windows, run Vite separately in that mode and use `RICLEDGER_E2E_REUSE_SERVER=1` with one Playwright worker if the default server shutdown hangs. If the Gradle cache is incomplete, stop the offline build and obtain approval before downloading dependencies.

Verify that `android/app/build/outputs/apk/release/app-release.apk` is signed with the intended certificate and contains version code 2 and application ID `io.ionic.starter`. Use the separate `.qa` package and `ricledger_test_android` database for automated Android checks of offline transactions, persistence, PIN locking, backup export and restore. After verifying the Galaxy backup and installing the signed APK, check those flows manually on the release installation before adding new ledger entries.
