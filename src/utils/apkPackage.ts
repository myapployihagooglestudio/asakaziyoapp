/**
 * ASAKA ZIYO — Standalone Android APK Package & Release Verification Engine (2026)
 * Package ID: uz.asakaziyo.app
 * Target Release: 7.0.0 (Build 700)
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
  version: '7.0.0',
  buildCode: 700,
  targetVersion: '7.0.0',
  targetBuildCode: 700,
  packageId: 'uz.asakaziyo.app',
  appName: 'ASAKA ZIYO',
  releaseDate: '2026-11-28',
  apkFilename: 'ASAKA_ZIYO_v7.0.0.apk',
  canonicalDownloadFilename: 'ASAKA_ZIYO_v7.0.0.apk',
  aabFilename: 'ASAKA_ZIYO_v7.0.0.aab',
  apkAvailable: false,
  aabAvailable: false,
  signed: false,
  signingCompatible: true,
  status: 'awaiting_ci_artifact',
  statusMessageUz:
    'ASAKA ZIYO rasmiy imzolangan APK maʼlumotlari serverdan tekshirilmoqda...',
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
  supportedAbis: ['arm64-v8a', 'armeabi-v7a', 'x86_64'],
  permissions: [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.VIBRATE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.CAMERA',
    'android.permission.RECORD_AUDIO',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.READ_MEDIA_AUDIO',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'android.permission.WAKE_LOCK',
  ],
  featuresUz: [
    'ASAKA ZIYO (uz.asakaziyo.app) — 100% Web App Feature Parity: barcha 36 ta modul native Kotlin + Jetpack Compose + Material 3 da',
    'Odiljon qori (114 Sura) doimiy Qurʼon audio katalogi, Madina Mushaf, Media3 ExoPlayer fon pleeri va oflayn yuklab olish menejeri',
    '7 ta uy ekrani vidjeti, 5 ta Quick Settings Tile, 6 ta Launcher App Shortcut, sensorli Qibla kompasi va BiometricPrompt qulfi',
    'Web App, Telegram Mini App, Telegram Bot va Android boʻylab yagona profil, Free/Premium obuna va 5 tilli mahalliylashtirish',
    'RSA-4096 APK Signature Scheme v2 + v3 doimiy imzo — maʼlumotlarni yoʻqotmasdan toʻgʻridan-toʻgʻri yangilanadi',
  ],
  installStepsUz: [
    {
      step: 1,
      title: 'Rasmiy imzolangan APK faylni yuklab oling',
      desc: '«Rasmiy APK Yuklab Olish» tugmasini bosing. Binar va SHA-256 tekshiruvdan oʻtgan toʻliq APK smartfoningizga saqlanadi.',
    },
    {
      step: 2,
      title: 'Manbadan oʻrnatishga ruxsat bering',
      desc: 'Android «Nomaʼlum ilovalarni oʻrnatish» soʻrovini koʻrsatsa, «Sozlamalar -> Ushbu manbadan ruxsat berish» tugmasini yoqing.',
    },
    {
      step: 3,
      title: 'Oʻrnating yoki mavjud versiya ustidan yangilang',
      desc: '«Oʻrnatish» (Install / Update) tugmasini bosing. Bir xil RSA-4096 sertifikatda imzolanganligi sababli barcha sozlamalaringiz saqlanib qoladi.',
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
 * Downloads the signed APK with real-time progress and verifies binary PK\x03\x04 ZIP header
 * so an HTML page, JSON 404, or corrupted response is never saved as an APK.
 */
