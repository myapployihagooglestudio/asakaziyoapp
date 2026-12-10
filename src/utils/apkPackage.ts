/**
 * ASAKA ZIYO — Unified Android TWA APK Package & Release Verification Engine (2026)
 * Package ID: uz.asakaziyo.app
 * Target Release: 9.0.0 (Build 900)
 */

export interface APKReleaseInfo {
  version: string;
  buildCode: number;
  targetVersion?: string;
  targetBuildCode?: number;
  upcomingVersion?: string;
  upcomingBuildCode?: number;
  upcomingStatus?: 'published' | 'building' | 'awaiting_ci_artifact';
  upcomingMessageUz?: string;
  packageId: string;
  appName: string;
  releaseDate: string;
  apkFilename: string;
  canonicalDownloadFilename?: string;
  aabFilename: string;
  apkAvailable: boolean;
  aabAvailable: boolean;
  signed: boolean;
  apksignerVerified?: boolean;
  signingCertSha256?: string;
  signingCompatible?: boolean;
  status?: 'ready' | 'awaiting_ci_artifact';
  statusMessageUz?: string;
  sizeBytes: number;
  fileSizeDisplay: string;
  sha256Checksum: string;
  targetAndroid: string;
  minAndroid: string;
  downloadUrl: string;
  remoteApkUrl?: string;
  playStoreUrl?: string;
  playTestingUrl?: string;
  axmlVerified: boolean;
  dexVerified: boolean;
  resourcesArscVerified: boolean;
  pkcs7Signed: boolean;
  supportedAbis: string[];
  permissions: string[];
  featuresUz: string[];
  installStepsUz: { step: number; title: string; desc: string }[];
}

export const ASAKA_ZIYO_APK_RELEASE: APKReleaseInfo = {
  version: '9.0.0',
  buildCode: 900,
  targetVersion: '9.0.0',
  targetBuildCode: 900,
  packageId: 'uz.asakaziyo.app',
  appName: 'ASAKA ZIYO',
  releaseDate: '2026-12-09',
  apkFilename: 'ASAKA_ZIYO_v9.0.0.apk',
  canonicalDownloadFilename: 'ASAKA_ZIYO_v9.0.0.apk',
  aabFilename: 'ASAKA_ZIYO_v9.0.0.aab',
  apkAvailable: false,
  aabAvailable: false,
  signed: false,
  signingCompatible: true,
  status: 'awaiting_ci_artifact',
  statusMessageUz:
    'ASAKA ZIYO Unified Android TWA v9.0.0 (Build 900) maʼlumotlari serverdan tekshirilmoqda...',
  sizeBytes: 0,
  fileSizeDisplay: 'Tekshirilmoqda...',
  sha256Checksum: '',
  targetAndroid: 'Android 16 (API 36)',
  minAndroid: 'Android 7.0+ (API 24)',
  downloadUrl: '/api/apk/download',
  axmlVerified: false,
  dexVerified: false,
  resourcesArscVerified: false,
  pkcs7Signed: false,
  supportedAbis: ['universal (TWA)'],
  permissions: [
    'android.permission.INTERNET',
    'android.permission.POST_NOTIFICATIONS',
  ],
  featuresUz: [
    'ASAKA ZIYO (uz.asakaziyo.app) — Yagona Web + Android TWA arxitekturasi: Web App bilan 100% bir xil dizayn, animatsiya va barcha modullar',
    'Yagona haqiqat manbai: namoz vaqtlari, Qurʼoni Karim (114 sura), hadislar, zikrlar, Masjid TV 2.0 va admin oʻzgarishlari darhol sinxronlanadi',
    '5 ta til (Oʻzbek lotin, kirill, yangi lotin ş/ç/ö/ğ, rus, ingliz), Firebase autentifikatsiya, profil va oflayn PWA kesh',
    'Minimal Google Play ruxsatlari (faqat INTERNET va POST_NOTIFICATIONS) va Digital Asset Links (assetlinks.json) orqali toʻliq ekranli TWA',
    'Mavjud RSA-4096 sertifikati saqlangan (versionCode 900) — eski versiyalar ustidan maʼlumotlarni yoʻqotmasdan yangilanadi',
  ],
  installStepsUz: [
    {
      step: 1,
      title: 'Rasmiy imzolangan TWA APK faylni yuklab oling',
      desc: 'Faqat tasdiqlangan va SHA-256 tekshiruvidan oʻtgan rasmiy APK yuklab olinadi. Hozircha tezkor PWA oʻrnatishdan ham darhol foydalanishingiz mumkin.',
    },
    {
      step: 2,
      title: 'Manbadan oʻrnatishga ruxsat bering',
      desc: 'Android «Nomaʼlum ilovalarni oʻrnatish» soʻrovini koʻrsatsa, «Sozlamalar -> Ushbu manbadan ruxsat berish» tugmasini yoqing.',
    },
    {
      step: 3,
      title: 'Oʻrnating yoki mavjud versiya ustidan yangilang',
      desc: '«Oʻrnatish» (Install / Update) tugmasini bosing. Bir xil paket ID (uz.asakaziyo.app) va RSA-4096 imzo bilan barcha maʼlumotlaringiz saqlanadi.',
    },
  ],
};

/**
 * Fetches live verified APK metadata from the backend server (/api/apk/info)
 */
