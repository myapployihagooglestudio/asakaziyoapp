# ASAKA ZIYO v8.0.0 (Build 800) — Google Play Store Submission Package

- **Package ID (`applicationId`)**: `uz.asakaziyo.app`
- **Version Name / Code**: `8.0.0` / `800`
- **Target / Compile SDK**: Android 16 (`API 36`) · **Min SDK**: Android 7.0 (`API 24`)
- **Native Module**: `/android/` (Kotlin + Jetpack Compose + Material 3 + Media3 ExoPlayer)
- **Expected Signed Artifacts**:
  - `ASAKA_ZIYO_v8.0.0.apk`
  - `ASAKA_ZIYO_v8.0.0.aab`
- **Production Origin & Fallback**:
  - Primary: `https://asakaziyo.ai.studio`
  - Cloud Run Fallback: `https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app`
- **Developer Contact Email**: `asakaziyo0@gmail.com`

---

## 1. Graphic Assets & Screenshots

| Asset | File / Requirement | Verified Specs | Status |
|---|---|---|---|
| **App Icon (512×512)** | `store-assets/play-store-icon-512x512.png` | `512 × 512 px`, RGBA PNG (`408,601` bytes) | Ready in repo |
| **Feature Graphic (1024×500)** | `store-assets/feature-graphic-1024x500.png` | `1024 × 500 px`, RGBA PNG (`989,869` bytes) | Ready in repo |
| **Adaptive Launcher Icons** | `android/app/src/main/res/mipmap-*/ic_launcher*.png` + `mipmap-anydpi-v26` | `mdpi`–`xxxhdpi` + adaptive XML | Ready in `/android` |
| **Phone Screenshots (min 2, rec 6–8)** | Capture from real device/emulator (`1080×1920` or `9:16`) | Home, Qur'an Mushaf, Audio Player, Prayer Times & Qibla, AI Ustoz v8, Community v8, Editorial Lenta, Profile/Widgets | Requires real device/emulator run |

---

## 2. Five-Language Play Store Listing (`uz`, `uz-Cyrl`, `uz-Latn-new`, `ru`, `en`)

- **App Title (Max 30 chars)**: `ASAKA ZIYO`
- **Primary Category**: `Books & Reference` (or `Lifestyle`)

### 2.1 Oʻzbekcha — Lotin (`uz`)
- **Short Description (78 / 80 chars)**:
  `Qurʼoni Karim, aniq namoz vaqtlari, sahih hadislar, AI Ustoz va media ekotizim.`
- **Full Description**:
  `ASAKA ZIYO — Oʻzbekiston Musulmonlari Idorasi, Andijon viloyati Asaka tumani «MuhammadSolih Hoji» jomeʼ masjidi rasmiy native Android maʼrifiy ilovasi (v8.0.0).

Asosiy imkoniyatlar:
• Qurʼoni Karim va Madina Mushafi: 114 sura arabcha Usmoniy matni, oʻzbekcha maʼnolar tarjimasi, oyat belgilash (bookmark), shrift/qogʻoz sozlamalari va oflayn sura saqlash
• Fon Qorilar MP3 Pleeri (Media3 ExoPlayer): uzluksiz fon tilovati, tezlik (0.5x–2.0x), uyqu taymeri, oflayn yuklab olish va SHA-256 yaxlitlik nazorati
• Namoz vaqtlari va Qibla: Asaka (MANUAL_ADMIN) va Oʻzbekiston/jahon shaharlari uchun aniq jadval, ob-havo, datchikli Qibla kompasi, bomdod/azon eslatmalari
• Hifz akademiyasi, Murojaʼa va Tajvid darslari, Istiqomat kundaligi va Xatm rejalashtiruvchisi
• Sahih hadislar, tonggi-kechki zikrlar, duolar, raqamli tasbeh va kunlik Qurʼon viktorinasi
• Media Portal & Jamoa v8: Editorial Lenta, maqolalar, yangiliklar, podkastlar, Reels, galereyalar, jamoa chatlari va reyting
• AI Ustoz v8: ishonchli manbalarga tayangan savol-javob va imomga murojaat yuborish
• Android native integratsiyasi: 7 ta uy ekrani vidjeti, 5 ta Quick Settings Tile, 6 ta Launcher Shortcut, biometrik qulf va reklamasiz toza interfeys`