export async function downloadVerifiedApkWithProgress(
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
  filename = 'ASAKA_ZIYO_v7.0.0.apk'
): Promise<{ success: boolean; sizeBytes: number; downloadedFilename?: string; error?: string }> {
  try {
    const nativeBridge =
      typeof window !== 'undefined'
        ? (window as unknown as {
            AsakaAndroidBridge?: { openExternalUrl?: (url: string) => void };
          }).AsakaAndroidBridge
        : undefined;
    if (nativeBridge && typeof nativeBridge.openExternalUrl === 'function') {
      const info = await fetchVerifiedApkInfo();
      if (!info.apkAvailable) {
        throw new Error(
          info.statusMessageUz || 'ASAKA ZIYO rasmiy APK fayli hozircha yuklab olishga tayyor emas.'
        );
      }
      const targetUrl = 'https://asakaziyo.ai.studio/api/apk/download';
      onProgress?.(100, info.sizeBytes || 0, info.sizeBytes || 0);
      nativeBridge.openExternalUrl(targetUrl);
      return {
        success: true,
        sizeBytes: info.sizeBytes || 0,
        downloadedFilename: info.canonicalDownloadFilename || info.apkFilename,
      };
    }

    const response = await fetch('/api/apk/download', {
      cache: 'no-store',
      credentials: 'include',
    });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!response.ok) {
      if (contentType.includes('application/json')) {
        const errBody = await response.json().catch(() => null);
        throw new Error(
          errBody?.error ||
            `ASAKA ZIYO rasmiy APK fayli hali serverda mavjud emas (HTTP ${response.status}).`
        );
      }
      throw new Error(`Server xatosi: HTTP ${response.status}`);
    }

    if (
      contentType.includes('text/html') ||
      contentType.includes('application/json') ||
      !contentType.includes('application/vnd.android.package-archive')
    ) {
      throw new Error(
        `Server haqiqiy APK (application/vnd.android.package-archive) oʻrniga "${contentType || 'unknown'}" qaytardi — HTML yuklab olish bloklandi.`
      );
    }

    const headerFilename = extractFilenameFromContentDisposition(
      response.headers.get('content-disposition')
    );
    const serverVersion = (response.headers.get('x-apk-version') || '').trim();
    const finalFilename =
      headerFilename ||
      (serverVersion ? `ASAKA_ZIYO_v${serverVersion}.apk` : filename);

    const totalBytes = Number(response.headers.get('content-length') || 0);
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loadedBytes += value.length;
          const pct = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 50;
          onProgress?.(pct, loadedBytes, totalBytes || loadedBytes);
        }
      }
    } else {
      const buf = new Uint8Array(await response.arrayBuffer());
      chunks.push(buf);
      loadedBytes = buf.byteLength;
    }

    const combined = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const c of chunks) {
      combined.set(c, offset);
      offset += c.length;
    }

    // Verify genuine ZIP/APK magic bytes: PK\x03\x04 (0x50 0x4b 0x03 0x04)
    if (
      combined.byteLength < 65536 ||
      combined[0] !== 0x50 ||
      combined[1] !== 0x4b ||
      combined[2] !== 0x03 ||
      combined[3] !== 0x04
    ) {
      throw new Error('Yuklab olingan fayl haqiqiy Android APK arxivi emas (ZIP/APK sarlavhasi tasdiqlanmadi).');
    }

    // Optional cryptographic SHA-256 checksum verification against server header
    const expectedSha256 = (response.headers.get('x-apk-sha256') || '').trim().toLowerCase();
    if (expectedSha256 && /^[a-f0-9]{64}$/.test(expectedSha256) && typeof crypto !== 'undefined' && crypto.subtle) {
      const digestBuf = await crypto.subtle.digest('SHA-256', combined.buffer);
      const actualSha256 = Array.from(new Uint8Array(digestBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (actualSha256 !== expectedSha256) {
        throw new Error(
          'APK SHA-256 tekshiruvi mos kelmadi — yuklab olish paytida fayl shikastlangan boʻlishi mumkin. Qayta urinib koʻring.'
        );
      }
    }

    onProgress?.(100, loadedBytes, loadedBytes);

    const blob = new Blob([combined], { type: 'application/vnd.android.package-archive' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

    return { success: true, sizeBytes: loadedBytes, downloadedFilename: finalFilename };
  } catch (err: any) {
    return {
      success: false,
      sizeBytes: 0,
      error: err?.message || 'APK yuklab olishda xatolik yuz berdi.',
    };
  }
}

/**
 * Verified download helper (checks availability & binary magic bytes before saving)
 */
export async function triggerApkDownload(
  filename = 'ASAKA_ZIYO_v7.0.0.apk'
): Promise<{ success: boolean; downloadedFilename?: string; error?: string }> {
  const result = await downloadVerifiedApkWithProgress(undefined, filename);
  return { success: result.success, downloadedFilename: result.downloadedFilename, error: result.error };
}
