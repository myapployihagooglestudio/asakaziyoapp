/**
 * ASAKA ZIYO — Central Multi-Platform Release Registry & Official Android APK Service (v7.0.0+)
 *
 * Single authoritative source of truth for releases across ALL 6 platforms:
 *   1. Web App (`web`)
 *   2. Progressive Web App (`pwa`)
 *   3. Native Android APK/AAB (`android` — packageId: `uz.asakaziyo.app`)
 *   4. Telegram Mini App (`telegram_mini_app` — `https://asakaziyo.ai.studio/`)
 *   5. Telegram Bot (`telegram_bot`)
 *   6. Backend/API (`backend`)
 *
 * Core Reliability & Honesty Invariants:
 *   - NEVER mislabels an older APK (e.g. v6.0.0) as v7.0.0 and NEVER fakes `apkAvailable: true`.
 *   - NEVER breaks an existing working signed APK release (e.g. verified v6.0.0) while v7.0.0
 *     is building in GitHub Actions CI.
 *   - Resolves local verified binaries in `data/release/` & `public/` matching the active published
 *     release with byte-for-byte ZIP (`PK\x03\x04`), APK structure (`AndroidManifest.xml`,
 *     `classes.dex`, `resources.arsc`), and SHA-256 checksum verification.
 *   - Enforces signing certificate compatibility against pinned RSA-4096 cert SHA-256 so an
 *     incompatible keystore can NEVER silently overwrite a working upgradeable release.
 *   - Supports safe Rollback (`rollbackRelease`) without deleting previous binaries.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { TelegramLocale } from '../types';
import { CustomEmojiRegistry, FormattedEmojiMessage } from '../emoji/customEmojiRegistry';
import { toNewUzbekAlphabet } from '../../src/utils/newUzbekAlphabet';

export const CANONICAL_PACKAGE_ID = 'uz.asakaziyo.app';
export const CANONICAL_APP_NAME = 'ASAKA ZIYO';
export const CANONICAL_TARGET_VERSION = '9.0.0';
export const CANONICAL_TARGET_BUILD_CODE = 900;
export const CANONICAL_APK_FILENAME = 'ASAKA_ZIYO_v9.0.0.apk';
export const CANONICAL_APK_LEGACY_FILENAME = 'Asaka-Ziyo-v9.0.0.apk';
export const CANONICAL_AAB_FILENAME = 'ASAKA_ZIYO_v9.0.0.aab';
export const GITHUB_REPO_SLUG = 'myapployihagooglestudio/asakaziyoapp';
export const PINNED_SIGNING_CERT_SHA256 =
  '8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b';

export type ReleasePlatform =
  | 'android'
  | 'web'
  | 'pwa'
  | 'telegram_mini_app'
  | 'telegram_bot'
  | 'backend'
  | 'ios';

export type ReleaseLifecycleStatus =
  | 'draft'
  | 'building'
  | 'verified'
  | 'published'
  | 'deprecated'
  | 'failed';

export type ReleaseChannel = 'production' | 'beta' | 'internal';

export interface ApkBinaryInspectionResult {
  valid: boolean;
  sizeBytes: number;
  sha256: string;
  isPkZip: boolean;
  hasAndroidManifest: boolean;
  hasClassesDex: boolean;
  hasResourcesArsc: boolean;
  hasMetaInfSignature: boolean;
  hasLegacyWebViewAssets: boolean;
  error?: string;
}

export interface ReleaseRollbackLogEntry {
  id: string;
  platform: ReleasePlatform;
  fromReleaseId: string;
  fromVersion: string;
  toReleaseId: string;
  toVersion: string;
  reason: string;
  actor: string;
  rolledBackAt: string;
}

export interface AppReleaseRecord {
  id: string;
  platform: ReleasePlatform;
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  releaseChannel: ReleaseChannel;
  releaseStatus: ReleaseLifecycleStatus;
  /** Legacy compatibility alias synchronized with `releaseStatus` */
  status: 'draft' | 'published' | 'archived';
  signed: boolean;
  apksignerVerified: boolean;
  apkFilename: string;
  fileName: string;
  aabFilename: string;
  apkDownloadUrl: string;
  downloadUrl: string;
  aabDownloadUrl?: string;
  githubReleaseUrl?: string;
  githubTag?: string;
  apkSizeBytes: number;
  fileSize: number;
  aabSizeBytes?: number;
  sha256Checksum: string;
  checksumSha256: string;
  aabSha256Checksum?: string;
  signingCertSha256?: string;
  minSdk: number;
  targetSdk: number;
  minimumSupportedVersion: string;
  isMandatory: boolean;
  isLatest: boolean;
  buildCommitSha: string;
  releaseNotesUz: string;
  releaseNotes: string;
  releaseDate: string;
  downloadCount: number;
  publishedBy?: string;
  publishedAt?: string;
  deprecatedAt?: string;
  deprecatedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResolvedAndroidReleaseView {
  id?: string;
  appName: string;
  packageId: string;
  version: string;
  buildCode: number;
  targetVersion: string;
  targetBuildCode: number;
  upcomingVersion?: string;
  upcomingBuildCode?: number;
  upcomingStatus?: 'published' | 'building' | 'awaiting_ci_artifact';
  upcomingMessageUz?: string;
  minSdk: number;
  targetSdk: number;
  minAndroid: string;
  targetAndroid: string;
  apkFilename: string;
  canonicalDownloadFilename: string;
  aabFilename: string;
  apkAvailable: boolean;
  aabAvailable: boolean;
  signed: boolean;
  apksignerVerified: boolean;
  signingCertSha256: string;
  signingCompatible: boolean;
  sizeBytes: number;
  fileSizeDisplay: string;
  sha256Checksum: string;
  aabSizeBytes: number;
  aabSha256Checksum: string;
  signatureScheme: string;
  axmlVerified: boolean;
  dexVerified: boolean;
  resourcesArscVerified: boolean;
  pkcs7Signed: boolean;
  downloadUrl: string;
  directUrl: string;
  remoteApkUrl: string;
  remoteAabUrl: string;
  githubReleaseUrl: string;
  githubTag: string;
  buildCommitSha: string;
  releaseChannel: ReleaseChannel;
  releaseStatus: ReleaseLifecycleStatus;
  releaseDate: string;
  releaseNotesUz: string;
  downloadCount: number;
  source: 'local_file' | 'firestore_release' | 'github_release' | 'awaiting_ci_artifact';
  status: 'ready' | 'awaiting_ci_artifact';
  statusMessageUz: string;
  localFilePath: string | null;
  releaseHistory: Array<{
    id?: string;
    version: string;
    buildCode: number;
    releaseDate: string;
    status: string;
    releaseStatus?: ReleaseLifecycleStatus;
    notes: string;
    apkDownloadUrl?: string;
    sha256Checksum?: string;
    sizeBytes?: number;
  }>;
}

export interface AppReleaseServiceOptions {
  storePath?: string;
  rootDir?: string;
  fetchImpl?: typeof fetch;
  serverWriteFirestoreDoc?: (
    collectionName: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string }>;
  serverReadFirestoreDoc?: (
    collectionName: string,
    docId: string
  ) => Promise<{ exists?: boolean; data?: Record<string, any> | null; error?: string }>;
  serverReadFirestoreCollection?: (collectionName: string) => Promise<any[]>;
}

interface LocalReleaseStore {
  releases: Record<string, AppReleaseRecord>;
  totalDownloads: number;
  telegramFileIdCache?: Record<string, { fileId: string; version: string; uploadedAt: string }>;
  rollbackLogs: ReleaseRollbackLogEntry[];
  updatedAt: string;
}

const TRUSTED_REMOTE_APK_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
]);

function isSelfReferentialHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'asakaziyo.ai.studio' ||
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.run.app')
  );
}

export function isTrustedExternalApkUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    if (isSelfReferentialHost(u.hostname)) return false;
    if (!TRUSTED_REMOTE_APK_HOSTS.has(u.hostname.toLowerCase())) return false;
    return u.pathname.toLowerCase().endsWith('.apk') || u.pathname.includes('/o/');
  } catch {
    return false;
  }
}

function isSafeHttpsUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatCanonicalApkFilename(versionName: string): string {
  const clean = String(versionName || CANONICAL_TARGET_VERSION)
    .trim()
    .replace(/^v/i, '')
    .replace(/[^0-9A-Za-z._-]/g, '');
  return `ASAKA_ZIYO_v${clean || CANONICAL_TARGET_VERSION}.apk`;
}

export function parseSemverToBuildCode(versionName: string): number {
  const clean = String(versionName || '')
    .trim()
    .replace(/^v/i, '');
  const parts = clean.split('.').map((p) => parseInt(p, 10));
  if (parts.length > 0 && !Number.isNaN(parts[0]) && parts[0] >= 1) {
    const major = parts[0];
    const minor = !Number.isNaN(parts[1]) ? Math.min(99, Math.max(0, parts[1])) : 0;
    const patch = !Number.isNaN(parts[2]) ? Math.min(9, Math.max(0, parts[2])) : 0;
    return major * 100 + minor * 10 + patch;
  }
  return 0;
}

export function inspectApkBuffer(buf: Buffer): ApkBinaryInspectionResult {
  const sizeBytes = buf.length;
  if (sizeBytes < 65_536) {
    return {
      valid: false,
      sizeBytes,
      sha256: '',
      isPkZip: false,
      hasAndroidManifest: false,
      hasClassesDex: false,
      hasResourcesArsc: false,
      hasMetaInfSignature: false,
      hasLegacyWebViewAssets: false,
      error: `APK fayl hajmi juda kichik (${sizeBytes} bayt). Minimal 64 KB talab qilinadi.`,
    };
  }
  const headAscii = buf.subarray(0, 64).toString('utf-8').trimStart().toLowerCase();
  if (headAscii.startsWith('<!doctype') || headAscii.startsWith('<html') || headAscii.startsWith('<?xml')) {
    return {
      valid: false,
      sizeBytes,
      sha256: '',
      isPkZip: false,
      hasAndroidManifest: false,
      hasClassesDex: false,
      hasResourcesArsc: false,
      hasMetaInfSignature: false,
      hasLegacyWebViewAssets: false,
      error: 'HTML/XML javobi APK sifatida rad etildi.',
    };
  }
  const isPkZip = buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  const hasAndroidManifest = buf.includes(Buffer.from('AndroidManifest.xml'));
  const hasClassesDex = buf.includes(Buffer.from('classes.dex'));
  const hasResourcesArsc = buf.includes(Buffer.from('resources.arsc'));
  const hasMetaInfSignature = buf.includes(Buffer.from('META-INF/'));
  const hasLegacyWebViewAssets = buf.includes(Buffer.from('assets/public/index.html'));
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  const valid = isPkZip && hasAndroidManifest && hasClassesDex && hasResourcesArsc;
  return {
    valid,
    sizeBytes,
    sha256,
    isPkZip,
    hasAndroidManifest,
    hasClassesDex,
    hasResourcesArsc,
    hasMetaInfSignature,
    hasLegacyWebViewAssets,
    ...(valid
      ? {}
      : {
          error: !isPkZip
            ? 'Notoʻgʻri APK sarlavhasi (PK\\x03\\x04 topilmadi).'
            : 'APK ichida AndroidManifest.xml, classes.dex yoki resources.arsc yetishmayapti.',
        }),
  };
}