### 2.2 Ўзбекча — Кирилл (`uz-Cyrl`)
- **Short Description (78 / 80 chars)**:
  `Қуръони Карим, аниқ намоз вақтлари, саҳиҳ ҳадислар, AI Устоз ва медиа портал.`
- **Full Description**:
  `ASAKA ZIYO — Ўзбекистон Мусулмонлари Идораси, Андижон вилояти Асака тумани «МуҳаммадСолиҳ Ҳожи» жомеъ масжиди расмий native Android маърифий иловаси (v8.0.0).

Асосий имкониятлар:
• Қуръони Карим ва Мадина Мусҳафи: 114 сура арабча Усмоний матни, ўзбекча маънолар таржимаси, оят белгилаш ва офлайн ўқиш
• Фон Қорилар MP3 Плеери (Media3): узлуксиз фон тиловати, тезлик бошқаруви, уйқу таймери ва офлайн юклаб олиш
• Намоз вақтлари ва Қибла: Асака ва бошқа шаҳарлар учун аниқ жадвал, об-ҳаво, Қибла компаси ва намоз эслатмалари
• Ҳифз, Мурожаъа, Тажвид дарслари, Ҳадислар, Зикрлар, Дуолар ва электрон тасбеҳ
• Медиа Портал ва Жамоа v8: мақолалар, янгиликлар, подкастлар, қисқа видеолар, фото-галерея ва жамоа суҳбатлари
• AI Устоз v8, 7 та уй экрани виджети, 5 та тезкор созлама плиткаси ва рекламасиз хавфсиз муҳит`

### 2.3 Özbekçe — Yangi Alifbo (`uz-Latn-new`)
- **Short Description (78 / 80 chars)**:
  `Qurʼoni Karim, aniq namoz vaqtlari, sahih hadislar, AI Ustoz va media ekotizim.`
- **Full Description**:
  `ASAKA ZIYO — Özbekiston Musulmonlari Idorasi, Andijon viloyati Asaka tumani «MuhammadSolih Hoji» jomeʼ masjidi rasmiy native Android maʼrifiy ilovasi (v8.0.0).

Asosiy imkoniyatlar:
• Qurʼoni Karim va Madina Mushafi: 114 sura arabça matn, özbekça maʼnolar tarjimasi va oflayn öqiş
• Fon Qorilar Audio Pleeri (Media3): oflayn yuklab oliş, tezlik va uyqu taymeri
• Namoz vaqtlari, Qibla kompasi, Hifz va Tajvid akademiyasi, Sahih hadislar, Zikrlar, Duolar va raqamli tasbeh
• Media Portal, Jamoa çatlari, AI Ustoz v8, 7 ta uy ekrani vidjeti, 5 ta Quick Settings Tile va reklamasiz interfeys`

### 2.4 Русский (`ru`)
- **Short Description (76 / 80 chars)**:
  `Священный Коран, время намаза, хадисы, AI Устаз и исламский медиа-портал.`
- **Full Description**:
  `ASAKA ZIYO — официальное нативное Android-приложение соборной мечети «МухаммадСолих Ходжи» (г. Асака, Андижанская область, Узбекистан), версия 8.0.0.

Основные возможности:
• Священный Коран и Мусхаф: 114 сур (текст Усмани), переводы смыслов, закладки и офлайн-чтение
• Фоновый аудиоплеер (Media3 ExoPlayer): чтение Корана чтецами, регулировка скорости (0.5x–2.0x), таймер сна и офлайн-загрузка с проверкой SHA-256
• Расписание намаза и Кибла: точное время для Асаки и городов, погода, компас Киблы и уведомления о намазе
• Хифз, Мураджаа, уроки таджвида, достоверные хадисы, утренние/вечерние зикры, дуа и цифровой тасбих
• Медиа-портал и Сообщество v8: статьи, новости, подкасты, Reels, галереи, чаты сообщества и рейтинг
• AI Устаз v8, 7 виджетов рабочего стола, 5 плиток быстрых настроек и отсутствие сторонней рекламы`