export async function fetchVerifiedApkInfo(): Promise<APKReleaseInfo> {
  try {
    const resp = await fetch('/api/apk/info', { cache: 'no-store' });
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.success) {
        const apkPayload = data.apk || data;
        return {
          ...ASAKA_ZIYO_APK_RELEASE,
          ...apkPayload,
        };
      }
    }
  } catch {
    // fallback to honest static metadata (apkAvailable: false)
  }
  return ASAKA_ZIYO_APK_RELEASE;
}

function extractFilenameFromContentDisposition(headerVal: string | null): string | null {
  if (!headerVal) return null;
  const match = headerVal.match(/filename\*?=(?:UTF-8''|")?([^";\r\n"]+)/i);
  if (!match?.[1]) return null;
  const cleaned = decodeURIComponent(match[1].trim()).replace(/[^A-Za-z0-9._-]/g, '');
  return cleaned.toLowerCase().endsWith('.apk') ? cleaned : null;
}

/**
 * Downloads the verified signed APK via preflight-checked native HTTPS navigation
 * (never via blob: URLs which Android Chrome Safe Browsing / Download Manager may block
 * or strip MIME provenance from). Verifies HTTP 200, MIME type, size >= 64KB, and X-APK-Signed.
 */
export async function downloadVerifiedApkWithProgress(
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
  filename = 'ASAKA_ZIYO_v9.0.0.apk'
): Promise<{ success: boolean; sizeBytes: number; downloadedFilename?: string; error?: string }> {
  try {
    const safeOrigin =
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app';
    const downloadEndpoint = '/api/apk/download';

    const nativeBridge =
      typeof window !== 'undefined'
        ? (window as unknown as {
            AsakaAndroidBridge?: { openExternalUrl?: (url: string) => void };
          }).AsakaAndroidBridge
        : undefined;
    if (nativeBridge && typeof nativeBridge.openExternalUrl === 'function') {
      const info = await fetchVerifiedApkInfo();
      if (!info.apkAvailable || !info.signed) {
        throw new Error(
          info.statusMessageUz ||
            'ASAKA ZIYO v9.0.0 rasmiy RSA-4096 imzolangan APK fayli hali tayyor emas.'
        );
      }
      const targetUrl = `${safeOrigin}${downloadEndpoint}`;
      onProgress?.(100, info.sizeBytes || 0, info.sizeBytes || 0);
      nativeBridge.openExternalUrl(targetUrl);
      return {
        success: true,
        sizeBytes: info.sizeBytes || 0,
        downloadedFilename: info.canonicalDownloadFilename || info.apkFilename || filename,
      };
    }

    onProgress?.(15, 0, 0);

    // Step 1: Fast HEAD preflight against /api/apk/download to verify binary MIME, size, and signature
    const headResponse = await fetch(downloadEndpoint, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'include',
    });
    const contentType = (headResponse.headers.get('content-type') || '').toLowerCase();

    if (!headResponse.ok) {
      // Fetch structured JSON error message from /api/apk/info if HEAD returned 404/503
      const info = await fetchVerifiedApkInfo().catch(() => ASAKA_ZIYO_APK_RELEASE);
      throw new Error(
        info.statusMessageUz ||
          `ASAKA ZIYO v${info.version || '9.0.0'} imzolangan rasmiy APK fayli hali serverda mavjud emas (HTTP ${headResponse.status}).`
      );
    }

    if (
      contentType.includes('text/html') ||
      contentType.includes('application/json') ||
      !contentType.includes('application/vnd.android.package-archive')
    ) {
      throw new Error(
        `Server haqiqiy APK (application/vnd.android.package-archive) oʻrniga "${contentType || 'unknown'}" qaytardi.`
      );
    }

    const totalBytes = Number(headResponse.headers.get('content-length') || 0);
    if (totalBytes > 0 && totalBytes < 65536) {
      throw new Error('Serverdagi APK fayli toʻliq emas (hajmi 64 KB dan kichik).');
    }

    const signedHeader = (headResponse.headers.get('x-apk-signed') || '').trim().toLowerCase();
    if (signedHeader === 'false') {
      throw new Error('Imzolanmagan APK faylini yuklab olishga ruxsat berilmaydi.');
    }

    const headerFilename = extractFilenameFromContentDisposition(
      headResponse.headers.get('content-disposition')
    );
    const serverVersion = (headResponse.headers.get('x-apk-version') || '').trim();
    const finalFilename =
      headerFilename ||
      (serverVersion ? `ASAKA_ZIYO_v${serverVersion}.apk` : filename);

    onProgress?.(70, totalBytes, totalBytes);

    // Step 2: Trigger real HTTPS browser navigation download (NOT blob: URL!)
    // Preserves TLS origin provenance, Content-Disposition, Range resume & Android Package Installer handoff
    const link = document.createElement('a');
    link.href = downloadEndpoint;
    link.download = finalFilename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onProgress?.(100, totalBytes, totalBytes);

    return { success: true, sizeBytes: totalBytes, downloadedFilename: finalFilename };
  } catch (err: any) {
    return {
      success: false,
      sizeBytes: 0,
      error: err?.message || 'APK yuklab olishda xatolik yuz berdi.',
    };
  }
}

/**
 * Verified download helper (runs HEAD preflight verification then initiates direct HTTPS download)
 */
export async function triggerApkDownload(
  filename = 'ASAKA_ZIYO_v9.0.0.apk'
): Promise<{ success: boolean; downloadedFilename?: string; error?: string }> {
  const result = await downloadVerifiedApkWithProgress(undefined, filename);
  return { success: result.success, downloadedFilename: result.downloadedFilename, error: result.error };
}
