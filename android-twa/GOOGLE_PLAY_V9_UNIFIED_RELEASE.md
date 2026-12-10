# ASAKA ZIYO v9.0.0 — Unified Web + Android TWA Google Play Release Package

**Authorized Repository:** `myapployihagooglestudio/asakaziyoapp`  
**Android Module:** `android-twa/`  
**Package Name (`applicationId`):** `uz.asakaziyo.app`  
**Version:** `9.0.0` (`versionCode: 900`) — monotonic upgrade above v6 (`600`), v7 (`700`), v7.1 (`701`), and v8 (`800`)  
**SDK Targets:** `minSdk 24` (Android 7.0) · `targetSdk 36` (Android 16) · `compileSdk 36`  
**Architecture:** Google Play Trusted Web Activity (TWA) backed by the live production ASAKA ZIYO Web App / PWA (100% visual, functional, localization, and real-time backend parity)

---

## 1. Store Listing Metadata (Ready for Google Play Console)

### App Name (Max 30 chars)
`ASAKA ZIYO`

### Short Description (Max 80 chars)
- **Oʻzbek (uz-UZ):** `Qur'on, 8 namoz vaqti, hadislar, zikrlar, Masjid TV va islomiy media ekotizimi.`
- **Русский (ru-RU):** `Коран, расписание намаза, хадисы, зикры, Masjid TV и исламская медиа-платформа.`
- **English (en-US):** `Quran, 8 prayer times, Hadith, Dhikr, Masjid TV, and Islamic digital ecosystem.`

### Full Description (uz-UZ)
ASAKA ZIYO — Asaka shahri va mintaqa ahli uchun moʻljallangan yagona ilmiy-maʼrifiy islomiy raqamli ekotizim.

Asosiy imkoniyatlar:
- **Qurʼoni Karim (114 Sura):** arabcha matn, oʻzbekcha maʼno tarjimalari, tajvid, hifz rejimi, xatchoʻplar va oflayn audio tilovatlar.
- **8 ta Namoz Vaqti:** Bomdod, Quyosh, Peshin, Asr, Shom, Xufton, Tahajjud va Juma vaqtlari — real vaqtda jonli sanagich bilan.
- **Masjid TV 2.0:** koʻp masjidli jamoat namozlari elektron tablosi va real vaqt sinxronizatsiyasi.
- **Hadislar, Zikrlar va Duolar:** tasdiqlangan toʻplamlar, raqamli tasbeh va kundalik zikr eslatmalari.
- **Medialar va Maqolalar:** islomiy yangiliklar, ilmiy maqolalar, audio va qisqa videolar.
- **5 ta til:** Oʻzbek (Lotin), Oʻzbek (Kirill), Yangi Oʻzbek Lotin (ş/ç/ö/ğ), Русский va English.
- **Yagona hisob va xavfsizlik:** Web App, PWA, Android va Telegram ekotizimi boʻylab sinxronlangan hisob, oflayn kesh va istalgan vaqtda akkauntni oʻchirish imkoniyati.

---

## 2. Required Legal & Compliance URLs
Replace `<PRODUCTION_ORIGIN>` with your verified HTTPS origin (`https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app` or custom domain `https://asakaziyo.uz`):

- **Privacy Policy URL:** `<PRODUCTION_ORIGIN>/privacy`
- **Terms of Service URL:** `<PRODUCTION_ORIGIN>/terms`
- **Account Deletion URL (Data Safety):** `<PRODUCTION_ORIGIN>/delete-account`
- **Digital Asset Links URL:** `<PRODUCTION_ORIGIN>/.well-known/assetlinks.json`
- **Web App Manifest URL:** `<PRODUCTION_ORIGIN>/manifest.webmanifest`
- **Developer Support Email:** `asakaziyo0@gmail.com`

---

## 3. Graphic Assets (Verified in `store-assets/`)
- **App Icon (512×512 PNG):** `store-assets/play-store-icon-512x512.png`
- **Feature Graphic (1024×500 PNG):** `store-assets/feature-graphic-1024x500.png`
- **Phone / Tablet Screenshots:** Capture directly from the live ASAKA ZIYO Web App in mobile viewport (1080×1920) & tablet/Masjid TV viewport (1920×1080) after installing the signed v9.0.0 TWA build.

---

