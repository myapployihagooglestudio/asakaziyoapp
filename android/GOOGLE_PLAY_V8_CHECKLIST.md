# ASAKA ZIYO — Version 8.0.0 Google Play Release Checklist

## 1. Release Identity & Architecture
- **Package ID (`applicationId`)**: `uz.asakaziyo.app` (preserved)
- **Version Name**: `8.0.0`
- **Version Code**: `800`
- **SDK Targets**: `compileSdk 36`, `targetSdk 36`, `minSdk 24`
- **UI Stack**: Native Kotlin + Jetpack Compose + Material 3 + Coroutines/Flow + StateFlow
- **Production Backend**:
  - Primary: `https://asakaziyo.ai.studio`
  - Fallback Cloud Run: `https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app`
- **Isolation Guarantee**: Web App (`/src`, `/server`), PWA, Telegram Bot/Mini App, `/android-twa`, Cloud Run, and production Firebase (`basic-petal-001dl`) remain untouched.

## 2. Permissions & Play Store Compliance
Removed unused sensitive permissions from `AndroidManifest.xml`:
- Removed `android.permission.CAMERA` and `<uses-feature android:name="android.hardware.camera" />`
- Removed `android.permission.RECORD_AUDIO` (voice input uses system `RecognizerIntent.ACTION_RECOGNIZE_SPEECH`)
- Removed `android.permission.READ_MEDIA_AUDIO` (audio plays from network/app-internal storage)

Retained strictly required permissions:
- `INTERNET`, `ACCESS_NETWORK_STATE` (connectivity monitoring & auto-sync)
- `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` (requested only on-demand via `RequestMultiplePermissions` inside Prayer Times when tapping GPS detect)
- `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `VIBRATE` (prayer & reminder notifications)
- `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (Media3 Qur'an/audio playback)

### Google Play Data Safety Form Notes
- **Authentication**: Unified Auth (Telegram deep-link, Employee login, optional Firebase Email) stores tokens securely via `EncryptedSharedPreferences` (Android Keystore AES256-GCM).
- **Location**: Approximate/Precise location is collected strictly ephemerally on user request to resolve nearest city prayer schedule and is not tracked in background.
- **Account Deletion**: In-app account deletion is implemented in **Profile / Unified Auth** (`DELETE /api/auth/account` with confirmation) matching Google Play's Account Deletion Policy.

## 3. Required Pre-Release Credentials (User Action Needed)
Before building a signed Play Store `.aab` / `.apk`, supply these non-committed production files/secrets locally or in CI:

1. **Firebase Configuration (`google-services.json`)**:
   - Firebase project `basic-petal-001dl` is confirmed as the active production backend project (`.firebaserc` / `firebase-applet-config.json`).
   - Place the real `google-services.json` for `uz.asakaziyo.app` from `basic-petal-001dl` at `/android/app/google-services.json`.
   - Required for runtime **Firebase Email/Password Auth** and **FCM Push Notifications**.
   - Without it, `build.gradle` skips the `com.google.gms.google-services` plugin and the app safely disables native `FirebaseAuth` calls while Telegram, Employee Login, Community v8, Editorial Media, AI Agent v8, Qur'an, and Prayer Times continue working.

2. **Release Signing Keystore (`uz.asakaziyo.app`)**:
   - Configure either `/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) OR environment variables (`ANDROID_KEYSTORE_PATH` / `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
   - Production RSA-4096 certificate SHA-256 fingerprint verified on `data/release/Asaka-Ziyo-v6.0.0.apk` and pinned in `sign-v8-release.sh`:
     `8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b` (`keyAlias: asakaziyo`).
   - Private `.jks` keystore is not committed in the repository; never auto-generate a replacement key for existing installs without Play App Signing or explicit owner approval.

## 4. Build, Test, Sign & Package Commands (AGP 8.9.1 + Gradle 8.11.1 + API 36)
Run inside `/android` with **JDK 17** and **Android SDK Platform 36 + Build-Tools 36.0.0** installed:

```bash
cd android
./gradlew testDebugUnitTest --no-daemon
./gradlew lintRelease --no-daemon
./gradlew clean assembleRelease bundleRelease --no-daemon
./sign-v8-release.sh
```

Canonical signed Version 8 release outputs (`packageV8Release` + `sign-v8-release.sh`):
- `android/app/build/outputs/release-v8/ASAKA_ZIYO_v8.0.0.apk`
- `android/app/build/outputs/release-v8/ASAKA_ZIYO_v8.0.0.aab`
- `android/app/build/outputs/release-v8/SHA256SUMS.txt`

## 5. Automated Build & Environment Audit Status
- Container environment lacks JDK 17 (`java`/`javac`), Gradle runtime, Android SDK / `apksigner` / `aapt2` / `bundletool`, Android Emulator (`adb`), and Google Play Console API credentials.
- Therefore, actual `.apk`/`.aab` compilation, `testDebugUnitTest`, `lintRelease`, emulator verification, and Google Play Internal Testing upload must run on a machine or CI runner equipped with JDK 17, Android SDK 36, your production keystore, and Play Console access.