### 2.5 English (`en`)
- **Short Description (78 / 80 chars)**:
  `Holy Quran, accurate prayer times, Hadith, offline audio, AI tutor & media.`
- **Full Description**:
  `ASAKA ZIYO is the official native Android platform of the "MuhammadSolih Hoji" Jome Mosque (Asaka, Andijan Region, Uzbekistan), Version 8.0.0.

Key Features:
• Holy Quran & Madinah Mushaf: 114 Surahs in Uthmani script, Uzbek translations, ayah bookmarks, and offline caching
• Background Audio Player (Media3 ExoPlayer): Quran recitations, playback speed (0.5x–2.0x), sleep timer, and offline downloads with SHA-256 verification
• Prayer Times & Qibla: Accurate schedule for Asaka and regional cities, weather, sensor-based Qibla compass, and prayer alerts
• Hifz Academy, Review tracker, Tajweed lessons, authentic Hadith, morning/evening Dhikr, Duas, and digital Tasbih
• Editorial Media Portal & Community v8: Articles, mosque news, podcasts, Reels, galleries, community groups, and leaderboard
• AI Assistant v8, 7 home screen widgets, 5 Quick Settings tiles, biometric app lock, and zero third-party ads`

---

## 3. Compliance URLs, Content Rating & App Access

- **Privacy Policy URL**: `https://asakaziyo.ai.studio/privacy`
- **Terms of Service URL**: `https://asakaziyo.ai.studio/terms`
- **Account & Data Deletion URL**: `https://asakaziyo.ai.studio/delete-account`
- **In-App Account Deletion**: `Profile → Unified Auth (v8) → Akkauntni Oʻchirish` (`DELETE /api/auth/account` with typed confirmation).
- **Digital Asset Links**: `https://asakaziyo.ai.studio/.well-known/assetlinks.json`
- **Target Audience**: General Audience / Ages **13+** (not directed to children under 13).
- **IARC Content Rating**: Reference / Educational / Religious (`Everyone` / `3+`). User-Generated Content (community chat/comments) includes inline **Report** (`POST /api/community/reports`) and **Block User** controls.
- **Google Play App Access Declaration**: Core functionality (Home, Qur'an Mushaf, Audio Player, Prayer Times, Qibla, Hadith, Dhikr, Duas, Tasbih, Editorial Media) requires **no login**. Optional sign-in supports Telegram deep-link auth and staff Employee RBAC.

---

## 4. Permissions & Data Safety Declarations (`android/app/src/main/AndroidManifest.xml`)

### Play Console Sensitive Permissions Justifications
- `SCHEDULE_EXACT_ALARM`: Used solely to fire user-enabled exact prayer-time and pre-prayer notifications (`AsakaPrayerAlarmReceiver`).
- `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_MEDIA_PLAYBACK`: Used by `AsakaMediaPlaybackService` (Media3 `MediaSessionService`) for background Qur'an recitation and editorial audio playback with lock-screen media controls.
- `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`: Requested strictly on demand inside Prayer Times / Qibla when the user explicitly taps city GPS detection; never accessed in background.
- `POST_NOTIFICATIONS`: Requested at runtime on Android 13+ for prayer reminders and optional mosque announcements.
- Unused sensitive permissions (`CAMERA`, `RECORD_AUDIO`, `READ_MEDIA_AUDIO`) are absent from `AndroidManifest.xml`.

### Data Safety Summary (Grounded in `android/app/build.gradle`)
- **Zero Ad SDKs / Zero Data Selling**: `android/app/build.gradle` contains no advertising or third-party ad-mediation libraries.
- **Encryption in Transit**: HTTPS/TLS enforced (`android:usesCleartextTraffic="false"` and `network_security_config.xml`).
- **Encryption at Rest**: Auth tokens and settings stored in `EncryptedSharedPreferences` (`androidx.security:security-crypto`, Android Keystore AES256-GCM).
- **Data Types Collected (All Optional; Guest Mode Supported)**:
  - Personal info (Name, Email, optional Telegram handle, User ID) when signing in — Account management & community display.
  - App activity (Bookmarks, Hifz progress, community messages, AI prompts) — App functionality & cross-device sync.
  - Ephemeral approximate/precise location (only on explicit user tap) — Nearest city prayer schedule resolution.