## 4. Google Play Policy & Questionnaire Declarations
- **App Category:** Lifestyle (or Books & Reference)
- **Ads:** No ads (unless explicitly enabled later)
- **Content Rating (IARC):** Everyone / 3+ (educational & religious reference; includes community UGC reporting via `POST /api/ugc/report`)
- **Target Audience:** General audience (13+ / 18+ recommended if UGC comments are open; do not select "Designed for Children" unless COPPA-reviewed)
- **Permissions Used (`AndroidManifest.xml`):**
  - `android.permission.INTERNET` — required to load the verified HTTPS ASAKA ZIYO Web App & real-time prayer/Quran/media services.
  - `android.permission.POST_NOTIFICATIONS` — optional Android 13+ notification delegation for prayer/content alerts via `DelegationService`.
  - **Zero** high-risk permissions (`CAMERA`, `RECORD_AUDIO`, `READ_MEDIA_*`, `SCHEDULE_EXACT_ALARM`, `ACCESS_BACKGROUND_LOCATION` are NOT declared).
- **Data Safety:**
  - Data encrypted in transit (`HTTPS` only, `usesCleartextTraffic="false"`).
  - Account creation is optional for browsing Quran, Prayer Times, Hadith, Dhikr, and Articles; sign-in is only used for syncing bookmarks/profile.
  - Users can delete their account and associated cloud records at `/delete-account` or in-app via `POST /api/user/delete-account`.
- **App Access (Play Review):** All core features (Quran, Prayer Times, Hadith, Dhikr, Media, Masjid TV) are accessible without login.

---

## 5. Signing Continuity & Digital Asset Links Setup (CRITICAL FOR ZERO ADDRESS BAR)

### Step A — GitHub Repository Secrets (`myapployihagooglestudio/asakaziyoapp`)
Configure these 4 GitHub Actions Secrets using your **existing** RSA-4096 upload keystore (do NOT generate a new key):
- `ANDROID_KEYSTORE_BASE64` — base64 of the existing `.jks` keystore (`cert SHA-256: 80:49:B7:E6:5B:87:AC:1E:95:E7:00:67:54:47:5C:49:7B:2F:B4:57:71:C1:F4:F5:8B:36:DE:EF:B3:6C:6D:2B`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS` (`asakaziyo`)
- `ANDROID_KEY_PASSWORD`

Optional (only if you want automated **Internal Testing** upload from GitHub Actions):
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` — Google Play Developer API service account JSON with Release Manager permission on `uz.asakaziyo.app`.

### Step B — Google Play App Signing Certificate → `assetlinks.json`
When Google Play App Signing is active, Google re-signs Play Store installs using the **App Signing key** (different from your upload key!).
1. Open Google Play Console → **Setup → App signing**.
2. Copy the **App signing key certificate SHA-256 fingerprint**.
3. Set server environment variable `ANDROID_PLAY_APP_SIGNING_SHA256=<PLAY_APP_SIGNING_SHA256>` on your production backend (or add it to `public/.well-known/assetlinks.json`).
4. Verify live output at `https://<PRODUCTION_ORIGIN>/.well-known/assetlinks.json` shows BOTH fingerprints (upload key + Play App Signing key).

---

## 6. Release Build & Internal Testing Verification Flow
1. Trigger `.github/workflows/android-release.yml` in `myapployihagooglestudio/asakaziyoapp` (push to `main`, tag `v9.0.0`, or manual `workflow_dispatch`).
2. Confirm CI passes:
   - `bun run lint`, all unit/parity tests, `bun run build`, `node scripts/build-android-twa.cjs --preflight-only`.
   - `./gradlew clean assembleDebug assembleRelease bundleRelease` in `android-twa/`.
   - `aapt2 dump badging` confirms `uz.asakaziyo.app`, `versionCode='900'`, `versionName='9.0.0'`.
   - `apksigner verify` matches pinned RSA-4096 SHA-256 `8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b`.
   - `jarsigner -verify` passes on `ASAKA_ZIYO_v9.0.0.aab`.
3. Download signed `ASAKA_ZIYO_v9.0.0.apk` and install over an existing v6.0.0 device install to verify seamless in-place upgrade without `INSTALL_FAILED_UPDATE_INCOMPATIBLE`.
4. Upload signed `ASAKA_ZIYO_v9.0.0.aab` to Google Play **Internal Testing** track (manual Play Console upload or `workflow_dispatch` with `upload_play_internal=true`).
5. Test on real Android device: full-screen TWA launch (no browser address bar), all 5 languages, Firebase login/session persistence, Quran audio, 8 prayer times, Masjid TV 2.0, deep links, back button, and offline recovery.
6. Only promote from Internal Testing → Production after explicit owner approval.
