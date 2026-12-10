# DEPRECATED LEGACY NATIVE ANDROID ARCHIVE (`/android`)

This directory contains the archived legacy standalone Kotlin + Jetpack Compose Android codebase (Versions 5.0.0 – 8.0.0).

## Why This Directory Is Deprecated
The standalone Compose implementation duplicated UI screens, navigation, and static catalogs separately from the ASAKA ZIYO Web App, causing visual and functional divergence (seen in Version 6).

## Official Unified Android Application (`/android-twa`)
Beginning with **ASAKA ZIYO v9.0.0 (`versionCode 900`)**, the sole official Android application inside `myapployihagooglestudio/asakaziyoapp` is **`/android-twa`**:
- **Architecture:** Google Play Trusted Web Activity (TWA) powered directly by the production ASAKA ZIYO Web App / PWA.
- **Package ID:** `uz.asakaziyo.app` (preserved for seamless in-place upgrades over Version 6 / 7 / 8).
- **Pinned Signing Certificate SHA-256:** `80:49:B7:E6:5B:87:AC:1E:95:E7:00:67:54:47:5C:49:7B:2F:B4:57:71:C1:F4:F5:8B:36:DE:EF:B3:6C:6D:2B`.
- **CI/CD Workflow:** `.github/workflows/android-release.yml` builds, verifies, and packages `/android-twa` exclusively.

This legacy `/android` folder is retained read-only for historical reference and audit traceability. Do not add new features here.
