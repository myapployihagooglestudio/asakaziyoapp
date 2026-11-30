/**
 * ASAKA ZIYO — CENTRAL APPLICATION BUILD VERSION & RELEASE SYSTEM (2026)
 *
 * Tracks:
 * - App Version (SemVer: 4.0.0)
 * - Build Number (versionCode: 400)
 * - Git Commit & Build Date
 * - Runtime Platform ('web' | 'pwa' | 'android_apk')
 * - In-App Update Verification against Server (/api/apk/info)
 */

export type AppPlatform = 'web' | 'pwa' | 'android_apk';

export interface AppBuildInfo {
  appVersion: string;
  buildNumber: number;
  gitCommit: string;
  buildDate: string;
  platform: AppPlatform;
  appName: string;
  packageId: string;
  releaseNotesUz: string[];
}

export function detectCurrentPlatform(): AppPlatform {
  if (typeof window === 'undefined') return 'web';

  // 1. Android APK Native WebView
  if (
    Boolean((window as unknown as { AsakaAndroidBridge?: unknown }).AsakaAndroidBridge) ||
    window.location.hostname === 'appassets.androidplatform.net' ||
    window.location.protocol === 'file:'
  ) {
    return 'android_apk';
  }

  // 2. Installed Progressive Web App (PWA)
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  if (isStandalone) {
    return 'pwa';
  }

  // 3. Standard Mobile or Desktop Web Browser
  return 'web';
}

export const CURRENT_APP_BUILD_INFO: AppBuildInfo = {
  appVersion: '7.0.0',
  buildNumber: 700,
  gitCommit: 'main-release-20261128-v700',
  buildDate: '2026-11-28',
  platform: typeof window !== 'undefined' ? detectCurrentPlatform() : 'web',
  appName: 'ASAKA ZIYO',
  packageId: 'uz.asakaziyo.app',
  releaseNotesUz: [
    'ASAKA ZIYO v7.0.0 (Build 700) — Web App, PWA, Telegram Mini App, Telegram Bot va Native Android boʻylab yagona reliz ekotizimi.',
    'Odiljon qori (114 Sura) doimiy Qurʼon audio ombori, SHA-256 nazorat va barcha 4 platformada avtomatik sinxronizatsiya.',
    'Markaziy Reliz Reyestri, xavfsiz Rollback, imzo sertifikati mosligi tekshiruvi va real-time monitoring.',
    'Telegram Bot tezkor callback dedup, 24 ta Premium Custom Emoji + 30 kengaytiriladigan slot va barqaror Gemini AI himoyasi.',
    'Global namoz vaqtlari (Asaka MANUAL_ADMIN + 14 hudud + Jahon AUTO) va 5 tilli toʻliq mahalliylashtirish.',
  ],
};

export interface UpdateCheckResult {
  hasUpdate: boolean;
  isPlatformApk: boolean;
  currentVersion: string;
  currentBuildNumber: number;
  latestVersion?: string;
  latestBuildNumber?: number;
  downloadUrl?: string;
  fileSizeDisplay?: string;
  releaseDate?: string;
  releaseNotesUz?: string[];
  error?: string;
}

export interface UnifiedPlatformReleaseSummary {
  generatedAt: string;
  canonicalTargetVersion: string;
  canonicalTargetBuildCode: number;
  platforms: Record<
    string,
    {
      versionName: string;
      versionCode: number;
      releaseStatus: string;
      releaseChannel: string;
      downloadUrl?: string;
      fileName?: string;
      fileSize?: number;
      checksumSha256?: string;
      isMandatory?: boolean;
      minimumSupportedVersion?: string;
      releaseDate?: string;
      releaseNotesUz?: string;
    }
  >;
}

export async function checkUnifiedReleaseManifest(): Promise<UnifiedPlatformReleaseSummary | null> {
  try {
    const res = await fetch('/api/releases/manifest', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.success || !data?.platforms) return null;
    return data as UnifiedPlatformReleaseSummary;
  } catch {
    return null;
  }
}

/**
 * Checks for new releases against the server (/api/apk/info)
 */
export async function checkForAppUpdates(): Promise<UpdateCheckResult> {
  const currentPlatform = detectCurrentPlatform();
  const currentBuild = CURRENT_APP_BUILD_INFO.buildNumber;
  const currentVer = CURRENT_APP_BUILD_INFO.appVersion;

  try {
    const res = await fetch('/api/apk/info', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Server xatosi: HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data || !data.success) {
      throw new Error(data?.error || 'Versiya maʼlumotlari olinmadi.');
    }

    const serverBuild = typeof data.buildCode === 'number' ? data.buildCode : parseInt(data.buildCode || '0', 10);
    const serverVer = data.version || '7.0.0';
    const hasUpdate = Boolean(data.apkAvailable) && serverBuild > currentBuild;

    return {
      hasUpdate,
      isPlatformApk: currentPlatform === 'android_apk',
      currentVersion: currentVer,
      currentBuildNumber: currentBuild,
      latestVersion: serverVer,
      latestBuildNumber: serverBuild,
      downloadUrl: data.downloadUrl || '/api/apk/download',
      fileSizeDisplay: data.fileSizeDisplay || 'Tayyorlanmoqda',
      releaseDate: data.releaseDate,
      releaseNotesUz: CURRENT_APP_BUILD_INFO.releaseNotesUz,
    };
  } catch (err: any) {
    return {
      hasUpdate: false,
      isPlatformApk: currentPlatform === 'android_apk',
      currentVersion: currentVer,
      currentBuildNumber: currentBuild,
      error: err?.message || 'Yangilanishni tekshirishda xatolik yuz berdi.',
    };
  }
}