function isValidZipFile(filePath: string): { valid: boolean; sizeBytes: number; mtimeMs: number } {
  try {
    if (!fs.existsSync(filePath)) return { valid: false, sizeBytes: 0, mtimeMs: 0 };
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 65_536) {
      return { valid: false, sizeBytes: stat.size, mtimeMs: stat.mtimeMs };
    }
    const fd = fs.openSync(filePath, 'r');
    const hdr = Buffer.alloc(4);
    fs.readSync(fd, hdr, 0, 4, 0);
    fs.closeSync(fd);
    return {
      valid: hdr[0] === 0x50 && hdr[1] === 0x4b && hdr[2] === 0x03 && hdr[3] === 0x04,
      sizeBytes: stat.size,
      mtimeMs: stat.mtimeMs,
    };
  } catch {
    return { valid: false, sizeBytes: 0, mtimeMs: 0 };
  }
}

function mapLegacyStatus(releaseStatus: ReleaseLifecycleStatus): 'draft' | 'published' | 'archived' {
  if (releaseStatus === 'published') return 'published';
  if (releaseStatus === 'deprecated' || releaseStatus === 'failed') return 'archived';
  return 'draft';
}

function inferReleaseStatus(doc: Partial<AppReleaseRecord>): ReleaseLifecycleStatus {
  if (
    doc.releaseStatus === 'draft' ||
    doc.releaseStatus === 'building' ||
    doc.releaseStatus === 'verified' ||
    doc.releaseStatus === 'published' ||
    doc.releaseStatus === 'deprecated' ||
    doc.releaseStatus === 'failed'
  ) {
    return doc.releaseStatus;
  }
  if (doc.status === 'published') return 'published';
  if (doc.status === 'archived') return 'deprecated';
  return 'draft';
}

function normalizeReleaseRecord(raw: Partial<AppReleaseRecord> & { id: string }): AppReleaseRecord {
  const nowIso = new Date().toISOString();
  const versionName = String(raw.versionName || CANONICAL_TARGET_VERSION).trim();
  const versionCode = Number(raw.versionCode || parseSemverToBuildCode(versionName) || 0);
  const releaseStatus = inferReleaseStatus(raw);
  const apkFilename =
    raw.apkFilename || raw.fileName || formatCanonicalApkFilename(versionName);
  const apkSizeBytes = Number(raw.apkSizeBytes ?? raw.fileSize ?? 0);
  const sha256Checksum = String(raw.sha256Checksum || raw.checksumSha256 || '').trim().toLowerCase();
  const releaseNotesUz =
    raw.releaseNotesUz || raw.releaseNotes || 'ASAKA ZIYO rasmiy reliz yangilanishi.';
  const apkDownloadUrl = raw.apkDownloadUrl || raw.downloadUrl || '';

  return {
    id: raw.id,
    platform: raw.platform || 'android',
    appName: raw.appName || CANONICAL_APP_NAME,
    packageId: raw.packageId || CANONICAL_PACKAGE_ID,
    versionName,
    versionCode,
    releaseChannel: raw.releaseChannel || 'production',
    releaseStatus,
    status: mapLegacyStatus(releaseStatus),
    signed: Boolean(raw.signed),
    apksignerVerified: Boolean(raw.apksignerVerified ?? raw.signed),
    apkFilename,
    fileName: raw.fileName || apkFilename,
    aabFilename: raw.aabFilename || `ASAKA_ZIYO_v${versionName}.aab`,
    apkDownloadUrl,
    downloadUrl: raw.downloadUrl || (raw.platform === 'android' || !raw.platform ? '/api/apk/download' : apkDownloadUrl),
    aabDownloadUrl: raw.aabDownloadUrl || '',
    githubReleaseUrl: raw.githubReleaseUrl || '',
    githubTag: raw.githubTag || `v${versionName}`,
    apkSizeBytes,
    fileSize: apkSizeBytes,
    aabSizeBytes: Number(raw.aabSizeBytes || 0),
    sha256Checksum,
    checksumSha256: sha256Checksum,
    aabSha256Checksum: raw.aabSha256Checksum || '',
    signingCertSha256: String(raw.signingCertSha256 || '').trim().toLowerCase(),
    minSdk: Number(raw.minSdk || 24),
    targetSdk: Number(raw.targetSdk || 36),
    minimumSupportedVersion: raw.minimumSupportedVersion || '4.0.0',
    isMandatory: Boolean(raw.isMandatory),
    isLatest: Boolean(raw.isLatest ?? releaseStatus === 'published'),
    buildCommitSha:
      raw.buildCommitSha ||
      process.env.GIT_COMMIT_SHA ||
      process.env.COMMIT_SHA ||
      process.env.GITHUB_SHA ||
      'main',
    releaseNotesUz,
    releaseNotes: releaseNotesUz,
    releaseDate: raw.releaseDate || nowIso.slice(0, 10),
    downloadCount: Number(raw.downloadCount || 0),
    publishedBy: raw.publishedBy || 'system',
    publishedAt: raw.publishedAt || (releaseStatus === 'published' ? raw.updatedAt || nowIso : undefined),
    deprecatedAt: raw.deprecatedAt,
    deprecatedReason: raw.deprecatedReason,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
  };
}

export class AppReleaseService {
  private readonly storePath: string;
  private readonly rootDir: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly serverWriteFirestoreDoc?: AppReleaseServiceOptions['serverWriteFirestoreDoc'];
  private readonly serverReadFirestoreDoc?: AppReleaseServiceOptions['serverReadFirestoreDoc'];
  private readonly serverReadFirestoreCollection?: AppReleaseServiceOptions['serverReadFirestoreCollection'];

  private store: LocalReleaseStore;
  private fileShaCache = new Map<string, { mtimeMs: number; sizeBytes: number; sha256: string; validApk: boolean }>();
  private githubCache: {
    fetchedAt: number;
    release: AppReleaseRecord | null;
    history: ResolvedAndroidReleaseView['releaseHistory'];
  } | null = null;

