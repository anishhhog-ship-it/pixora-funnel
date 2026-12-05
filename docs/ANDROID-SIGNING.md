# Android signing key (Pixora Funnel client app)

Every Android update must be signed with the same private key as the version on the phone, or Android refuses to install it. This key is what proves an APK really comes from Pixora.

## Where it is

| File | What it is |
|---|---|
| `mobile/credentials/pixora-funnel-release.jks` | The private key (RSA 4096, valid until April 2054) |
| `mobile/credentials/keystore.properties` | The key's name and password (made at random, never shown in chat) |

Git ignores the whole `mobile/credentials/` folder, so it is never committed or pushed. `mobile/plugins/withReleaseSigning.js` makes every release build sign with it. If the folder is missing, a release build stops with an error rather than producing an APK with the wrong key.

**Certificate:** `CN=Pixora Funnel, O=Pixora Automations, C=IN`
**SHA-256 fingerprint:** `1B:4F:0D:1A:16:2D:21:BF:7F:95:73:43:D1:1C:05:B0:8E:77:3A:0F:21:B2:0C:8B:18:E6:F9:AD:3E:9E:F4:EE`

## Back it up today

If this key is lost, you can never update the app again. Every client would have to uninstall it and install a new one.

1. Copy the whole `mobile/credentials` folder to **two** private places, for example your Google Drive (not a shared folder) and a USB drive.
2. Open `keystore.properties` in Notepad. Save the `storePassword` value in your password manager as "Pixora Funnel Android key".
3. Never send the key or the password by email or WhatsApp, and never put them in the repository.

**On a new computer:** copy the folder back to `mobile/credentials/` before building.

## Releasing a new version

1. In `mobile/app.json`, raise `version` (for example `1.0.1`) and `android.versionCode` (`2`, then `3`, and so on). The versionCode must go up with every release.
2. Run `npx expo prebuild --platform android --no-install` in `mobile/`, then `./gradlew assembleRelease` in `mobile/android/`.
3. Copy `mobile/android/app/build/outputs/apk/release/app-release.apk` to `web/public/downloads/pixora-funnel-<version>.apk` and delete the old APK there.
4. Update the version and `sizeLabel` in `web/src/config/mobileDownload.ts` (or set `NEXT_PUBLIC_MOBILE_APP_VERSION`), then deploy. The download link `/download/android` points to the new file by itself.

Clients update by downloading again and tapping **Install**. Their login and settings stay.

## Notes

- **Phones with an older test install:** builds made before 5 Dec 2026 were signed with the public debug key. On those phones, uninstall the old app once before installing the new one.
- **Google Play later:** turn on Play App Signing and use this key as the upload key. Google then keeps a copy of the app signing key for you.
- **Owner app (Pixora Admin):** it still uses the debug key. That's fine while it's only on your own phone.
