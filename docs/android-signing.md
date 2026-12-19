# Android release signing

Android checks the signing certificate when installing an update. Reuse the same key for every release. If you already have a release key, skip key generation.

1. With a JDK installed, generate a key **outside the repository**. In PowerShell, run

   ```powershell
   keytool -genkeypair -keystore "$HOME/tmsg-release.jks" -storetype JKS -alias tmsg -keyalg RSA -keysize 3072 -validity 10000
   ```

   Follow the prompts. Back up the keystore and passwords securely. Losing the key can prevent future [Android updates](https://developer.android.com/studio/publish/app-signing#secure-key).

2. In the repository, open **Settings → Secrets and variables → Actions**. Add these repository secrets.

   | Secret | Value |
   | --- | --- |
   | `ANDROID_KEYSTORE_BASE64` | Base64 of the entire keystore file |
   | `ANDROID_STORE_PASSWORD` | Keystore password |
   | `ANDROID_KEY_ALIAS` | `tmsg` for the command above |
   | `ANDROID_KEY_PASSWORD` | Key password, or the store password if you used the same one |

   To set the first secret without printing the encoded key, run this from the repository with GitHub CLI signed in.

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME/tmsg-release.jks")) | gh secret set ANDROID_KEYSTORE_BASE64
   ```

3. Run **Build & Release tmsg** manually on `main` to build and verify the signed APK without publishing a release. Compare certificate fingerprints with `apksigner verify --print-certs` on the new APK and an earlier build.

If the keystore, store password or alias is missing, the workflow generates a temporary key and warns on release tags. If only the key password is missing, it tries the store password. Back up local data before uninstalling an APK signed with a different key.