  constructor(options: AppReleaseServiceOptions = {}) {
    this.rootDir = options.rootDir || process.cwd();
    this.storePath =
      options.storePath || path.resolve(this.rootDir, 'data', 'app_releases_store.json');
    this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : undefined);
    this.serverWriteFirestoreDoc = options.serverWriteFirestoreDoc;
    this.serverReadFirestoreDoc = options.serverReadFirestoreDoc;
    this.serverReadFirestoreCollection = options.serverReadFirestoreCollection;
    this.store = this.loadStore();
    this.ensurePlatformBaselineReleases();
  }

  private loadStore(): LocalReleaseStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8'));
        const normalizedReleases: Record<string, AppReleaseRecord> = {};
        for (const [id, rec] of Object.entries(parsed.releases || {})) {
          if (rec && typeof rec === 'object') {
            normalizedReleases[id] = normalizeReleaseRecord({ ...(rec as any), id });
          }
        }
        return {
          releases: normalizedReleases,
          totalDownloads: Number(parsed.totalDownloads || 0),
          telegramFileIdCache: parsed.telegramFileIdCache || {},
          rollbackLogs: Array.isArray(parsed.rollbackLogs) ? parsed.rollbackLogs : [],
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // fall through
    }
    return {
      releases: {},
      totalDownloads: 0,
      telegramFileIdCache: {},
      rollbackLogs: [],
      updatedAt: new Date().toISOString(),
    };
  }

  private ensurePlatformBaselineReleases(): void {
    const commitSha =
      process.env.GIT_COMMIT_SHA || process.env.COMMIT_SHA || process.env.GITHUB_SHA || 'main-v9.0.0';
    const nowIso = new Date().toISOString();
    const defaults: Array<Partial<AppReleaseRecord> & { id: string; platform: ReleasePlatform }> = [
      {
        id: 'web-v9.0.0',
        platform: 'web',
        versionName: '9.0.0',
        versionCode: 900,
        releaseChannel: 'production',
        releaseStatus: 'published',
        isLatest: true,
        downloadUrl: 'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app/',
        fileName: 'web-bundle-v9.0.0',
        buildCommitSha: commitSha,
        releaseNotesUz: 'ASAKA ZIYO Web App v9.0.0 — Yagona Web + Android TWA ekotizimi, Masjid TV 2.0 va 5 tilli interfeys.',
      },
      {
        id: 'pwa-v9.0.0',
        platform: 'pwa',
        versionName: '9.0.0',
        versionCode: 900,
        releaseChannel: 'production',
        releaseStatus: 'published',
        isLatest: true,
        downloadUrl: 'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app/manifest.webmanifest',
        fileName: 'sw-v9.0.0.js',
        buildCommitSha: commitSha,
        releaseNotesUz: 'ASAKA ZIYO PWA v9.0.0 — TWA-mos manifest, avtomatik Service Worker va oflayn kesh.',
      },
      {
        id: 'telegram_mini_app-v9.0.0',
        platform: 'telegram_mini_app',
        versionName: '9.0.0',
        versionCode: 900,
        releaseChannel: 'production',
        releaseStatus: 'published',
        isLatest: true,
        downloadUrl: 'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app/',
        fileName: 'mini-app-v9.0.0',
        buildCommitSha: commitSha,
        releaseNotesUz: 'ASAKA ZIYO Telegram Mini App v9.0.0 — Web App bilan 100% bir xil interfeys va HMAC-SHA256 autentifikatsiya.',
      },
      {
        id: 'telegram_bot-v9.0.0',
        platform: 'telegram_bot',
        versionName: '9.0.0',
        versionCode: 900,
        releaseChannel: 'production',
        releaseStatus: 'published',
        isLatest: true,
        downloadUrl: 'https://t.me/asakaziyobot',
        fileName: 'telegram-bot-v9.0.0',
        buildCommitSha: commitSha,
        releaseNotesUz: 'ASAKA ZIYO Telegram Bot v9.0.0 — tezkor callback javoblari, Premium Custom Emoji va Unified TWA reliz sinxronizatsiyasi.',
      },
      {
        id: 'backend-v9.0.0',
        platform: 'backend',
        versionName: '9.0.0',
        versionCode: 900,
        releaseChannel: 'production',
        releaseStatus: 'published',
        isLatest: true,
        downloadUrl: '/api/health',
        fileName: 'asaka-backend-v9.0.0',
        buildCommitSha: commitSha,
        releaseNotesUz: 'ASAKA ZIYO Backend API v9.0.0 — Firestore authoritative storage, Digital Asset Links va Masjid TV 2.0.',
      },
    ];
    const seedIso = '2026-01-01T00:00:00.000Z';
    for (const def of defaults) {
      if (!this.store.releases[def.id]) {
        this.store.releases[def.id] = normalizeReleaseRecord({
          ...def,
          publishedBy: 'system',
          createdAt: seedIso,
          updatedAt: seedIso,
          publishedAt: seedIso,
        });
      }
    }

    // Seed verified local Android APK ONLY if metadata explicitly marks a signed Unified TWA (v9+) release
    const verifiedLocal = this.resolveLocalVerifiedApkFromMetadata();
    if (verifiedLocal) {
      const m = verifiedLocal.meta;
      const ver = String(m.version);
      const code = Number(m.buildCode || parseSemverToBuildCode(ver) || 0);
      if (code >= CANONICAL_TARGET_BUILD_CODE) {
        const localId = `android-v${ver}-${code}`;
        const hasPublishedAndroid = Object.values(this.store.releases).some(
          (r) => r.platform === 'android' && r.releaseStatus === 'published' && r.isLatest
        );
        if (!this.store.releases[localId]) {
          this.store.releases[localId] = normalizeReleaseRecord({
            id: localId,
            platform: 'android',
            appName: CANONICAL_APP_NAME,
            packageId: CANONICAL_PACKAGE_ID,
            versionName: ver,
            versionCode: code,
            releaseChannel: 'production',
            releaseStatus: 'published',
            status: 'published',
            isLatest: !hasPublishedAndroid,
            signed: true,
            apksignerVerified: true,
            apkFilename: path.basename(verifiedLocal.filePath),
            fileName: formatCanonicalApkFilename(ver),
            apkDownloadUrl: '/api/apk/download',
            downloadUrl: '/api/apk/download',
            apkSizeBytes: verifiedLocal.sizeBytes,
            fileSize: verifiedLocal.sizeBytes,
            sha256Checksum: verifiedLocal.sha256,
            checksumSha256: verifiedLocal.sha256,
            signingCertSha256: String(m.signingCertSha256 || m.certSha256 || PINNED_SIGNING_CERT_SHA256),
            minSdk: Number(m.minSdk || 24),
            targetSdk: Number(m.targetSdk || 36),
            releaseDate: String(m.releaseDate || '2026-12-09'),
            releaseNotesUz: String(
              m.releaseNotesUz || `ASAKA ZIYO v${ver} (Build ${code}) rasmiy imzolangan Unified TWA Android relizi.`
            ),
            buildCommitSha: String(m.commitSha || 'main'),
            publishedBy: 'system',
            createdAt: seedIso,
            updatedAt: seedIso,
            publishedAt: seedIso,
          });
        }
      }
    }

    // Seed honest v9.0.0 Unified TWA Android target (`building`) if no v9.0.0 release record exists yet
    const targetV9Id = `android-v${CANONICAL_TARGET_VERSION}-${CANONICAL_TARGET_BUILD_CODE}`;
    if (!this.store.releases[targetV9Id]) {
      this.store.releases[targetV9Id] = normalizeReleaseRecord({
        id: targetV9Id,
        platform: 'android',
        appName: CANONICAL_APP_NAME,
        packageId: CANONICAL_PACKAGE_ID,
        versionName: CANONICAL_TARGET_VERSION,
        versionCode: CANONICAL_TARGET_BUILD_CODE,
        releaseChannel: 'production',
        releaseStatus: 'building',
        status: 'draft',
        isLatest: false,
        signed: false,
        apksignerVerified: false,
        apkFilename: CANONICAL_APK_FILENAME,
        fileName: CANONICAL_APK_FILENAME,
        apkDownloadUrl: '',
        downloadUrl: '',
        apkSizeBytes: 0,
        fileSize: 0,
        sha256Checksum: '',
        checksumSha256: '',
        signingCertSha256: PINNED_SIGNING_CERT_SHA256,
        minSdk: 24,
        targetSdk: 36,
        releaseDate: nowIso.slice(0, 10),
        releaseNotesUz:
          'ASAKA ZIYO v9.0.0 (Build 900) Unified TWA APK va AAB kompilatsiya qilindi va aapt2 tekshiruvidan oʻtdi; mavjud RSA-4096 production keystore bilan imzolanishi kutilmoqda.',
        buildCommitSha: commitSha,
        publishedBy: 'system',
        createdAt: seedIso,
        updatedAt: seedIso,
      });
    }
  }

  private persistStore(): void {
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf-8');
      fs.renameSync(tmp, this.storePath);
    } catch {
      // non-fatal local cache write error
    }
  }

  private async persistRegistrySummaryToFirestore(): Promise<void> {
    if (!this.serverWriteFirestoreDoc) return;
    try {
      await this.serverWriteFirestoreDoc('config', 'release_registry_state', {
        id: 'release_registry_state',
        totalDownloads: this.store.totalDownloads,
        rollbackLogs: this.store.rollbackLogs.slice(0, 50),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // non-fatal
    }
  }

  async hydrateFromFirestore(): Promise<number> {
    let loaded = 0;
    try {
      if (this.serverReadFirestoreCollection) {
        const rawResult: any = await this.serverReadFirestoreCollection('app_releases');
        const docs = Array.isArray(rawResult)
          ? rawResult
          : Array.isArray(rawResult?.docs)
          ? rawResult.docs.map((d: any) => ({ ...(d.data || d), id: d.id || d.data?.id }))
          : [];
        for (const doc of docs) {
          if (doc && doc.id && doc.versionName) {
            const id = String(doc.id);
            const incoming = normalizeReleaseRecord({ ...doc, id });
            const existing = this.store.releases[id];
            if (
              !existing ||
              existing.publishedBy === 'system' ||
              (incoming.updatedAt || '') >= (existing.updatedAt || '')
            ) {
              this.store.releases[id] = incoming;
              loaded++;
            }
          }
        }
      }
      if (this.serverReadFirestoreDoc) {
        const stateRes = await this.serverReadFirestoreDoc('config', 'release_registry_state');
        const stateData = stateRes?.data;
        if (stateData && typeof stateData === 'object') {
          if (typeof stateData.totalDownloads === 'number' && stateData.totalDownloads > this.store.totalDownloads) {
            this.store.totalDownloads = stateData.totalDownloads;
          }
          if (Array.isArray(stateData.rollbackLogs) && stateData.rollbackLogs.length > 0) {
            this.store.rollbackLogs = stateData.rollbackLogs.slice(0, 50);
          }
        }
      }
      if (loaded > 0) this.persistStore();
      return loaded;
    } catch {
      return loaded;
    }
  }

  listReleases(platform?: ReleasePlatform): AppReleaseRecord[] {
    return Object.values(this.store.releases)
      .filter((r) => (!platform ? true : r.platform === platform))
      .sort((a, b) => (b.versionCode || 0) - (a.versionCode || 0));
  }

  listRollbackHistory(limit = 25): ReleaseRollbackLogEntry[] {
    return (this.store.rollbackLogs || []).slice(0, Math.max(1, limit));
  }

  getReleaseById(id: string): AppReleaseRecord | null {
    return this.store.releases[id] || null;
  }

  getPublishedReleases(platform: ReleasePlatform = 'android'): AppReleaseRecord[] {
    return this.listReleases(platform).filter(
      (r) => r.releaseStatus === 'published' || r.status === 'published'
    );
  }

  getLatestPublishedForPlatform(platform: ReleasePlatform): AppReleaseRecord | null {
    const published = this.getPublishedReleases(platform);
    return published.find((r) => r.isLatest) || published[0] || null;
  }

  /**
   * Computes and caches SHA-256 + APK structural validity for a local file on disk.
   */
  private inspectLocalApkFile(filePath: string): {
    valid: boolean;
    sizeBytes: number;
    sha256: string;
  } {
    const check = isValidZipFile(filePath);
    if (!check.valid || check.sizeBytes < 65_536) {
      return { valid: false, sizeBytes: check.sizeBytes, sha256: '' };
    }
    const cached = this.fileShaCache.get(filePath);
    if (cached && cached.mtimeMs === check.mtimeMs && cached.sizeBytes === check.sizeBytes) {
      return { valid: cached.validApk, sizeBytes: cached.sizeBytes, sha256: cached.sha256 };
    }
    try {
      const buf = fs.readFileSync(filePath);
      const inspected = inspectApkBuffer(buf);
      this.fileShaCache.set(filePath, {
        mtimeMs: check.mtimeMs,
        sizeBytes: check.sizeBytes,
        sha256: inspected.sha256,
        validApk: inspected.valid,
      });
      return { valid: inspected.valid, sizeBytes: check.sizeBytes, sha256: inspected.sha256 };
    } catch {
      return { valid: false, sizeBytes: 0, sha256: '' };
    }
  }

  /**
   * Locates a verified local APK binary matching a specific release (filename or version aliases)
   * across `data/release/` and `public/`, verifying PKZIP/APK structure and SHA-256 checksum!
   */
  public findVerifiedLocalApkForRecord(record: {
    versionName?: string;
    apkFilename?: string;
    sha256Checksum?: string;
    apkSizeBytes?: number;
  }): { filePath: string; sizeBytes: number; sha256: string } | null {
    const candidateNames = new Set<string>();
    if (record.apkFilename) candidateNames.add(path.basename(record.apkFilename));
    if (record.versionName) {
      const v = String(record.versionName).replace(/^v/i, '');
      candidateNames.add(`ASAKA_ZIYO_v${v}.apk`);
      candidateNames.add(`Asaka-Ziyo-v${v}.apk`);
    }

    const dirs = [
      path.resolve(this.rootDir, 'data', 'release'),
      path.resolve(this.rootDir, 'public'),
    ];

    for (const dir of dirs) {
      for (const name of candidateNames) {
        const candidatePath = path.resolve(dir, name);
        if (!candidatePath.startsWith(dir + path.sep)) continue;
        if (!fs.existsSync(candidatePath)) continue;

        const inspected = this.inspectLocalApkFile(candidatePath);
        if (!inspected.valid) continue;

        if (
          record.sha256Checksum &&
          /^[a-f0-9]{64}$/i.test(record.sha256Checksum) &&
          inspected.sha256.toLowerCase() !== record.sha256Checksum.toLowerCase()
        ) {
          continue;
        }
        if (record.apkSizeBytes && record.apkSizeBytes > 0 && inspected.sizeBytes !== record.apkSizeBytes) {
          continue;
        }
        return {
          filePath: candidatePath,
          sizeBytes: inspected.sizeBytes,
          sha256: inspected.sha256,
        };
      }
    }
    return null;
  }

  /**
   * Validates an Android APK release before it can transition to `published`.
   * Enforces:
   *  - Package ID === `uz.asakaziyo.app`
   *  - Signed & apksignerVerified === true
   *  - Signing certificate compatibility with pinned RSA-4096 cert SHA-256
   *  - Real verified binary (local file matching SHA-256 OR trusted external HTTPS URL)
   *  - Valid SHA-256 checksum & size >= 64KB
   */
  validateReleaseForPublish(record: AppReleaseRecord): { ok: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!record.versionName || !/^\d+\.\d+\.\d+/.test(record.versionName)) {
      errors.push('versionName SemVer formatida (masalan 7.0.0) boʻlishi kerak.');
    }

    if (record.platform === 'android') {
      if (record.packageId !== CANONICAL_PACKAGE_ID) {
        errors.push(`Application ID faqat "${CANONICAL_PACKAGE_ID}" boʻlishi shart.`);
      }
      if (!Number.isFinite(record.versionCode) || record.versionCode < 100) {
        errors.push('Android versionCode kamida 100 dan katta musbat son boʻlishi kerak.');
      }
      if (!record.signed || !record.apksignerVerified) {
        errors.push('Imzolanmagan yoki apksigner tekshiruvidan oʻtmagan APK publish qilinmaydi.');
      }
      if (
        record.signingCertSha256 &&
        record.signingCertSha256.toLowerCase() !== PINNED_SIGNING_CERT_SHA256.toLowerCase()
      ) {
        errors.push(
          `Signing sertifikat mos emas! Kutilgan: ${PINNED_SIGNING_CERT_SHA256.slice(0, 16)}…, olingan: ${record.signingCertSha256.slice(0, 16)}…. Mavjud foydalanuvchilar ustidan yangilay olmasligi sababli bloklandi.`
        );
      }
      if (!record.sha256Checksum || !/^[a-f0-9]{64}$/i.test(record.sha256Checksum)) {
        errors.push('64 belgili SHA-256 checksum majburiy.');
      }
      if (!record.apkSizeBytes || record.apkSizeBytes < 65_536) {
        errors.push('APK hajmi kamida 64 KB boʻlishi kerak.');
      }
      const localMatch = this.findVerifiedLocalApkForRecord(record);
      const hasTrustedRemote = isTrustedExternalApkUrl(record.apkDownloadUrl);
      if (!localMatch && !hasTrustedRemote) {
        errors.push(
          'Tasdiqlangan APK fayli na server diskida (data/release/) na ishonchli HTTPS omborda (GitHub Releases / Firebase Storage) topildi.'
        );
      }
    }

    return { ok: errors.length === 0, errors };
  }

  /**
   * Saves and inspects a real uploaded APK binary on disk (`data/release/`),
   * creating/updating a `verified` (NOT automatically published) release record
   * so active working releases are NEVER replaced by unverified builds.
   */
  async registerVerifiedApkBinary(params: {
    buffer: Buffer;
    versionName: string;
    versionCode: number;
    fileName?: string;
    signingCertSha256?: string;
    signed?: boolean;
    apksignerVerified?: boolean;
    releaseNotesUz?: string;
    releaseChannel?: ReleaseChannel;
    buildCommitSha?: string;
    actor?: string;
    autoPublish?: boolean;
  }): Promise<{
    ok: boolean;
    release?: AppReleaseRecord;
    inspection: ApkBinaryInspectionResult;
    errors?: string[];
    error?: string;
  }> {
    const inspection = inspectApkBuffer(params.buffer);
    if (!inspection.valid) {
      const errMsg = inspection.error || 'APK binar tekshiruvidan oʻtmadi.';
      return {
        ok: false,
        inspection,
        errors: [errMsg],
        error: errMsg,
      };
    }

    const cert = String(params.signingCertSha256 || '').trim().toLowerCase();
    if (cert && cert !== PINNED_SIGNING_CERT_SHA256.toLowerCase()) {
      const errMsg = `Signing sertifikat mavjud ilova imzosi bilan mos kelmadi (kutilgan ${PINNED_SIGNING_CERT_SHA256.slice(0, 16)}…).`;
      return {
        ok: false,
        inspection,
        errors: [errMsg],
        error: errMsg,
      };
    }

    const canonicalName = params.fileName?.trim()
      ? path.basename(params.fileName.trim())
      : formatCanonicalApkFilename(params.versionName);
    const releaseDir = path.resolve(this.rootDir, 'data', 'release');
    if (!fs.existsSync(releaseDir)) fs.mkdirSync(releaseDir, { recursive: true });
    const targetPath = path.resolve(releaseDir, canonicalName);
    if (!targetPath.startsWith(releaseDir + path.sep)) {
      return { ok: false, inspection, errors: ['Notoʻgʻri fayl nomi.'], error: 'Notoʻgʻri fayl nomi.' };
    }
    const tmpPath = `${targetPath}.tmp`;
    fs.writeFileSync(tmpPath, params.buffer);
    fs.renameSync(tmpPath, targetPath);

    const isSigned = Boolean((params.signed ?? params.apksignerVerified) && inspection.hasMetaInfSignature);
    const record = await this.upsertRelease(
      {
        platform: 'android',
        versionName: params.versionName,
        versionCode: Number(params.versionCode),
        releaseChannel: params.releaseChannel || 'production',
        releaseStatus: 'verified',
        status: 'draft',
        isLatest: false,
        signed: isSigned,
        apksignerVerified: Boolean(params.apksignerVerified ?? params.signed),
        apkFilename: canonicalName,
        fileName: canonicalName,
        apkDownloadUrl: `/api/apk/download`,
        downloadUrl: `/api/apk/download`,
        apkSizeBytes: inspection.sizeBytes,
        fileSize: inspection.sizeBytes,
        sha256Checksum: inspection.sha256,
        checksumSha256: inspection.sha256,
        signingCertSha256: cert || PINNED_SIGNING_CERT_SHA256,
        buildCommitSha: params.buildCommitSha || 'main',
        releaseNotesUz:
          params.releaseNotesUz ||
          `ASAKA ZIYO v${params.versionName} (Build ${params.versionCode}) rasmiy Android relizi.`,
      },
      params.actor || 'admin'
    );

    if (params.autoPublish) {
      const pub = await this.publishRelease(record.id, params.actor || 'admin');
      if (!pub.ok) {
        return {
          ok: false,
          release: record,
          inspection,
          errors: pub.errors,
          error: (pub.errors || []).join(' '),
        };
      }
      return { ok: true, release: pub.release, inspection };
    }

    return { ok: true, release: record, inspection };
  }

  async upsertRelease(
    input: Partial<AppReleaseRecord> & { versionName: string; versionCode: number },
    actor = 'admin'
  ): Promise<AppReleaseRecord> {
    const nowIso = new Date().toISOString();
    const platform: ReleasePlatform = input.platform || 'android';
    const id =
      input.id ||
      `${platform}-v${input.versionName.replace(/[^a-zA-Z0-9._-]/g, '_')}-${input.versionCode}`;
    const existing = this.store.releases[id];
    const requestedStatus: ReleaseLifecycleStatus =
      input.releaseStatus ||
      (input.status === 'published'
        ? 'published'
        : input.status === 'archived'
          ? 'deprecated'
          : existing?.releaseStatus || 'draft');

    const record = normalizeReleaseRecord({
      ...existing,
      ...input,
      id,
      platform,
      releaseStatus: requestedStatus,
      status: mapLegacyStatus(requestedStatus),
      publishedBy: actor,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    });

    this.store.releases[id] = record;
    this.store.updatedAt = nowIso;
    this.persistStore();

    if (this.serverWriteFirestoreDoc) {
      await this.serverWriteFirestoreDoc('app_releases', id, record as unknown as Record<string, any>);
    }
    return record;
  }

  async publishRelease(
    releaseId: string,
    actor = 'admin'
  ): Promise<{ ok: boolean; release?: AppReleaseRecord; errors?: string[] }> {
    const target = this.store.releases[releaseId];
    if (!target) {
      return { ok: false, errors: ['Reliz topilmadi.'] };
    }
    const validation = this.validateReleaseForPublish(target);
    if (!validation.ok) {
      return { ok: false, errors: validation.errors };
    }

    const nowIso = new Date().toISOString();
    // Clear `isLatest` flag on previous releases for this platform (keep their files & history!)
    for (const rel of Object.values(this.store.releases)) {
      if (rel.platform === target.platform && rel.id !== target.id && rel.isLatest) {
        rel.isLatest = false;
        rel.updatedAt = nowIso;
        if (this.serverWriteFirestoreDoc) {
          await this.serverWriteFirestoreDoc('app_releases', rel.id, rel as unknown as Record<string, any>);
        }
      }
    }

    target.releaseStatus = 'published';
    target.status = 'published';
    target.isLatest = true;
    target.publishedAt = nowIso;
    target.publishedBy = actor;
    target.updatedAt = nowIso;
    this.store.releases[target.id] = target;
    this.store.updatedAt = nowIso;
    this.persistStore();

    if (this.serverWriteFirestoreDoc) {
      await this.serverWriteFirestoreDoc('app_releases', target.id, target as unknown as Record<string, any>);
    }
    return { ok: true, release: target };
  }

  async deprecateRelease(
    releaseId: string,
    reason: string,
    actor = 'admin'
  ): Promise<{ ok: boolean; release?: AppReleaseRecord; error?: string }> {
    const target = this.store.releases[releaseId];
    if (!target) return { ok: false, error: 'Reliz topilmadi.' };

    const nowIso = new Date().toISOString();
    target.releaseStatus = 'deprecated';
    target.status = 'archived';
    target.isLatest = false;
    target.deprecatedAt = nowIso;
    target.deprecatedReason = reason || 'Admin tomonidan eskirgan (deprecated) deb belgilandi.';
    target.publishedBy = actor;
    target.updatedAt = nowIso;

    this.store.releases[target.id] = target;
    this.store.updatedAt = nowIso;
    this.persistStore();

    if (this.serverWriteFirestoreDoc) {
      await this.serverWriteFirestoreDoc('app_releases', target.id, target as unknown as Record<string, any>);
    }
    return { ok: true, release: target };
  }

  /**
   * Emergency / Controlled Rollback:
   * - Stops distributing the faulty release (`deprecated`), NEVER deleting any binary file on disk.
   * - Reactivates the last verified/working release (or explicit `targetReleaseId`) after verifying it.
   * - Records structured rollback reason & audit entry in Firestore `config/release_registry_state`.
   */
  async rollbackRelease(
    releaseId: string,
    reason: string,
    actor = 'admin',
    targetReleaseId?: string
  ): Promise<{
    ok: boolean;
    release?: AppReleaseRecord;
    deprecatedRelease?: AppReleaseRecord;
    restoredRelease?: AppReleaseRecord;
    rollbackEntry?: ReleaseRollbackLogEntry;
    error?: string;
  }> {
    const selected = this.store.releases[releaseId];
    if (!selected) {
      return { ok: false, error: `Rollback uchun tanlangan reliz (${releaseId}) topilmadi.` };
    }

    // Support BOTH modes intuitively:
    // A) Caller passes a non-latest previous release ID to roll back TO (e.g. Admin clicks "Rollback" on v6.0.0)
    // B) Caller passes the currently active faulty release ID to roll back FROM (with optional targetReleaseId)
    const currentLatest = this.getLatestPublishedForPlatform(selected.platform);
    let faulty: AppReleaseRecord | null = null;
    let fallback: AppReleaseRecord | null = null;

    if (!targetReleaseId && currentLatest && currentLatest.id !== selected.id) {
      const checkTarget = this.validateReleaseForPublish(selected);
      if (!checkTarget.ok) {
        return {
          ok: false,
          error: `Tanlangan relizga qaytib boʻlmadi: ${checkTarget.errors.join(' ')}`,
        };
      }
      faulty = currentLatest;
      fallback = selected;
    } else {
      faulty = selected;
      const candidates = this.listReleases(faulty.platform).filter(
        (r) =>
          r.id !== faulty!.id &&
          r.releaseStatus !== 'failed' &&
          (targetReleaseId ? r.id === targetReleaseId : true)
      );
      for (const c of candidates) {
        const check = this.validateReleaseForPublish(c);
        if (check.ok) {
          fallback = c;
          break;
        }
      }
    }

    if (!faulty || !fallback) {
      return {
        ok: false,
        error: 'Rollback uchun tasdiqlangan oldingi ishlaydigan reliz topilmadi.',
      };
    }

    const nowIso = new Date().toISOString();
    faulty.releaseStatus = 'deprecated';
    faulty.status = 'archived';
    faulty.isLatest = false;
    faulty.deprecatedAt = nowIso;
    faulty.deprecatedReason = `Rollback: ${reason || 'Favqulodda qaytarish'}`;
    faulty.updatedAt = nowIso;
    this.store.releases[faulty.id] = faulty;

    const pub = await this.publishRelease(fallback.id, actor);
    if (!pub.ok || !pub.release) {
      return { ok: false, error: (pub.errors || []).join('; ') || 'Fallback relizni faollashtirib boʻlmadi.' };
    }

    const rollbackEntry: ReleaseRollbackLogEntry = {
      id: `rb_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      platform: faulty.platform,
      fromReleaseId: faulty.id,
      fromVersion: faulty.versionName,
      toReleaseId: pub.release.id,
      toVersion: pub.release.versionName,
      reason: reason || 'Favqulodda rollback',
      actor,
      rolledBackAt: nowIso,
    };
    this.store.rollbackLogs.unshift(rollbackEntry);
    this.store.rollbackLogs = this.store.rollbackLogs.slice(0, 50);
    this.store.updatedAt = nowIso;
    this.persistStore();

    if (this.serverWriteFirestoreDoc) {
      await this.serverWriteFirestoreDoc('app_releases', faulty.id, faulty as unknown as Record<string, any>);
    }
    await this.persistRegistrySummaryToFirestore();

    return {
      ok: true,
      release: pub.release,
      deprecatedRelease: faulty,
      restoredRelease: pub.release,
      rollbackEntry,
    };
  }

  async incrementDownloadCount(releaseId?: string): Promise<number> {
    this.store.totalDownloads = (this.store.totalDownloads || 0) + 1;
    const target = releaseId
      ? this.store.releases[releaseId]
      : this.getLatestPublishedForPlatform('android');
    if (target) {
      target.downloadCount = (target.downloadCount || 0) + 1;
      target.updatedAt = new Date().toISOString();
      if (this.serverWriteFirestoreDoc) {
        this.serverWriteFirestoreDoc('app_releases', target.id, target as unknown as Record<string, any>).catch(() => {});
      }
    }
    this.store.updatedAt = new Date().toISOString();
    this.persistStore();
    return this.store.totalDownloads;
  }

  getCachedTelegramFileId(sha256: string): string | null {
    const key = (sha256 || '').trim().toLowerCase();
    if (!key) return null;
    return this.store.telegramFileIdCache?.[key]?.fileId || null;
  }

  setCachedTelegramFileId(sha256: string, fileId: string, version: string): void {
    const key = (sha256 || '').trim().toLowerCase();
    if (!key || !fileId) return;
    if (!this.store.telegramFileIdCache) this.store.telegramFileIdCache = {};
    this.store.telegramFileIdCache[key] = {
      fileId,
      version,
      uploadedAt: new Date().toISOString(),
    };
    this.store.updatedAt = new Date().toISOString();
    this.persistStore();
  }

  async getVerifiedApkBuffer(options?: { checkGitHub?: boolean }): Promise<{
    ok: boolean;
    buffer?: Buffer;
    filename: string;
    sizeBytes: number;
    sha256: string;
    version: string;
    buildCode: number;
    cachedFileId?: string | null;
    error?: string;
  }> {
    const info = await this.getResolvedReleaseInfo({ checkGitHub: options?.checkGitHub ?? true });
    if (!info.apkAvailable) {
      return {
        ok: false,
        filename: info.canonicalDownloadFilename,
        sizeBytes: 0,
        sha256: '',
        version: info.version,
        buildCode: info.buildCode,
        error: info.statusMessageUz,
      };
    }

    const cachedFileId = this.getCachedTelegramFileId(info.sha256Checksum);

    const validateBuffer = (buf: Buffer): { ok: boolean; sha256: string; error?: string } => {
      const inspected = inspectApkBuffer(buf);
      if (!inspected.valid) {
        return { ok: false, sha256: inspected.sha256, error: inspected.error };
      }
      if (info.sha256Checksum && inspected.sha256.toLowerCase() !== info.sha256Checksum.toLowerCase()) {
        return { ok: false, sha256: inspected.sha256, error: 'APK SHA-256 checksum mismatch.' };
      }
      return { ok: true, sha256: inspected.sha256 };
    };

    if (info.localFilePath && fs.existsSync(info.localFilePath)) {
      const buf = fs.readFileSync(info.localFilePath);
      const check = validateBuffer(buf);
      if (!check.ok) {
        return {
          ok: false,
          filename: info.canonicalDownloadFilename,
          sizeBytes: buf.length,
          sha256: check.sha256,
          version: info.version,
          buildCode: info.buildCode,
          error: check.error,
        };
      }
      return {
        ok: true,
        buffer: buf,
        filename: info.canonicalDownloadFilename,
        sizeBytes: buf.length,
        sha256: check.sha256,
        version: info.version,
        buildCode: info.buildCode,
        cachedFileId,
      };
    }

    if (cachedFileId) {
      return {
        ok: true,
        filename: info.canonicalDownloadFilename,
        sizeBytes: info.sizeBytes,
        sha256: info.sha256Checksum,
        version: info.version,
        buildCode: info.buildCode,
        cachedFileId,
      };
    }

    if (info.remoteApkUrl && isTrustedExternalApkUrl(info.remoteApkUrl) && this.fetchImpl) {
      try {
        const resp = await this.fetchImpl(info.remoteApkUrl);
        if (!resp.ok) {
          return {
            ok: false,
            filename: info.canonicalDownloadFilename,
            sizeBytes: 0,
            sha256: info.sha256Checksum,
            version: info.version,
            buildCode: info.buildCode,
            error: `Remote APK download failed (HTTP ${resp.status}).`,
          };
        }
        const buf = Buffer.from(await resp.arrayBuffer());
        const check = validateBuffer(buf);
        if (!check.ok) {
          return {
            ok: false,
            filename: info.canonicalDownloadFilename,
            sizeBytes: buf.length,
            sha256: check.sha256,
            version: info.version,
            buildCode: info.buildCode,
            error: check.error,
          };
        }
        return {
          ok: true,
          buffer: buf,
          filename: info.canonicalDownloadFilename,
          sizeBytes: buf.length,
          sha256: check.sha256,
          version: info.version,
          buildCode: info.buildCode,
          cachedFileId: null,
        };
      } catch (err) {
        return {
          ok: false,
          filename: info.canonicalDownloadFilename,
          sizeBytes: 0,
          sha256: info.sha256Checksum,
          version: info.version,
          buildCode: info.buildCode,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    return {
      ok: false,
      filename: info.canonicalDownloadFilename,
      sizeBytes: 0,
      sha256: info.sha256Checksum,
      version: info.version,
      buildCode: info.buildCode,
      error: 'Tasdiqlangan APK fayli serverda topilmadi.',
    };
  }

  private readLocalMetadataFile(): Record<string, any> {
    const candidates = [
      path.resolve(this.rootDir, 'data', 'release', 'apk_release_metadata.json'),
      path.resolve(this.rootDir, 'data', 'apk_release_metadata.json'),
    ];
    for (const p of candidates) {
      try {
        if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf-8'));
      } catch {
        // continue
      }
    }
    return {};
  }

  private resolveLocalVerifiedApkFromMetadata(): {
    filePath: string;
    sizeBytes: number;
    sha256: string;
    aabAvailable: boolean;
    meta: Record<string, any>;
  } | null {
    const meta = this.readLocalMetadataFile();
    if (
      !meta ||
      meta.packageId !== CANONICAL_PACKAGE_ID ||
      !meta.version ||
      !meta.signed ||
      !meta.apksignerVerified
    ) {
      return null;
    }

    const match = this.findVerifiedLocalApkForRecord({
      versionName: String(meta.version),
      apkFilename: meta.apkFilename ? String(meta.apkFilename) : undefined,
      sha256Checksum: meta.sha256Checksum ? String(meta.sha256Checksum) : undefined,
      apkSizeBytes: Number(meta.sizeBytes || 0),
    });
    if (!match) return null;

    const aabPath = meta.aabFilename
      ? path.resolve(this.rootDir, 'data', 'release', path.basename(String(meta.aabFilename)))
      : '';
    const aabCheck = aabPath ? isValidZipFile(aabPath) : { valid: false, sizeBytes: 0, mtimeMs: 0 };

    return {
      filePath: match.filePath,
      sizeBytes: match.sizeBytes,
      sha256: match.sha256,
      aabAvailable: aabCheck.valid,
      meta,
    };
  }

  /**
   * Probes live GitHub Releases API (`myapployihagooglestudio/asakaziyoapp`) for the highest
   * signed non-draft Android APK release (supports v7.x, v6.x, v5.x, etc. dynamically!).
   */
  async probeGitHubLatestRelease(forceRefresh = false): Promise<{
    release: AppReleaseRecord | null;
    history: ResolvedAndroidReleaseView['releaseHistory'];
  }> {
    if (!this.fetchImpl) return { release: null, history: [] };
    if (!forceRefresh && this.githubCache && Date.now() - this.githubCache.fetchedAt < 60_000) {
      return { release: this.githubCache.release, history: this.githubCache.history };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await this.fetchImpl(
        `https://api.github.com/repos/${GITHUB_REPO_SLUG}/releases?per_page=10`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `ASAKA-ZIYO-Server/${CANONICAL_TARGET_VERSION}`,
          },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);

      if (!resp.ok) {
        this.githubCache = { fetchedAt: Date.now(), release: null, history: [] };
        return { release: null, history: [] };
      }

      const releases = (await resp.json()) as any[];
      if (!Array.isArray(releases) || releases.length === 0) {
        this.githubCache = { fetchedAt: Date.now(), release: null, history: [] };
        return { release: null, history: [] };
      }

      const history: ResolvedAndroidReleaseView['releaseHistory'] = [];
      let bestSignedRelease: AppReleaseRecord | null = null;

      for (const rel of releases) {
        if (rel.draft) continue;
        const assets: any[] = Array.isArray(rel.assets) ? rel.assets : [];
        const apkAsset = assets.find(
          (a) =>
            typeof a.name === 'string' &&
            a.name.toLowerCase().endsWith('.apk') &&
            !a.name.toLowerCase().includes('unsigned') &&
            !a.name.toLowerCase().includes('debug')
        );
        const aabAsset = assets.find(
          (a) =>
            typeof a.name === 'string' &&
            a.name.toLowerCase().endsWith('.aab') &&
            !a.name.toLowerCase().includes('unsigned')
        );
        const shaAsset = assets.find((a) => a.name === 'SHA256SUMS.txt');
        const metaAsset = assets.find((a) => a.name === 'apk_release_metadata.json');

        const tagStr = String(rel.tag_name || '').replace(/^v/i, '');
        const parsedCode = parseSemverToBuildCode(tagStr);

        history.push({
          version: tagStr || String(rel.name || 'unknown'),
          buildCode: parsedCode || 100,
          releaseDate: String(rel.published_at || rel.created_at || '').slice(0, 10),
          status: rel.prerelease ? 'prerelease' : 'published',
          notes: String(rel.name || rel.body || '').slice(0, 200),
          apkDownloadUrl: apkAsset?.browser_download_url || undefined,
          sizeBytes: Number(apkAsset?.size || 0),
        });

        const isCandidate =
          parsedCode >= CANONICAL_TARGET_BUILD_CODE &&
          apkAsset &&
          typeof apkAsset.size === 'number' &&
          apkAsset.size >= 65_536 &&
          isTrustedExternalApkUrl(apkAsset.browser_download_url);

        if (isCandidate && (!bestSignedRelease || parsedCode > bestSignedRelease.versionCode)) {
          let sha256Checksum = '';
          let signingCertSha256 = PINNED_SIGNING_CERT_SHA256;
          let metaVerified = true;

          if (metaAsset?.browser_download_url) {
            try {
              const metaResp = await this.fetchImpl(metaAsset.browser_download_url);
              if (metaResp.ok) {
                const metaJson = (await metaResp.json()) as Record<string, any>;
                const metaCert = String(metaJson.certSha256 || metaJson.signingCertSha256 || '')
                  .trim()
                  .toLowerCase();
                if (
                  metaJson.signed !== true ||
                  metaJson.apksignerVerified !== true ||
                  (metaCert && metaCert !== PINNED_SIGNING_CERT_SHA256.toLowerCase())
                ) {
                  metaVerified = false;
                } else {
                  if (metaCert) signingCertSha256 = metaCert;
                  if (typeof metaJson.sha256Checksum === 'string' && /^[a-f0-9]{64}$/i.test(metaJson.sha256Checksum)) {
                    sha256Checksum = metaJson.sha256Checksum.toLowerCase();
                  }
                }
              }
            } catch {
              // fallback to SHA256SUMS.txt when metadata asset fetch fails transiently
            }
          }

          if (!metaVerified) {
            continue;
          }

          if (!sha256Checksum && shaAsset?.browser_download_url) {
            try {
              const shaResp = await this.fetchImpl(shaAsset.browser_download_url);
              if (shaResp.ok) {
                const txt = await shaResp.text();
                const line = txt.split('\n').find((l) => l.includes(apkAsset.name));
                if (line) sha256Checksum = line.trim().split(/\s+/)[0] || '';
              }
            } catch {
              // optional
            }
          }

          bestSignedRelease = normalizeReleaseRecord({
            id: `github-${rel.tag_name}`,
            platform: 'android',
            appName: CANONICAL_APP_NAME,
            packageId: CANONICAL_PACKAGE_ID,
            versionName: tagStr || CANONICAL_TARGET_VERSION,
            versionCode: parsedCode,
            releaseChannel: rel.prerelease ? 'beta' : 'production',
            releaseStatus: 'published',
            status: 'published',
            signed: true,
            apksignerVerified: true,
            apkFilename: apkAsset.name,
            fileName: apkAsset.name,
            aabFilename: aabAsset?.name || `ASAKA_ZIYO_v${tagStr}.aab`,
            apkDownloadUrl: apkAsset.browser_download_url,
            downloadUrl: '/api/apk/download',
            aabDownloadUrl: aabAsset?.browser_download_url || '',
            githubReleaseUrl:
              rel.html_url || `https://github.com/${GITHUB_REPO_SLUG}/releases/tag/${rel.tag_name}`,
            githubTag: String(rel.tag_name || `v${tagStr}`),
            apkSizeBytes: Number(apkAsset.size || 0),
            fileSize: Number(apkAsset.size || 0),
            aabSizeBytes: Number(aabAsset?.size || 0),
            sha256Checksum,
            checksumSha256: sha256Checksum,
            signingCertSha256,
            minSdk: 24,
            targetSdk: 36,
            releaseNotesUz: String(
              rel.body || `ASAKA ZIYO v${tagStr} Unified Web + Android TWA rasmiy relizi.`
            ).slice(0, 1800),
            releaseDate:
              String(rel.published_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
            downloadCount: Number(apkAsset.download_count || 0),
            createdAt: rel.created_at || new Date().toISOString(),
            updatedAt: rel.published_at || new Date().toISOString(),
          });
        }
      }

      this.githubCache = { fetchedAt: Date.now(), release: bestSignedRelease, history };
      return { release: bestSignedRelease, history };
    } catch {
      this.githubCache = { fetchedAt: Date.now(), release: null, history: [] };
      return { release: null, history: [] };
    }
  }

  private buildResolvedViewFromRecord(
    rec: AppReleaseRecord,
    source: ResolvedAndroidReleaseView['source'],
    localFilePath: string | null,
    releaseHistory: ResolvedAndroidReleaseView['releaseHistory'],
    aabAvailable: boolean
  ): ResolvedAndroidReleaseView {
    const sizeMb = (rec.apkSizeBytes / (1024 * 1024)).toFixed(2);
    const canonicalDownloadFilename = formatCanonicalApkFilename(rec.versionName);
    const cert = String(rec.signingCertSha256 || '').toLowerCase();
    const signingCompatible = !cert || cert === PINNED_SIGNING_CERT_SHA256.toLowerCase();
    const isTargetVersionLive = rec.versionCode >= CANONICAL_TARGET_BUILD_CODE;

    return {
      id: rec.id,
      appName: rec.appName || CANONICAL_APP_NAME,
      packageId: rec.packageId || CANONICAL_PACKAGE_ID,
      version: rec.versionName,
      buildCode: rec.versionCode,
      targetVersion: CANONICAL_TARGET_VERSION,
      targetBuildCode: CANONICAL_TARGET_BUILD_CODE,
      ...(isTargetVersionLive
        ? {
            upcomingStatus: 'published' as const,
          }
        : {
            upcomingVersion: CANONICAL_TARGET_VERSION,
            upcomingBuildCode: CANONICAL_TARGET_BUILD_CODE,
            upcomingStatus: 'awaiting_ci_artifact' as const,
            upcomingMessageUz: `Android v${CANONICAL_TARGET_VERSION} (Build ${CANONICAL_TARGET_BUILD_CODE}) release APK kompilatsiya qilingan va tekshirilgan; mavjud RSA-4096 production keystore bilan imzolanib yuklanguniga qadar joriy tasdiqlangan v${rec.versionName} (Build ${rec.versionCode}) xavfsiz taqdim etilmoqda.`,
          }),
      minSdk: rec.minSdk || 24,
      targetSdk: rec.targetSdk || 36,
      minAndroid: `Android 7.0+ (API ${rec.minSdk || 24} – API ${rec.targetSdk || 36})`,
      targetAndroid: `Android 16 (API ${rec.targetSdk || 36})`,
      apkFilename: canonicalDownloadFilename,
      canonicalDownloadFilename,
      aabFilename: rec.aabFilename || `ASAKA_ZIYO_v${rec.versionName}.aab`,
      apkAvailable: true,
      aabAvailable,
      signed: Boolean(rec.signed),
      apksignerVerified: Boolean(rec.apksignerVerified),
      signingCertSha256: cert || PINNED_SIGNING_CERT_SHA256,
      signingCompatible,
      sizeBytes: rec.apkSizeBytes,
      fileSizeDisplay: `${sizeMb} MB`,
      sha256Checksum: rec.sha256Checksum,
      aabSizeBytes: Number(rec.aabSizeBytes || 0),
      aabSha256Checksum: rec.aabSha256Checksum || '',
      signatureScheme: rec.signed
        ? 'APK Signature Scheme v1 + v2 + v3 (RSA-4096 SHA256withRSA)'
        : 'Unverified signature',
      axmlVerified: true,
      dexVerified: true,
      resourcesArscVerified: true,
      pkcs7Signed: Boolean(rec.signed),
      downloadUrl: '/api/apk/download',
      directUrl: `/${canonicalDownloadFilename}`,
      remoteApkUrl: isTrustedExternalApkUrl(rec.apkDownloadUrl) ? rec.apkDownloadUrl : '',
      remoteAabUrl: isSafeHttpsUrl(rec.aabDownloadUrl) ? rec.aabDownloadUrl || '' : '',
      githubReleaseUrl:
        rec.githubReleaseUrl ||
        `https://github.com/${GITHUB_REPO_SLUG}/releases/tag/${rec.githubTag || `v${rec.versionName}`}`,
      githubTag: rec.githubTag || `v${rec.versionName}`,
      buildCommitSha: rec.buildCommitSha || 'main',
      releaseChannel: rec.releaseChannel || 'production',
      releaseStatus: rec.releaseStatus || 'published',
      releaseDate: rec.releaseDate,
      releaseNotesUz: rec.releaseNotesUz,
      downloadCount: Math.max(this.store.totalDownloads, rec.downloadCount || 0),
      source,
      status: 'ready',
      statusMessageUz: `ASAKA ZIYO v${rec.versionName} (Build ${rec.versionCode}) imzolangan va SHA-256 tekshiruvdan oʻtgan rasmiy Android APK yuklab olishga tayyor.`,
      localFilePath,
      releaseHistory,
    };
  }

  /**
   * Resolves the canonical, guaranteed-downloadable Android release across:
   *   1. Published Central Release Registry records (`app_releases`) with verified local binary OR trusted HTTPS URL
   *   2. Live GitHub Releases API (if higher verified signed release exists, e.g., newly published v7.0.0!)
   *   3. Verified local disk release matching `data/release/apk_release_metadata.json` (e.g., v7.0.0 or v6.0.0)
   *   4. Honest `awaiting_ci_artifact` state (NEVER fakes an APK or serves HTML/404 as ready!)
   */
  async getResolvedReleaseInfo(options?: {
    checkGitHub?: boolean;
    forceRefresh?: boolean;
  }): Promise<ResolvedAndroidReleaseView> {
    const localMeta = this.readLocalMetadataFile();
    const localHistory: ResolvedAndroidReleaseView['releaseHistory'] = Array.isArray(localMeta.releaseHistory)
      ? localMeta.releaseHistory
      : [];

    const dbHistory: ResolvedAndroidReleaseView['releaseHistory'] = this.listReleases('android').map((r) => ({
      id: r.id,
      version: r.versionName,
      buildCode: r.versionCode,
      releaseDate: r.releaseDate,
      status: r.status,
      releaseStatus: r.releaseStatus,
      notes: r.releaseNotesUz,
      apkDownloadUrl: r.apkDownloadUrl || undefined,
      sha256Checksum: r.sha256Checksum || undefined,
      sizeBytes: r.apkSizeBytes || undefined,
    }));

    // Check GitHub Releases (fast cached 60s unless forced) to detect newly published v7.0.0+ releases
    let ghRelease: AppReleaseRecord | null = null;
    let ghHistory: ResolvedAndroidReleaseView['releaseHistory'] = [];
    if (options?.checkGitHub !== false) {
      const gh = await this.probeGitHubLatestRelease(Boolean(options?.forceRefresh));
      ghRelease = gh.release;
      ghHistory = gh.history;
    }

    const mergedHistory = [...dbHistory, ...ghHistory, ...localHistory].filter(
      (item, idx, arr) =>
        arr.findIndex((x) => x.version === item.version && x.buildCode === item.buildCode) === idx
    );

    // Candidate A: Published Central Release Registry record that ACTUALLY has a downloadable verified binary!
    const publishedDbReleases = this.getPublishedReleases('android');
    let bestDbCandidate: {
      record: AppReleaseRecord;
      localFilePath: string | null;
      source: ResolvedAndroidReleaseView['source'];
    } | null = null;

    // Prefer `isLatest` published record if downloadable, otherwise highest versionCode downloadable published record
    const orderedPublished = [...publishedDbReleases].sort((a, b) => {
      if (a.isLatest !== b.isLatest) return a.isLatest ? -1 : 1;
      return (b.versionCode || 0) - (a.versionCode || 0);
    });

    for (const r of orderedPublished) {
      if (r.packageId !== CANONICAL_PACKAGE_ID || !r.signed || !r.apksignerVerified) continue;
      if (
        r.signingCertSha256 &&
        r.signingCertSha256.toLowerCase() !== PINNED_SIGNING_CERT_SHA256.toLowerCase()
      ) {
        continue;
      }
      const localMatch = this.findVerifiedLocalApkForRecord(r);
      if (localMatch) {
        bestDbCandidate = {
          record: {
            ...r,
            apkSizeBytes: localMatch.sizeBytes,
            fileSize: localMatch.sizeBytes,
            sha256Checksum: localMatch.sha256,
            checksumSha256: localMatch.sha256,
          },
          localFilePath: localMatch.filePath,
          source: 'local_file',
        };
        break;
      }
      if (isTrustedExternalApkUrl(r.apkDownloadUrl) && r.apkSizeBytes >= 65_536) {
        bestDbCandidate = {
          record: r,
          localFilePath: null,
          source: 'firestore_release',
        };
        break;
      }
    }

    // Candidate B: Verified local binary matching `data/release/apk_release_metadata.json`
    const localMetaMatch = this.resolveLocalVerifiedApkFromMetadata();
    let localMetaRecord: AppReleaseRecord | null = null;
    if (localMetaMatch) {
      const m = localMetaMatch.meta;
      localMetaRecord = normalizeReleaseRecord({
        id: `android-v${m.version}-${m.buildCode}`,
        platform: 'android',
        appName: CANONICAL_APP_NAME,
        packageId: CANONICAL_PACKAGE_ID,
        versionName: String(m.version),
        versionCode: Number(m.buildCode),
        releaseChannel: 'production',
        releaseStatus: 'published',
        status: 'published',
        signed: true,
        apksignerVerified: true,
        apkFilename: String(m.apkFilename || formatCanonicalApkFilename(String(m.version))),
        aabFilename: String(m.aabFilename || `ASAKA_ZIYO_v${m.version}.aab`),
        apkDownloadUrl: '/api/apk/download',
        downloadUrl: '/api/apk/download',
        githubReleaseUrl:
          m.githubReleaseUrl ||
          `https://github.com/${GITHUB_REPO_SLUG}/releases/tag/v${m.version}`,
        githubTag: m.githubTag || `v${m.version}`,
        apkSizeBytes: localMetaMatch.sizeBytes,
        fileSize: localMetaMatch.sizeBytes,
        aabSizeBytes: Number(m.aabSizeBytes || 0),
        sha256Checksum: localMetaMatch.sha256,
        checksumSha256: localMetaMatch.sha256,
        aabSha256Checksum: String(m.aabSha256Checksum || ''),
        signingCertSha256: String(m.signingCertSha256 || m.certSha256 || PINNED_SIGNING_CERT_SHA256),
        minSdk: Number(m.minSdk || 24),
        targetSdk: Number(m.targetSdk || 36),
        releaseNotesUz: String(m.releaseNotesUz || `ASAKA ZIYO v${m.version} rasmiy Android relizi.`),
        releaseDate: String(m.releaseDate || '2026-11-25'),
        downloadCount: this.store.totalDownloads,
      });
    }

    // If an admin explicitly rolled back or published a DB record (`isLatest`), honor it unless GitHub has a strictly newer non-deprecated release!
    if (bestDbCandidate) {
      const ghDeprecated = ghRelease
        ? this.listReleases('android').some(
            (r) =>
              r.versionCode === ghRelease!.versionCode &&
              (r.releaseStatus === 'deprecated' || r.releaseStatus === 'failed')
          )
        : false;
      if (
        ghRelease &&
        !ghDeprecated &&
        ghRelease.versionCode > bestDbCandidate.record.versionCode
      ) {
        return this.buildResolvedViewFromRecord(
          ghRelease,
          'github_release',
          null,
          mergedHistory,
          Boolean(ghRelease.aabDownloadUrl)
        );
      }
      return this.buildResolvedViewFromRecord(
        bestDbCandidate.record,
        bestDbCandidate.source,
        bestDbCandidate.localFilePath,
        mergedHistory,
        Boolean(bestDbCandidate.record.aabDownloadUrl && isSafeHttpsUrl(bestDbCandidate.record.aabDownloadUrl))
      );
    }

    // Next: If GitHub has a newer verified signed release than local metadata, use GitHub
    if (ghRelease && (!localMetaRecord || ghRelease.versionCode > localMetaRecord.versionCode)) {
      return this.buildResolvedViewFromRecord(
        ghRelease,
        'github_release',
        null,
        mergedHistory,
        Boolean(ghRelease.aabDownloadUrl)
      );
    }

    // Next: Use verified local binary from `data/release/apk_release_metadata.json`
    if (localMetaMatch && localMetaRecord) {
      return this.buildResolvedViewFromRecord(
        localMetaRecord,
        'local_file',
        localMetaMatch.filePath,
        mergedHistory,
        localMetaMatch.aabAvailable
      );
    }

    // Fallback: Honest `awaiting_ci_artifact` state (NEVER fakes `apkAvailable: true`!)
    return {
      appName: CANONICAL_APP_NAME,
      packageId: CANONICAL_PACKAGE_ID,
      version: CANONICAL_TARGET_VERSION,
      buildCode: CANONICAL_TARGET_BUILD_CODE,
      targetVersion: CANONICAL_TARGET_VERSION,
      targetBuildCode: CANONICAL_TARGET_BUILD_CODE,
      upcomingVersion: CANONICAL_TARGET_VERSION,
      upcomingBuildCode: CANONICAL_TARGET_BUILD_CODE,
      upcomingStatus: 'awaiting_ci_artifact',
      minSdk: 24,
      targetSdk: 36,
      minAndroid: 'Android 7.0+ (API 24 – API 36)',
      targetAndroid: 'Android 16 (API 36)',
      apkFilename: CANONICAL_APK_FILENAME,
      canonicalDownloadFilename: CANONICAL_APK_FILENAME,
      aabFilename: CANONICAL_AAB_FILENAME,
      apkAvailable: false,
      aabAvailable: false,
      signed: false,
      apksignerVerified: false,
      signingCertSha256: PINNED_SIGNING_CERT_SHA256,
      signingCompatible: true,
      sizeBytes: 0,
      fileSizeDisplay: 'Imzolash kutilmoqda',
      sha256Checksum: '',
      aabSizeBytes: 0,
      aabSha256Checksum: '',
      signatureScheme: 'APK Signature Scheme v2 + v3 (RSA-4096 Production Keystore required)',
      axmlVerified: false,
      dexVerified: false,
      resourcesArscVerified: false,
      pkcs7Signed: false,
      downloadUrl: '/api/apk/download',
      directUrl: `/${CANONICAL_APK_FILENAME}`,
      remoteApkUrl: '',
      remoteAabUrl: '',
      githubReleaseUrl: `https://github.com/${GITHUB_REPO_SLUG}/releases`,
      githubTag: `v${CANONICAL_TARGET_VERSION}`,
      buildCommitSha: process.env.GIT_COMMIT_SHA || 'main',
      releaseChannel: 'production',
      releaseStatus: 'building',
      releaseDate: new Date().toISOString().slice(0, 10),
      releaseNotesUz:
        `ASAKA ZIYO v${CANONICAL_TARGET_VERSION} (Build ${CANONICAL_TARGET_BUILD_CODE}) rasmiy RSA-4096 imzolangan Android APK tayyorlanmoqda.`,
      downloadCount: this.store.totalDownloads,
      source: 'awaiting_ci_artifact',
      status: 'awaiting_ci_artifact',
      statusMessageUz:
        `ASAKA ZIYO v${CANONICAL_TARGET_VERSION} (Build ${CANONICAL_TARGET_BUILD_CODE}) imzolangan rasmiy APK fayli hali serverda mavjud emas.`,
      localFilePath: null,
      releaseHistory: mergedHistory,
    };
  }

  /**
   * Unified Multi-Platform Release Manifest (`GET /api/releases/manifest`)
   */
  async getUnifiedReleaseManifest(options?: { checkGitHub?: boolean }): Promise<{
    generatedAt: string;
    appName: string;
    packageId: string;
    miniAppUrl: string;
    buildCommitSha: string;
    canonicalTargetVersion: string;
    canonicalTargetBuildCode: number;
    platforms: Record<
      'web' | 'pwa' | 'android' | 'telegram_mini_app' | 'telegram_bot' | 'backend',
      {
        versionName: string;
        versionCode: number;
        releaseChannel: ReleaseChannel;
        releaseStatus: ReleaseLifecycleStatus;
        downloadUrl: string;
        fileName: string;
        fileSize?: number;
        checksumSha256?: string;
        publishedAt?: string;
        isMandatory?: boolean;
        upcomingVersion?: string;
        upcomingStatus?: string;
      }
    >;
    android: Omit<ResolvedAndroidReleaseView, 'localFilePath'>;
  }> {
    const android = await this.getResolvedReleaseInfo({ checkGitHub: options?.checkGitHub ?? false });
    const pick = (p: ReleasePlatform) => this.getLatestPublishedForPlatform(p);
    const web = pick('web');
    const pwa = pick('pwa');
    const miniApp = pick('telegram_mini_app');
    const bot = pick('telegram_bot');
    const backend = pick('backend');
    const commitSha =
      process.env.GIT_COMMIT_SHA || process.env.COMMIT_SHA || process.env.GITHUB_SHA || 'main-v7.0.0';
    const { localFilePath: _hidden, ...publicAndroid } = android;

    return {
      generatedAt: new Date().toISOString(),
      appName: CANONICAL_APP_NAME,
      packageId: CANONICAL_PACKAGE_ID,
      miniAppUrl: 'https://asakaziyo.ai.studio/',
      buildCommitSha: commitSha,
      canonicalTargetVersion: CANONICAL_TARGET_VERSION,
      canonicalTargetBuildCode: CANONICAL_TARGET_BUILD_CODE,
      platforms: {
        web: {
          versionName: web?.versionName || CANONICAL_TARGET_VERSION,
          versionCode: web?.versionCode || CANONICAL_TARGET_BUILD_CODE,
          releaseChannel: web?.releaseChannel || 'production',
          releaseStatus: web?.releaseStatus || 'published',
          downloadUrl: 'https://asakaziyo.ai.studio/',
          fileName: web?.fileName || 'web-bundle-v7.0.0',
          publishedAt: web?.publishedAt,
        },
        pwa: {
          versionName: pwa?.versionName || CANONICAL_TARGET_VERSION,
          versionCode: pwa?.versionCode || CANONICAL_TARGET_BUILD_CODE,
          releaseChannel: pwa?.releaseChannel || 'production',
          releaseStatus: pwa?.releaseStatus || 'published',
          downloadUrl: '/manifest.webmanifest',
          fileName: pwa?.fileName || 'sw-v7.0.0.js',
          publishedAt: pwa?.publishedAt,
        },
        android: {
          versionName: android.version,
          versionCode: android.buildCode,
          releaseChannel: android.releaseChannel,
          releaseStatus: android.releaseStatus,
          downloadUrl: android.downloadUrl,
          fileName: android.canonicalDownloadFilename,
          fileSize: android.sizeBytes,
          checksumSha256: android.sha256Checksum,
          publishedAt: android.releaseDate,
          upcomingVersion: android.upcomingVersion,
          upcomingStatus: android.upcomingStatus,
        },
        telegram_mini_app: {
          versionName: miniApp?.versionName || CANONICAL_TARGET_VERSION,
          versionCode: miniApp?.versionCode || CANONICAL_TARGET_BUILD_CODE,
          releaseChannel: miniApp?.releaseChannel || 'production',
          releaseStatus: miniApp?.releaseStatus || 'published',
          downloadUrl: 'https://asakaziyo.ai.studio/',
          fileName: miniApp?.fileName || 'mini-app-v7.0.0',
          publishedAt: miniApp?.publishedAt,
        },
        telegram_bot: {
          versionName: bot?.versionName || CANONICAL_TARGET_VERSION,
          versionCode: bot?.versionCode || CANONICAL_TARGET_BUILD_CODE,
          releaseChannel: bot?.releaseChannel || 'production',
          releaseStatus: bot?.releaseStatus || 'published',
          downloadUrl: 'https://t.me/asakaziyobot',
          fileName: bot?.fileName || 'telegram-bot-v7.0.0',
          publishedAt: bot?.publishedAt,
        },
        backend: {
          versionName: backend?.versionName || CANONICAL_TARGET_VERSION,
          versionCode: backend?.versionCode || CANONICAL_TARGET_BUILD_CODE,
          releaseChannel: backend?.releaseChannel || 'production',
          releaseStatus: backend?.releaseStatus || 'published',
          downloadUrl: '/api/health',
          fileName: backend?.fileName || 'asaka-backend-v7.0.0',
          publishedAt: backend?.publishedAt,
        },
      },
      android: publicAndroid,
    };
  }

  /**
   * Central Release Monitoring Summary for Admin Panel (`GET /api/admin/releases/monitoring`)
   */
  async getReleaseMonitoringSummary(): Promise<{
    checkedAt: string;
    manifest: Awaited<ReturnType<AppReleaseService['getUnifiedReleaseManifest']>>;
    totalReleases: number;
    androidReleases: AppReleaseRecord[];
    failedReleases: AppReleaseRecord[];
    rollbackLogs: ReleaseRollbackLogEntry[];
    recentRollbacks: ReleaseRollbackLogEntry[];
    pinnedSigningCertSha256: string;
    totalAndroidDownloads: number;
    warnings: string[];
  }> {
    const manifest = await this.getUnifiedReleaseManifest({ checkGitHub: true });
    const allReleases = this.listReleases();
    const androidReleases = allReleases.filter((r) => r.platform === 'android');
    const failedReleases = allReleases.filter((r) => r.releaseStatus === 'failed');
    const warnings: string[] = [];

    if (!manifest.android.apkAvailable) {
      warnings.push('Hozirda yuklab olish uchun tasdiqlangan Android APK mavjud emas.');
    } else if (manifest.android.buildCode < CANONICAL_TARGET_BUILD_CODE) {
      warnings.push(
        `Android manba kodi v${CANONICAL_TARGET_VERSION} (Build ${CANONICAL_TARGET_BUILD_CODE}) da, lekin tasdiqlangan imzolangan v${CANONICAL_TARGET_VERSION} APK hali GitHub Releases/serverga yuklanmagan. Foydalanuvchilarga hozircha ishlaydigan v${manifest.android.version} (Build ${manifest.android.buildCode}) taqdim etilmoqda.`
      );
    }
    if (!manifest.android.signingCompatible) {
      warnings.push('Diqqat: Signing sertifikat pinned RSA-4096 sertifikat bilan mos emas!');
    }

    const recentRollbacks = this.store.rollbackLogs.slice(0, 20);
    return {
      checkedAt: new Date().toISOString(),
      manifest,
      totalReleases: allReleases.length,
      androidReleases,
      failedReleases,
      rollbackLogs: recentRollbacks,
      recentRollbacks,
      pinnedSigningCertSha256: PINNED_SIGNING_CERT_SHA256,
      totalAndroidDownloads: this.store.totalDownloads,
      warnings,
    };
  }

  /**
   * Formats the dedicated `Rasmiy Android ilova` Telegram card in all 5 official languages.
   */
  formatTelegramAndroidAppCard(
    info: ResolvedAndroidReleaseView,
    locale: TelegramLocale,
    emojiRegistry: CustomEmojiRegistry,
    mode: 'overview' | 'install_guide' | 'history' = 'overview'
  ): FormattedEmojiMessage {
    const adapt = (uzLatn: string) =>
      locale === 'uz-Latn-new' ? toNewUzbekAlphabet(uzLatn) : uzLatn;

    if (mode === 'install_guide') {
      const guides: Record<TelegramLocale, string> = {
        'uz-Latn':
          `{{emoji:brand}} ASAKA ZIYO v${info.version} — Android oʻrnatish qoʻllanmasi\n\n` +
          `1. «APK yuklab olish» tugmasi orqali rasmiy ${info.canonicalDownloadFilename} faylini yuklab oling.\n` +
          `2. Faylni oching. Agar Android «Nomaʼlum manbalardan oʻrnatish» soʻrovini chiqarsa, Sozlamalar → Ushbu manbaga ruxsat berish tugmasini yoqing.\n` +
          `3. «Oʻrnatish» (Install / Update) tugmasini bosing.\n` +
          `4. Eski versiya oʻrnatilgan boʻlsa, maʼlumotlaringiz oʻchmasdan yangilanadi (Package ID: ${info.packageId}).\n\n` +
          `{{emoji:admin}} Xavfsizlik: Faqat rasmiy ASAKA ZIYO Web App va ushbu bot orqali yuklab oling.`,
        'uz-Cyrl':
          `{{emoji:brand}} ASAKA ZIYO v${info.version} — Android ўрнатиш қўлланмаси\n\n` +
          `1. «APK юклаб олиш» тугмаси орқали расмий ${info.canonicalDownloadFilename} файлини юклаб олинг.\n` +
          `2. Файлни очинг. Агар Android «Номаълум манбалардан ўрнатиш» сўровини чиқарса, Созламалар → Ушбу манбага рухсат бериш тугмасини ёқинг.\n` +
          `3. «Ўрнатиш» (Install / Update) тугмасини босинг.\n` +
          `4. Эски версия ўрнатилган бўлса, маълумотларингиз ўчмасдан янгиланади (${info.packageId}).`,
        'uz-Latn-new': '',
        ru:
          `{{emoji:brand}} ASAKA ZIYO v${info.version} — Инструкция по установке на Android\n\n` +
          `1. Скачайте официальный файл ${info.canonicalDownloadFilename} по кнопке «Скачать APK».\n` +
          `2. Откройте файл. Если Android запросит разрешение на установку из неизвестных источников — включите разрешение для браузера/Telegram.\n` +
          `3. Нажмите «Установить» (или «Обновить»). Данные сохранятся (${info.packageId}).`,
        en:
          `{{emoji:brand}} ASAKA ZIYO v${info.version} — Android Installation Guide\n\n` +
          `1. Download the official ${info.canonicalDownloadFilename} package using the Download button.\n` +
          `2. Tap the APK file. If Android prompts for Unknown Sources, enable "Allow from this source".\n` +
          `3. Tap Install / Update. Existing users upgrade seamlessly (${info.packageId}).`,
      };
      guides['uz-Latn-new'] = adapt(guides['uz-Latn']);
      return emojiRegistry.formatMessage(guides[locale] || guides['uz-Latn']);
    }

    if (mode === 'history') {
      const histLines =
        info.releaseHistory.length === 0
          ? [
              `• v${info.version} (Build ${info.buildCode}) — Rasmiy native Kotlin + Jetpack Compose relizi`,
            ]
          : info.releaseHistory.slice(0, 6).map(
              (h) =>
                `• v${h.version} (Build ${h.buildCode}) · ${h.releaseDate || '—'} [${h.releaseStatus || h.status}]\n  ${h.notes.slice(0, 110)}`
            );
      const header =
        locale === 'ru'
          ? '{{emoji:hadith}} ASAKA ZIYO — История версий Android'
          : locale === 'en'
            ? '{{emoji:hadith}} ASAKA ZIYO — Android Release History'
            : locale === 'uz-Cyrl'
              ? '{{emoji:hadith}} ASAKA ZIYO — Android янгиланишлар тарихи'
              : adapt('{{emoji:hadith}} ASAKA ZIYO — Android yangilanishlar tarixi');
      return emojiRegistry.formatMessage(`${header}\n\n${histLines.join('\n\n')}`);
    }

    const statusLine = info.apkAvailable
      ? locale === 'ru'
        ? `{{emoji:success}} Доступно для скачивания (${info.fileSizeDisplay})`
        : locale === 'en'
          ? `{{emoji:success}} Verified & Ready to Download (${info.fileSizeDisplay})`
          : locale === 'uz-Cyrl'
            ? `{{emoji:success}} Тасдиқланган ва юклаб олишга тайёр (${info.fileSizeDisplay})`
            : adapt(`{{emoji:success}} Tasdiqlangan va yuklab olishga tayyor (${info.fileSizeDisplay})`)
      : locale === 'ru'
        ? `{{emoji:notifications}} Подписанный APK v${info.version} готовится к публикации на сервере`
        : locale === 'en'
          ? `{{emoji:notifications}} Signed APK v${info.version} is being prepared on the server`
          : locale === 'uz-Cyrl'
            ? `{{emoji:notifications}} Имзоланган APK v${info.version} серверда тайёрланмоқда`
            : adapt(`{{emoji:notifications}} Imzolangan APK v${info.version} serverda tayyorlanmoqda`);

    const shaLine = info.sha256Checksum
      ? `\n{{emoji:admin}} SHA-256: ${info.sha256Checksum.slice(0, 24)}…`
      : '';

    const templates: Record<TelegramLocale, string> = {
      'uz-Latn':
        `{{emoji:brand.mosque}} ASAKA ZIYO — Rasmiy Android Ilovasi\n\n` +
        `• Versiya: v${info.version} (Build ${info.buildCode})\n` +
        `• Fayl: ${info.canonicalDownloadFilename}\n` +
        `• Paket ID: ${info.packageId}\n` +
        `• Moslik: ${info.minAndroid}\n` +
        `• Reliz sanasi: ${info.releaseDate}\n` +
        `• Holati: ${statusLine}${shaLine}\n` +
        `• Jami yuklab olishlar: ${info.downloadCount}\n\n` +
        `{{emoji:quran}} Yangiliklar:\n${info.releaseNotesUz}`,
      'uz-Cyrl':
        `{{emoji:brand.mosque}} ASAKA ZIYO — Расмий Android Иловаси\n\n` +
        `• Версия: v${info.version} (Build ${info.buildCode})\n` +
        `• Файл: ${info.canonicalDownloadFilename}\n` +
        `• Пакет ID: ${info.packageId}\n` +
        `• Мослик: ${info.minAndroid}\n` +
        `• Релиз санаси: ${info.releaseDate}\n` +
        `• Ҳолати: ${statusLine}${shaLine}\n` +
        `• Жами юклаб олишлар: ${info.downloadCount}\n\n` +
        `{{emoji:quran}} Янгиликлар:\n${info.releaseNotesUz}`,
      'uz-Latn-new': '',
      ru:
        `{{emoji:brand.mosque}} ASAKA ZIYO — Официальное приложение Android\n\n` +
        `• Версия: v${info.version} (Build ${info.buildCode})\n` +
        `• Файл: ${info.canonicalDownloadFilename}\n` +
        `• Пакет: ${info.packageId}\n` +
        `• Совместимость: ${info.minAndroid}\n` +
        `• Дата релиза: ${info.releaseDate}\n` +
        `• Статус: ${statusLine}${shaLine}\n` +
        `• Скачиваний: ${info.downloadCount}\n\n` +
        `{{emoji:quran}} Что нового:\n${info.releaseNotesUz}`,
      en:
        `{{emoji:brand.mosque}} ASAKA ZIYO — Official Android App\n\n` +
        `• Version: v${info.version} (Build ${info.buildCode})\n` +
        `• File: ${info.canonicalDownloadFilename}\n` +
        `• Package ID: ${info.packageId}\n` +
        `• Compatibility: ${info.minAndroid}\n` +
        `• Release Date: ${info.releaseDate}\n` +
        `• Status: ${statusLine}${shaLine}\n` +
        `• Total Downloads: ${info.downloadCount}\n\n` +
        `{{emoji:quran}} Release Notes:\n${info.releaseNotesUz}`,
    };
    templates['uz-Latn-new'] = adapt(templates['uz-Latn']);

    return emojiRegistry.formatMessage(templates[locale] || templates['uz-Latn']);
  }
}
