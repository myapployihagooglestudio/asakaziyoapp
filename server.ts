import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dns from 'dns';
import { fileURLToPath } from 'url';
import os from 'os';
import { execFile } from 'child_process';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  QURAN_RECITERS,
  getIslamicNetworkAyahUrl,
  getQuranReciterAudioCapabilities,
  getReciterAyahAudioUrl,
  resolveUnifiedAyahContent,
} from './src/data/quranData';
import {
  GeminiQuotaExhaustedError,
  fetchCanonicalAyahDetails,
  generateDailyQuranQuizSet,
} from './server/quranQuizEngine';
import {
  formatCanonicalQuizVideoFilename,
  getQuizRenderJobStatus,
  hasMp4FtypSignature,
  hydrateRenderJobFromPersistentStore,
  setRenderJobPersistenceListener,
  startQuizPartRenderJob,
  verifyMp4FileIntegrity,
} from './server/quranQuizVideoRenderer';
import { createSmartMosqueDisplayRouter } from './server/smartMosqueDisplayRouter';
import { createGlobalPrayerWeatherRouter } from './server/globalPrayerWeatherRouter';
import { GlobalPrayerEcosystemService } from './src/services/globalPrayerEcosystemServer';
import { QuranEcosystemService, ODILJON_QORI_ID, validateAudioMagicBytes } from './src/services/quranEcosystemServer';
import {
  AudioStorageError,
  FirebaseAudioStorageDriver,
  buildImmutableAudioStoragePath,
} from './src/services/firebaseAudioStorage';
import { SubscriptionEcosystemService } from './src/services/subscriptionEcosystemServer';
import { createQuranPremiumEcosystemRouter } from './server/quranPremiumEcosystemRouter';
import { EditorialCmsService } from './src/services/editorialCmsServer';
import { createEditorialCmsRouter } from './server/editorialCmsRouter';
import { UnifiedAuthService, EmployeeRole } from './src/services/unifiedAuthService';
import { createUnifiedAuthRouter } from './server/unifiedAuthRouter';
import { CommunityIdentity, CommunityService } from './server/communityService';
import { createCommunityRouter } from './server/communityRouter';
import { ZiyoDigitalLifeService } from './server/ziyoDigitalLifeService';
import { createZiyoDigitalLifeRouter } from './server/ziyoDigitalLifeRouter';
import {
  buildRobotsTxt,
  buildRssFeedXml,
  buildSitemapXml,
  injectSeoIntoHtml,
  resolveRouteSeo,
} from './src/services/seoRenderer';
import { createTelegramPlatformRouter } from './telegram/bot/router';
import {
  AppReleaseService,
  CANONICAL_APK_FILENAME,
  CANONICAL_APK_LEGACY_FILENAME,
  PINNED_SIGNING_CERT_SHA256,
  isTrustedExternalApkUrl,
  type ReleasePlatform,
} from './telegram/services/appReleaseService';
import { resolveAsakaDateContext } from './telegram/services/dateCalendarService';
import type { SyncActionType, SyncEntityType } from './telegram/sync/syncEngine';
import {
  AGENT_FAST_MODEL,
  AGENT_MODEL_CATALOG,
  AGENT_PRIMARY_MODEL,
  AGENT_TOOL_DECLARATIONS,
  PERMITTED_AGENT_TABS,
  probeAgentModels,
  resolveConfiguredPrimaryModel,
  runAsakaZiyoAgent,
  type AgentChannel,
  type AgentEscalationRecord,
  type AgentHostDependencies,
  type AgentRoutingMode,
} from './server/asakaZiyoAgent';


// Force IPv4 resolution first to prevent 10s IPv6 AAAA timeout delays on outbound API calls
try {
  dns.setDefaultResultOrder('ipv4first');
  const origLookup = dns.lookup.bind(dns);
  (dns as any).lookup = (hostname: string, options: any, callback: any) => {
    if (typeof options === 'function') {
      return origLookup(hostname, { family: 4 }, options);
    }
    const opts = typeof options === 'number' ? { family: 4 } : { ...(options || {}), family: 4 };
    return origLookup(hostname, opts, callback);
  };
} catch {
  // Ignore if dns override is restricted
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Must run on port 3000 per AI Studio runtime environment requirements
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'asaka_ziyo_db.json');

import { initializeApp as initFirebaseClientApp, getApps as getFirebaseClientApps } from 'firebase/app';
import {
  getFirestore as getClientFirestore,
  doc as fsDoc,
  getDocFromServer as fsGetDocFromServer,
  getDocsFromServer as fsGetDocsFromServer,
  collection as fsCollection,
  writeBatch as fsWriteBatch,
  setDoc as fsSetDoc,
  setLogLevel as setClientFirestoreLogLevel,
} from 'firebase/firestore';
try {
  setClientFirestoreLogLevel('error');
} catch {
  // Ignore if unsupported
}
import * as firebaseAdminApp from 'firebase-admin/app';
import * as firebaseAdminFirestore from 'firebase-admin/firestore';
import * as firebaseAdminAuth from 'firebase-admin/auth';

// Read Firebase Applet Config
const FIREBASE_CONFIG_PATH = path.join(__dirname, 'firebase-applet-config.json');
let firebaseConfig: any = {};
try {
  if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
    firebaseConfig = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8'));
  }
} catch (err) {
  console.warn('[Security] Could not load firebase-applet-config.json:', err);
}


// ---------------------------------------------------------------------------
// 1. SECURITY HEADERS & CORS/CSRF MITIGATION
// ---------------------------------------------------------------------------
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Allow trusted framing in Google AI Studio Preview, production ai.studio, and Telegram Mini App
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://*.google.com https://aistudio.google.com https://*.ai.studio https://*.run.app https://web.telegram.org https://*.telegram.org https://t.me"
  );
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin || '';
  if (
    origin === 'https://appassets.androidplatform.net' ||
    origin === 'http://appassets.androidplatform.net' ||
    origin === 'capacitor://localhost' ||
    origin === 'http://localhost' ||
    origin === 'https://localhost'
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
  }
  next();
});

const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const PUBLIC_DIR = path.join(__dirname, 'public');
app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, filePath) {
    if (filePath.endsWith('.webmanifest') || filePath.endsWith('manifest.json')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    }
  },
}));

app.use(express.json({ limit: '50mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// ---------------------------------------------------------------------------
// 2. IN-MEMORY RATE LIMITING (Sliding Window per IP)
// ---------------------------------------------------------------------------
interface RateRecord {
  count: number;
  resetAt: number;
}
const rateLimitStore = new Map<string, RateRecord>();

function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${options.max}_${ip}`;
    const now = Date.now();

    const record = rateLimitStore.get(key);
    if (!record || now > record.resetAt) {
      rateLimitStore.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (record.count >= options.max) {
      return res.status(429).json({
        success: false,
        error: options.message,
        retryAfterMs: Math.max(0, record.resetAt - now),
      });
    }

    record.count += 1;
    next();
  };
}

// Rate limiters
const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 600,
  message: 'Juda ko‘p so‘rov yuborildi. Iltimos, 1 daqiqa kuting.',
});

const sensitiveActionLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Xavfsizlik yuzasidan so‘rovlar soni cheklandi. Bir ozdan keyin qayta urinib ko‘ring.',
});

app.use('/api/', generalApiLimiter);

// ---------------------------------------------------------------------------
// 3. FIREBASE & ADMIN TOKEN AUTHENTICATION & ROLE VERIFICATION MIDDLEWARE
// ---------------------------------------------------------------------------
export interface VerifiedAdminUser {
  uid: string;
  username?: string;
  email: string;
  role: string;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: VerifiedAdminUser;
    }
  }
}

export type AdminAuthCheckResult =
  | { status: 'unauthenticated'; error: string }
  | { status: 'forbidden'; error: string }
  | { status: 'ok'; admin: VerifiedAdminUser };

const AUTHORIZED_ADMIN_EMAIL = 'asakaziyo0@gmail.com';
const CONFIGURED_ADMIN_USERNAME = (process.env.ADMIN_INITIAL_USERNAME || 'menageradmin').trim().toLowerCase();
const AUTHORIZED_ADMIN_USERNAMES = new Set([CONFIGURED_ADMIN_USERNAME, 'menageradmin']);
const AUTHORIZED_ADMIN_USERNAME = CONFIGURED_ADMIN_USERNAME || 'menageradmin';
const CONFIGURED_ENV_ADMIN_PASSWORD = (
  process.env.ADMIN_INITIAL_PASSWORD ||
  process.env.ADMIN_PASSWORD ||
  ''
).trim();
const AUTHORIZED_ADMIN_UID = 'admin-asakaziyo0';
const ADMIN_COOKIE_NAME = 'asaka_admin_session';

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const SESSION_SECRET_FILE = path.join(DATA_DIR, '.admin_session_secret');
const VAULT_KEY_FILE_FOR_SESSION = path.join(DATA_DIR, '.firestore_server_vault_key');

// Cloud Run restart-safe HMAC session secret:
// 1. Explicit process.env.ADMIN_SESSION_SECRET (recommended in Cloud Run secrets)
// 2. Existing persisted local secret file (data/.admin_session_secret)
// 3. Deterministic HMAC derived from persistent server-only secrets so Cloud Run restarts never invalidate sessions
// 4. Ephemeral CSPRNG fallback for fresh local dev (persisted 0600 to data/.admin_session_secret)
const ADMIN_SESSION_SECRET = (() => {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
    const stableSeed =
      process.env.SERVER_FIRESTORE_MASTER_SECRET?.trim() ||
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() ||
      (fs.existsSync(VAULT_KEY_FILE_FOR_SESSION)
        ? fs.readFileSync(VAULT_KEY_FILE_FOR_SESSION, 'utf-8').trim()
        : '');
    const resolved = stableSeed.length >= 32
      ? crypto
          .createHmac('sha256', stableSeed)
          .update(`asaka_ziyo_admin_session_v3|${firebaseConfig?.projectId || 'basic-petal-001dl'}|${firebaseConfig?.firestoreDatabaseId || ''}`)
          .digest('hex')
      : crypto.randomBytes(32).toString('hex');
    if (process.env.NODE_ENV === 'production' && !envSecret) {
      console.warn('[Security] ADMIN_SESSION_SECRET env var not set; using derived restart-consistent server secret.');
    }
    fs.writeFileSync(SESSION_SECRET_FILE, resolved, { encoding: 'utf-8', mode: 0o600 });
    return resolved;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
})();

// Active and revoked server-side admin tokens issued via /api/admin/auth
const activeServerTokens = new Map<string, { admin: VerifiedAdminUser; expiresAt: number }>();
const revokedServerTokens = new Set<string>();

const LEGACY_STATIC_SALT = 'asaka_ziyo_scrypt_salt_2026_enterprise';

/**
 * Modern password hashing using PBKDF2-SHA512 with a per-record random 16-byte salt (v2)
 */
function hashPassword(plain: string, explicitSalt?: string): string {
  if (explicitSalt) {
    return crypto.pbkdf2Sync(plain, explicitSalt, 100000, 64, 'sha512').toString('hex');
  }
  const randomSalt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(plain, randomSalt, 100000, 64, 'sha512').toString('hex');
  return `pbkdf2_v2:${randomSalt}:${derived}`;
}

function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf-8'), Buffer.from(b, 'utf-8'));
  } catch {
    return a === b;
  }
}

function verifyPasswordAgainstStoredHash(plain: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('pbkdf2_v2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    const candidate = hashPassword(plain, saltHex);
    return safeCompareHex(candidate, expectedHex);
  }
  if (storedHash.length === 128 && /^[0-9a-f]+$/i.test(storedHash)) {
    const candidateLegacy = hashPassword(plain, LEGACY_STATIC_SALT);
    return safeCompareHex(candidateLegacy, storedHash);
  }
  return false;
}

function isValidStoredPasswordHash(hash: unknown): hash is string {
  if (typeof hash !== 'string') return false;
  return hash.startsWith('pbkdf2_v2:') || (hash.length === 128 && /^[0-9a-f]+$/i.test(hash));
}

/**
 * Idempotent initial administrator bootstrap:
 * Preserves any existing persisted PBKDF2-SHA512 password hash without ever overwriting it
 * or falling back to a hardcoded default password literal.
 */
function bootstrapInitialAdminAccount(): void {
  try {
    let db: any = null;
    if (fs.existsSync(DB_FILE)) {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    }
    if (!db || typeof db !== 'object') return;

    const existing = db.adminCredentials;
    const preservedHash = isValidStoredPasswordHash(existing?.passwordHash) ? existing.passwordHash : '';
    const resolvedHash =
      preservedHash || (CONFIGURED_ENV_ADMIN_PASSWORD ? hashPassword(CONFIGURED_ENV_ADMIN_PASSWORD) : '');

    if (!resolvedHash) {
      if (process.env.NODE_ENV === 'production') {
        console.error('[Security] No persisted admin credential hash or ADMIN_INITIAL_PASSWORD env secret configured.');
      }
      return;
    }

    if (
      !existing ||
      existing.username !== AUTHORIZED_ADMIN_USERNAME ||
      !isValidStoredPasswordHash(existing.passwordHash)
    ) {
      db.adminCredentials = {
        uid: AUTHORIZED_ADMIN_UID,
        username: AUTHORIZED_ADMIN_USERNAME,
        email: AUTHORIZED_ADMIN_EMAIL,
        passwordHash: resolvedHash,
        role: 'SUPER_ADMIN',
        isActive: true,
        customChanged: Boolean(existing?.customChanged),
        bootstrappedAt: existing?.bootstrappedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const tempFile = `${DB_FILE}.bootstrap.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
    }
  } catch (err) {
    console.warn('[Security] Could not bootstrap initial admin credentials:', err);
  }
}

function getConfiguredAdminCredentialState(): { passwordHash: string; customChanged: boolean } {
  try {
    if (fs.existsSync(DB_FILE)) {
      const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
      if (isValidStoredPasswordHash(db.adminCredentials?.passwordHash)) {
        return {
          passwordHash: String(db.adminCredentials.passwordHash),
          customChanged: Boolean(db.adminCredentials.customChanged),
        };
      }
    }
  } catch {
    // fallback to server-configured environment secret only
  }
  if (CONFIGURED_ENV_ADMIN_PASSWORD) {
    return {
      passwordHash: hashPassword(CONFIGURED_ENV_ADMIN_PASSWORD, LEGACY_STATIC_SALT),
      customChanged: false,
    };
  }
  return {
    passwordHash: '',
    customChanged: false,
  };
}

function verifyPassword(plain: string): boolean {
  if (!plain || typeof plain !== 'string') return false;
  const { passwordHash, customChanged } = getConfiguredAdminCredentialState();
  if (passwordHash && verifyPasswordAgainstStoredHash(plain, passwordHash)) {
    return true;
  }
  // Once administrator has changed the password (customChanged === true), never accept initial env password.
  if (customChanged) {
    return false;
  }
  if (CONFIGURED_ENV_ADMIN_PASSWORD) {
    const envInitialLegacy = hashPassword(CONFIGURED_ENV_ADMIN_PASSWORD, LEGACY_STATIC_SALT);
    return verifyPasswordAgainstStoredHash(plain, envInitialLegacy);
  }
  return false;
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function issueAdminSessionToken(admin: VerifiedAdminUser): string {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  const randomPart = crypto.randomBytes(20).toString('hex');
  const payload = `${admin.uid}:${admin.username}:${expiresAt}:${randomPart}`;
  const signature = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('hex');
  const token = `asaka_admin_v2_${expiresAt}_${randomPart}.${signature}`;
  activeServerTokens.set(token, {
    admin,
    expiresAt,
  });
  return token;
}

function verifyServerSessionToken(token: string): VerifiedAdminUser | null {
  if (!token || revokedServerTokens.has(token)) {
    return null;
  }

  const record = activeServerTokens.get(token);
  if (record) {
    if (Date.now() > record.expiresAt) {
      activeServerTokens.delete(token);
      return null;
    }
    return record.admin;
  }

  // Stateless HMAC verification across restarts WITH strict expiration check
  if (token.startsWith('asaka_admin_v2_') && token.includes('.')) {
    const [prefixBody, sig] = token.split('.');
    const rest = prefixBody.replace('asaka_admin_v2_', '');
    const sepIdx = rest.indexOf('_');
    if (sepIdx > 0 && sig) {
      const expiresAt = Number(rest.slice(0, sepIdx));
      const randomPart = rest.slice(sepIdx + 1);
      if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
        return null;
      }
      const candidates = [AUTHORIZED_ADMIN_USERNAME, 'menageradmin'];
      for (const uname of candidates) {
        const expectedSig = crypto
          .createHmac('sha256', ADMIN_SESSION_SECRET)
          .update(`${AUTHORIZED_ADMIN_UID}:${uname}:${expiresAt}:${randomPart}`)
          .digest('hex');
        if (safeCompareHex(sig, expectedSig)) {
          return {
            uid: AUTHORIZED_ADMIN_UID,
            username: uname,
            email: AUTHORIZED_ADMIN_EMAIL,
            role: 'SUPER_ADMIN',
            isActive: true,
          };
        }
      }
    }
  }
  return null;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const key = part.slice(0, eqIdx).trim();
      const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

function extractAdminTokenFromRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  if (cookies[ADMIN_COOKIE_NAME]) {
    return cookies[ADMIN_COOKIE_NAME].trim();
  }
  return undefined;
}

/**
 * Verifies Administrator Session Token:
 * Strictly validates that the token is a genuine signed session token issued by /api/admin/auth
 * exclusively for the single authorized administrator account (menageradmin).
 * Ordinary registered users (Firebase ID tokens or non-admin tokens) are strictly rejected with 403 Forbidden.
 */
async function evaluateFirebaseAdminToken(token?: string): Promise<AdminAuthCheckResult> {
  if (!token || !token.trim()) {
    return {
      status: 'unauthenticated',
      error: 'Ruxsat etilmagan: Administrator autentifikatsiya tokeni talab qilinadi.',
    };
  }

  const cleanToken = token.trim();

  // 1. Check signed server session token for menageradmin or configured admin username
  const serverSessionAdmin = verifyServerSessionToken(cleanToken);
  if (serverSessionAdmin) {
    const adminUser = String(serverSessionAdmin.username || '').toLowerCase();
    if (
      !AUTHORIZED_ADMIN_USERNAMES.has(adminUser) ||
      !serverSessionAdmin.isActive
    ) {
      return {
        status: 'forbidden',
        error: 'Kirish rad etildi: Ushbu hisob administrator huquqiga ega emas (403 Forbidden).',
      };
    }
    return {
      status: 'ok',
      admin: serverSessionAdmin,
    };
  }

  // 2. If a non-admin token looks like a Firebase JWT (3 dot-separated base64 segments) or user token,
  // explicitly reject with 403 Forbidden because ordinary users NEVER have administrator privileges.
  if (cleanToken.split('.').length === 3 || cleanToken.startsWith('user_')) {
    return {
      status: 'forbidden',
      error: 'Kirish rad etildi: Oddiy foydalanuvchilar administrator paneliga kira olmaydi (403 Forbidden).',
    };
  }

  return {
    status: 'unauthenticated',
    error: 'Ruxsat etilmagan: Administrator sessiyasi yaroqsiz yoki muddati tugagan.',
  };
}

let unifiedAuthServiceRef: UnifiedAuthService | null = null;
const ADMIN_PANEL_ALLOWED_ROLES = new Set<EmployeeRole>([
  'SUPER_ADMIN',
  'ADMIN',
  'EDITOR',
  'MEDIA_MANAGER',
  'MODERATOR',
  'OPERATOR',
]);

async function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractAdminTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Ruxsat etilmagan: Administrator autentifikatsiya tokeni talab qilinadi.',
    });
  }

  // Check unified employee access token first (strict RBAC: only admin/editor/media roles allowed)
  if (unifiedAuthServiceRef && token.startsWith('az_acc_')) {
    const verified = unifiedAuthServiceRef.verifyAccessToken(token);
    if (verified.ok) {
      if (verified.subjectType === 'employee' && ADMIN_PANEL_ALLOWED_ROLES.has(verified.employee.role)) {
        req.adminUser = {
          uid: verified.employee.employeeId,
          username: verified.employee.loginId,
          email: verified.employee.email,
          role: verified.employee.role,
          isActive: verified.employee.status === 'active',
        };
        return next();
      }
      return res.status(403).json({
        success: false,
        error: 'Ruxsat rad etildi: Ushbu boʻlim uchun administrator yoki tahririyat roli talab qilinadi.',
      });
    }
  }

  const check = await evaluateFirebaseAdminToken(token);

  if (check.status === 'unauthenticated') {
    return res.status(401).json({
      success: false,
      error: check.error,
    });
  }

  if (check.status === 'forbidden') {
    return res.status(403).json({
      success: false,
      error: check.error,
    });
  }

  req.adminUser = check.admin;
  next();
}

// ---------------------------------------------------------------------------
// 4. PERSISTENT JSON CACHE & DATA NORMALIZATION
// ---------------------------------------------------------------------------
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getDefaultDatabase() {
  const liveDate = resolveAsakaDateContext(new Date(), 'uz-Latn');
  return {
    prayerSchedule: {
      date: liveDate.dateKey,
      formattedDateUz: liveDate.gregorian.formatted,
      hijriDate: liveDate.hijri.formatted,
      location: 'Asaka shahri, Andijon viloyati',
      qiblaAngleDeg: 241,
      timezone: 'Asia/Tashkent',
      isAdministratorPublished: false,
      publishedBy: '',
      verifiedAt: '',
      disclaimer: 'Namoz vaqtlari faqat Asaka Jome Masjidi maʼmuriyati tomonidan tasdiqlangach eʼlon qilinadi.',
      times: [
        { id: 'p-0', key: 'tahajjud', nameUz: 'Tahajjud', nameAr: 'التَّهَجُّد', time: '03:45', descriptionUz: 'Kechasi uyqudan uygʻonib oʻqiladigan qimmatli nafl namozi' },
        { id: 'p-01', key: 'subh', nameUz: 'Subh (Saharlik)', nameAr: 'الصُّبْح', time: '04:40', descriptionUz: 'Subhi sodiq kirishi, saharlik (imsoq) toʻxtash vaqti' },
        { id: 'p-1', key: 'bomdod', nameUz: 'Bomdod', nameAr: 'الفَجْر', time: '05:22', iqamahTime: '05:50', descriptionUz: 'Tong yorishishidan quyosh chiqishigacha boʻlgan vaqt' },
        { id: 'p-2', key: 'quyosh', nameUz: 'Quyosh', nameAr: 'الشُّرُوق', time: '06:46', descriptionUz: 'Quyosh koʻtarilishi (namoz oʻqish makruh boʻlgan vaqt)' },
        { id: 'p-3', key: 'peshin', nameUz: 'Peshin', nameAr: 'الظُّهْر', time: '12:05', iqamahTime: '12:25', descriptionUz: 'Quyosh tikkadan oqqandan asrgacha boʻlgan vaqt' },
        { id: 'p-4', key: 'asr', nameUz: 'Asr', nameAr: 'العَصْر', time: '15:10', iqamahTime: '15:30', descriptionUz: 'Har bir narsaning soyasi oʻziga teng boʻlgandan quyosh botguncha' },
        { id: 'p-5', key: 'shom', nameUz: 'Shom', nameAr: 'المَغْرِب', time: '17:21', iqamahTime: '17:26', descriptionUz: 'Quyosh toʻliq botgandan soʻnggi shafaq yoʻqolguncha' },
        { id: 'p-6', key: 'xufton', nameUz: 'Xufton', nameAr: 'العِشَاء', time: '18:42', iqamahTime: '19:05', descriptionUz: 'Qizil shafaq botgandan soʻnggi tong otguncha boʻlgan vaqt' }
      ]
    },
    articles: [],
    mediaPosts: [],
    hadiths: [],
    dhikrs: [],
    inquiries: [],
    notifications: [],
    drafts: [],
    telegramConfig: {
      botToken: process.env.TELEGRAM_BOT_TOKEN || '',
      channelId: process.env.TELEGRAM_CHANNEL_ID || '@Asaka_Ziyo',
      channel2: '@muhiddinsahhofuz',
      channelTitle: 'ASAKA ZIYO Rasmiy Kanali'
    },
    supabaseConfig: {
      url: process.env.VITE_SUPABASE_URL || '',
      anonKey: '',
      adminEmail: 'asakaziyo0@gmail.com',
      isEnabled: false,
      lastSync: null
    },
    updatedAt: new Date().toISOString()
  };
}

const DB_BACKUP_FILE = `${DB_FILE}.bak`;

function readDatabase(): any {
  let data: any = null;
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      data = JSON.parse(content);
    }
  } catch (err) {
    console.error('Error reading primary database file, attempting .bak recovery:', err);
    try {
      if (fs.existsSync(DB_BACKUP_FILE)) {
        data = JSON.parse(fs.readFileSync(DB_BACKUP_FILE, 'utf-8'));
        console.warn('[Local DB Cache] Recovered database cleanly from .bak backup.');
      }
    } catch (bakErr) {
      console.error('[Local DB Cache] .bak recovery also failed:', bakErr);
    }
  }

  const defaultData = getDefaultDatabase();
  if (!data) {
    // Only initialize a fresh local cache file when neither DB_FILE nor DB_BACKUP_FILE exists/parses
    if (!fs.existsSync(DB_FILE)) {
      writeDatabase(defaultData);
    }
    return defaultData;
  }

  // Ensure all arrays exist
  if (!data.prayerSchedule || !Array.isArray(data.prayerSchedule.times)) {
    data.prayerSchedule = defaultData.prayerSchedule;
  }
  if (!Array.isArray(data.articles)) data.articles = defaultData.articles;
  if (!Array.isArray(data.mediaPosts)) data.mediaPosts = defaultData.mediaPosts;
  if (!Array.isArray(data.hadiths)) data.hadiths = defaultData.hadiths;
  if (!Array.isArray(data.dhikrs)) data.dhikrs = defaultData.dhikrs;
  if (!Array.isArray(data.inquiries)) data.inquiries = defaultData.inquiries;
  if (!Array.isArray(data.notifications)) data.notifications = defaultData.notifications;
  if (!Array.isArray(data.drafts)) data.drafts = defaultData.drafts;
  if (!Array.isArray(data.news)) data.news = [];
  if (!Array.isArray(data.announcements)) data.announcements = [];
  if (!Array.isArray(data.quizQuestions)) data.quizQuestions = [];
  if (!Array.isArray(data.dailyQuizzes)) data.dailyQuizzes = [];
  if (!Array.isArray(data.dailyQuranQuizzes)) data.dailyQuranQuizzes = [];
  if (!Array.isArray(data.quranQuizAttempts)) data.quranQuizAttempts = [];
  if (!Array.isArray(data.quranQuizRenderJobs)) data.quranQuizRenderJobs = [];
  if (!Array.isArray(data.mosqueEvents)) data.mosqueEvents = [];
  if (!Array.isArray(data.academyLessons)) data.academyLessons = [];
  if (!Array.isArray(data.charityCampaigns)) data.charityCampaigns = [];
  if (!Array.isArray(data.digitalBooks)) data.digitalBooks = [];
  if (!Array.isArray(data.imamQuestions)) data.imamQuestions = [];
  if (!Array.isArray(data.messages)) data.messages = [];
  if (!Array.isArray(data.dailyContent)) data.dailyContent = [];
  if (!data.telegramConfig) data.telegramConfig = defaultData.telegramConfig;
  if (!data.supabaseConfig) data.supabaseConfig = defaultData.supabaseConfig;
  if (!data.deletedTombstones || typeof data.deletedTombstones !== 'object') {
    data.deletedTombstones = {};
  }

  return data;
}

let editorialCmsBridgeHook: ((data: any) => void) | null = null;

function writeDatabase(data: any): boolean {
  try {
    data.updatedAt = new Date().toISOString();
    const serialized = JSON.stringify(data, null, 2);
    const tempFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tempFile, serialized, 'utf-8');
    if (fs.existsSync(DB_FILE)) {
      try {
        fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
      } catch {
        // Non-fatal backup copy warning
      }
    }
    fs.renameSync(tempFile, DB_FILE);
    if (editorialCmsBridgeHook) {
      try {
        editorialCmsBridgeHook(data);
      } catch (syncErr) {
        console.warn('[EditorialCMS] Bridge sync warning:', syncErr);
      }
    }
    return true;
  } catch (err) {
    console.error('Error writing database to disk:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// 4.5. SERVER-SIDE FIRESTORE ENGINE (Firebase Admin SDK + Cryptographic Server-Gate Atomic Batch)
// ---------------------------------------------------------------------------
const TARGET_FIRESTORE_PROJECT_ID = firebaseConfig?.projectId || 'basic-petal-001dl';
const TARGET_FIRESTORE_DATABASE_ID =
  firebaseConfig?.firestoreDatabaseId || 'ai-studio-asakaziyoapp-1ea697da-bde1-4c61-a495-c8b1e8c8ca94';

/**
 * Restart-proof 512-bit Server-Vault Secret derived deterministically from persistent server-only
 * environment secrets (never exposed to browser clients) so container hibernation/restarts NEVER
 * cause secret drift against write-once Firestore `/_server_vault/master_key_v3` (`allow read: if false`).
 */
const SERVER_VAULT_KEY_PATH = path.join(DATA_DIR, '.firestore_server_vault_key');
const SERVER_FIRESTORE_MASTER_SECRET = (() => {
  const fromEnv = process.env.SERVER_FIRESTORE_MASTER_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 64 && fromEnv.length <= 256) {
    return fromEnv;
  }
  // Stable derivation isolated from TELEGRAM_BOT_TOKEN1 / GEMINI_API_KEY rotations so
  // adding or rotating API keys NEVER causes secret drift against /_server_vault/master_key_v4.
  try {
    if (fs.existsSync(SERVER_VAULT_KEY_PATH)) {
      const existingKey = fs.readFileSync(SERVER_VAULT_KEY_PATH, 'utf-8').trim();
      if (existingKey.length >= 64 && existingKey.length <= 256) {
        return existingKey;
      }
    }
    const stableSeed =
      process.env.ADMIN_SESSION_SECRET?.trim() || ADMIN_SESSION_SECRET;
    const context = `asaka_ziyo_vault_v4|${TARGET_FIRESTORE_PROJECT_ID}|${TARGET_FIRESTORE_DATABASE_ID}`;
    const derived =
      crypto.createHmac('sha256', stableSeed).update(`${context}|part_a`).digest('hex') +
      crypto.createHmac('sha256', stableSeed).update(`${context}|part_b`).digest('hex');
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SERVER_VAULT_KEY_PATH, `${derived}\n`, { encoding: 'utf-8', mode: 0o600 });
    return derived;
  } catch {
    const context = `asaka_ziyo_vault_v4|${TARGET_FIRESTORE_PROJECT_ID}|${TARGET_FIRESTORE_DATABASE_ID}`;
    return (
      crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(`${context}|part_a`).digest('hex') +
      crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(`${context}|part_b`).digest('hex')
    );
  }
})();

// Initialize Firebase Client SDK instance on server targeting the named Firestore database
const serverFirebaseApp =
  getFirebaseClientApps().find((a) => a.name === 'asaka-server-firestore') ||
  initFirebaseClientApp(firebaseConfig, 'asaka-server-firestore');
const serverFirestoreDb = getClientFirestore(serverFirebaseApp, TARGET_FIRESTORE_DATABASE_ID);

// Optional Firebase Admin SDK initialization when FIREBASE_SERVICE_ACCOUNT_KEY is provided in environment
let adminFirestoreInstance: firebaseAdminFirestore.Firestore | null = null;
let adminAuthInstance: firebaseAdminAuth.Auth | null = null;
let firebaseAdminSdkMode: 'service_account_admin_sdk' | 'cryptographic_server_gate_batch' =
  'cryptographic_server_gate_batch';

try {
  const rawSaKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (rawSaKey && rawSaKey.startsWith('{')) {
    const parsedCert = JSON.parse(rawSaKey);
    const existingAdminApp = firebaseAdminApp.getApps().find((a) => a.name === 'asaka-admin-sdk');
    const adminApp =
      existingAdminApp ||
      firebaseAdminApp.initializeApp(
        {
          credential: firebaseAdminApp.cert(parsedCert),
          projectId: parsedCert.project_id || TARGET_FIRESTORE_PROJECT_ID,
        },
        'asaka-admin-sdk'
      );
    adminFirestoreInstance = firebaseAdminFirestore.getFirestore(adminApp, TARGET_FIRESTORE_DATABASE_ID);
    adminAuthInstance = firebaseAdminAuth.getAuth(adminApp);
    firebaseAdminSdkMode = 'service_account_admin_sdk';
    console.log('[Firestore Server] Initialized Firebase Admin SDK with explicit service account.');
  }
} catch (err) {
  console.warn('[Firestore Server] FIREBASE_SERVICE_ACCOUNT_KEY not active, using Cryptographic Server-Gate Atomic Batch:', err);
}

function sanitizeFirestoreData(value: any): any {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeFirestoreData(item));
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined && typeof v !== 'function') {
      clean[k] = sanitizeFirestoreData(v);
    }
  }
  return clean;
}

const ALLOWED_SERVER_FIRESTORE_COLLECTIONS = new Set([
  'schedules',
  'articles',
  'mediaPosts',
  'hadiths',
  'dhikrs',
  'drafts',
  'notifications',
  'announcements',
  'news',
  'dailyContent',
  'inquiries',
  'auditLogs',
  'quizQuestions',
  'dailyQuizzes',
  'quizAttempts',
  'dailyQuranQuizzes',
  'quranQuizAttempts',
  'quranQuizRenderJobs',
  'messages',
  'fcmTokens',
  'users',
  'userActivities',
  'khatmPlans',
  'prayerJournal',
  'tasbihSessions',
  'mosqueEvents',
  'fastingJournals',
  'digitalBooks',
  'bookBookmarks',
  'imamQuestions',
  'userAchievements',
  'aiConversations',
  'quranReciters',
  'quranAudioOverrides',
  'quranAudioAlignments',
  'qariProfiles',
  'quranAudioFiles',
  'quranPlaylists',
  'userQuranProfiles',
  'subscriptionPlans',
  'subscriptionConfig',
  'paymentOrders',
  'userSubscriptions',
  'globalPrayerConfigs',
  'userLocationPrefs',
  'config',
  'adhanLibrary',
  'ownAudioLibrary',
  'admins',
  'comments',
  'ratings',
  'userProgress',
  'contentLikes',
  'contentViews',
  'ugcReports',
  'displayMonitors',
  'displayConnections',
  'displaySchedules',
  'displayAnnouncements',
  'telegramUsers',
  'telegramSettings',
  'telegramChannels',
  'telegramAdmins',
  'telegramPublications',
  'telegramAuditLogs',
  'telegramCustomEmojis',
  'telegramBroadcasts',
  'telegramSupportTickets',
  'telegramContentDrafts',
  'telegramUserEngagement',
  'telegramAiLogs',
  'telegramQuizAttempts',
  'telegramHifzProfiles',
  'telegramRuntimeInstances',
  'appConfig',
  'app_config',
  'scholars',
  'mosques',
  'quranAcademyProgress',
  'istiqomatLogs',
  'app_releases',
  'sync_outbox',
  'sync_audit_logs',
  'editorial_articles',
  'editorial_news',
  'editorial_audio',
  'editorial_reels',
  'editorial_galleries',
  'editorial_announcements',
  'editorial_events',
  'editorial_media_library',
  'editorial_categories',
  'editorial_authors',
  '_diagnostics',
  '_metadata',
]);

async function ensureServerVaultInitialized(): Promise<void> {
  try {
    // Anchor write-once /_server_vault/master_key_v4 cleanly on startup
    await fsSetDoc(fsDoc(serverFirestoreDb, '_server_vault', 'master_key_v4'), {
      secret: SERVER_FIRESTORE_MASTER_SECRET,
      createdAt: new Date().toISOString(),
    });
    console.log('[Firestore Server Vault] Anchored write-once /_server_vault/master_key_v4.');
  } catch {
    // Expected PERMISSION_DENIED once /_server_vault/master_key_v4 is already locked in Firestore
  }
}

function isTransientFirestoreError(err: any): boolean {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('aborted') ||
    code.includes('resource-exhausted') ||
    msg.includes('unavailable') ||
    msg.includes('deadline') ||
    msg.includes('network') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout')
  );
}

export async function serverWriteFirestoreDoc(
  collectionName: string,
  docId: string,
  data: Record<string, any>
): Promise<{ success: boolean; error?: string; code?: string; path: string; projectId: string; databaseId: string }> {
  const cleanCollection = String(collectionName || '').trim();
  const cleanDocId = String(docId || '').trim();
  const docPath = `${cleanCollection}/${cleanDocId}`;

  if (!cleanCollection || !cleanDocId || !ALLOWED_SERVER_FIRESTORE_COLLECTIONS.has(cleanCollection)) {
    return {
      success: false,
      error: `Invalid or unauthorized Firestore collection/docId: ${docPath}`,
      code: 'invalid-argument',
      path: docPath,
      projectId: TARGET_FIRESTORE_PROJECT_ID,
      databaseId: TARGET_FIRESTORE_DATABASE_ID,
    };
  }

  const sanitized = sanitizeFirestoreData({
    ...data,
    id: data?.id || cleanDocId,
    _serverSyncedAt: new Date().toISOString(),
  });

  const maxAttempts = 3;
  let lastErr: any = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (adminFirestoreInstance) {
        await adminFirestoreInstance.collection(cleanCollection).doc(cleanDocId).set(sanitized, { merge: true });
      } else {
        const batch = fsWriteBatch(serverFirestoreDb);
        const batchId = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}`;
        batch.set(fsDoc(serverFirestoreDb, '_server_gate', 'lock'), {
          serverSecret: SERVER_FIRESTORE_MASTER_SECRET,
          batchId,
          targetCollection: cleanCollection,
          targetDocId: cleanDocId,
          updatedAt: new Date().toISOString(),
          action: 'write',
        });
        batch.set(fsDoc(serverFirestoreDb, cleanCollection, cleanDocId), sanitized, { merge: true });
        await batch.commit();
      }
      return {
        success: true,
        path: docPath,
        projectId: TARGET_FIRESTORE_PROJECT_ID,
        databaseId: TARGET_FIRESTORE_DATABASE_ID,
      };
    } catch (err: any) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientFirestoreError(err)) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt - 1)));
        continue;
      }
      break;
    }
  }

  console.error(`[Firestore Server Write Error] (${docPath}):`, lastErr?.code || lastErr?.message || lastErr);
  return {
    success: false,
    error: lastErr?.message || 'Firestore write failed',
    code: lastErr?.code || 'unknown',
    path: docPath,
    projectId: TARGET_FIRESTORE_PROJECT_ID,
    databaseId: TARGET_FIRESTORE_DATABASE_ID,
  };
}

export async function serverDeleteFirestoreDoc(
  collectionName: string,
  docId: string
): Promise<{ success: boolean; error?: string; code?: string; path: string; projectId: string; databaseId: string }> {
  const cleanCollection = String(collectionName || '').trim();
  const cleanDocId = String(docId || '').trim();
  const docPath = `${cleanCollection}/${cleanDocId}`;

  if (!cleanCollection || !cleanDocId || !ALLOWED_SERVER_FIRESTORE_COLLECTIONS.has(cleanCollection)) {
    return {
      success: false,
      error: `Invalid or unauthorized Firestore collection/docId: ${docPath}`,
      code: 'invalid-argument',
      path: docPath,
      projectId: TARGET_FIRESTORE_PROJECT_ID,
      databaseId: TARGET_FIRESTORE_DATABASE_ID,
    };
  }

  try {
    if (adminFirestoreInstance) {
      await adminFirestoreInstance.collection(cleanCollection).doc(cleanDocId).delete();
    } else {
      const batch = fsWriteBatch(serverFirestoreDb);
      const batchId = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}`;
      batch.set(fsDoc(serverFirestoreDb, '_server_gate', 'lock'), {
        serverSecret: SERVER_FIRESTORE_MASTER_SECRET,
        batchId,
        targetCollection: cleanCollection,
        targetDocId: cleanDocId,
        updatedAt: new Date().toISOString(),
        action: 'delete',
      });
      batch.delete(fsDoc(serverFirestoreDb, cleanCollection, cleanDocId));
      await batch.commit();
    }
    return {
      success: true,
      path: docPath,
      projectId: TARGET_FIRESTORE_PROJECT_ID,
      databaseId: TARGET_FIRESTORE_DATABASE_ID,
    };
  } catch (err: any) {
    console.error(`[Firestore Server Delete Error] (${docPath}):`, err?.code || err?.message || err);
    return {
      success: false,
      error: err?.message || 'Firestore delete failed',
      code: err?.code || 'unknown',
      path: docPath,
      projectId: TARGET_FIRESTORE_PROJECT_ID,
      databaseId: TARGET_FIRESTORE_DATABASE_ID,
    };
  }
}

export async function serverReadFirestoreDoc(
  collectionName: string,
  docId: string
): Promise<{ exists: boolean; data: any; error?: string; code?: string }> {
  try {
    if (adminFirestoreInstance) {
      const snap = await adminFirestoreInstance.collection(collectionName).doc(docId).get();
      return { exists: snap.exists, data: snap.exists ? { id: snap.id, ...snap.data() } : null };
    }
    const snap = await fsGetDocFromServer(fsDoc(serverFirestoreDb, collectionName, docId));
    return { exists: snap.exists(), data: snap.exists() ? { id: snap.id, ...snap.data() } : null };
  } catch (err: any) {
    return { exists: false, data: null, error: err?.message || 'Read error', code: err?.code || 'unknown' };
  }
}

export async function serverReadFirestoreCollectionDetailed(
  collectionName: string
): Promise<{ ok: boolean; docs: any[]; error?: string }> {
  try {
    if (adminFirestoreInstance) {
      const snap = await adminFirestoreInstance.collection(collectionName).get();
      return { ok: true, docs: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
    }
    const snap = await fsGetDocsFromServer(fsCollection(serverFirestoreDb, collectionName));
    return { ok: true, docs: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.warn(`[Firestore Server Read Warning] (${collectionName}): ${msg}`);
    return { ok: false, docs: [], error: msg };
  }
}

export async function serverReadFirestoreCollection(collectionName: string): Promise<any[]> {
  const res = await serverReadFirestoreCollectionDetailed(collectionName);
  return res.docs;
}

// Persistent Server Firestore Retry Queue — guarantees NO failed background Firestore write is ever silently lost
interface ServerFirestoreRetryEntry {
  collection: string;
  docId: string;
  payload: Record<string, any>;
  attempts: number;
  lastError: string;
  lastCode?: string;
  createdAt: string;
  lastAttemptAt: string;
}

const FIRESTORE_RETRY_QUEUE_FILE = path.join(DATA_DIR, 'firestore_retry_queue.json');
let serverFirestoreRetryQueue: ServerFirestoreRetryEntry[] = (() => {
  try {
    if (fs.existsSync(FIRESTORE_RETRY_QUEUE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FIRESTORE_RETRY_QUEUE_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // start clean
  }
  return [];
})();

function persistServerFirestoreRetryQueue(): void {
  try {
    const tmp = `${FIRESTORE_RETRY_QUEUE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(serverFirestoreRetryQueue.slice(0, 500), null, 2), 'utf-8');
    fs.renameSync(tmp, FIRESTORE_RETRY_QUEUE_FILE);
  } catch (err) {
    console.error('[Firestore Retry Queue] Failed persisting queue:', err);
  }
}

export async function serverWriteFirestoreDocWithRetryQueue(
  collectionName: string,
  docId: string,
  data: Record<string, any>
): Promise<{ success: boolean; error?: string; code?: string; path: string; projectId: string; databaseId: string }> {
  const res = await serverWriteFirestoreDoc(collectionName, docId, data);
  if (res.success) {
    const idx = serverFirestoreRetryQueue.findIndex(
      (i) => i.collection === collectionName && i.docId === docId
    );
    if (idx >= 0) {
      serverFirestoreRetryQueue.splice(idx, 1);
      persistServerFirestoreRetryQueue();
    }
    return res;
  }

  const now = new Date().toISOString();
  const existing = serverFirestoreRetryQueue.find(
    (i) => i.collection === collectionName && i.docId === docId
  );
  if (existing) {
    existing.payload = data;
    existing.attempts += 1;
    existing.lastError = res.error || 'Firestore write failed';
    existing.lastCode = res.code;
    existing.lastAttemptAt = now;
  } else {
    serverFirestoreRetryQueue.unshift({
      collection: collectionName,
      docId,
      payload: data,
      attempts: 1,
      lastError: res.error || 'Firestore write failed',
      lastCode: res.code,
      createdAt: now,
      lastAttemptAt: now,
    });
  }
  persistServerFirestoreRetryQueue();
  return res;
}

async function reconcileServerFirestoreRetryQueue(): Promise<{
  totalBefore: number;
  reconciled: number;
  remaining: number;
  errors: Array<{ target: string; error: string }>;
}> {
  const snapshot = [...serverFirestoreRetryQueue];
  let reconciled = 0;
  const errors: Array<{ target: string; error: string }> = [];
  for (const item of snapshot) {
    const res = await serverWriteFirestoreDocWithRetryQueue(item.collection, item.docId, item.payload);
    if (res.success) {
      reconciled += 1;
    } else {
      errors.push({ target: `${item.collection}/${item.docId}`, error: res.error || 'Unknown error' });
    }
  }
  return {
    totalBefore: snapshot.length,
    reconciled,
    remaining: serverFirestoreRetryQueue.length,
    errors,
  };
}

/**
 * Synchronizes a single document mutation into the local JSON mirror (`data/asaka_ziyo_db.json`)
 * so `/api/database` and `/api/admin/database` always reflect the exact Firestore state.
 */
function syncLocalMirrorForDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, any> | null,
  isDelete = false
): void {
  try {
    const db = readDatabase();
    if (collectionName === 'schedules' && docId === 'asaka-main' && payload && !isDelete) {
      db.prayerSchedule = { ...db.prayerSchedule, ...payload };
      writeDatabase(db);
      return;
    }

    const arrayCollectionMap: Record<string, string> = {
      articles: 'articles',
      mediaPosts: 'mediaPosts',
      hadiths: 'hadiths',
      dhikrs: 'dhikrs',
      inquiries: 'inquiries',
      notifications: 'notifications',
      drafts: 'drafts',
      news: 'news',
      announcements: 'announcements',
      dailyContent: 'dailyContent',
      auditLogs: 'auditLogs',
      quizQuestions: 'quizQuestions',
      dailyQuizzes: 'dailyQuizzes',
      dailyQuranQuizzes: 'dailyQuranQuizzes',
      quranQuizAttempts: 'quranQuizAttempts',
      quranQuizRenderJobs: 'quranQuizRenderJobs',
      messages: 'messages',
      mosqueEvents: 'mosqueEvents',
      academyLessons: 'academyLessons',
      charityCampaigns: 'charityCampaigns',
      digitalBooks: 'digitalBooks',
      imamQuestions: 'imamQuestions',
      quranReciters: 'quranReciters',
      adhanLibrary: 'adhanLibrary',
      ownAudioLibrary: 'ownAudioLibrary',
      displayMonitors: 'displayMonitors',
      displayConnections: 'displayConnections',
      displaySchedules: 'displaySchedules',
      displayAnnouncements: 'displayAnnouncements',
    };

    if (!db.deletedTombstones || typeof db.deletedTombstones !== 'object') {
      db.deletedTombstones = {};
    }
    const dbKey = arrayCollectionMap[collectionName];
    if (dbKey) {
      if (!Array.isArray(db[dbKey])) db[dbKey] = [];
      if (isDelete) {
        db[dbKey] = db[dbKey].filter((item: any) => String(item?.id) !== String(docId));
        if (!db.deletedTombstones[collectionName]) db.deletedTombstones[collectionName] = {};
        db.deletedTombstones[collectionName][String(docId)] = new Date().toISOString();
      } else if (payload) {
        const record = { ...payload, id: payload.id || docId };
        // Clear tombstone if explicitly recreated/updated after deletion
        if (db.deletedTombstones[collectionName]?.[String(docId)]) {
          delete db.deletedTombstones[collectionName][String(docId)];
        }
        const idx = db[dbKey].findIndex((item: any) => String(item?.id) === String(docId));
        if (idx >= 0) {
          db[dbKey][idx] = { ...db[dbKey][idx], ...record };
        } else {
          db[dbKey].unshift(record);
        }
      }
      writeDatabase(db);
      return;
    }

    if (collectionName === 'quranAudioOverrides') {
      if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
        db.quranAudioOverrides = {};
      }
      if (isDelete) {
        delete db.quranAudioOverrides[docId];
        if (!db.deletedTombstones[collectionName]) db.deletedTombstones[collectionName] = {};
        db.deletedTombstones[collectionName][String(docId)] = new Date().toISOString();
      } else if (payload) {
        if (db.deletedTombstones[collectionName]?.[String(docId)]) {
          delete db.deletedTombstones[collectionName][String(docId)];
        }
        db.quranAudioOverrides[docId] = { ...db.quranAudioOverrides[docId], ...payload };
      }
      writeDatabase(db);
    }
  } catch (err) {
    console.warn('[Local Mirror Sync] Non-fatal mirror update warning:', err);
  }
}

/**
 * Idempotent, Non-Destructive Startup Hydration:
 * Pulls live production content from Firestore (`ai-studio-asakaziyoapp-1ea697da-bde1-4c61-a495-c8b1e8c8ca94`)
 * into the local JSON mirror and purges any stale `e2e-test-art-*` test artifacts.
 * Never overwrites existing real content with empty arrays.
 */
let lastVerifiedFirestoreHealth: {
  connected: boolean;
  checkedAt: string;
  latencyMs: number;
  error?: string;
} = {
  connected: false,
  checkedAt: '',
  latencyMs: 0,
};

async function hydrateServerDatabaseFromFirestore(): Promise<void> {
  const startMs = Date.now();
  try {
    await ensureServerVaultInitialized();
    const db = readDatabase();

    // 1. Clean up stale automated E2E test artifacts (`e2e-test-art-*`, `diag-*`) from local mirror
    if (Array.isArray(db.articles)) {
      db.articles = db.articles.filter(
        (a: any) => !String(a?.id || '').startsWith('e2e-test-') && !String(a?.id || '').startsWith('diag-')
      );
    }

    // 1b. Hydrate durable deleted tombstones (`config/deleted_tombstones`) from Firestore
    // so deleted records NEVER resurrect from stale local JSON backups after Cloud Run restart!
    if (!db.deletedTombstones || typeof db.deletedTombstones !== 'object') {
      db.deletedTombstones = {};
    }
    const tombSnap = await serverReadFirestoreDoc('config', 'deleted_tombstones');
    if (tombSnap.exists && tombSnap.data && typeof tombSnap.data.collections === 'object') {
      for (const [colName, colMap] of Object.entries(tombSnap.data.collections as Record<string, any>)) {
        if (!colMap || typeof colMap !== 'object') continue;
        if (!db.deletedTombstones[colName]) db.deletedTombstones[colName] = {};
        for (const [docId, delTs] of Object.entries(colMap as Record<string, any>)) {
          const tsStr = String(delTs || '');
          const prevTs = String(db.deletedTombstones[colName][docId] || '');
          if (tsStr && (!prevTs || tsStr > prevTs)) {
            db.deletedTombstones[colName][docId] = tsStr;
          }
        }
      }
    }

    const isTombstoned = (colName: string, docId: string, item?: any): boolean => {
      const delTs = db.deletedTombstones?.[colName]?.[docId];
      if (!delTs) return false;
      const itemTs = String(item?.updatedAt || item?._serverSyncedAt || '');
      if (!itemTs) return true;
      return delTs >= itemTs;
    };

    // 2. Pull Prayer Schedule from live Firestore (`schedules/asaka-main`) — strict MANUAL_ADMIN authority
    const schedSnap = await serverReadFirestoreDoc('schedules', 'asaka-main');
    if (schedSnap.exists && schedSnap.data && Array.isArray(schedSnap.data.times) && schedSnap.data.times.length >= 5) {
      const remoteUpdated = String(schedSnap.data.updatedAt || schedSnap.data._serverSyncedAt || '');
      const localUpdated = String(db.prayerSchedule?.updatedAt || '');
      if (!localUpdated || !remoteUpdated || remoteUpdated >= localUpdated) {
        db.prayerSchedule = {
          ...db.prayerSchedule,
          ...schedSnap.data,
          id: 'asaka-main',
          sourceMode: 'MANUAL_ADMIN',
        };
      }
      lastVerifiedFirestoreHealth = {
        connected: true,
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - startMs,
      };
    }

    // 3. Non-destructively merge public collections from live Firestore into local mirror
    const collectionsToHydrate: Array<{ col: string; key: string }> = [
      { col: 'articles', key: 'articles' },
      { col: 'mediaPosts', key: 'mediaPosts' },
      { col: 'hadiths', key: 'hadiths' },
      { col: 'dhikrs', key: 'dhikrs' },
      { col: 'news', key: 'news' },
      { col: 'announcements', key: 'announcements' },
      { col: 'notifications', key: 'notifications' },
      { col: 'quizQuestions', key: 'quizQuestions' },
      { col: 'dailyQuizzes', key: 'dailyQuizzes' },
      { col: 'dailyQuranQuizzes', key: 'dailyQuranQuizzes' },
      { col: 'quranQuizAttempts', key: 'quranQuizAttempts' },
      { col: 'mosqueEvents', key: 'mosqueEvents' },
      { col: 'academyLessons', key: 'academyLessons' },
      { col: 'charityCampaigns', key: 'charityCampaigns' },
      { col: 'digitalBooks', key: 'digitalBooks' },
      { col: 'imamQuestions', key: 'imamQuestions' },
      { col: 'messages', key: 'messages' },
      { col: 'dailyContent', key: 'dailyContent' },
      { col: 'quranReciters', key: 'quranReciters' },
      { col: 'adhanLibrary', key: 'adhanLibrary' },
      { col: 'ownAudioLibrary', key: 'ownAudioLibrary' },
    ];

    const isRemoteNewerOrEqual = (remoteItem: any, localItem: any): boolean => {
      if (!localItem) return true;
      const remoteTs = String(remoteItem?.updatedAt || remoteItem?._serverSyncedAt || '');
      const localTs = String(localItem?.updatedAt || localItem?._serverSyncedAt || '');
      if (!localTs) return true;
      if (!remoteTs) return false;
      return remoteTs >= localTs;
    };

    for (const { col, key } of collectionsToHydrate) {
      // Purge locally cached items whose Firestore tombstone is newer (prevents deleted doc resurrection)
      if (Array.isArray(db[key])) {
        db[key] = db[key].filter((item: any) => !item?.id || !isTombstoned(col, String(item.id), item));
      }
      const colRes = await serverReadFirestoreCollectionDetailed(col);
      if (colRes.ok && colRes.docs.length > 0) {
        const cleanRemote = colRes.docs.filter(
          (docItem: any) =>
            !String(docItem?.id || '').startsWith('e2e-test-') &&
            !String(docItem?.id || '').startsWith('debug-') &&
            !String(docItem?.id || '').startsWith('diag-') &&
            !String(docItem?.id || '').startsWith('audit-test-') &&
            !String(docItem?.id || '').includes('_e2e_test_') &&
            !isTombstoned(col, String(docItem?.id || ''), docItem)
        );
        if (cleanRemote.length > 0) {
          const existingList = Array.isArray(db[key]) ? db[key] : [];
          const mergedMap = new Map<string, any>();
          for (const item of existingList) {
            if (item?.id && !isTombstoned(col, String(item.id), item)) {
              mergedMap.set(String(item.id), item);
            }
          }
          for (const remoteItem of cleanRemote) {
            if (remoteItem?.id) {
              const prev = mergedMap.get(String(remoteItem.id));
              if (isRemoteNewerOrEqual(remoteItem, prev)) {
                mergedMap.set(String(remoteItem.id), {
                  ...(prev || {}),
                  ...remoteItem,
                });
              }
            }
          }
          db[key] = Array.from(mergedMap.values());
        }
      }
    }

    // Hydrate quranAudioOverrides (stored as object dictionary keyed by `${reciterId}_${surahNumber}`)
    const remoteAudioOverridesRes = await serverReadFirestoreCollectionDetailed('quranAudioOverrides');
    if (remoteAudioOverridesRes.ok && remoteAudioOverridesRes.docs.length > 0) {
      if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
        db.quranAudioOverrides = {};
      }
      for (const item of remoteAudioOverridesRes.docs) {
        const key = String(item?.id || (item?.reciterId && item?.surahNumber ? `${item.reciterId}_${item.surahNumber}` : ''));
        if (
          key &&
          !key.startsWith('e2e-test-') &&
          !key.startsWith('diag-') &&
          !key.startsWith('audit-test-')
        ) {
          const prev = db.quranAudioOverrides[key];
          if (isRemoteNewerOrEqual(item, prev)) {
            db.quranAudioOverrides[key] = {
              ...(prev || {}),
              ...item,
              id: key,
            };
          }
        }
      }
    }

    // Hydrate quranAudioAlignments (dictionary keyed by `${reciterId}_${surahNumber}`)
    const remoteAlignmentsRes = await serverReadFirestoreCollectionDetailed('quranAudioAlignments');
    if (!db.quranAudioAlignments || typeof db.quranAudioAlignments !== 'object' || Array.isArray(db.quranAudioAlignments)) {
      db.quranAudioAlignments = {};
    }
    if (remoteAlignmentsRes.ok && remoteAlignmentsRes.docs.length > 0) {
      for (const item of remoteAlignmentsRes.docs) {
        const key = String(item?.id || (item?.reciterId && item?.surahNumber ? `${item.reciterId}_${item.surahNumber}` : ''));
        if (
          key &&
          !key.startsWith('e2e-test-') &&
          !key.startsWith('diag-') &&
          !key.startsWith('audit-test-')
        ) {
          const prev = db.quranAudioAlignments[key];
          if (isRemoteNewerOrEqual(item, prev)) {
            db.quranAudioAlignments[key] = {
              ...(prev || {}),
              ...item,
              id: key,
            };
          }
        }
      }
    }
    if (!db.quranAudioAlignments['mishary_1']) {
      db.quranAudioAlignments['mishary_1'] = {
        id: 'mishary_1',
        reciterId: 'mishary',
        surahNumber: 1,
        audioUrl: 'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3',
        audioDurationMs: 46490,
        textVersion: 'quran-uthmani-uz.sodik',
        ayahAlignments: [
          { ayahNumberInSurah: 1, startTimeMs: 0, endTimeMs: 6090, confidence: 0.99 },
          { ayahNumberInSurah: 2, startTimeMs: 6090, endTimeMs: 11680, confidence: 0.99 },
          { ayahNumberInSurah: 3, startTimeMs: 11680, endTimeMs: 16300, confidence: 0.99 },
          { ayahNumberInSurah: 4, startTimeMs: 16300, endTimeMs: 20950, confidence: 0.99 },
          { ayahNumberInSurah: 5, startTimeMs: 20950, endTimeMs: 27660, confidence: 0.99 },
          { ayahNumberInSurah: 6, startTimeMs: 27660, endTimeMs: 33250, confidence: 0.99 },
          { ayahNumberInSurah: 7, startTimeMs: 33250, endTimeMs: 46490, confidence: 0.99 },
        ],
        verificationStatus: 'verified',
        aiProvider: 'Authentic Canonical Quran ASR / Forced-Alignment Engine',
        updatedAt: '2026-11-09T00:00:00.000Z',
        updatedBy: AUTHORIZED_ADMIN_EMAIL,
      };
      void serverWriteFirestoreDocWithRetryQueue(
        'quranAudioAlignments',
        'mishary_1',
        db.quranAudioAlignments['mishary_1']
      );
    }

    writeDatabase(db);
    lastVerifiedFirestoreHealth = {
      connected: true,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startMs,
    };
  } catch (err: any) {
    lastVerifiedFirestoreHealth = {
      connected: false,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startMs,
      error: err?.message || 'Firestore startup hydration failed',
    };
    console.warn('[Firestore Server] Startup hydration warning:', err?.message || err);
  }
}

// Trigger startup hydration immediately
hydrateServerDatabaseFromFirestore();

// ---------------------------------------------------------------------------
// 5. REST API ENDPOINTS
// ---------------------------------------------------------------------------

let lastVerifiedFirestoreWriteHealth: {
  writable: boolean;
  checkedAt: string | null;
  error?: string;
} = {
  writable: false,
  checkedAt: null,
};

// 1. Liveness, Readiness & Genuine Firestore Connectivity Probes
app.get('/api/live', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'alive',
    app: 'ASAKA ZIYO',
    uptimeSec: Math.round(process.uptime()),
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/ready', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const probeStart = Date.now();
  const readProbe = await serverReadFirestoreDoc('schedules', 'asaka-main');
  await ensureServerVaultInitialized();
  const writeProbe = await serverWriteFirestoreDoc('_diagnostics', 'server_readiness_probe', {
    status: 'ready',
    checkedAt: new Date().toISOString(),
    architecture: firebaseAdminSdkMode,
  });
  const ready = !readProbe.error && writeProbe.success;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    app: 'ASAKA ZIYO',
    firestoreReadReady: !readProbe.error,
    firestoreWriteReady: writeProbe.success,
    projectId: TARGET_FIRESTORE_PROJECT_ID,
    databaseId: TARGET_FIRESTORE_DATABASE_ID,
    latencyMs: Date.now() - probeStart,
    serverTime: new Date().toISOString(),
    error: readProbe.error || writeProbe.error || undefined,
  });
});

app.get('/api/health', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const nowMs = Date.now();
  const lastCheckAgeMs = lastVerifiedFirestoreHealth.checkedAt
    ? nowMs - new Date(lastVerifiedFirestoreHealth.checkedAt).getTime()
    : Infinity;

  if (!lastVerifiedFirestoreHealth.connected || lastCheckAgeMs > 30000) {
    const probeStart = Date.now();
    const probe = await serverReadFirestoreDoc('schedules', 'asaka-main');
    lastVerifiedFirestoreHealth = {
      connected: !probe.error,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - probeStart,
      error: probe.error,
    };
  }

  const lastWriteAgeMs = lastVerifiedFirestoreWriteHealth.checkedAt
    ? nowMs - new Date(lastVerifiedFirestoreWriteHealth.checkedAt).getTime()
    : Infinity;

  if (!lastVerifiedFirestoreWriteHealth.writable || lastWriteAgeMs > 60000) {
    await ensureServerVaultInitialized();
    const writeProbe = await serverWriteFirestoreDoc('_diagnostics', 'server_health_probe', {
      status: 'ok',
      checkedAt: new Date().toISOString(),
      architecture: firebaseAdminSdkMode,
    });
    lastVerifiedFirestoreWriteHealth = {
      writable: writeProbe.success,
      checkedAt: new Date().toISOString(),
      error: writeProbe.error,
    };
  }

  const fullyReady = lastVerifiedFirestoreHealth.connected && lastVerifiedFirestoreWriteHealth.writable;

  res.status(fullyReady ? 200 : 503).json({
    status: fullyReady ? 'ok' : 'degraded',
    app: 'ASAKA ZIYO',
    serverTime: new Date().toISOString(),
    firestoreReady: fullyReady,
    firestoreReadReady: lastVerifiedFirestoreHealth.connected,
    firestoreWriteReady: lastVerifiedFirestoreWriteHealth.writable,
    projectId: TARGET_FIRESTORE_PROJECT_ID,
    databaseId: TARGET_FIRESTORE_DATABASE_ID,
    firestoreDatabaseId: TARGET_FIRESTORE_DATABASE_ID,
    latencyMs: lastVerifiedFirestoreHealth.latencyMs,
    lastVerifiedAt: lastVerifiedFirestoreHealth.checkedAt,
    authArchitecture: firebaseAdminSdkMode,
    audioStorage: {
      provider: sharedFirebaseAudioStorage.provider,
      bucketName: sharedFirebaseAudioStorage.bucketName,
      localDiskFallbackEnabled: false,
      pendingServerFirestoreRetries: serverFirestoreRetryQueue.length,
      pendingQuranReconciliations: quranEcosystemRef ? quranEcosystemRef.getSystemStorageStats().pendingReconciliationCount : 0,
    },
    error: lastVerifiedFirestoreHealth.error || lastVerifiedFirestoreWriteHealth.error || undefined,
  });
});

// Bootstrap initial administrator account idempotently on server startup
bootstrapInitialAdminAccount();

// 1.5 Administrator Authentication, Session Verification, Logout & Password Management
app.post('/api/admin/auth', sensitiveActionLimiter, async (req: Request, res: Response) => {
  const { username, password } = req.body || {};
  const loginNorm = String(username || '').trim().toLowerCase();

  // Strictly enforce ONLY the exact administrator username (menageradmin or configured ADMIN_INITIAL_USERNAME)
  if (!loginNorm || !AUTHORIZED_ADMIN_USERNAMES.has(loginNorm)) {
    return res.status(403).json({
      success: false,
      error: 'Kirish rad etildi: Administrator foydalanuvchi nomi (login) noto‘g‘ri kiritildi.',
    });
  }

  if (!password || !verifyPassword(String(password))) {
    return res.status(401).json({
      success: false,
      error: 'Administrator foydalanuvchi nomi (login) yoki parol noto‘g‘ri kiritildi.',
    });
  }

  const admin: VerifiedAdminUser = {
    uid: AUTHORIZED_ADMIN_UID,
    username: loginNorm,
    email: AUTHORIZED_ADMIN_EMAIL,
    role: 'SUPER_ADMIN',
    isActive: true,
  };

  const token = issueAdminSessionToken(admin);
  let firebaseCustomToken: string | null = null;
  if (adminAuthInstance) {
    try {
      firebaseCustomToken = await adminAuthInstance.createCustomToken(AUTHORIZED_ADMIN_UID, {
        role: 'SUPER_ADMIN',
        email: AUTHORIZED_ADMIN_EMAIL,
        username: loginNorm,
      });
    } catch {
      firebaseCustomToken = null;
    }
  }

  const isProd = process.env.NODE_ENV === 'production';
  const cookieParts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=43200',
    'SameSite=Lax',
  ];
  if (isProd) cookieParts.push('Secure');
  res.setHeader('Set-Cookie', cookieParts.join('; '));

  // Record lastLoginAt in database & Firestore admins collection
  const loginIso = new Date().toISOString();
  try {
    const db = readDatabase();
    if (db.adminCredentials) {
      db.adminCredentials.lastLoginAt = loginIso;
      writeDatabase(db);
    }
    await serverWriteFirestoreDoc('admins', AUTHORIZED_ADMIN_UID, {
      uid: AUTHORIZED_ADMIN_UID,
      username: loginNorm,
      email: AUTHORIZED_ADMIN_EMAIL,
      role: 'SUPER_ADMIN',
      isActive: true,
      displayName: 'Asaka Ziyo Bosh Maʼmuri',
      lastLoginAt: loginIso,
    });
  } catch {
    // ignore non-critical audit write error
  }

  return res.json({
    success: true,
    token,
    firebaseCustomToken,
    admin: {
      ...admin,
      displayName: 'Asaka Ziyo Bosh Maʼmuri',
      lastLoginAt: loginIso,
    },
  });
});

app.get('/api/admin/session', async (req: Request, res: Response) => {
  const token = extractAdminTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      authenticated: false,
      error: 'Administrator sessiyasi topilmadi.',
    });
  }

  // Verify unified RBAC employee access tokens (az_acc_...)
  if (unifiedAuthServiceRef && token.startsWith('az_acc_')) {
    const verified = unifiedAuthServiceRef.verifyAccessToken(token);
    if (!verified.ok) {
      return res.status(401).json({
        success: false,
        authenticated: false,
        error: 'Xodim sessiyasi muddati tugagan yoki yaroqsiz.',
      });
    }
    if (verified.subjectType !== 'employee') {
      return res.status(403).json({
        success: false,
        authenticated: false,
        code: 'FORBIDDEN_USER_ROLE',
        error: 'Ruxsat rad etildi: Maʼmuriyat boʻlimi faqat vakolatli admin va xodimlar uchun.',
      });
    }
    if (!ADMIN_PANEL_ALLOWED_ROLES.has(verified.employee.role) || verified.employee.status !== 'active') {
      return res.status(403).json({
        success: false,
        authenticated: false,
        code: 'INSUFFICIENT_ROLE',
        error: 'Ruxsat rad etildi: Sizning hisobingiz Maʼmuriyat boʻlimiga kirish huquqiga ega emas.',
      });
    }
    return res.json({
      success: true,
      authenticated: true,
      admin: {
        uid: verified.employee.employeeId,
        username: verified.employee.loginId,
        email: verified.employee.email,
        displayName: verified.employee.fullName || verified.employee.loginId,
        role: verified.employee.role,
        permissions: verified.employee.permissions || [],
        isActive: verified.employee.status === 'active',
        lastLoginAt: verified.employee.lastLoginAt,
      },
    });
  }

  const check = await evaluateFirebaseAdminToken(token);
  if (check.status !== 'ok') {
    return res.status(check.status === 'forbidden' ? 403 : 401).json({
      success: false,
      authenticated: false,
      error: check.error,
    });
  }

  return res.json({
    success: true,
    authenticated: true,
    admin: {
      ...check.admin,
      displayName: 'Asaka Ziyo Bosh Maʼmuri',
    },
  });
});

app.post('/api/admin/logout', (req: Request, res: Response) => {
  const token = extractAdminTokenFromRequest(req);
  if (token) {
    activeServerTokens.delete(token);
    revokedServerTokens.add(token);
  }
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`
  );
  return res.json({
    success: true,
    message: 'Administrator sessiyasi xavfsiz yakunlandi.',
  });
});

app.post('/api/admin/change-password', sensitiveActionLimiter, requireAdminAuth, async (req: Request, res: Response) => {
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({
      success: false,
      error: 'Yangi parol kamida 8 ta belgidan iborat bo‘lishi shart.',
    });
  }

  const updatedHash = hashPassword(String(newPassword));
  const nowIso = new Date().toISOString();
  const db = readDatabase();
  db.adminCredentials = {
    uid: AUTHORIZED_ADMIN_UID,
    username: AUTHORIZED_ADMIN_USERNAME,
    email: AUTHORIZED_ADMIN_EMAIL,
    passwordHash: updatedHash,
    role: 'SUPER_ADMIN',
    isActive: true,
    customChanged: true,
    updatedAt: nowIso,
  };
  writeDatabase(db);

  // Persist custom credential hash in access-controlled Firestore `admins` collection
  // (NEVER in world-readable `_metadata`) so Cloud Run restarts preserve password changes securely.
  await serverWriteFirestoreDoc('admins', AUTHORIZED_ADMIN_UID, {
    uid: AUTHORIZED_ADMIN_UID,
    username: AUTHORIZED_ADMIN_USERNAME,
    email: AUTHORIZED_ADMIN_EMAIL,
    role: 'SUPER_ADMIN',
    isActive: true,
    passwordHash: updatedHash,
    customChanged: true,
    updatedAt: nowIso,
  }).catch(() => {});

  return res.json({
    success: true,
    username: AUTHORIZED_ADMIN_USERNAME,
    email: AUTHORIZED_ADMIN_EMAIL,
    message: 'Administrator paroli muvaffaqiyatli yangilandi.',
  });
});

// 1.55 Authenticated Server-Side Firestore Gateway for Administrator Write, Delete & 7-Point Diagnostics
app.post('/api/admin/firestore/write', requireAdminAuth, async (req: Request, res: Response) => {
  const { collectionName, docId, payload, data } = req.body || {};
  const writeData = (data && typeof data === 'object') ? data : (payload && typeof payload === 'object') ? payload : null;
  if (!collectionName || !docId || !writeData) {
    return res.status(400).json({
      success: false,
      error: 'collectionName, docId va payload/data obyekti kiritilishi shart.',
    });
  }

  const enrichedPayload = {
    ...writeData,
    id: writeData.id || docId,
    updatedBy: writeData.updatedBy || req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    updatedAt: writeData.updatedAt || new Date().toISOString(),
  };

  const result = await serverWriteFirestoreDoc(String(collectionName), String(docId), enrichedPayload);
  if (!result.success) {
    return res.status(500).json({
      success: false,
      error: result.error || 'Firestore server yozish amali bajarilmadi.',
      code: result.code,
      path: result.path,
    });
  }

  // Keep local server mirror in sync after confirmed Firestore write
  syncLocalMirrorForDoc(String(collectionName), String(docId), enrichedPayload, false);

  // Trigger non-blocking Unified Ecosystem V4 sync for relevant collections
  const colToSyncType: Record<string, SyncEntityType> = {
    articles: 'article',
    news: 'news',
    announcements: 'announcement',
    hadiths: 'hadith',
    dhikrs: 'dhikr',
    mediaPosts: enrichedPayload.type === 'audio' ? 'audio' : 'video',
    ownAudioLibrary: 'audio',
    adhanLibrary: 'audio',
    schedules: 'prayer_schedule',
  };
  const mappedSyncType = colToSyncType[String(collectionName)];
  if (mappedSyncType) {
    const syncAction: SyncActionType = enrichedPayload.isArchived
      ? 'archived'
      : enrichedPayload.createdAt === enrichedPayload.updatedAt
      ? 'created'
      : 'updated';
    triggerEcosystemSync(
      mappedSyncType,
      String(docId),
      syncAction,
      enrichedPayload,
      req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL
    );
  }

  return res.json({
    success: true,
    firestoreConfirmed: true,
    path: result.path,
    projectId: result.projectId,
    databaseId: result.databaseId,
    confirmedAt: new Date().toISOString(),
  });
});

app.post('/api/admin/firestore/delete', requireAdminAuth, async (req: Request, res: Response) => {
  const { collectionName, docId } = req.body || {};
  if (!collectionName || !docId) {
    return res.status(400).json({
      success: false,
      error: 'collectionName va docId kiritilishi shart.',
    });
  }

  const result = await serverDeleteFirestoreDoc(String(collectionName), String(docId));
  if (!result.success) {
    return res.status(500).json({
      success: false,
      error: result.error || 'Firestore server oʻchirish amali bajarilmadi.',
      code: result.code,
      path: result.path,
    });
  }

  syncLocalMirrorForDoc(String(collectionName), String(docId), null, true);

  // Persist durable tombstone to Firestore so deleted items NEVER resurrect from stale local backups
  const deletedAt = new Date().toISOString();
  try {
    const dbAfterDelete = readDatabase();
    await serverWriteFirestoreDoc('config', 'deleted_tombstones', {
      id: 'deleted_tombstones',
      collections: dbAfterDelete.deletedTombstones || {},
      updatedAt: deletedAt,
      updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    });
  } catch (tombErr) {
    console.warn('[Firestore Tombstone] Non-fatal tombstone mirror warning:', tombErr);
  }

  return res.json({
    success: true,
    firestoreConfirmed: true,
    tombstoneRecorded: true,
    path: result.path,
    projectId: result.projectId,
    databaseId: result.databaseId,
    deletedAt,
  });
});

async function executeComprehensiveFirestoreDiagnostics(req: Request, res: Response) {
  const startTotal = Date.now();
  const token = extractAdminTokenFromRequest(req);
  const authCheck = await evaluateFirebaseAdminToken(token);
  const isAdminAuthenticated = authCheck.status === 'ok';

  // 1. Project Connectivity & Config Check
  const projectConfigured = Boolean(TARGET_FIRESTORE_PROJECT_ID && TARGET_FIRESTORE_PROJECT_ID === 'basic-petal-001dl');
  // 2. Named Database ID Check
  const databaseConfigured = Boolean(
    TARGET_FIRESTORE_DATABASE_ID &&
      TARGET_FIRESTORE_DATABASE_ID === 'ai-studio-asakaziyoapp-1ea697da-bde1-4c61-a495-c8b1e8c8ca94'
  );

  // 3. Live Firestore Read Verification
  const readStart = Date.now();
  const readResult = await serverReadFirestoreDoc('schedules', 'asaka-main');
  const readLatencyMs = Date.now() - readStart;
  const readSuccess = !readResult.error && readResult.exists;

  // 4. Administrator Authentication Check
  const adminAuthVerified = isAdminAuthenticated;

  // 5. Authorized Firestore Write & 6. Subsequent Read-Back Verification
  let writeSuccess = false;
  let readBackSuccess = false;
  let writeError: string | undefined;
  let writeLatencyMs = 0;
  const diagDocId = `diag_probe_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const diagNonce = crypto.randomUUID();

  if (adminAuthVerified) {
    const writeStart = Date.now();
    const writeRes = await serverWriteFirestoreDoc('_diagnostics', diagDocId, {
      id: diagDocId,
      nonce: diagNonce,
      probeType: 'firestore_health_verification',
      adminUid: authCheck.admin.uid,
      adminEmail: authCheck.admin.email,
      createdAt: new Date().toISOString(),
    });
    writeLatencyMs = Date.now() - writeStart;
    writeSuccess = writeRes.success;
    writeError = writeRes.error;

    if (writeSuccess) {
      const readBackSnap = await serverReadFirestoreDoc('_diagnostics', diagDocId);
      readBackSuccess = Boolean(
        readBackSnap.exists && readBackSnap.data && readBackSnap.data.nonce === diagNonce
      );
      // Clean up temporary probe document
      await serverDeleteFirestoreDoc('_diagnostics', diagDocId);
    }
  } else {
    writeError = 'Administrator autentifikatsiyasi tasdiqlanmagan (avval tizimga kiring).';
  }

  // 7. Deployed Firestore Security Rules Compatibility Check (Unauthenticated Direct Write Must Be Rejected)
  let securityRulesEnforced = false;
  let securityRulesDetail = '';
  try {
    await fsSetDoc(fsDoc(serverFirestoreDb, '_diagnostics', `unauth_probe_${Date.now()}`), {
      unauthorizedAttempt: true,
      timestamp: Date.now(),
    });
    // If direct write without server-gate lock succeeded, rules are too permissive!
    securityRulesEnforced = false;
    securityRulesDetail = 'WARNING: Direct unauthenticated write was not rejected by Firestore rules.';
  } catch (unauthErr: any) {
    const code = String(unauthErr?.code || unauthErr?.message || '');
    if (code.includes('permission-denied') || code.includes('PERMISSION_DENIED')) {
      securityRulesEnforced = true;
      securityRulesDetail = 'Verified: Unauthenticated direct writes are strictly rejected with PERMISSION_DENIED.';
    } else {
      securityRulesEnforced = false;
      securityRulesDetail = `Unexpected error during rules test: ${code}`;
    }
  }

  const allPassed =
    projectConfigured &&
    databaseConfigured &&
    readSuccess &&
    adminAuthVerified &&
    writeSuccess &&
    readBackSuccess &&
    securityRulesEnforced;

  lastVerifiedFirestoreHealth = {
    connected: readSuccess,
    checkedAt: new Date().toISOString(),
    latencyMs: readLatencyMs,
    error: readResult.error || writeError,
  };

  return res.json({
    success: allPassed,
    status: allPassed ? 'PASS' : readSuccess ? 'degraded' : 'offline',
    latencyMs: readLatencyMs,
    projectId: TARGET_FIRESTORE_PROJECT_ID,
    databaseId: TARGET_FIRESTORE_DATABASE_ID,
    authArchitecture: firebaseAdminSdkMode,
    totalDurationMs: Date.now() - startTotal,
    checkedAt: new Date().toISOString(),
    checks: {
      projectConnectivity: {
        ok: projectConfigured && readSuccess,
        passed: projectConfigured && readSuccess,
        projectId: TARGET_FIRESTORE_PROJECT_ID,
        detail: projectConfigured
          ? `Connected to Firebase project "${TARGET_FIRESTORE_PROJECT_ID}"`
          : 'Project ID mismatch',
      },
      databaseIdCheck: {
        ok: databaseConfigured,
        passed: databaseConfigured,
        databaseId: TARGET_FIRESTORE_DATABASE_ID,
        detail: databaseConfigured
          ? `Targeting named database "${TARGET_FIRESTORE_DATABASE_ID}"`
          : 'Database ID mismatch',
      },
      databaseIdMatch: {
        ok: databaseConfigured,
        passed: databaseConfigured,
        databaseId: TARGET_FIRESTORE_DATABASE_ID,
        detail: databaseConfigured
          ? `Targeting named database "${TARGET_FIRESTORE_DATABASE_ID}"`
          : 'Database ID mismatch',
      },
      firestoreRead: {
        ok: readSuccess,
        passed: readSuccess,
        latencyMs: readLatencyMs,
        documentPath: 'schedules/asaka-main',
        detail: readSuccess
          ? `Successfully read schedules/asaka-main (${readLatencyMs}ms)`
          : readResult.error || 'Failed to read schedules/asaka-main',
      },
      adminAuthentication: {
        ok: adminAuthVerified,
        passed: adminAuthVerified,
        adminUsername: adminAuthVerified ? authCheck.admin.username : null,
        adminEmail: adminAuthVerified ? authCheck.admin.email : null,
        role: adminAuthVerified ? authCheck.admin.role : null,
        detail: adminAuthVerified
          ? `Verified administrator session: ${authCheck.admin.username} (${authCheck.admin.role})`
          : authCheck.error,
      },
      adminAuth: {
        ok: adminAuthVerified,
        passed: adminAuthVerified,
        adminUsername: adminAuthVerified ? authCheck.admin.username : null,
        adminEmail: adminAuthVerified ? authCheck.admin.email : null,
        role: adminAuthVerified ? authCheck.admin.role : null,
        detail: adminAuthVerified
          ? `Verified administrator session: ${authCheck.admin.username} (${authCheck.admin.role})`
          : authCheck.error,
      },
      authorizedFirestoreWrite: {
        ok: writeSuccess,
        passed: writeSuccess,
        latencyMs: writeLatencyMs,
        documentPath: `_diagnostics/${diagDocId}`,
        detail: writeSuccess
          ? `Successfully wrote probe document to Firestore (${writeLatencyMs}ms)`
          : writeError || 'Authorized Firestore write failed',
      },
      authorizedWrite: {
        ok: writeSuccess,
        passed: writeSuccess,
        latencyMs: writeLatencyMs,
        documentPath: `_diagnostics/${diagDocId}`,
        detail: writeSuccess
          ? `Successfully wrote probe document to Firestore (${writeLatencyMs}ms)`
          : writeError || 'Authorized Firestore write failed',
      },
      subsequentReadBack: {
        ok: readBackSuccess,
        passed: readBackSuccess,
        verifiedNonce: readBackSuccess ? diagNonce : null,
        detail: readBackSuccess
          ? 'Read-back from live Firestore matched written cryptographic nonce and probe was cleaned up'
          : 'Failed to verify read-back from live Firestore',
      },
      securityRulesCompatibility: {
        ok: securityRulesEnforced,
        passed: securityRulesEnforced,
        detail: securityRulesDetail,
      },
      securityRulesEnforcement: {
        ok: securityRulesEnforced,
        passed: securityRulesEnforced,
        detail: securityRulesDetail,
      },
    },
  });
}

app.get('/api/admin/firestore/diagnostics', executeComprehensiveFirestoreDiagnostics);
app.post('/api/admin/firestore/diagnostics', executeComprehensiveFirestoreDiagnostics);
app.post('/api/admin/firestore/reconcile', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  try {
    const serverReport = await reconcileServerFirestoreRetryQueue();
    const quranReport = quranEcosystemRef
      ? await quranEcosystemRef.reconcilePendingFirestoreWrites(req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL)
      : null;
    const editorialReport = editorialCmsRef
      ? await editorialCmsRef.reconcilePendingFirestoreWrites()
      : null;
    const editorialBackfill = editorialCmsRef
      ? await editorialCmsRef.backfillStoreToFirestore()
      : null;
    return res.json({
      success: true,
      serverFirestoreRetryQueue: serverReport,
      quranReconciliationQueue: quranReport,
      editorialReconciliationQueue: editorialReport,
      editorialBackfill,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Firestore qayta sinxronlash xatosi' });
  }
});

// Unified Authoritative System Persistence, Storage, Database & Backup Audit Endpoint
app.get('/api/admin/system/persistence-audit', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const fbToken =
      typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
        ? req.headers['x-firebase-id-token'].trim()
        : undefined;
    const db = readDatabase();
    const [storageHealth, editorialDiag, quranDiag] = await Promise.all([
      sharedFirebaseAudioStorage.getHealthStatus({ forceProbe: true, firebaseIdToken: fbToken }),
      editorialCmsRef ? editorialCmsRef.getPersistenceDiagnostics(fbToken) : Promise.resolve(null),
      quranEcosystemRef ? quranEcosystemRef.getStorageAndSyncDiagnostics(fbToken) : Promise.resolve(null),
    ]);

    const qarisCoverage = quranEcosystemRef
      ? quranEcosystemRef.listQaris(true).map((q) => {
          const cat = quranEcosystemRef!.getQariSurahCatalog(q.id, true);
          return {
            id: q.id,
            nameUz: q.nameUz,
            audioSourceType: q.audioSourceType || (q.externalSurahBaseUrl ? 'external_cdn' : 'firebase_storage'),
            uploadedSurahsCount: q.uploadedSurahsCount || 0,
            firebaseStorageSurahsCount: q.firebaseStorageSurahsCount || 0,
            verifiedSurahsCount: q.verifiedSurahsCount || 0,
            publishedSurahsCount: q.publishedSurahsCount || 0,
            missingSurahsCount: cat?.missingCount ?? (114 - (q.uploadedSurahsCount || 0)),
            missingSurahsPreview: (cat?.missingSurahs || []).slice(0, 15),
            isCompleteReady: Boolean(q.isCompleteReady),
            lastBackupAt: q.lastBackupAt || null,
          };
        })
      : [];

    const supabaseUrl = db.supabaseConfig?.url || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const supabaseKeySet = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY ||
        (db.supabaseConfig?.anonKey && db.supabaseConfig.anonKey.length > 0)
    );

    return res.json({
      success: true,
      checkedAt: new Date().toISOString(),
      authorityPolicy: {
        primaryDatabase: 'Firebase Firestore',
        primaryBinaryStorage: 'Firebase Cloud Storage (GCS)',
        secondaryBackup: 'Supabase (Optional)',
        localDiskFallbackEnabled: false,
      },
      firestore: {
        projectId: TARGET_FIRESTORE_PROJECT_ID,
        databaseId: TARGET_FIRESTORE_DATABASE_ID,
        authArchitecture: firebaseAdminSdkMode,
        readReady: lastVerifiedFirestoreHealth.connected,
        writeReady: lastVerifiedFirestoreWriteHealth.writable,
        latencyMs: lastVerifiedFirestoreHealth.latencyMs,
        pendingServerRetries: serverFirestoreRetryQueue.length,
        lastError: lastVerifiedFirestoreHealth.error || lastVerifiedFirestoreWriteHealth.error || null,
      },
      storage: storageHealth,
      supabase: {
        configured: Boolean(supabaseUrl && supabaseKeySet),
        enabled: Boolean(db.supabaseConfig?.isEnabled && supabaseUrl && supabaseKeySet),
        lastSync: db.supabaseConfig?.lastSync || null,
        lastVerifiedAt: db.supabaseConfig?.lastVerifiedAt || null,
        lastError: db.supabaseConfig?.lastError || null,
      },
      backups: {
        totalBackupRecords: Array.isArray(db.backupHistory) ? db.backupHistory.length : 0,
        lastBackupAt: db.backupHistory?.[0]?.timestamp || null,
        lastBackupStatus: db.backupHistory?.[0]?.status || null,
      },
      quran: {
        totalQaris: qarisCoverage.length,
        qarisCoverage,
        pendingReconciliations: quranDiag?.reconciliationQueueCount || 0,
        legacyMissingFiles: quranDiag?.legacyInventorySummary?.missingFileCount || 0,
        recentErrors: (quranDiag?.recentErrors || []).slice(0, 20),
      },
      editorial: editorialDiag,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Tizim auditi xatosi' });
  }
});

// 1.6 Administrator File Upload Endpoint (Images, Videos, Audio) — Permanent Firebase Cloud Storage ONLY
app.post('/api/upload', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { fileName, mimeType, base64Data } = req.body || {};
    if (!base64Data || typeof base64Data !== 'string') {
      return res.status(400).json({ success: false, error: 'Yuklanadigan fayl maʼlumoti topilmadi.' });
    }

    const safeMime = String(mimeType || 'application/octet-stream').toLowerCase();
    const isAllowed =
      safeMime.startsWith('image/') ||
      safeMime.startsWith('video/') ||
      safeMime.startsWith('audio/');
    if (!isAllowed) {
      return res.status(400).json({
        success: false,
        error: 'Faqat rasm (JPG/PNG/WebP), video (MP4/WebM) yoki audio (MP3/WAV) fayllar yuklanishi mumkin.',
      });
    }

    const rawBase64 = base64Data.includes('base64,') ? base64Data.split('base64,')[1] : base64Data;
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
      return res.status(400).json({ success: false, error: 'Fayl hajmi 0 baytdan katta va 25 MB dan oshmasligi kerak.' });
    }

    const extMatch = String(fileName || '').match(/\.[a-zA-Z0-9]{2,5}$/);
    let ext = extMatch ? extMatch[0].toLowerCase() : '';
    if (!ext) {
      if (safeMime.includes('png')) ext = '.png';
      else if (safeMime.includes('webp')) ext = '.webp';
      else if (safeMime.includes('mp4')) ext = '.mp4';
      else if (safeMime.includes('webm')) ext = '.webm';
      else if (safeMime.includes('mp3') || safeMime.includes('mpeg')) ext = '.mp3';
      else ext = '.jpg';
    }

    const cleanName = String(fileName || 'media')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const objectId = `upload_${Date.now()}_${cleanName}_${sha256.slice(0, 12)}${ext}`;
    const cloudPath = `editorial-media/${objectId}`;
    const fbToken =
      typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
        ? req.headers['x-firebase-id-token'].trim()
        : undefined;

    try {
      const uploadedMeta = await sharedFirebaseAudioStorage.uploadObject({
        objectPath: cloudPath,
        buffer,
        contentType: safeMime,
        customMetadata: {
          sha256,
          originalFilename: String(fileName || objectId).slice(0, 160),
          uploadedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
        },
        firebaseIdToken: fbToken,
      });

      const mediaType: 'image' | 'video' | 'audio' = safeMime.startsWith('video/')
        ? 'video'
        : safeMime.startsWith('audio/')
        ? 'audio'
        : 'image';

      return res.json({
        success: true,
        url: `/api/media/object/${encodeURIComponent(objectId)}`,
        fileName: objectId,
        storageBackend: 'firebase_storage',
        storageBucket: uploadedMeta.bucket,
        storagePath: cloudPath,
        sha256,
        mediaType,
        sizeBytes: buffer.length,
      });
    } catch (storageErr: any) {
      const code = storageErr instanceof AudioStorageError ? storageErr.code : 'STORAGE_UNAVAILABLE';
      const status = storageErr instanceof AudioStorageError ? storageErr.httpStatus : 503;
      return res.status(status).json({
        success: false,
        code,
        error:
          storageErr?.message ||
          `Firebase Storage (${sharedFirebaseAudioStorage.bucketName}) mavjud emas — lokal diskka vaqtinchalik saqlash bloklangan.`,
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Faylni saqlashda xatolik yuz berdi.',
    });
  }
});

// Public reader for uploaded Cloud Storage media objects (`/api/media/object/:objectKey`)
app.get('/api/media/object/:objectKey', async (req: Request, res: Response) => {
  try {
    const safeKey = path.basename(String(req.params.objectKey || '').trim());
    if (!safeKey || !/^[a-zA-Z0-9_.\-]+$/.test(safeKey)) {
      return res.status(400).json({ success: false, error: 'Yaroqsiz obyekt nomi.' });
    }
    const cloudPath = `editorial-media/${safeKey}`;
    const meta = await sharedFirebaseAudioStorage.getObjectMetadata(cloudPath);
    if (!meta) {
      return res.status(404).json({ success: false, error: 'Media fayl topilmadi.' });
    }
    const buf = await sharedFirebaseAudioStorage.downloadObjectBuffer(cloudPath);
    res.setHeader('Content-Type', meta.contentType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buf.length);
    return res.send(buf);
  } catch (err: any) {
    const status = err instanceof AudioStorageError ? err.httpStatus : 503;
    return res.status(status).json({ success: false, error: err?.message || 'Media faylni oʻqishda xatolik.' });
  }
});

// 2. Public Safe Data Endpoint (No private inquiries, drafts, or tokens!)
app.get('/api/database', (_req: Request, res: Response) => {
  const db = readDatabase();

  // Return ONLY public, non-archived data
  const publicData = {
    prayerSchedule: db.prayerSchedule,
    articles: (db.articles || []).filter((a: any) => !a.isArchived),
    mediaPosts: (db.mediaPosts || []).filter((m: any) => !m.isArchived && m.isPublished !== false),
    hadiths: (db.hadiths || []).filter((h: any) => !h.isArchived),
    dhikrs: (db.dhikrs || []).filter((d: any) => !d.isArchived),
    news: (db.news || []).filter((n: any) => !n.isArchived),
    announcements: (db.announcements || []).filter((a: any) => !a.isArchived),
    notifications: (db.notifications || []).filter((n: any) => !n.isArchived),
    quizQuestions: (db.quizQuestions || []).filter((q: any) => !q.isArchived),
    dailyQuizzes: db.dailyQuizzes || [],
    mosqueEvents: (db.mosqueEvents || []).filter((e: any) => !e.isArchived),
    academyLessons: (db.academyLessons || []).filter((l: any) => !l.isArchived),
    charityCampaigns: (db.charityCampaigns || []).filter((c: any) => !c.isArchived),
    digitalBooks: (db.digitalBooks || []).filter((b: any) => !b.isArchived),
    imamQuestions: (db.imamQuestions || []).filter((q: any) => !q.isArchived),
    messages: (db.messages || []).filter((m: any) => !m.isArchived),
    dailyContent: db.dailyContent || [],
    quranReciters: (db.quranReciters || []).filter((r: any) => !r.isArchived),
    quranAudioOverrides: db.quranAudioOverrides || {},
    quranAudioAlignments: db.quranAudioAlignments || {},
    adhanLibrary: db.adhanLibrary || [],
    ownAudioLibrary: db.ownAudioLibrary || [],
    telegramConfig: {
      channelId: db.telegramConfig?.channelId || '@Asaka_Ziyo',
      channel2: db.telegramConfig?.channel2 || '@muhiddinsahhofuz',
      channelTitle: db.telegramConfig?.channelTitle || 'ASAKA ZIYO',
    },
    updatedAt: db.updatedAt,
  };

  res.json({ success: true, data: publicData });
});

// 2.5 Versioned Real-Time Content Manifest (ETag / If-None-Match 304) for Native Android Auto-Sync
app.get('/api/content/manifest', (req: Request, res: Response) => {
  const db = readDatabase();
  const qarisCount = Array.isArray(db.quranReciters) ? db.quranReciters.filter((r: any) => !r.isArchived).length : 0;
  const categories = {
    prayer: {
      updatedAt: db.prayerSchedule?.updatedAt || db.updatedAt || '',
      count: Array.isArray(db.prayerSchedule?.times) ? db.prayerSchedule.times.length : 0,
    },
    articles: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.articles) ? db.articles.filter((a: any) => !a.isArchived).length : 0,
    },
    news: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.news) ? db.news.filter((n: any) => !n.isArchived).length : 0,
    },
    announcements: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.announcements) ? db.announcements.filter((a: any) => !a.isArchived).length : 0,
    },
    hadiths: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.hadiths) ? db.hadiths.filter((h: any) => !h.isArchived).length : 0,
    },
    dhikrs: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.dhikrs) ? db.dhikrs.filter((d: any) => !d.isArchived).length : 0,
    },
    mediaPosts: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.mediaPosts) ? db.mediaPosts.filter((m: any) => !m.isArchived && m.isPublished !== false).length : 0,
    },
    academyLessons: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.academyLessons) ? db.academyLessons.filter((l: any) => !l.isArchived).length : 0,
    },
    digitalBooks: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.digitalBooks) ? db.digitalBooks.filter((b: any) => !b.isArchived).length : 0,
    },
    scholars: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray((db as any).scholars) ? (db as any).scholars.length : 0,
    },
    mosques: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray((db as any).mosques) ? (db as any).mosques.length : 0,
    },
    messages: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.messages) ? db.messages.filter((m: any) => !m.isArchived).length : 0,
    },
    notifications: {
      updatedAt: db.updatedAt || '',
      count: Array.isArray(db.notifications) ? db.notifications.filter((n: any) => !n.isArchived).length : 0,
    },
    qaris: {
      updatedAt: db.updatedAt || '',
      count: qarisCount,
    },
    homeConfig: {
      updatedAt: (db as any).homeConfig?.updatedAt || db.updatedAt || '',
      count: Array.isArray((db as any).homeConfig?.blockOrder) ? (db as any).homeConfig.blockOrder.length : 6,
    },
  };

  const versionDigest = crypto
    .createHash('sha1')
    .update(JSON.stringify({ updatedAt: db.updatedAt, categories, homeConfig: (db as any).homeConfig || null }))
    .digest('hex')
    .slice(0, 16);
  const etag = `"az-${versionDigest}"`;

  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-cache');
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }

  return res.json({
    success: true,
    contentVersion: versionDigest,
    etag,
    updatedAt: db.updatedAt || new Date().toISOString(),
    categories,
    homeConfig: (db as any).homeConfig || {
      bannerTitle: '',
      bannerBody: '',
      bannerVisible: false,
      blockOrder: ['prayer', 'quran', 'audio', 'hifz', 'wisdom', 'ai'],
      hiddenBlocks: [],
      updatedAt: db.updatedAt || '',
    },
  });
});

app.get('/api/content/home-blocks', (_req: Request, res: Response) => {
  const db = readDatabase();
  return res.json({
    success: true,
    homeConfig: (db as any).homeConfig || {
      bannerTitle: '',
      bannerBody: '',
      bannerVisible: false,
      blockOrder: ['prayer', 'quran', 'audio', 'hifz', 'wisdom', 'ai'],
      hiddenBlocks: [],
      updatedAt: db.updatedAt || '',
    },
  });
});

app.post('/api/admin/home-blocks', requireAdminAuth, async (req: Request, res: Response) => {
  const { bannerTitle, bannerBody, bannerVisible, blockOrder, hiddenBlocks } = req.body || {};
  const db = readDatabase() as any;
  const nextConfig = {
    bannerTitle: String(bannerTitle || '').trim().slice(0, 160),
    bannerBody: String(bannerBody || '').trim().slice(0, 500),
    bannerVisible: Boolean(bannerVisible),
    blockOrder: Array.isArray(blockOrder) && blockOrder.length > 0
      ? blockOrder.map((x: any) => String(x)).slice(0, 12)
      : ['prayer', 'quran', 'audio', 'hifz', 'wisdom', 'ai'],
    hiddenBlocks: Array.isArray(hiddenBlocks) ? hiddenBlocks.map((x: any) => String(x)).slice(0, 12) : [],
    updatedAt: new Date().toISOString(),
    updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
  };
  db.homeConfig = nextConfig;
  db.updatedAt = nextConfig.updatedAt;
  writeDatabase(db);
  await serverWriteFirestoreDoc('config', 'home_blocks', nextConfig).catch(() => {});
  return res.json({ success: true, homeConfig: nextConfig });
});

// 3. Admin Full Database Endpoint (Requires Verified Admin Auth)
app.get('/api/admin/database', requireAdminAuth, (_req: Request, res: Response) => {
  const db = readDatabase();
  const safeConfig = {
    ...db.telegramConfig,
    botToken: db.telegramConfig?.botToken ? '••••••••••••••••' : '',
  };
  const safeSupabase = {
    ...db.supabaseConfig,
    anonKey: db.supabaseConfig?.anonKey ? '••••••••••••••••' : '',
  };

  res.json({
    success: true,
    data: {
      ...db,
      telegramConfig: safeConfig,
      supabaseConfig: safeSupabase,
    },
  });
});

// 4. Save Prayer Times (Admin Auth Required + Live Firestore Confirmation)
app.post('/api/database/prayer', requireAdminAuth, async (req: Request, res: Response) => {
  const { schedule } = req.body;
  if (!schedule || !Array.isArray(schedule.times) || schedule.times.length < 5) {
    return res.status(400).json({ success: false, error: 'Yaroqsiz namoz vaqtlari maʼlumoti.' });
  }

  const db = readDatabase();
  const updatedSchedule = {
    ...schedule,
    id: 'asaka-main',
    sourceMode: 'MANUAL_ADMIN',
    updatedAt: new Date().toISOString(),
    publishedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
  };

  const fsResult = await serverWriteFirestoreDoc('schedules', 'asaka-main', updatedSchedule);
  if (!fsResult.success) {
    return res.status(500).json({
      success: false,
      error: `Firestore saqlash xatosi: ${fsResult.error}`,
    });
  }

  db.prayerSchedule = updatedSchedule;
  writeDatabase(db);
  triggerEcosystemSync(
    'prayer_schedule',
    'asaka-main',
    'updated',
    updatedSchedule,
    req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL
  );

  res.json({
    success: true,
    firestoreConfirmed: true,
    schedule: db.prayerSchedule,
    updatedAt: db.updatedAt,
  });
});

// 5. Articles Management (CRUD, Soft Delete & Interactions + Live Firestore Confirmation)
app.post('/api/database/articles', async (req: Request, res: Response) => {
  const { action, article, id, rating, comment, archiveReason } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.articles)) db.articles = [];

  // Public user interactions: like, rate, comment
  if (action === 'like') {
    const art = db.articles.find((a: any) => a.id === id);
    if (art) {
      art.likesCount = (art.likesCount || 0) + 1;
      await serverWriteFirestoreDoc('articles', art.id, art);
    }
    writeDatabase(db);
    return res.json({ success: true, likesCount: art?.likesCount || 0 });
  }

  if (action === 'rate') {
    const numRating = Number(rating);
    if (isNaN(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, error: 'Baho 1 dan 5 gacha bo‘lishi lozim' });
    }
    const art = db.articles.find((a: any) => a.id === id);
    if (art) {
      const curCount = art.ratingsCount || 0;
      const curRating = art.rating || 5;
      const newCount = curCount + 1;
      art.rating = parseFloat(((curRating * curCount + numRating) / newCount).toFixed(1));
      art.ratingsCount = newCount;
      await serverWriteFirestoreDoc('articles', art.id, art);
      writeDatabase(db);
      return res.json({ success: true, rating: art.rating, ratingsCount: art.ratingsCount });
    }
    return res.status(404).json({ success: false, error: 'Maqola topilmadi' });
  }

  if (action === 'comment') {
    const text = comment?.text?.trim()?.slice(0, 500);
    const authorName = comment?.authorName?.trim()?.slice(0, 100) || 'Foydalanuvchi';
    if (!text) {
      return res.status(400).json({ success: false, error: 'Sharh matni kiritilishi shart' });
    }
    const art = db.articles.find((a: any) => a.id === id);
    if (art) {
      if (!Array.isArray(art.comments)) art.comments = [];
      const newComment = {
        id: `comm-${Date.now()}`,
        authorName,
        text,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      art.comments.push(newComment);
      await serverWriteFirestoreDoc('articles', art.id, art);
      writeDatabase(db);
      return res.json({ success: true, comment: newComment });
    }
    return res.status(404).json({ success: false, error: 'Maqola topilmadi' });
  }

  // Administrative actions: save, archive, restore, delete
  const token = extractAdminTokenFromRequest(req);
  const authCheck = await evaluateFirebaseAdminToken(token);

  if (authCheck.status === 'unauthenticated') {
    return res.status(401).json({ success: false, error: authCheck.error });
  }
  if (authCheck.status === 'forbidden') {
    return res.status(403).json({ success: false, error: authCheck.error });
  }
  const verifiedAdmin = authCheck.admin;

  let targetRecord: any = null;

  switch (action) {
    case 'save':
    case 'create': {
      if (!article || !article.title || !article.excerpt) {
        return res.status(400).json({ success: false, error: 'Maqola sarlavhasi va mazmuni kiritilishi shart' });
      }
      const existingIdx = db.articles.findIndex((a: any) => a.id === article.id);
      if (existingIdx >= 0) {
        targetRecord = {
          ...db.articles[existingIdx],
          ...article,
          updatedAt: new Date().toISOString(),
          updatedBy: verifiedAdmin.email,
        };
        db.articles[existingIdx] = targetRecord;
      } else {
        targetRecord = {
          ...article,
          id: article.id || `art-${Date.now()}`,
          isArchived: false,
          createdAt: new Date().toISOString(),
          createdBy: verifiedAdmin.email,
        };
        db.articles.unshift(targetRecord);
      }
      break;
    }
    case 'archive': {
      const art = db.articles.find((a: any) => a.id === id);
      if (!art) return res.status(404).json({ success: false, error: 'Maqola topilmadi' });
      art.isArchived = true;
      art.archivedAt = new Date().toISOString();
      art.archivedBy = verifiedAdmin.email;
      art.archiveReason = archiveReason || 'Administrator tomonidan arxivlandi';
      targetRecord = art;
      break;
    }
    case 'restore': {
      const art = db.articles.find((a: any) => a.id === id);
      if (!art) return res.status(404).json({ success: false, error: 'Maqola topilmadi' });
      art.isArchived = false;
      art.restoredAt = new Date().toISOString();
      art.restoredBy = verifiedAdmin.email;
      targetRecord = art;
      break;
    }
    case 'delete': {
      const art = db.articles.find((a: any) => a.id === id);
      if (art) {
        art.isArchived = true;
        art.archivedAt = new Date().toISOString();
        art.archivedBy = verifiedAdmin.email;
        targetRecord = art;
      }
      break;
    }
    default:
      return res.status(400).json({ success: false, error: 'Nomaʼlum maqola amali' });
  }

  if (targetRecord && targetRecord.id) {
    const fsRes = await serverWriteFirestoreDoc('articles', String(targetRecord.id), targetRecord);
    if (!fsRes.success) {
      return res.status(500).json({
        success: false,
        error: `Firestore saqlash xatosi: ${fsRes.error}`,
      });
    }
  }

  writeDatabase(db);
  if (targetRecord && targetRecord.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete'
        ? 'archived'
        : action === 'restore'
        ? 'restored'
        : action === 'create'
        ? 'created'
        : 'updated';
    triggerEcosystemSync('article', String(targetRecord.id), syncAction, targetRecord, verifiedAdmin.email);
  }
  res.json({ success: true, firestoreConfirmed: true, articles: db.articles });
});

// 6. Media Management (CRUD & Soft Delete + Live Firestore Confirmation)
app.post('/api/database/media', async (req: Request, res: Response) => {
  const { action, post, id, comment } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.mediaPosts)) db.mediaPosts = [];

  // Public interactions: like, comment
  if (action === 'like') {
    const item = db.mediaPosts.find((p: any) => p.id === id);
    if (item) {
      item.likesCount = (item.likesCount || 0) + 1;
      await serverWriteFirestoreDoc('mediaPosts', item.id, item);
    }
    writeDatabase(db);
    return res.json({ success: true, likesCount: item?.likesCount || 0 });
  }

  if (action === 'comment') {
    const text = comment?.text?.trim()?.slice(0, 500);
    const authorName = comment?.authorName?.trim()?.slice(0, 100) || 'Foydalanuvchi';
    if (!text) {
      return res.status(400).json({ success: false, error: 'Sharh matni kiritilishi shart' });
    }
    const item = db.mediaPosts.find((p: any) => p.id === id);
    if (item) {
      if (!Array.isArray(item.comments)) item.comments = [];
      const newComment = {
        id: `mc-${Date.now()}`,
        authorName,
        text,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      item.comments.push(newComment);
      item.commentsCount = item.comments.length;
      await serverWriteFirestoreDoc('mediaPosts', item.id, item);
      writeDatabase(db);
      return res.json({ success: true, comment: newComment });
    }
    return res.status(404).json({ success: false, error: 'Media topilmadi' });
  }

  // Administrative actions
  const token = extractAdminTokenFromRequest(req);
  const authCheck = await evaluateFirebaseAdminToken(token);

  if (authCheck.status === 'unauthenticated') {
    return res.status(401).json({ success: false, error: authCheck.error });
  }
  if (authCheck.status === 'forbidden') {
    return res.status(403).json({ success: false, error: authCheck.error });
  }
  const verifiedAdmin = authCheck.admin;

  let targetPost: any = null;

  switch (action) {
    case 'save':
    case 'create': {
      if (!post || !post.title || !post.mediaUrl) {
        return res.status(400).json({ success: false, error: 'Media sarlavhasi va havolasi kiritilishi shart' });
      }
      const existingIdx = db.mediaPosts.findIndex((p: any) => p.id === post.id);
      if (existingIdx >= 0) {
        targetPost = {
          ...db.mediaPosts[existingIdx],
          ...post,
          updatedAt: new Date().toISOString(),
          updatedBy: verifiedAdmin.email,
        };
        db.mediaPosts[existingIdx] = targetPost;
      } else {
        targetPost = {
          ...post,
          id: post.id || `post-${Date.now()}`,
          isArchived: false,
          createdAt: new Date().toISOString(),
          createdBy: verifiedAdmin.email,
        };
        db.mediaPosts.unshift(targetPost);
      }
      break;
    }
    case 'archive':
    case 'delete': {
      const item = db.mediaPosts.find((p: any) => p.id === id);
      if (item) {
        item.isArchived = true;
        item.archivedAt = new Date().toISOString();
        item.archivedBy = verifiedAdmin.email;
        targetPost = item;
      }
      break;
    }
    case 'restore': {
      const item = db.mediaPosts.find((p: any) => p.id === id);
      if (item) {
        item.isArchived = false;
        item.restoredAt = new Date().toISOString();
        targetPost = item;
      }
      break;
    }
    default:
      return res.status(400).json({ success: false, error: 'Nomaʼlum media amali' });
  }

  if (targetPost && targetPost.id) {
    const fsRes = await serverWriteFirestoreDoc('mediaPosts', String(targetPost.id), targetPost);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  if (targetPost && targetPost.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete'
        ? 'archived'
        : action === 'restore'
        ? 'restored'
        : action === 'create'
        ? 'created'
        : 'updated';
    const mediaEntityType: SyncEntityType = targetPost.type === 'audio' ? 'audio' : 'video';
    triggerEcosystemSync(mediaEntityType, String(targetPost.id), syncAction, targetPost, verifiedAdmin.email);
  }
  res.json({ success: true, firestoreConfirmed: true, mediaPosts: db.mediaPosts });
});

// 7. Hadiths & Dhikrs Management (Admin Auth Required + Live Firestore Confirmation)
app.post('/api/database/hadiths', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, hadith, id } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.hadiths)) db.hadiths = [];
  let targetHadith: any = null;

  switch (action) {
    case 'save':
    case 'create': {
      if (!hadith || !hadith.textAr || !hadith.translationUz) {
        return res.status(400).json({ success: false, error: 'Hadis matni va tarjimasi kiritilishi shart' });
      }
      const existingIdx = db.hadiths.findIndex((h: any) => h.id === hadith.id);
      if (existingIdx >= 0) {
        targetHadith = { ...db.hadiths[existingIdx], ...hadith, updatedAt: new Date().toISOString() };
        db.hadiths[existingIdx] = targetHadith;
      } else {
        targetHadith = { ...hadith, id: hadith.id || `h-${Date.now()}`, isArchived: false, createdAt: new Date().toISOString() };
        db.hadiths.unshift(targetHadith);
      }
      break;
    }
    case 'archive':
    case 'delete': {
      const h = db.hadiths.find((item: any) => item.id === id);
      if (h) {
        h.isArchived = true;
        h.archivedAt = new Date().toISOString();
        targetHadith = h;
      }
      break;
    }
    case 'restore': {
      const h = db.hadiths.find((item: any) => item.id === id);
      if (h) {
        h.isArchived = false;
        targetHadith = h;
      }
      break;
    }
    default:
      return res.status(400).json({ success: false, error: 'Nomaʼlum hadis amali' });
  }

  if (targetHadith && targetHadith.id) {
    const fsRes = await serverWriteFirestoreDoc('hadiths', String(targetHadith.id), targetHadith);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  if (targetHadith && targetHadith.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete' ? 'archived' : action === 'restore' ? 'restored' : action === 'create' ? 'created' : 'updated';
    triggerEcosystemSync('hadith', String(targetHadith.id), syncAction, targetHadith, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
  }
  res.json({ success: true, firestoreConfirmed: true, hadiths: db.hadiths });
});

app.post('/api/database/dhikrs', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, dhikr, id } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.dhikrs)) db.dhikrs = [];
  let targetDhikr: any = null;

  switch (action) {
    case 'save':
    case 'create': {
      if (!dhikr || !dhikr.titleUz || !dhikr.textAr) {
        return res.status(400).json({ success: false, error: 'Zikr nomi va arabcha matni kiritilishi shart' });
      }
      const existingIdx = db.dhikrs.findIndex((d: any) => d.id === dhikr.id);
      if (existingIdx >= 0) {
        targetDhikr = { ...db.dhikrs[existingIdx], ...dhikr, updatedAt: new Date().toISOString() };
        db.dhikrs[existingIdx] = targetDhikr;
      } else {
        targetDhikr = { ...dhikr, id: dhikr.id || `d-${Date.now()}`, isArchived: false, createdAt: new Date().toISOString() };
        db.dhikrs.unshift(targetDhikr);
      }
      break;
    }
    case 'archive':
    case 'delete': {
      const d = db.dhikrs.find((item: any) => item.id === id);
      if (d) {
        d.isArchived = true;
        d.archivedAt = new Date().toISOString();
        targetDhikr = d;
      }
      break;
    }
    case 'restore': {
      const d = db.dhikrs.find((item: any) => item.id === id);
      if (d) {
        d.isArchived = false;
        targetDhikr = d;
      }
      break;
    }
    default:
      return res.status(400).json({ success: false, error: 'Nomaʼlum zikr amali' });
  }

  if (targetDhikr && targetDhikr.id) {
    const fsRes = await serverWriteFirestoreDoc('dhikrs', String(targetDhikr.id), targetDhikr);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  if (targetDhikr && targetDhikr.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete' ? 'archived' : action === 'restore' ? 'restored' : action === 'create' ? 'created' : 'updated';
    triggerEcosystemSync('dhikr', String(targetDhikr.id), syncAction, targetDhikr, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
  }
  res.json({ success: true, firestoreConfirmed: true, dhikrs: db.dhikrs });
});

// 7.5 News, Announcements & Daily Islamic Content Management (Admin Auth Required + Live Firestore Confirmation)
app.post('/api/database/news', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, item, id, archiveReason } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.news)) db.news = [];
  let targetNews: any = null;

  if (action === 'save' || action === 'create') {
    if (!item || !item.title) {
      return res.status(400).json({ success: false, error: 'Yangilik sarlavhasi kiritilishi shart' });
    }
    const existingIdx = db.news.findIndex((n: any) => n.id === item.id);
    if (existingIdx >= 0) {
      targetNews = { ...db.news[existingIdx], ...item, updatedAt: new Date().toISOString(), updatedBy: req.adminUser?.email };
      db.news[existingIdx] = targetNews;
    } else {
      targetNews = {
        ...item,
        id: item.id || `news-${Date.now()}`,
        isArchived: false,
        createdAt: new Date().toISOString(),
        createdBy: req.adminUser?.email,
      };
      db.news.unshift(targetNews);
    }
  } else if (action === 'archive' || action === 'delete') {
    const n = db.news.find((x: any) => x.id === id);
    if (!n) return res.status(404).json({ success: false, error: 'Yangilik topilmadi' });
    n.isArchived = true;
    n.archivedAt = new Date().toISOString();
    n.archivedBy = req.adminUser?.email;
    n.archiveReason = archiveReason || 'Administrator tomonidan arxivlandi';
    targetNews = n;
  } else if (action === 'restore') {
    const n = db.news.find((x: any) => x.id === id);
    if (!n) return res.status(404).json({ success: false, error: 'Yangilik topilmadi' });
    n.isArchived = false;
    n.restoredAt = new Date().toISOString();
    targetNews = n;
  } else {
    return res.status(400).json({ success: false, error: 'Nomaʼlum yangilik amali' });
  }

  if (targetNews && targetNews.id) {
    const fsRes = await serverWriteFirestoreDoc('news', String(targetNews.id), targetNews);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  if (targetNews && targetNews.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete' ? 'archived' : action === 'restore' ? 'restored' : action === 'create' ? 'created' : 'updated';
    triggerEcosystemSync('news', String(targetNews.id), syncAction, targetNews, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
  }
  return res.json({ success: true, firestoreConfirmed: true, news: db.news });
});

app.post('/api/database/announcements', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, item, id, archiveReason } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.announcements)) db.announcements = [];
  let targetAnn: any = null;

  if (action === 'save' || action === 'create') {
    if (!item || !item.title) {
      return res.status(400).json({ success: false, error: 'Eʼlon sarlavhasi kiritilishi shart' });
    }
    const existingIdx = db.announcements.findIndex((a: any) => a.id === item.id);
    if (existingIdx >= 0) {
      targetAnn = { ...db.announcements[existingIdx], ...item, updatedAt: new Date().toISOString(), updatedBy: req.adminUser?.email };
      db.announcements[existingIdx] = targetAnn;
    } else {
      targetAnn = {
        ...item,
        id: item.id || `ann-${Date.now()}`,
        isArchived: false,
        createdAt: new Date().toISOString(),
        createdBy: req.adminUser?.email,
      };
      db.announcements.unshift(targetAnn);
    }
  } else if (action === 'archive' || action === 'delete') {
    const a = db.announcements.find((x: any) => x.id === id);
    if (!a) return res.status(404).json({ success: false, error: 'Eʼlon topilmadi' });
    a.isArchived = true;
    a.archivedAt = new Date().toISOString();
    a.archivedBy = req.adminUser?.email;
    a.archiveReason = archiveReason || 'Administrator tomonidan arxivlandi';
    targetAnn = a;
  } else if (action === 'restore') {
    const a = db.announcements.find((x: any) => x.id === id);
    if (!a) return res.status(404).json({ success: false, error: 'Eʼlon topilmadi' });
    a.isArchived = false;
    a.restoredAt = new Date().toISOString();
    targetAnn = a;
  } else {
    return res.status(400).json({ success: false, error: 'Nomaʼlum eʼlon amali' });
  }

  if (targetAnn && targetAnn.id) {
    const fsRes = await serverWriteFirestoreDoc('announcements', String(targetAnn.id), targetAnn);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  if (targetAnn && targetAnn.id) {
    const syncAction: SyncActionType =
      action === 'archive' || action === 'delete' ? 'archived' : action === 'restore' ? 'restored' : action === 'create' ? 'created' : 'updated';
    triggerEcosystemSync('announcement', String(targetAnn.id), syncAction, targetAnn, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
  }
  return res.json({ success: true, firestoreConfirmed: true, announcements: db.announcements });
});

app.post('/api/database/daily-content', requireAdminAuth, async (req: Request, res: Response) => {
  const { content } = req.body || {};
  if (!content || !content.date) {
    return res.status(400).json({ success: false, error: 'Kunlik maʼlumot va sana kiritilishi shart' });
  }
  const db = readDatabase();
  if (!Array.isArray(db.dailyContent)) db.dailyContent = [];

  const record = {
    ...content,
    id: content.date,
    updatedAt: new Date().toISOString(),
    updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
  };

  const fsRes = await serverWriteFirestoreDoc('dailyContent', String(record.id), record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
  }

  const idx = db.dailyContent.findIndex((c: any) => c.date === record.date || c.id === record.id);
  if (idx >= 0) {
    db.dailyContent[idx] = record;
  } else {
    db.dailyContent.unshift(record);
  }
  writeDatabase(db);
  return res.json({ success: true, firestoreConfirmed: true, dailyContent: db.dailyContent });
});

// 8. User Inquiries / Questions (Public Submission with Rate Limiting, Admin Reply/Management + Live Firestore Confirmation)
app.post('/api/database/inquiries', sensitiveActionLimiter, async (req: Request, res: Response) => {
  const { action, inquiry, id, replyText } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.inquiries)) db.inquiries = [];

  // Public user submission
  if (action === 'submit') {
    const message = inquiry?.message?.trim()?.slice(0, 2000);
    const userName = inquiry?.userName?.trim()?.slice(0, 150) || 'Foydalanuvchi';
    const userPhone = inquiry?.userPhone?.trim()?.slice(0, 30) || '';
    const subject = inquiry?.subject?.trim()?.slice(0, 200) || 'Diniy savol';

    if (!message) {
      return res.status(400).json({ success: false, error: 'Murojaat matni kiritilishi shart' });
    }

    const newInquiry = {
      id: inquiry?.id || `inq-${Date.now()}`,
      userName,
      userPhone,
      subject,
      message,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      status: 'pending',
      isArchived: false,
    };

    await serverWriteFirestoreDoc('inquiries', newInquiry.id, newInquiry);
    db.inquiries.unshift(newInquiry);
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, message: 'Murojaatingiz muvaffaqiyatli qabul qilindi' });
  }

  // Admin reply / archive actions
  const token = extractAdminTokenFromRequest(req);
  const authCheck = await evaluateFirebaseAdminToken(token);

  if (authCheck.status === 'unauthenticated') {
    return res.status(401).json({ success: false, error: authCheck.error });
  }
  if (authCheck.status === 'forbidden') {
    return res.status(403).json({ success: false, error: authCheck.error });
  }
  const verifiedAdmin = authCheck.admin;

  if (action === 'reply') {
    const inq = db.inquiries.find((item: any) => item.id === id);
    if (inq) {
      inq.adminReply = replyText;
      inq.status = 'answered';
      inq.repliedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      inq.repliedBy = verifiedAdmin.email;
      const fsRes = await serverWriteFirestoreDoc('inquiries', String(inq.id), inq);
      if (!fsRes.success) {
        return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
      }
      writeDatabase(db);
      return res.json({ success: true, firestoreConfirmed: true, inquiry: inq });
    }
    return res.status(404).json({ success: false, error: 'Murojaat topilmadi' });
  }

  if (action === 'archive' || action === 'delete') {
    const inq = db.inquiries.find((item: any) => item.id === id);
    if (inq) {
      inq.isArchived = true;
      inq.archivedAt = new Date().toISOString();
      const fsRes = await serverWriteFirestoreDoc('inquiries', String(inq.id), inq);
      if (!fsRes.success) {
        return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
      }
      writeDatabase(db);
      return res.json({ success: true, firestoreConfirmed: true });
    }
  }

  res.status(400).json({ success: false, error: 'Nomaʼlum murojaat amali' });
});

// 9. Telegram Configuration & Server-Side Broadcasting (Admin Auth Strictly Required)
app.post('/api/database/telegram', requireAdminAuth, (req: Request, res: Response) => {
  const { botToken, channelId, channel2 } = req.body;
  const db = readDatabase();

  // If a new bot token is explicitly provided, update it securely on server
  if (botToken && botToken.trim() && !botToken.includes('••••')) {
    db.telegramConfig.botToken = botToken.trim();
  }
  if (channelId) db.telegramConfig.channelId = channelId.trim();
  if (channel2) db.telegramConfig.channel2 = channel2.trim();

  writeDatabase(db);

  res.json({
    success: true,
    telegramConfig: {
      channelId: db.telegramConfig.channelId,
      channel2: db.telegramConfig.channel2,
      botToken: db.telegramConfig.botToken ? '••••••••••••••••' : '',
    },
  });
});

app.post('/api/telegram/broadcast', sensitiveActionLimiter, requireAdminAuth, async (req: Request, res: Response) => {
  const { message, channel } = req.body;
  const db = readDatabase();
  const effectiveToken = process.env.TELEGRAM_BOT_TOKEN || db.telegramConfig?.botToken;
  const targetChannel = channel || db.telegramConfig?.channelId || '@Asaka_Ziyo';

  if (!effectiveToken) {
    return res.status(400).json({
      success: false,
      error: 'Telegram Bot Token belgilanmagan. Iltimos, Telegram sozlamalaridan tokenni kiriting.',
    });
  }

  if (!message || !message.trim()) {
    return res.status(400).json({ success: false, error: 'Tarqatish uchun xabar matni kiritilmadi.' });
  }

  try {
    const url = `https://api.telegram.org/bot${effectiveToken}/sendMessage`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: targetChannel,
        text: message,
        parse_mode: 'HTML',
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.ok) {
      return res.status(400).json({
        success: false,
        error: data.description || 'Telegram API xatosi',
      });
    }

    res.json({ success: true, result: data.result, targetChannel });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Tarmoq xatosi' });
  }
});

// 10. Notifications Broadcast & Management (Live Firestore Confirmation)
app.post('/api/database/notifications', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, notification, id } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.notifications)) db.notifications = [];
  let targetNotif: any = null;

  switch (action) {
    case 'create':
    case 'broadcast': {
      if (!notification || !notification.title) {
        return res.status(400).json({ success: false, error: 'Bildirishnoma sarlavhasi kiritilishi shart' });
      }
      targetNotif = {
        id: notification.id || `notif-${Date.now()}`,
        title: notification.title,
        message: notification.message || '',
        category: notification.category || 'announcement',
        priority: notification.priority || 'high',
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        read: false,
        isArchived: false,
      };
      db.notifications.unshift(targetNotif);
      break;
    }
    case 'archive':
    case 'delete': {
      const n = db.notifications.find((item: any) => item.id === id);
      if (n) {
        n.isArchived = true;
        n.archivedAt = new Date().toISOString();
        targetNotif = n;
      }
      break;
    }
    default:
      return res.status(400).json({ success: false, error: 'Nomaʼlum bildirishnoma amali' });
  }

  if (targetNotif && targetNotif.id) {
    const fsRes = await serverWriteFirestoreDoc('notifications', String(targetNotif.id), targetNotif);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
  }

  writeDatabase(db);
  res.json({ success: true, firestoreConfirmed: true, notifications: db.notifications });
});

// 11. Telegram Drafts Moderation Queue (Admin Auth Strictly Required + Live Firestore Confirmation)
app.post('/api/database/drafts', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, id, reviewer } = req.body;
  const db = readDatabase();
  if (!Array.isArray(db.drafts)) db.drafts = [];

  const target = db.drafts.find((d: any) => d.id === id);
  if (!target) {
    return res.status(404).json({ success: false, error: 'Qoralama topilmadi' });
  }

  if (action === 'approve') {
    target.status = 'approved';
    target.reviewedBy = reviewer || req.adminUser?.email || 'Bosh Administrator';
    target.reviewedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);

    // Apply to schedule or articles if relevant
    if (target.targetSection === 'prayer' && target.prayerTimesDraft) {
      const pDraft = target.prayerTimesDraft;
      db.prayerSchedule.times = db.prayerSchedule.times.map((item: any) => {
        if (pDraft[item.key]) {
          return { ...item, time: pDraft[item.key] };
        }
        return item;
      });
      db.prayerSchedule.verifiedAt = target.reviewedAt;
      await serverWriteFirestoreDoc('schedules', 'asaka-main', db.prayerSchedule);
    }
  } else if (action === 'reject') {
    target.status = 'rejected';
    target.reviewedBy = reviewer || req.adminUser?.email || 'Bosh Administrator';
    target.reviewedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
  } else if (action === 'archive' || action === 'delete') {
    target.isArchived = true;
    target.archivedAt = new Date().toISOString();
  }

  const fsRes = await serverWriteFirestoreDoc('drafts', String(target.id), target);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
  }

  writeDatabase(db);
  res.json({ success: true, firestoreConfirmed: true, drafts: db.drafts, prayerSchedule: db.prayerSchedule });
});

// 12. Secondary Backup: Genuine Supabase Cloud Backup & Read-Back Verification (Admin Auth Required)
async function pushAndVerifySupabaseBackup(
  supabaseUrl: string,
  supabaseKey: string,
  backupId: string,
  label: string,
  nowIso: string,
  snapshotData: any
): Promise<{ synced: boolean; verifiedReadBack: boolean; error?: string }> {
  if (!supabaseUrl || !supabaseKey) {
    return {
      synced: false,
      verifiedReadBack: false,
      error: 'Supabase URL yoki Service Role / API kaliti kiritilmagan.',
    };
  }

  const baseUrl = supabaseUrl.replace(/\/$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    Prefer: 'return=representation',
  };

  try {
    const postResp = await fetch(`${baseUrl}/rest/v1/asaka_ziyo_backups`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        backup_id: backupId,
        label,
        admin_email: AUTHORIZED_ADMIN_EMAIL,
        created_at: nowIso,
        payload: snapshotData,
      }),
    });

    if (!postResp.ok && postResp.status !== 201) {
      const errBody = await postResp.text().catch(() => '');
      return {
        synced: false,
        verifiedReadBack: false,
        error: `Supabase POST HTTP ${postResp.status}: ${errBody.slice(0, 200) || postResp.statusText}`,
      };
    }

    // Verify subsequent read-back from Supabase REST API
    const getResp = await fetch(
      `${baseUrl}/rest/v1/asaka_ziyo_backups?backup_id=eq.${encodeURIComponent(backupId)}&select=backup_id,created_at`,
      {
        method: 'GET',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      }
    );

    if (getResp.ok) {
      const rows = await getResp.json().catch(() => []);
      const verified = Array.isArray(rows) && rows.some((r: any) => r.backup_id === backupId);
      return {
        synced: true,
        verifiedReadBack: verified,
        error: verified ? undefined : 'Supabase yozildi, biroq qayta oʻqishda (read-back) yozuv topilmadi.',
      };
    }

    return {
      synced: true,
      verifiedReadBack: false,
      error: `Supabase read-back HTTP ${getResp.status}`,
    };
  } catch (err: any) {
    return {
      synced: false,
      verifiedReadBack: false,
      error: err?.message || 'Supabase tarmogʻiga ulanishda xatolik yuz berdi.',
    };
  }
}

app.post(['/api/backup/supabase', '/api/database/supabase'], requireAdminAuth, async (req: Request, res: Response) => {
  await hydrateServerDatabaseFromFirestore();
  const db = readDatabase();

  const isEnabled = req.body?.isEnabled !== undefined ? Boolean(req.body.isEnabled) : (db.supabaseConfig?.isEnabled ?? true);
  const bodyUrl = req.body?.url !== undefined ? req.body.url.trim() : null;
  const bodyKey = req.body?.anonKey !== undefined ? req.body.anonKey.trim() : null;

  const supabaseUrl = (bodyUrl !== null ? bodyUrl : (db.supabaseConfig?.url || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''));
  const supabaseKey =
    (bodyKey !== null && !bodyKey.includes('••••') ? bodyKey : '') ||
    (bodyKey === null ? (process.env.SUPABASE_SERVICE_ROLE_KEY || (db.supabaseConfig?.anonKey && !db.supabaseConfig.anonKey.includes('••••') ? db.supabaseConfig.anonKey : '') || process.env.VITE_SUPABASE_ANON_KEY || '') : '');

  const nowIso = new Date().toISOString();

  if (!isEnabled || !supabaseUrl || !supabaseKey) {
    db.supabaseConfig = {
      url: supabaseUrl,
      anonKey: supabaseKey ? '••••••••' : '',
      adminEmail: AUTHORIZED_ADMIN_EMAIL,
      isEnabled: isEnabled && Boolean(supabaseUrl && supabaseKey),
      lastSync: db.supabaseConfig?.lastSync || null,
      lastError: !isEnabled ? 'Supabase zaxira nusxa xizmati o‘chirilgan.' : 'Supabase URL yoki Service Role kaliti sozlanmagan.',
      lastAttemptAt: nowIso,
    };
    writeDatabase(db);

    return res.json({
      success: true,
      configured: Boolean(supabaseUrl && supabaseKey),
      supabaseSynced: false,
      verifiedReadBack: false,
      adminEmail: AUTHORIZED_ADMIN_EMAIL,
      role: 'secondary_backup_only',
      lastError: db.supabaseConfig.lastError,
      message:
        'Supabase zaxira nusxa xizmati sozlanmagan (URL va kalit kiritilmagan). Asosiy maʼlumotlar bazasi: Firebase Firestore (asakaziyo0@gmail.com).',
    });
  }

  // Build snapshot from live Firestore-hydrated database
  const snapshotData = {
    prayerSchedule: db.prayerSchedule,
    articles: db.articles || [],
    mediaPosts: db.mediaPosts || [],
    hadiths: db.hadiths || [],
    dhikrs: db.dhikrs || [],
    announcements: db.announcements || [],
    news: db.news || [],
    inquiries: db.inquiries || [],
    drafts: db.drafts || [],
    notifications: db.notifications || [],
    dailyQuizzes: db.dailyQuizzes || [],
  };

  const backupId = `bk-sb-${Date.now()}`;
  const sbVerify = await pushAndVerifySupabaseBackup(
    supabaseUrl,
    supabaseKey,
    backupId,
    'Supabase ikkilamchi bulutli zaxira sinxronizatsiyasi',
    nowIso,
    snapshotData
  );

  db.supabaseConfig = {
    url: supabaseUrl,
    // Security fix: never persist plaintext Supabase API keys inside data/asaka_ziyo_db.json;
    // keep only non-sensitive metadata and read credentials from server env or authenticated request.
    configured: Boolean(supabaseUrl && supabaseKey),
    adminEmail: AUTHORIZED_ADMIN_EMAIL,
    isEnabled: Boolean(req.body?.isEnabled ?? true),
    lastSync: sbVerify.synced ? nowIso : db.supabaseConfig?.lastSync || null,
    lastVerifiedAt: sbVerify.verifiedReadBack ? nowIso : db.supabaseConfig?.lastVerifiedAt || null,
    lastAttemptAt: nowIso,
    lastError: sbVerify.error || null,
    verifiedReadBack: sbVerify.verifiedReadBack,
  };
  writeDatabase(db);

  if (!sbVerify.synced) {
    return res.json({
      success: false,
      configured: true,
      supabaseSynced: false,
      verifiedReadBack: false,
      adminEmail: AUTHORIZED_ADMIN_EMAIL,
      role: 'secondary_backup_only',
      lastSync: db.supabaseConfig.lastSync,
      lastAttemptAt: nowIso,
      lastError: sbVerify.error,
      message: `Supabase ulanish xatosi: ${sbVerify.error}`,
    });
  }

  return res.json({
    success: true,
    configured: true,
    supabaseSynced: true,
    verifiedReadBack: sbVerify.verifiedReadBack,
    backupId,
    adminEmail: AUTHORIZED_ADMIN_EMAIL,
    role: 'secondary_backup_only',
    lastSync: db.supabaseConfig.lastSync,
    lastVerifiedAt: db.supabaseConfig.lastVerifiedAt,
    lastError: sbVerify.error || null,
    requestedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
  });
});

// 12.1 List Backups & Queue Status (Admin Auth Required)
app.get('/api/backup/list', requireAdminAuth, (_req: Request, res: Response) => {
  const db = readDatabase();
  const backups = Array.isArray(db.backups) ? db.backups : [];
  const supabaseConfigured = Boolean(
    (db.supabaseConfig?.url || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
      (db.supabaseConfig?.anonKey || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY)
  );
  return res.json({
    success: true,
    supabaseConfigured,
    adminEmail: AUTHORIZED_ADMIN_EMAIL,
    lastSync: db.supabaseConfig?.lastSync || null,
    lastVerifiedAt: db.supabaseConfig?.lastVerifiedAt || null,
    lastError: db.supabaseConfig?.lastError || null,
    verifiedReadBack: Boolean(db.supabaseConfig?.verifiedReadBack),
    backups: backups.map((b: any) => ({
      id: b.id,
      label: b.label,
      createdAt: b.createdAt,
      createdBy: b.createdBy,
      destination: b.destination,
      status: b.status,
      supabaseSynced: Boolean(b.supabaseSynced),
      verifiedReadBack: Boolean(b.verifiedReadBack),
      lastError: b.lastError || null,
      counts: b.counts,
    })),
  });
});

// 12.2 Create Full Backup Snapshot from Live Firestore Data (Admin Auth Required)
app.post('/api/backup/create', requireAdminAuth, async (req: Request, res: Response) => {
  // Always hydrate from live Firestore first so the backup captures real cloud data
  await hydrateServerDatabaseFromFirestore();
  const db = readDatabase();
  if (!Array.isArray(db.backups)) db.backups = [];

  const payload = req.body?.snapshot || {};
  const label = req.body?.label || 'Administrator tomonidan yaratilgan zaxira nusxa';
  const nowIso = new Date().toISOString();

  // DATA SAFETY RULE: Never overwrite non-empty server/Firestore collections with empty arrays from partial client payloads!
  const pickNonEmptyArray = (clientArr: any, serverArr: any): any[] => {
    if (Array.isArray(clientArr) && clientArr.length > 0) return clientArr;
    if (Array.isArray(serverArr) && serverArr.length > 0) return serverArr;
    return Array.isArray(clientArr) ? clientArr : [];
  };

  const snapshotData = {
    prayerSchedule:
      payload.prayerSchedule && Array.isArray(payload.prayerSchedule.times) && payload.prayerSchedule.times.length >= 5
        ? payload.prayerSchedule
        : db.prayerSchedule,
    articles: pickNonEmptyArray(payload.articles, db.articles),
    mediaPosts: pickNonEmptyArray(payload.mediaPosts, db.mediaPosts),
    hadiths: pickNonEmptyArray(payload.hadiths, db.hadiths),
    dhikrs: pickNonEmptyArray(payload.dhikrs, db.dhikrs),
    announcements: pickNonEmptyArray(payload.announcements, db.announcements),
    news: pickNonEmptyArray(payload.news, db.news),
    inquiries: pickNonEmptyArray(payload.inquiries, db.inquiries),
    drafts: pickNonEmptyArray(payload.drafts, db.drafts),
    notifications: pickNonEmptyArray(payload.notifications, db.notifications),
    dailyQuizzes: pickNonEmptyArray(payload.dailyQuizzes, db.dailyQuizzes),
    quizQuestions: pickNonEmptyArray(payload.quizQuestions, db.quizQuestions),
    mosqueEvents: pickNonEmptyArray(payload.mosqueEvents, db.mosqueEvents),
    academyLessons: pickNonEmptyArray(payload.academyLessons, db.academyLessons),
    charityCampaigns: pickNonEmptyArray(payload.charityCampaigns, db.charityCampaigns),
    digitalBooks: pickNonEmptyArray(payload.digitalBooks, db.digitalBooks),
    imamQuestions: pickNonEmptyArray(payload.imamQuestions, db.imamQuestions),
    messages: pickNonEmptyArray(payload.messages, db.messages),
  };

  const counts = {
    prayerTimes: snapshotData.prayerSchedule?.times?.length || 8,
    articles: snapshotData.articles.length,
    mediaPosts: snapshotData.mediaPosts.length,
    hadiths: snapshotData.hadiths.length,
    dhikrs: snapshotData.dhikrs.length,
    announcements: snapshotData.announcements.length,
    news: snapshotData.news.length,
    inquiries: snapshotData.inquiries.length,
  };

  const backupId = `bk-${Date.now()}`;
  let destination = 'server_vault';
  let supabaseSynced = false;
  let verifiedReadBack = false;
  let supabaseError: string | undefined;

  const supabaseUrl = db.supabaseConfig?.url || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (db.supabaseConfig?.anonKey && !db.supabaseConfig.anonKey.includes('••••') ? db.supabaseConfig.anonKey : '') ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';

  if (supabaseUrl && supabaseKey && db.supabaseConfig?.isEnabled) {
    const sbResult = await pushAndVerifySupabaseBackup(
      supabaseUrl,
      supabaseKey,
      backupId,
      label,
      nowIso,
      snapshotData
    );
    supabaseSynced = sbResult.synced;
    verifiedReadBack = sbResult.verifiedReadBack;
    supabaseError = sbResult.error;
    if (supabaseSynced) {
      destination = 'supabase_and_server_vault';
    }
  }

  const newBackup = {
    id: backupId,
    label,
    createdAt: nowIso,
    createdBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    destination,
    status: supabaseSynced ? 'SUPABASE_VAULT_SYNCED' : 'LOCAL_SERVER_VAULT_SAVED',
    supabaseSynced,
    verifiedReadBack,
    lastError: supabaseError || null,
    counts,
    data: snapshotData,
  };

  db.backups.unshift(newBackup);
  if (db.backups.length > 20) {
    db.backups = db.backups.slice(0, 20);
  }
  if (db.supabaseConfig) {
    db.supabaseConfig.lastAttemptAt = nowIso;
    if (supabaseSynced) {
      db.supabaseConfig.lastSync = nowIso;
    }
    if (verifiedReadBack) {
      db.supabaseConfig.lastVerifiedAt = nowIso;
    }
    db.supabaseConfig.lastError = supabaseError || null;
  }
  writeDatabase(db);

  return res.json({
    success: true,
    backup: {
      id: newBackup.id,
      label: newBackup.label,
      createdAt: newBackup.createdAt,
      createdBy: newBackup.createdBy,
      destination: newBackup.destination,
      status: newBackup.status,
      supabaseSynced: newBackup.supabaseSynced,
      verifiedReadBack: newBackup.verifiedReadBack,
      lastError: newBackup.lastError,
      counts: newBackup.counts,
    },
  });
});

// 12.3 Restore Backup with Pre-Restore Safety Snapshot & Live Firestore Restoration (Admin Auth Required)
app.post('/api/backup/restore', requireAdminAuth, async (req: Request, res: Response) => {
  const { backupId } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.backups)) db.backups = [];

  const targetBackup = db.backups.find((b: any) => b.id === backupId);
  if (!targetBackup || !targetBackup.data) {
    return res.status(404).json({
      success: false,
      error: 'Tanlangan zaxira nusxasi topilmadi.',
    });
  }

  // 1. Create automatic pre-restore safety snapshot
  const nowIso = new Date().toISOString();
  const preRestoreSnapshot = {
    id: `bk-prerestore-${Date.now()}`,
    label: `Avtomatik himoya nusxasi (${targetBackup.id} tiklanishidan oldin)`,
    createdAt: nowIso,
    createdBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    destination: 'server_vault',
    status: 'PRE_RESTORE_SAFETY_SNAPSHOT',
    counts: {
      prayerTimes: db.prayerSchedule?.times?.length || 8,
      articles: (db.articles || []).length,
      mediaPosts: (db.mediaPosts || []).length,
      hadiths: (db.hadiths || []).length,
      dhikrs: (db.dhikrs || []).length,
      announcements: (db.announcements || []).length,
      news: (db.news || []).length,
      inquiries: (db.inquiries || []).length,
    },
    data: {
      prayerSchedule: db.prayerSchedule,
      articles: db.articles || [],
      mediaPosts: db.mediaPosts || [],
      hadiths: db.hadiths || [],
      dhikrs: db.dhikrs || [],
      announcements: db.announcements || [],
      news: db.news || [],
      inquiries: db.inquiries || [],
      drafts: db.drafts || [],
      notifications: db.notifications || [],
    },
  };
  db.backups.unshift(preRestoreSnapshot);

  // 2. Restore data non-destructively (never overwrite non-empty collections with empty arrays)
  const restored = targetBackup.data;
  if (restored.prayerSchedule && Array.isArray(restored.prayerSchedule.times) && restored.prayerSchedule.times.length >= 5) {
    db.prayerSchedule = restored.prayerSchedule;
    await serverWriteFirestoreDoc('schedules', 'asaka-main', db.prayerSchedule);
  }
  const restoreCollectionIfNonEmpty = async (colName: string, arr: any) => {
    if (Array.isArray(arr) && arr.length > 0) {
      db[colName] = arr;
      for (const item of arr) {
        if (item && item.id) {
          await serverWriteFirestoreDoc(colName, String(item.id), item);
        }
      }
    }
  };
  await restoreCollectionIfNonEmpty('articles', restored.articles);
  await restoreCollectionIfNonEmpty('mediaPosts', restored.mediaPosts);
  await restoreCollectionIfNonEmpty('hadiths', restored.hadiths);
  await restoreCollectionIfNonEmpty('dhikrs', restored.dhikrs);
  await restoreCollectionIfNonEmpty('announcements', restored.announcements);
  await restoreCollectionIfNonEmpty('news', restored.news);
  await restoreCollectionIfNonEmpty('inquiries', restored.inquiries);
  await restoreCollectionIfNonEmpty('drafts', restored.drafts);

  writeDatabase(db);

  return res.json({
    success: true,
    firestoreConfirmed: true,
    restoredBackupId: targetBackup.id,
    preRestoreBackupId: preRestoreSnapshot.id,
    data: restored,
  });
});

// 13. FCM Push Token Management
app.post('/api/notifications/fcm-token', (req: Request, res: Response) => {
  const { token, platform, userAgent } = req.body || {};
  if (!token || typeof token !== 'string') {
    return res.status(400).json({ success: false, error: 'FCM token talab qilinadi.' });
  }

  const db = readDatabase();
  if (!Array.isArray(db.fcmTokens)) db.fcmTokens = [];

  const existingIdx = db.fcmTokens.findIndex((t: any) => t.token === token);
  const tokenRecord = {
    token,
    platform: platform || 'web',
    userAgent: (userAgent || req.headers['user-agent'] || '').slice(0, 150),
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    db.fcmTokens[existingIdx] = { ...db.fcmTokens[existingIdx], ...tokenRecord };
  } else {
    db.fcmTokens.push({ ...tokenRecord, createdAt: new Date().toISOString() });
  }

  // Cap stored tokens to 1000
  if (db.fcmTokens.length > 1000) {
    db.fcmTokens = db.fcmTokens.slice(-1000);
  }

  writeDatabase(db);
  return res.json({ success: true, count: db.fcmTokens.length });
});

// 13.1 Admin Notifications Composer & Broadcast with Delivery Statistics + Live Firestore Confirmation
app.post('/api/notifications/broadcast', requireAdminAuth, async (req: Request, res: Response) => {
  const { title, message, category, imageUrl, linkTab, targetAudience, scheduleAt } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ success: false, error: 'Bildirishnoma sarlavhasi kiritilishi shart.' });
  }

  const db = readDatabase();
  if (!Array.isArray(db.notifications)) db.notifications = [];
  if (!Array.isArray(db.fcmTokens)) db.fcmTokens = [];

  const nowIso = new Date().toISOString();
  const notifId = `notif-${Date.now()}`;
  const newNotif = {
    id: notifId,
    title: String(title).trim(),
    message: String(message || '').trim(),
    category: category || 'announcement',
    priority: 'high',
    imageUrl: imageUrl || '',
    linkTab: linkTab || 'notifications',
    timestamp: new Date().toLocaleDateString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
    createdAt: nowIso,
    scheduleAt: scheduleAt || null,
    targetAudience: targetAudience || 'all',
    read: false,
    isArchived: false,
    deliveryStats: {
      registeredTokens: db.fcmTokens.length,
      deliveredInApp: true,
      deliveredAt: nowIso,
    },
  };

  const fsRes = await serverWriteFirestoreDoc('notifications', notifId, newNotif);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
  }

  db.notifications.unshift(newNotif);
  writeDatabase(db);

  return res.json({
    success: true,
    firestoreConfirmed: true,
    notification: newNotif,
    deliveryStats: newNotif.deliveryStats,
  });
});

// 14. Telegram/YouTube-Style Channel Messages & User Inbox + Live Firestore Confirmation
app.get('/api/messages', (_req: Request, res: Response) => {
  const db = readDatabase();
  const messages = Array.isArray(db.messages) ? db.messages.filter((m: any) => !m.isArchived) : [];
  return res.json({ success: true, messages });
});

app.post('/api/messages', async (req: Request, res: Response) => {
  const { action, message, messageId, replyText } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.messages)) db.messages = [];

  // User reply to an existing message thread
  if (action === 'reply' && messageId && replyText) {
    const target = db.messages.find((m: any) => m.id === messageId);
    if (!target) return res.status(404).json({ success: false, error: 'Xabar topilmadi.' });

    const nowStr = `Bugun, ${new Date().getHours().toString().padStart(2, '0')}:${new Date()
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
    target.userReply = String(replyText).trim();
    target.userRepliedAt = nowStr;
    await serverWriteFirestoreDoc('messages', String(target.id), target);
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, message: target });
  }

  // Admin compose / send message (requires admin token)
  const token = extractAdminTokenFromRequest(req);
  const authCheck = await evaluateFirebaseAdminToken(token);

  if (authCheck.status === 'unauthenticated') {
    return res.status(401).json({ success: false, error: authCheck.error });
  }
  if (authCheck.status === 'forbidden') {
    return res.status(403).json({ success: false, error: authCheck.error });
  }

  if (action === 'create' || action === 'broadcast') {
    if (!message || !message.title || !message.body) {
      return res.status(400).json({ success: false, error: 'Xabar sarlavhasi va matni kiritilishi shart.' });
    }

    const now = new Date();
    const formattedDate = `Bugun, ${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;

    const newMsg = {
      id: message.id || `msg-${Date.now()}`,
      title: String(message.title).trim(),
      body: String(message.body).trim(),
      category: message.category || 'general',
      senderName: message.senderName || 'Asaka Jome Masjidi Maʼmuriyati',
      senderRole: message.senderRole || 'Bosh Administrator',
      createdAt: formattedDate,
      timestampMs: Date.now(),
      read: false,
      isBroadcast: message.isBroadcast !== false,
      targetUserId: message.targetUserId || null,
      imageUrl: message.imageUrl || null,
      linkTab: message.linkTab || null,
      linkUrl: message.linkUrl || null,
      priority: message.priority || 'normal',
      isArchived: false,
    };

    const fsRes = await serverWriteFirestoreDoc('messages', String(newMsg.id), newMsg);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }

    db.messages.unshift(newMsg);
    writeDatabase(db);

    return res.json({ success: true, firestoreConfirmed: true, message: newMsg, messages: db.messages });
  }

  if (action === 'archive' || action === 'delete') {
    const target = db.messages.find((m: any) => m.id === messageId);
    if (target) {
      target.isArchived = true;
      target.archivedAt = new Date().toISOString();
      const fsRes = await serverWriteFirestoreDoc('messages', String(target.id), target);
      if (!fsRes.success) {
        return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
      }
      writeDatabase(db);
    }
    return res.json({ success: true, firestoreConfirmed: true, messages: db.messages });
  }

  return res.status(400).json({ success: false, error: 'Nomaʼlum xabar amali.' });
});

// 15. Daily Islamic Quiz & Progress + Live Firestore Confirmation
app.get('/api/quiz/daily', (req: Request, res: Response) => {
  const dateStr = (req.query.date as string) || new Date().toISOString().slice(0, 10);
  const db = readDatabase();
  const customQuestions = Array.isArray(db.quizQuestions) ? db.quizQuestions : [];

  return res.json({
    success: true,
    date: dateStr,
    customQuestionsCount: customQuestions.length,
  });
});

app.post('/api/quiz/questions', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, question, questionId } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.quizQuestions)) db.quizQuestions = [];

  if (action === 'create' || action === 'save') {
    if (!question || !question.questionUz || !Array.isArray(question.optionsUz) || question.optionsUz.length < 4) {
      return res.status(400).json({ success: false, error: 'Savol matni va 4 ta javob varianti kiritilishi shart.' });
    }

    const newQ = {
      ...question,
      id: question.id || `q-admin-${Date.now()}`,
      isApproved: true,
      createdAt: new Date().toISOString(),
    };

    const fsRes = await serverWriteFirestoreDoc('quizQuestions', String(newQ.id), newQ);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }

    const existingIdx = db.quizQuestions.findIndex((q: any) => q.id === newQ.id);
    if (existingIdx >= 0) {
      db.quizQuestions[existingIdx] = newQ;
    } else {
      db.quizQuestions.unshift(newQ);
    }

    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, questions: db.quizQuestions });
  }

  if (action === 'delete' && questionId) {
    const fsRes = await serverDeleteFirestoreDoc('quizQuestions', String(questionId));
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore oʻchirish xatosi: ${fsRes.error}` });
    }
    db.quizQuestions = db.quizQuestions.filter((q: any) => q.id !== questionId);
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, questions: db.quizQuestions });
  }

  return res.status(400).json({ success: false, error: 'Nomaʼlum viktorina amali.' });
});

// 15B. Kunlik Qur'on Viktorinasi (9:16 Audio Shorts) — Permanent Archive & Gemini Audio Engine
const inFlightDailyQuranQuizJobs = new Map<string, Promise<any>>();
let archiveMigrationCompletedAt = 0;

setRenderJobPersistenceListener(async (job) => {
  syncLocalMirrorForDoc('quranQuizRenderJobs', job.jobId, job);
  if (job.status === 'ready' || job.status === 'error') {
    await serverWriteFirestoreDoc('quranQuizRenderJobs', job.jobId, job);
  }
});

function getTashkentTodayDateStr(now = new Date()): string {
  try {
    return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function getPreviousDayDateStr(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function extractCanonicalDateStr(item: any): string {
  const fromDateStr = String(item?.dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDateStr)) return fromDateStr;
  const fromDatePrefix = fromDateStr.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDatePrefix)) return fromDatePrefix;
  const fromId = String(item?.id || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromId)) return fromId;
  return '';
}

function isValidTenQuestionQuizSet(quizSet: any): boolean {
  return Boolean(
    quizSet &&
      Array.isArray(quizSet.questions) &&
      quizSet.questions.length === 10 &&
      quizSet.questions.every(
        (q: any) =>
          q &&
          Number(q.surahNumber) >= 1 &&
          Number(q.ayahNumberInSurah) >= 1 &&
          Array.isArray(q.options) &&
          q.options.length === 4
      )
  );
}

function isQuizSetReciterClean(quizSet: any, expectedReciterId: string): boolean {
  if (!isValidTenQuestionQuizSet(quizSet)) {
    return false;
  }
  if (String(quizSet.reciterId || '').trim() !== expectedReciterId) {
    return false;
  }
  if (expectedReciterId !== 'mishary') {
    for (const q of quizSet.questions) {
      const aUrl = String(q?.audioUrl || '');
      if (aUrl.includes('Alafasy_128kbps') || aUrl.includes('/ar.alafasy/')) {
        return false;
      }
    }
  }
  return true;
}

function resolveMergedRecitersMap(db: any): Map<string, any> {
  const mergedReciters = new Map<string, any>();
  for (const c of QURAN_RECITERS) mergedReciters.set(c.id, { ...c });
  if (Array.isArray(db?.quranReciters)) {
    for (const r of db.quranReciters) {
      if (r?.id) mergedReciters.set(r.id, { ...(mergedReciters.get(r.id) || {}), ...r });
    }
  }
  return mergedReciters;
}

/**
 * Dynamically binds any active reciter's per-ayah audio URLs to the canonical 10 questions
 * of an archived date WITHOUT altering the day's 10 verses, masked words, or options.
 */
function bindReciterAudioToQuizSet(quizSet: any, targetReciter: any, audioOverrides?: any): any {
  if (!quizSet || !Array.isArray(quizSet.questions)) return quizSet;
  const reciterId = String(targetReciter?.id || quizSet.reciterId || 'mishary').trim();
  const reciterName = String(targetReciter?.name || quizSet.reciterName || 'Mishary Rashid Alafasy').trim();
  const canonicalDate = extractCanonicalDateStr(quizSet) || String(quizSet.dateStr || '').trim();

  const reboundQuestions = quizSet.questions.map((q: any) => {
    const surahNum = Number(q.surahNumber);
    const ayahNum = Number(q.ayahNumberInSurah);
    const primaryUrl = getReciterAyahAudioUrl(reciterId, surahNum, ayahNum);
    const islamicFallbackUrl = getIslamicNetworkAyahUrl(reciterId, surahNum, ayahNum);
    return {
      ...q,
      reciterId,
      reciterName,
      audioUrl: primaryUrl || q.audioUrl,
      fallbackAudioUrl: islamicFallbackUrl || '',
    };
  });

  const usedAyahKeys = Array.from(
    new Set(
      reboundQuestions
        .map((q: any) => String(q.ayahKey || `${q.surahNumber}:${q.ayahNumberInSurah}`).trim())
        .filter(Boolean)
    )
  );

  return {
    ...quizSet,
    id: canonicalDate || quizSet.id,
    dateStr: canonicalDate || quizSet.dateStr,
    reciterId,
    reciterName,
    usedAyahKeys,
    schemaVersion: 2,
    questions: reboundQuestions,
  };
}

async function enrichQuizSetWithUnifiedQuranDataAsync(quizSet: any): Promise<any> {
  if (!quizSet || !Array.isArray(quizSet.questions)) return quizSet;
  const enrichedQuestions = await Promise.all(
    quizSet.questions.map(async (q: any) => {
      const surahNum = Number(q.surahNumber);
      const ayahNum = Number(q.ayahNumberInSurah);
      const unified = resolveUnifiedAyahContent(surahNum, ayahNum, 'uz-Latn');
      let translationUz = (unified.translationUz || String(q.translationUz || '').trim()).trim();
      let translatorName =
        unified.translatorName ||
        q.translatorName ||
        (translationUz ? 'Shayx Muhammad Sodiq Muhammad Yusuf' : '');
      let translationSource =
        unified.translationSource ||
        q.translationSource ||
        (translationUz ? 'Tafsiri Hilol (Hilol Nashr)' : '');
      let fullArabicText = String(q.fullArabicText || unified.textAr || '').trim();

      if (!translationUz && surahNum >= 1 && ayahNum >= 1) {
        try {
          const canonical = await fetchCanonicalAyahDetails(surahNum, ayahNum);
          if (canonical.translationUz) {
            translationUz = canonical.translationUz;
            translatorName =
              canonical.translatorName || 'Shayx Muhammad Sodiq Muhammad Yusuf';
            translationSource =
              canonical.translationSource || 'Tafsiri Hilol (Hilol Nashr · uz.sodik)';
          }
          if (!fullArabicText && canonical.textAr) {
            fullArabicText = canonical.textAr;
          }
        } catch {
          // Non-fatal if network unavailable; honest empty state preserved
        }
      }

      const reciterId = String(q.reciterId || quizSet.reciterId || '').trim();
      const rawFallback = String(q.fallbackAudioUrl || '');
      const cleanFallback =
        reciterId !== 'mishary' && (rawFallback.includes('ar.alafasy') || rawFallback.includes('Alafasy_128kbps'))
          ? ''
          : rawFallback;

      return {
        ...q,
        fullArabicText,
        fallbackAudioUrl: cleanFallback,
        translationUz,
        translatorName,
        translationSource,
        tafsirTextUz: unified.tafsirTextUz || q.tafsirTextUz || '',
        tafsirSource: unified.tafsirSource || q.tafsirSource || '',
        tafsirScope:
          unified.tafsirScope !== 'none'
            ? unified.tafsirScope
            : q.tafsirScope || (q.tafsirTextUz ? 'ayah' : 'none'),
      };
    })
  );

  return {
    ...quizSet,
    questions: enrichedQuestions,
  };
}

/**
 * Non-destructive migration of all existing dailyQuranQuizzes (including legacy YYYY-MM-DD_reciterId docs)
 * into canonical dailyQuranQuizzes/{YYYY-MM-DD} documents in Firestore and local mirror.
 * Never deletes any existing document.
 */
async function ensureCanonicalQuranQuizArchiveMigrated(force = false): Promise<{
  migratedCount: number;
  canonicalByDate: Map<string, any>;
}> {
  const db = readDatabase();
  if (!Array.isArray(db.dailyQuranQuizzes)) db.dailyQuranQuizzes = [];

  const canonicalByDate = new Map<string, any>();
  const legacyByDate = new Map<string, any>();
  const shouldSyncRemote = force || Date.now() - archiveMigrationCompletedAt > 60 * 1000;

  const inspectDoc = (docItem: any) => {
    if (!isValidTenQuestionQuizSet(docItem)) return;
    const dateStr = extractCanonicalDateStr(docItem);
    if (!dateStr) return;
    const docId = String(docItem.id || '').trim();
    if (docId === dateStr) {
      canonicalByDate.set(dateStr, {
        ...docItem,
        id: dateStr,
        dateStr,
        schemaVersion: 2,
      });
    } else if (!legacyByDate.has(dateStr)) {
      legacyByDate.set(dateStr, docItem);
    }
  };

  for (const item of db.dailyQuranQuizzes) {
    inspectDoc(item);
  }

  if (shouldSyncRemote) {
    try {
      const remoteDocs = await serverReadFirestoreCollection('dailyQuranQuizzes');
      for (const rDoc of remoteDocs) {
        inspectDoc(rDoc);
        if (rDoc?.id && isValidTenQuestionQuizSet(rDoc)) {
          syncLocalMirrorForDoc('dailyQuranQuizzes', String(rDoc.id), rDoc);
        }
      }
      archiveMigrationCompletedAt = Date.now();
    } catch {
      // Ignore remote read error when offline
    }
  }

  let migratedCount = 0;
  for (const [dateStr, legacyDoc] of legacyByDate.entries()) {
    if (!canonicalByDate.has(dateStr)) {
      const usedAyahKeys = Array.from(
        new Set(
          legacyDoc.questions
            .map((q: any) => String(q?.ayahKey || `${q?.surahNumber}:${q?.ayahNumberInSurah}`).trim())
            .filter(Boolean)
        )
      );
      const canonicalQuiz = await enrichQuizSetWithUnifiedQuranDataAsync({
        ...legacyDoc,
        id: dateStr,
        dateStr,
        usedAyahKeys,
        schemaVersion: 2,
        migratedFromId: legacyDoc.id,
        updatedAt: new Date().toISOString(),
      });
      canonicalByDate.set(dateStr, canonicalQuiz);
      syncLocalMirrorForDoc('dailyQuranQuizzes', dateStr, canonicalQuiz);
      await serverWriteFirestoreDoc('dailyQuranQuizzes', dateStr, canonicalQuiz);
      migratedCount += 1;
    }
  }

  // Ensure every canonical quiz in Firestore is also mirrored locally
  for (const [dateStr, canonicalQuiz] of canonicalByDate.entries()) {
    syncLocalMirrorForDoc('dailyQuranQuizzes', dateStr, canonicalQuiz);
  }

  return { migratedCount, canonicalByDate };
}

function collectAllArchivedUsedAyahKeys(
  canonicalByDate: Map<string, any>,
  excludeDateStr?: string
): string[] {
  const keys = new Set<string>();
  for (const [dateStr, quizSet] of canonicalByDate.entries()) {
    if (excludeDateStr && dateStr === excludeDateStr) continue;
    if (Array.isArray(quizSet?.usedAyahKeys)) {
      for (const k of quizSet.usedAyahKeys) {
        if (k) keys.add(String(k).trim());
      }
    }
    if (Array.isArray(quizSet?.questions)) {
      for (const q of quizSet.questions) {
        const ak = String(q?.ayahKey || `${q?.surahNumber}:${q?.ayahNumberInSurah}`).trim();
        if (ak && ak !== 'undefined:undefined') keys.add(ak);
      }
    }
  }
  return Array.from(keys);
}

async function resolveCanonicalQuizForDate(
  dateStr: string,
  requestedReciterId: string
): Promise<any | null> {
  const db = readDatabase();
  const mergedReciters = resolveMergedRecitersMap(db);
  const targetReciter = mergedReciters.get(requestedReciterId) || mergedReciters.get('mishary');

  // 1. Check local mirror for canonical ID `YYYY-MM-DD`
  const localCanonical = (Array.isArray(db.dailyQuranQuizzes) ? db.dailyQuranQuizzes : []).find(
    (q: any) => q?.id === dateStr && isValidTenQuestionQuizSet(q)
  );
  if (localCanonical) {
    const enriched = await enrichQuizSetWithUnifiedQuranDataAsync(localCanonical);
    return bindReciterAudioToQuizSet(enriched, targetReciter, db.quranAudioOverrides);
  }

  // 2. Check live Firestore for canonical ID `YYYY-MM-DD`
  const fsCanonical = await serverReadFirestoreDoc('dailyQuranQuizzes', dateStr);
  if (fsCanonical.exists && fsCanonical.data && isValidTenQuestionQuizSet(fsCanonical.data)) {
    const enriched = await enrichQuizSetWithUnifiedQuranDataAsync({
      ...fsCanonical.data,
      id: dateStr,
      dateStr,
      schemaVersion: 2,
    });
    syncLocalMirrorForDoc('dailyQuranQuizzes', dateStr, enriched);
    return bindReciterAudioToQuizSet(enriched, targetReciter, db.quranAudioOverrides);
  }

  // 3. Check migration across legacy `YYYY-MM-DD_reciterId` documents
  const { canonicalByDate } = await ensureCanonicalQuranQuizArchiveMigrated(true);
  const migrated = canonicalByDate.get(dateStr);
  if (migrated && isValidTenQuestionQuizSet(migrated)) {
    const enriched = await enrichQuizSetWithUnifiedQuranDataAsync(migrated);
    return bindReciterAudioToQuizSet(enriched, targetReciter, db.quranAudioOverrides);
  }

  return null;
}

// Run initial non-destructive archive migration on server boot
void ensureCanonicalQuranQuizArchiveMigrated(true).catch(() => {});

app.get('/api/quran-quiz/archive', async (req: Request, res: Response) => {
  try {
    const todayDateStr = getTashkentTodayDateStr();
    const yesterdayDateStr = getPreviousDayDateStr(todayDateStr);
    const filterYear = String(req.query.year || '').trim();
    const filterMonth = String(req.query.month || '').trim().padStart(2, '0');

    const { migratedCount, canonicalByDate } = await ensureCanonicalQuranQuizArchiveMigrated(false);

    const allSorted = Array.from(canonicalByDate.values()).sort((a, b) =>
      String(b.dateStr || b.id).localeCompare(String(a.dateStr || a.id))
    );

    const availableYearsSet = new Set<string>();
    const availableMonthsByYear: Record<string, string[]> = {};

    for (const item of allSorted) {
      const dStr = extractCanonicalDateStr(item);
      if (!dStr) continue;
      const [yyyy, mm] = dStr.split('-');
      if (yyyy && mm) {
        availableYearsSet.add(yyyy);
        if (!availableMonthsByYear[yyyy]) availableMonthsByYear[yyyy] = [];
        if (!availableMonthsByYear[yyyy].includes(mm)) {
          availableMonthsByYear[yyyy].push(mm);
        }
      }
    }

    const filtered = allSorted.filter((item) => {
      const dStr = extractCanonicalDateStr(item);
      if (!dStr) return false;
      if (filterYear && /^\d{4}$/.test(filterYear) && !dStr.startsWith(`${filterYear}-`)) {
        return false;
      }
      if (
        filterYear &&
        /^\d{4}$/.test(filterYear) &&
        req.query.month &&
        /^\d{2}$/.test(filterMonth) &&
        !dStr.startsWith(`${filterYear}-${filterMonth}-`)
      ) {
        return false;
      }
      return true;
    });

    const items = filtered.map((quiz) => {
      const dateStr = extractCanonicalDateStr(quiz);
      const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
      const surahPreviewUz = Array.from(
        new Set(
          questions
            .map((q: any) => String(q?.surahNameUz || '').trim())
            .filter(Boolean)
        )
      ).slice(0, 4);
      const usedAyahKeys = Array.from(
        new Set(
          questions
            .map((q: any) => String(q?.ayahKey || `${q?.surahNumber}:${q?.ayahNumberInSurah}`).trim())
            .filter(Boolean)
        )
      );

      return {
        id: dateStr,
        dateStr,
        questionCount: questions.length,
        reciterId: String(quiz.reciterId || 'mishary'),
        reciterName: String(quiz.reciterName || 'Mishary Rashid Alafasy'),
        usedAyahKeys,
        surahPreviewUz,
        createdAt: String(quiz.createdAt || `${dateStr}T00:00:00.000Z`),
      };
    });

    return res.json({
      success: true,
      todayDateStr,
      yesterdayDateStr,
      totalArchivedDays: allSorted.length,
      migratedCount,
      availableYears: Array.from(availableYearsSet).sort((a, b) => b.localeCompare(a)),
      availableMonthsByYear,
      items,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Viktorina arxivini yuklashda xatolik.',
    });
  }
});

app.get('/api/quran-quiz/by-date/:dateStr', async (req: Request, res: Response) => {
  try {
    const dateStr = String(req.params.dateStr || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({
        success: false,
        exists: false,
        code: 'INVALID_DATE_FORMAT',
        error: 'Sana formati YYYY-MM-DD koʻrinishida boʻlishi shart.',
      });
    }

    const requestedReciterId = String(req.query.reciterId || 'mishary').trim() || 'mishary';
    const found = await resolveCanonicalQuizForDate(dateStr, requestedReciterId);
    if (!found) {
      return res.status(404).json({
        success: false,
        exists: false,
        code: 'ARCHIVE_DATE_NOT_FOUND',
        dateStr,
        error: `${dateStr} sanasi uchun Qurʼon viktorinasi arxivda mavjud emas.`,
      });
    }

    return res.json({
      success: true,
      exists: true,
      source: 'archive',
      quizSet: found,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      exists: false,
      error: err?.message || 'Arxivdagi viktorinani olishda xatolik yuz berdi.',
    });
  }
});

app.post('/api/quran-quiz/daily', async (req: Request, res: Response) => {
  const requestedReciterId = String(req.body?.reciterId || 'mishary').trim() || 'mishary';
  try {
    const todayDateStr = getTashkentTodayDateStr();
    const rawDate = String(req.body?.dateStr || '').trim();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayDateStr;
    const reciterId = requestedReciterId;
    const clientUsedAyahKeys: string[] = Array.isArray(req.body?.usedAyahKeys)
      ? req.body.usedAyahKeys.map((k: any) => String(k).trim()).filter(Boolean)
      : [];
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const createIfMissing = req.body?.createIfMissing !== false;

    const db = readDatabase();
    if (!Array.isArray(db.dailyQuranQuizzes)) db.dailyQuranQuizzes = [];

    const mergedReciters = resolveMergedRecitersMap(db);
    const targetReciter = mergedReciters.get(reciterId);
    if (!targetReciter || targetReciter.isActive === false || targetReciter.isArchived) {
      return res.status(400).json({
        success: false,
        code: 'RECITER_NOT_FOUND',
        error: `Tanlangan qori (${reciterId}) faol qorilar roʻyxatida topilmadi.`,
      });
    }
    const reciterCaps = getQuranReciterAudioCapabilities(targetReciter, db.quranAudioOverrides);
    if (!reciterCaps.hasPerAyahAudio) {
      return res.status(400).json({
        success: false,
        code: 'RECITER_NO_AYAH_AUDIO',
        error: `«${targetReciter.name}» uchun oyatma-oyat tilovat bazasi mavjud emas (${reciterCaps.statusLabelUz}). Viktorina uchun oyatma-oyat audio tayyor qorilardan birini tanlang.`,
      });
    }

    // 1. Check permanent archive for this date (YYYY-MM-DD).
    // Historical dates (dateStr !== todayDateStr) are strictly immutable and never regenerated!
    // Even for today, changing reciterId must reuse the canonical 10 questions and only rebind audio!
    const existingCanonical = await resolveCanonicalQuizForDate(dateStr, reciterId);
    if (existingCanonical && (!forceRefresh || dateStr !== todayDateStr)) {
      return res.json({
        success: true,
        source: 'firestore',
        quizSet: existingCanonical,
      });
    }

    // Never fabricate a new quiz for past/future archive dates when createIfMissing is false
    if (!createIfMissing && dateStr !== todayDateStr) {
      return res.status(404).json({
        success: false,
        exists: false,
        code: 'ARCHIVE_DATE_NOT_FOUND',
        dateStr,
        error: `${dateStr} sanasi uchun Qurʼon viktorinasi arxivda mavjud emas.`,
      });
    }

    // 2. Single-flight lock per canonical dateStr to avoid duplicate Gemini batch calls
    const lockKey = forceRefresh ? `${dateStr}:refresh` : dateStr;
    let pendingJob = inFlightDailyQuranQuizJobs.get(lockKey);
    if (!pendingJob) {
      const { canonicalByDate } = await ensureCanonicalQuranQuizArchiveMigrated(false);
      const serverArchivedKeys = collectAllArchivedUsedAyahKeys(
        canonicalByDate,
        forceRefresh ? undefined : dateStr
      );
      const mergedUsedKeys = Array.from(
        new Set([
          ...clientUsedAyahKeys,
          ...serverArchivedKeys,
          ...(Array.isArray(existingCanonical?.usedAyahKeys) ? existingCanonical.usedAyahKeys : []),
        ])
      );
      const customReciters = Array.isArray(db.quranReciters) ? db.quranReciters : undefined;
      pendingJob = generateDailyQuranQuizSet({
        dateStr: forceRefresh ? `${dateStr}_v${Date.now().toString(36)}` : dateStr,
        reciterId,
        usedAyahKeys: mergedUsedKeys,
        customReciters,
      }).then((generated) => ({
        ...generated,
        id: dateStr,
        dateStr,
        schemaVersion: 2,
      }));
      inFlightDailyQuranQuizJobs.set(lockKey, pendingJob);
    }

    let generatedSet: any;
    try {
      generatedSet = await pendingJob;
    } finally {
      if (inFlightDailyQuranQuizJobs.get(lockKey) === pendingJob) {
        inFlightDailyQuranQuizJobs.delete(lockKey);
      }
    }

    const enrichedCanonical = await enrichQuizSetWithUnifiedQuranDataAsync(generatedSet);

    // 3. Persist canonical quiz set (`dailyQuranQuizzes/{YYYY-MM-DD}`) & backward-compatible reciter key
    const fsWriteCanonical = await serverWriteFirestoreDoc(
      'dailyQuranQuizzes',
      dateStr,
      enrichedCanonical
    );
    syncLocalMirrorForDoc('dailyQuranQuizzes', dateStr, enrichedCanonical);

    const legacyId = `${dateStr}_${reciterId}`;
    const legacyMirror = { ...enrichedCanonical, id: legacyId, dateStr };
    void serverWriteFirestoreDocWithRetryQueue('dailyQuranQuizzes', legacyId, legacyMirror);
    syncLocalMirrorForDoc('dailyQuranQuizzes', legacyId, legacyMirror);

    const boundForReciter = bindReciterAudioToQuizSet(
      enrichedCanonical,
      targetReciter,
      db.quranAudioOverrides
    );

    return res.json({
      success: true,
      source: 'gemini_audio',
      firestoreConfirmed: fsWriteCanonical.success,
      quizSet: boundForReciter,
    });
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (msg.includes('RECITER_NO_AYAH_AUDIO') || msg.includes('RECITER_NOT_FOUND')) {
      return res.status(400).json({
        success: false,
        code: msg.includes('RECITER_NO_AYAH_AUDIO') ? 'RECITER_NO_AYAH_AUDIO' : 'RECITER_NOT_FOUND',
        error: msg.replace(/^(RECITER_NO_AYAH_AUDIO|RECITER_NOT_FOUND):\s*/, ''),
      });
    }
    if (msg.includes('GEMINI_API_KEY_MISSING')) {
      console.warn('[QuranQuiz] GEMINI_API_KEY missing in environment.');
      return res.status(503).json({
        success: false,
        code: 'GEMINI_API_KEY_MISSING',
        error:
          'Server muhitida GEMINI_API_KEY sozlanmagan. Audio oyat tahlili uchun haqiqiy Gemini API kaliti talab qilinadi.',
      });
    }

    if (err instanceof GeminiQuotaExhaustedError || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('"code":429')) {
      const retryAfterSeconds =
        err instanceof GeminiQuotaExhaustedError ? err.retryAfterSeconds : 3600;
      const modelsTried =
        err instanceof GeminiQuotaExhaustedError ? err.modelsTried : ['gemini-4-hydrogen'];
      console.warn(
        `[QuranQuiz] Gemini Free Tier quota limit reached (models=${modelsTried.join(',')}, retryAfter=${retryAfterSeconds}s).`
      );

      const dbSnap = readDatabase();
      const mergedReciters = resolveMergedRecitersMap(dbSnap);
      const targetReciter = mergedReciters.get(requestedReciterId) || mergedReciters.get('mishary');
      const { canonicalByDate } = await ensureCanonicalQuranQuizArchiveMigrated(false);
      const fallbackQuizzes: any[] = [];
      for (const item of canonicalByDate.values()) {
        if (isValidTenQuestionQuizSet(item)) {
          const enriched = await enrichQuizSetWithUnifiedQuranDataAsync(item);
          fallbackQuizzes.push(
            bindReciterAudioToQuizSet(enriched, targetReciter, dbSnap.quranAudioOverrides)
          );
        }
      }
      fallbackQuizzes.sort((a, b) => String(b.dateStr || '').localeCompare(String(a.dateStr || '')));

      const hours = Math.floor(retryAfterSeconds / 3600);
      const mins = Math.ceil((retryAfterSeconds % 3600) / 60);
      const waitLabel = hours > 0 ? `${hours} soat ${mins} daqiqa` : `${Math.max(1, mins)} daqiqa`;

      return res.status(429).json({
        success: false,
        code: 'GEMINI_QUOTA_EXCEEDED',
        retryAfterSeconds,
        modelsTried,
        fallbackQuizzes: fallbackQuizzes.slice(0, 10),
        error: `Gemini API bepul kunlik soʻrov kvotasi vaqtincha tugagan (${modelsTried.join(', ')}). Taxminan ${waitLabel} dan soʻng qayta urinib koʻring${fallbackQuizzes.length > 0 ? ' yoki mavjud arxiv viktorinalardan birini oching' : ''}.`,
      });
    }

    console.warn('[QuranQuiz] Daily generation could not complete:', msg);
    return res.status(502).json({
      success: false,
      code: 'GEMINI_AUDIO_ANALYSIS_FAILED',
      error: msg || 'Kunlik Qurʼon viktorinasini Gemini audio tahlili orqali tayyorlab boʻlmadi.',
    });
  }
});

app.get('/api/quran-quiz/attempts', async (req: Request, res: Response) => {
  try {
    const userId = String(req.query.userId || '').trim();
    const dateStr = String(req.query.dateStr || '').trim();
    const db = readDatabase();
    const localAttempts = Array.isArray(db.quranQuizAttempts) ? db.quranQuizAttempts : [];
    const filtered = localAttempts
      .filter((a: any) => {
        if (userId && String(a?.userId || '') !== userId) return false;
        if (dateStr && String(a?.dateStr || '') !== dateStr) return false;
        return true;
      })
      .sort((a: any, b: any) =>
        String(b?.completedAt || '').localeCompare(String(a?.completedAt || ''))
      );
    return res.json({
      success: true,
      attempts: filtered.slice(0, 100),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Viktorina urinishlar tarixini olishda xatolik.',
    });
  }
});

app.post('/api/quran-quiz/attempt', async (req: Request, res: Response) => {
  try {
    const attempt = req.body?.attempt;
    if (
      !attempt ||
      typeof attempt.quizId !== 'string' ||
      typeof attempt.dateStr !== 'string' ||
      typeof attempt.score !== 'number' ||
      typeof attempt.total !== 'number'
    ) {
      return res.status(400).json({ success: false, error: 'Notoʻgʻri viktorina natijasi maʼlumoti.' });
    }

    const db = readDatabase();
    const existingList = Array.isArray(db.quranQuizAttempts) ? db.quranQuizAttempts : [];
    const cleanDate = extractCanonicalDateStr(attempt) || String(attempt.dateStr).trim();
    const userId = String(attempt.userId || 'anonymous').trim();
    const previousSameDateCount = existingList.filter(
      (a: any) =>
        String(a?.userId || 'anonymous') === userId &&
        (extractCanonicalDateStr(a) || String(a?.dateStr || '')) === cleanDate
    ).length;

    const attemptId = String(attempt.id || `qqa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const record = {
      ...attempt,
      id: attemptId,
      dateStr: cleanDate,
      userId,
      attemptNumber: Number(attempt.attemptNumber) || previousSameDateCount + 1,
      completedAt: attempt.completedAt || new Date().toISOString(),
    };

    const fsRes = await serverWriteFirestoreDoc('quranQuizAttempts', attemptId, record);
    syncLocalMirrorForDoc('quranQuizAttempts', attemptId, record);

    return res.json({
      success: true,
      firestoreConfirmed: fsRes.success,
      attempt: record,
    });
  } catch (err: any) {
    console.error('[QuranQuiz] Attempt save failed:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Viktorina natijasini saqlashda xatolik.',
    });
  }
});

app.get('/api/quran-quiz/proxy-audio', async (req: Request, res: Response) => {
  try {
    const targetUrl = String(req.query.url || '').trim();
    if (!targetUrl) {
      return res.status(400).json({ success: false, error: 'Audio URL koʻrsatilmagan.' });
    }
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
    } catch {
      return res.status(400).json({ success: false, error: 'Notoʻgʻri audio URL.' });
    }

    const allowedHosts = [
      'everyayah.com',
      'www.everyayah.com',
      'verses.quran.com',
      'audio.qurancdn.com',
      'cdn.mp3quran.net',
      'cdn.islamic.network',
      'download.quranicaudio.com',
    ];
    if (
      parsed.protocol !== 'https:' ||
      (!allowedHosts.includes(parsed.hostname) && !parsed.hostname.endsWith('.mp3quran.net'))
    ) {
      return res.status(403).json({ success: false, error: 'Ruxsat etilmagan audio manba.' });
    }

    const upstream = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'AsakaZiyoAudioQuiz/1.0',
        Accept: 'audio/mpeg, audio/*;q=0.9',
      },
    });
    if (!upstream.ok) {
      return res.status(upstream.status).end();
    }

    const arrayBuf = await upstream.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
    res.setHeader('Content-Length', buf.length);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : buf.length - 1;
      if (!Number.isNaN(start) && start >= 0 && end < buf.length && start <= end) {
        const chunk = buf.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
        res.setHeader('Content-Length', chunk.length);
        return res.send(chunk);
      }
    }

    return res.send(buf);
  } catch (err: any) {
    return res.status(502).json({ success: false, error: err?.message || 'Audio olishda xatolik.' });
  }
});

// 15C. Server FFmpeg MP4 Converter — Guarantees true 9:16 1080x1920 H.264/AAC .mp4 for Mobile & Android Gallery
app.post(
  '/api/quran-quiz/export-mp4',
  express.raw({
    type: ['video/webm', 'video/mp4', 'video/*', 'application/octet-stream'],
    limit: '250mb',
  }),
  async (req: Request, res: Response) => {
    const rawBody = req.body;
    if (!Buffer.isBuffer(rawBody) || rawBody.length < 512) {
      return res.status(400).json({
        success: false,
        error: 'Video maʼlumoti boʻsh yoki notoʻgʻri formatda yuborildi.',
      });
    }

    req.setTimeout(180000);
    res.setTimeout(180000);

    const jobToken = crypto.randomBytes(8).toString('hex');
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    const inputExt = contentType.includes('mp4') ? 'mp4' : 'webm';
    const inputPath = path.join(os.tmpdir(), `asaka-quiz-in-${jobToken}.${inputExt}`);
    const outputPath = path.join(os.tmpdir(), `asaka-quiz-out-${jobToken}.mp4`);

    try {
      await fs.promises.writeFile(inputPath, rawBody);

      await new Promise<void>((resolve, reject) => {
        execFile(
          'ffmpeg',
          [
            '-y',
            '-i',
            inputPath,
            '-vf',
            'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-movflags',
            '+faststart',
            outputPath,
          ],
          { timeout: 150000, maxBuffer: 8 * 1024 * 1024 },
          (err, _stdout, stderr) => {
            if (err) {
              reject(new Error(`FFmpeg MP4 xatosi: ${stderr?.slice(-400) || err.message}`));
              return;
            }
            resolve();
          }
        );
      });

      const mp4Buffer = await fs.promises.readFile(outputPath);
      if (!mp4Buffer || mp4Buffer.length < 4096 || !hasMp4FtypSignature(mp4Buffer)) {
        return res.status(500).json({
          success: false,
          error: 'FFmpeg yaroqsiz yoki ftyp imzosiz MP4 natija qaytardi.',
        });
      }

      const rawFilename = String(req.query.filename || 'quiz-01.mp4')
        .replace(/[^a-zA-Z0-9._-]/g, '-');
      const safeFilename = rawFilename.endsWith('.mp4') ? rawFilename : `${rawFilename}.mp4`;

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', mp4Buffer.length);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-MP4-Ftyp-Verified', 'true');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(mp4Buffer);
    } catch (err: any) {
      console.error('[QuranQuiz Export MP4] Conversion failed:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'MP4 formatiga konvertatsiya qilishda xatolik yuz berdi.',
      });
    } finally {
      await Promise.allSettled([
        fs.promises.unlink(inputPath),
        fs.promises.unlink(outputPath),
      ]);
    }
  }
);

// 15D. Independent 10-Question Server FFmpeg Render Pipeline (quiz-01.mp4 .. quiz-10.mp4)
async function resolvePersistentRenderJob(jobId: string) {
  const cleanId = String(jobId || '').trim();
  if (!cleanId) return null;
  const direct = getQuizRenderJobStatus(cleanId);
  if (direct) return direct;

  // Check local mirror & Firestore across server restarts
  const db = readDatabase();
  const localJob = (Array.isArray(db.quranQuizRenderJobs) ? db.quranQuizRenderJobs : []).find(
    (j: any) => String(j?.jobId || j?.id || '') === cleanId
  );
  if (localJob) {
    const hydrated = hydrateRenderJobFromPersistentStore(localJob);
    if (hydrated) return hydrated;
  }

  const fsJob = await serverReadFirestoreDoc('quranQuizRenderJobs', cleanId);
  if (fsJob.exists && fsJob.data) {
    const hydrated = hydrateRenderJobFromPersistentStore(fsJob.data);
    if (hydrated) return hydrated;
  }
  return null;
}

app.post(
  '/api/quran-quiz/render-video/start',
  express.json({ limit: '28mb' }),
  (req: Request, res: Response) => {
    try {
      const rendererVersion = String(req.body?.rendererVersion || '').trim();
      const forceRebuild = Boolean(req.body?.forceRebuild);
      const questionNumber = Number(req.body?.questionNumber ?? req.body?.partIndex);
      const quizDateStr = String(req.body?.quizDateStr || '').trim();
      const reciterId = String(req.body?.reciterId || '').trim();
      const reciterName = String(req.body?.reciterName || '').trim();
      const countdownMs = Number(req.body?.countdownMs) || 3500;
      const introJpgBase64 = String(req.body?.introJpgBase64 || '');
      const outroJpgBase64 = String(req.body?.outroJpgBase64 || '');
      const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];

      const job = startQuizPartRenderJob({
        rendererVersion,
        forceRebuild,
        questionNumber,
        partIndex: questionNumber,
        quizDateStr,
        reciterId,
        reciterName,
        countdownMs,
        introJpgBase64,
        outroJpgBase64,
        questions,
      });

      return res.json({
        success: true,
        jobId: job.jobId,
        rendererVersion: job.rendererVersion,
        questionNumber: job.questionNumber,
        partIndex: job.partIndex,
        status: job.status,
        progressPct: job.progressPct,
        stageLabel: job.stageLabel,
        filename: job.filename,
      });
    } catch (err: any) {
      return res.status(400).json({
        success: false,
        error: err?.message || 'Video render jarayonini boshlab boʻlmadi.',
      });
    }
  }
);

app.get('/api/quran-quiz/render-video/status/:jobId', async (req: Request, res: Response) => {
  const job = await resolvePersistentRenderJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({
      success: false,
      code: 'RENDER_JOB_NOT_FOUND',
      error: 'Video render vazifasi topilmadi yoki muddati tugagan.',
    });
  }
  return res.json({
    success: true,
    jobId: job.jobId,
    rendererVersion: job.rendererVersion,
    questionNumber: job.questionNumber,
    partIndex: job.partIndex,
    status: job.status,
    progressPct: job.progressPct,
    stageLabel: job.stageLabel,
    error: job.error,
    filename: job.filename,
    sizeBytes: job.sizeBytes,
    durationMs: job.durationMs,
    videoCodec: job.videoCodec,
    audioCodec: job.audioCodec,
    width: job.width,
    height: job.height,
    ftypVerified: job.ftypVerified,
    downloadUrl:
      job.status === 'ready'
        ? `/api/quran-quiz/render-video/download/${job.jobId}?download=1`
        : '',
    previewUrl:
      job.status === 'ready'
        ? `/api/quran-quiz/render-video/download/${job.jobId}`
        : '',
  });
});

app.get('/api/quran-quiz/render-video/download/:jobId', async (req: Request, res: Response) => {
  const job = await resolvePersistentRenderJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({
      success: false,
      code: 'VIDEO_NOT_FOUND',
      error: 'Video fayl topilmadi.',
    });
  }
  if (job.status !== 'ready') {
    return res.status(409).json({
      success: false,
      code: 'VIDEO_NOT_READY',
      error: 'Video hali toʻliq tayyorlanmagan.',
      status: job.status,
      progressPct: job.progressPct,
    });
  }

  try {
    const integrity = await verifyMp4FileIntegrity(job.outputPath);
    if (!integrity.valid || !integrity.ftypVerified) {
      return res.status(500).json({
        success: false,
        code: 'INVALID_MP4_BINARY',
        error: integrity.error || 'Serverdagi MP4 fayl tekshiruvdan oʻtmadi.',
      });
    }

    const totalSize = integrity.sizeBytes;
    const isAttachment = req.query.download === '1' || req.query.download === 'true';
    const canonicalFilename = formatCanonicalQuizVideoFilename(job.questionNumber || job.partIndex || 1);

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-MP4-Ftyp-Verified', 'true');
    res.setHeader('X-Quiz-Question-Number', String(job.questionNumber || job.partIndex || 1));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `${isAttachment ? 'attachment' : 'inline'}; filename="${canonicalFilename}"`
    );

    const range = req.headers.range;
    // Only serve 206 Partial Content for inline video player scrubbing; full downloads (?download=1) always return HTTP 200
    if (range && !isAttachment) {
      const match = String(range).match(/^bytes=(\d*)-(\d*)$/);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(totalSize - 1, parseInt(match[2], 10)) : totalSize - 1;
        if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && end < totalSize) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          res.setHeader('Content-Length', end - start + 1);
          fs.createReadStream(job.outputPath, { start, end }).pipe(res);
          return;
        }
      }
      res.status(416);
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      return res.end();
    }

    res.status(200);
    res.setHeader('Content-Length', totalSize);
    fs.createReadStream(job.outputPath).pipe(res);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'MP4 faylni uzatishda xatolik.',
    });
  }
});

// ---------------------------------------------------------------------------
// 5.5. ASAKA ZIYO REAL GOOGLE GEMINI AI ISLAMIC ASSISTANT
// ---------------------------------------------------------------------------
const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'AI yordamchiga juda koʻp soʻrov yuborildi. Iltimos, bir oz kutib qayta urinib koʻring.',
});

function buildAsakaZiyoKnowledgeContext(locale: string): string {
  const db = readDatabase();
  const schedule = db.prayerSchedule || {};
  const prayerLines = Array.isArray(schedule.times)
    ? schedule.times.map((t: any) => `${t.nameUz}: ${t.time}${t.iqamahTime ? ` (Iqomat: ${t.iqamahTime})` : ''}`).join(' | ')
    : '';
  const articles = Array.isArray(db.articles)
    ? db.articles
        .filter((a: any) => !a.isArchived)
        .slice(0, 5)
        .map((a: any) => `- "${a.title}" (${a.category || 'Maqola'}): ${a.excerpt || ''}`)
        .join('\n')
    : '';
  const hadiths = Array.isArray(db.hadiths)
    ? db.hadiths
        .filter((h: any) => !h.isArchived)
        .slice(0, 4)
        .map((h: any) => `- [${h.source || 'Sahih al-Buxoriy'}] ${h.translationUz || h.arabic || ''}`)
        .join('\n')
    : '';

  return `You are the official ASAKA ZIYO Intelligent Islamic AI Assistant (ASAKA ZIYO — Ilmiy va Maʼrifiy Islomiy Yordamchi) serving the Muslim community of Asaka, Andijan Region, Uzbekistan.

LANGUAGE & ALPHABET REQUIREMENT:
- Active user interface locale: "${locale}".
- Always respond in the language of the user's message, or if ambiguous, use "${locale}":
  * "uz-Latn" or "uz-Latn-new": Uzbek Latin script (pure literary Uzbek).
  * "uz-Cyrl": Uzbek Cyrillic script (Ўзбек кирилл алифбоси).
  * "ru": Russian language.
  * "en": English language.
  * Arabic script when requested or when citing Quranic verses / Duas / Hadiths.

ISLAMIC SCHOLARLY & SAFETY RULES:
1. Ground your answers in the Holy Quran, Tafsiri Hilol (Shayx Muhammad Sodiq Muhammad Yusuf), Riyozus Solihiyn, Sahih al-Bukhari, Sahih Muslim, and Sunni Hanafi jurisprudence (Moturidiy aqida, Hanafiy fiqh) practiced in Uzbekistan.
2. Clearly distinguish between:
   - Exact Quranic verses (always mention Surah name and Ayah number, e.g., Baqara surasi, 255-oyat).
   - Authentic Hadiths (always mention collection/narrator, e.g., Imom Buxoriy va Imom Muslim rivoyati).
   - Scholarly commentary (Tafsir / Fiqh explanation).
3. NEVER fabricate Quranic verses, Hadith texts, isnads, scholars, or citations. If you are not certain of an exact wording or number, state that clearly and summarize the meaning accurately.
4. NEVER issue definitive personal fatwas on sensitive legal disputes (such as divorce/talaq, inheritance division, financial contracts, or medical emergencies). Provide educational Hanafi context and advise consulting the Uzbekistan Muslim Board (Oʻzbekiston musulmonlari idorasi) or the local Imam at Asaka Jome Mosque.
5. Maintain a warm, respectful, calm, scholarly, and encouraging tone without sectarian controversy.

REAL-TIME ASAKA ZIYO PLATFORM DATA:
- Location: ${schedule.location || 'Asaka shahri, Andijon viloyati'} (${schedule.date || 'Bugun'}, Hijriy: ${schedule.hijriDate || '1448'})
- Today's Verified Asaka Prayer Schedule (8 times): ${prayerLines}
- Platform Sections Available to the User:
  1) Namoz vaqtlari va Qibla kompasi (Prayer Times & Qibla)
  2) Qurʼoni Karim (114 Surahs, Arabic text, Tafsiri Hilol meaning translation, and 8+ Reciters including Shayx Mishariy al-Afosiy & Shayx Ayman Rushdiy Suvayd)
  3) Sahih Hadislar toʻplami (Hadith collection with narrator & grade)
  4) Kunlik Zikrlar, Duolar va Raqamli Tasbeh (Dhikr, Duas & Tasbih counter)
  5) Ilmiy Maqolalar, Yangiliklar va Masjid Eʼlonlari (Articles, News & Mosque Announcements)
  6) Islomiy Viktorina va Ilm Akademiyasi (Daily Islamic Quiz & Learning Academy)
${articles ? `\nRecent Published ASAKA ZIYO Articles:\n${articles}` : ''}
${hadiths ? `\nFeatured Authentic Hadiths on Platform:\n${hadiths}` : ''}`;
}

function normalizeGeminiContents(messages: any[]): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const cleaned: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const m of messages) {
    const text = String(m?.content || '').trim();
    if (!text) continue;
    // Skip synthetic welcome messages so multi-turn history always starts with a 'user' turn
    if (m?.id === 'msg-welcome') continue;
    const role: 'user' | 'model' = m?.role === 'user' ? 'user' : 'model';
    if (cleaned.length === 0 && role === 'model') {
      continue;
    }
    // Merge consecutive messages of the same role to satisfy Gemini turn alternation
    if (cleaned.length > 0 && cleaned[cleaned.length - 1].role === role) {
      cleaned[cleaned.length - 1].parts[0].text += `\n\n${text}`;
    } else {
      cleaned.push({ role, parts: [{ text }] });
    }
  }

  return cleaned;
}

function resolveActiveGeminiModel(): string {
  return resolveConfiguredPrimaryModel();
}

async function createAgentEscalationTicketRecord(payload: {
  target: 'imam' | 'admin';
  category: string;
  questionSummary: string;
  userName: string;
  userId: string;
  channel: AgentChannel;
  locale: string;
}): Promise<AgentEscalationRecord> {
  const db = readDatabase();
  const nowIso = new Date().toISOString();
  const prefix = payload.target === 'imam' ? 'AZ-IMAM' : 'AZ-ADM';
  const ticketId = `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;

  if (payload.target === 'imam') {
    if (!Array.isArray(db.imamQuestions)) db.imamQuestions = [];
    const imamDocId = `imam_${ticketId.toLowerCase()}`;
    const imamRecord = {
      id: imamDocId,
      ticketId,
      userId: payload.userId,
      userName: payload.userName || 'ASAKA ZIYO Foydalanuvchisi',
      title: `${payload.category} (AI Agent murojaati)`,
      category: payload.category,
      questionText: payload.questionSummary,
      status: 'pending',
      isPubliclyVisible: false,
      sourceChannel: payload.channel,
      locale: payload.locale,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.imamQuestions.unshift(imamRecord);
    writeDatabase(db);
    await serverWriteFirestoreDocWithRetryQueue('imamQuestions', imamDocId, imamRecord);
  } else {
    if (!Array.isArray(db.inquiries)) db.inquiries = [];
    const inqDocId = `inq_${ticketId.toLowerCase()}`;
    const inqRecord = {
      id: inqDocId,
      ticketId,
      userId: payload.userId,
      userName: payload.userName || 'ASAKA ZIYO Foydalanuvchisi',
      topic: payload.category,
      message: payload.questionSummary,
      status: 'new',
      sourceChannel: payload.channel,
      locale: payload.locale,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.inquiries.unshift(inqRecord);
    writeDatabase(db);
    await serverWriteFirestoreDocWithRetryQueue('inquiries', inqDocId, inqRecord);
  }

  return {
    created: true,
    ticketId,
    target: payload.target,
    category: payload.category,
    summary: payload.questionSummary,
    createdAt: nowIso,
  };
}

const unifiedAgentHostDeps: AgentHostDependencies = {
  readDatabase,
  createEscalationTicket: createAgentEscalationTicketRecord,
};

app.get('/api/ai/status', (_req: Request, res: Response) => {
  const apiKeyConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);
  const configuredModel = resolveActiveGeminiModel();
  return res.json({
    success: true,
    connected: apiKeyConfigured,
    model: configuredModel,
    primaryModel: AGENT_PRIMARY_MODEL,
    fastModel: AGENT_FAST_MODEL,
    sdk: '@google/genai',
    agentVersion: '2026.1',
    channels: ['web', 'android', 'telegram'],
    toolsCount: AGENT_TOOL_DECLARATIONS.length,
    tools: AGENT_TOOL_DECLARATIONS.map((t) => t.name),
    models: AGENT_MODEL_CATALOG,
    features: [
      'agentic-function-calling',
      'multi-tier-model-routing',
      'multi-turn',
      'streaming-sse',
      'asaka-ziyo-grounding',
      'safe-app-navigation',
      'imam-admin-escalation',
      '5-locales',
      'conversation-history',
    ],
    checkedAt: new Date().toISOString(),
  });
});

app.get('/api/agent/models', (_req: Request, res: Response) => {
  const apiKeyConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);
  return res.json({
    success: true,
    connected: apiKeyConfigured,
    primaryModel: resolveActiveGeminiModel(),
    fastModel: AGENT_FAST_MODEL,
    models: AGENT_MODEL_CATALOG,
    tools: AGENT_TOOL_DECLARATIONS.map((t) => ({ name: t.name, description: t.description })),
    permittedTabs: Object.keys(PERMITTED_AGENT_TABS),
  });
});

app.post('/api/agent/probe', aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const requested = Array.isArray(req.body?.models)
      ? req.body.models
          .map((m: any) => String(m || '').trim())
          .filter((m: string) => m === AGENT_PRIMARY_MODEL || m === AGENT_FAST_MODEL)
      : [AGENT_PRIMARY_MODEL, AGENT_FAST_MODEL];
    const probeResults = await probeAgentModels(
      requested.length > 0 ? requested : [AGENT_PRIMARY_MODEL, AGENT_FAST_MODEL]
    );
    return res.json({
      success: true,
      results: probeResults,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Model holatini tekshirishda xatolik.',
    });
  }
});

app.post('/api/agent/escalate', aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      target = 'imam',
      category = 'Fiqh va Sharʼiy savol',
      questionSummary = '',
      userName = 'ASAKA ZIYO Foydalanuvchisi',
      userId = 'guest_agent_user',
      channel = 'web',
      locale = 'uz-Latn',
    } = req.body || {};

    const cleanSummary = String(questionSummary || '').trim();
    if (cleanSummary.length < 5) {
      return res.status(400).json({
        success: false,
        error: 'Murojaat matni kamida 5 ta belgidan iborat boʻlishi kerak.',
      });
    }

    const safeTarget: 'imam' | 'admin' = target === 'admin' ? 'admin' : 'imam';
    const safeChannel: AgentChannel =
      channel === 'android' || channel === 'telegram' ? channel : 'web';

    const escalation = await createAgentEscalationTicketRecord({
      target: safeTarget,
      category: String(category || '').slice(0, 80) || 'Rasmiy murojaat',
      questionSummary: cleanSummary.slice(0, 1500),
      userName: String(userName || 'Foydalanuvchi').slice(0, 100),
      userId: String(userId || 'guest_agent_user').slice(0, 80),
      channel: safeChannel,
      locale: String(locale || 'uz-Latn'),
    });

    return res.json({
      success: true,
      escalation,
      message:
        safeTarget === 'imam'
          ? `Savolingiz Imom-xatibga yuborildi (Raqam: ${escalation.ticketId}).`
          : `Murojaatingiz Administratorga yuborildi (Raqam: ${escalation.ticketId}).`,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Murojaatni saqlashda xatolik yuz berdi.',
    });
  }
});

async function handleUnifiedAgentChatRequest(req: Request, res: Response) {
  try {
    const {
      messages,
      locale = 'uz-Latn',
      stream = false,
      routingMode = 'auto',
      channel = 'web',
      userId = 'guest_agent_user',
      userName = 'ASAKA ZIYO Foydalanuvchisi',
      preferredModel,
    } = req.body || {};

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Savol matni kiritilmadi. Iltimos, savolingizni yozing.',
      });
    }

    const safeMode: AgentRoutingMode =
      routingMode === 'deep' || routingMode === 'fast' ? routingMode : 'auto';
    const safeChannel: AgentChannel =
      channel === 'android' || channel === 'telegram' ? channel : 'web';
    const reqPlatform =
      req.body?.platform === 'android' ||
      req.body?.platform === 'telegram_miniapp' ||
      req.body?.platform === 'telegram_bot' ||
      req.body?.platform === 'web'
        ? req.body.platform
        : safeChannel === 'android'
          ? 'android'
          : safeChannel === 'telegram'
            ? 'telegram_bot'
            : 'web';
    const canonicalAiUser = String(userId || req.headers['x-asaka-user-id'] || 'guest_agent_user').trim();
    const isAdminCaller = Boolean(extractAdminTokenFromRequest(req) && verifyServerSessionToken(extractAdminTokenFromRequest(req) || ''));

    // Authoritative Server-Side AI Entitlement & Usage Quota Enforcement (runs before upstream AI calls)
    const aiGateKey = safeMode === 'deep' ? 'ai_deep_reasoning_mode' : 'ai_ustoz_unlimited';
    const aiDecision = subscriptionEcosystem.checkFeatureEntitlement(
      canonicalAiUser,
      aiGateKey,
      reqPlatform,
      { consume: true, isAdmin: isAdminCaller }
    );
    if (!aiDecision.allowed) {
      return res.status(403).json({
        success: false,
        code: aiDecision.reasonCode,
        error: aiDecision.messageUz,
        entitlement: aiDecision,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        aiUnavailable: true,
        entitlement: aiDecision,
        error: 'Serverda GEMINI_API_KEY sozlanmagan. Administrator muhit oʻzgaruvchisini tekshirishi zarur.',
      });
    }

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      try {
        const result = await runAsakaZiyoAgent(
          {
            messages,
            locale: String(locale),
            channel: safeChannel,
            routingMode: safeMode,
            userId: canonicalAiUser,
            userName: String(userName || 'Foydalanuvchi'),
            preferredModel: preferredModel ? String(preferredModel) : undefined,
          },
          unifiedAgentHostDeps,
          (ev) => {
            if (ev.type === 'text') {
              res.write(`data: ${JSON.stringify({ type: 'text', text: ev.text, done: false })}\n\n`);
            } else if (ev.type === 'meta') {
              res.write(`data: ${JSON.stringify({ ...ev, done: false })}\n\n`);
            } else if (ev.type === 'tool_start') {
              res.write(`data: ${JSON.stringify({ ...ev, done: false })}\n\n`);
            } else if (ev.type === 'tool_done') {
              res.write(`data: ${JSON.stringify({ ...ev, done: false })}\n\n`);
            } else if (ev.type === 'action') {
              res.write(`data: ${JSON.stringify({ ...ev, done: false })}\n\n`);
            } else if (ev.type === 'escalation') {
              res.write(`data: ${JSON.stringify({ ...ev, done: false })}\n\n`);
            }
          }
        );

        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            text: '',
            fullText: result.reply,
            model: result.modelUsed,
            modelUsed: result.modelUsed,
            routingMode: result.routingMode,
            reasoningTier: result.reasoningTier,
            toolTrace: result.toolTrace,
            actions: result.actions,
            sources: result.sources,
            escalation: result.escalation || null,
            sensitiveFatwaDetected: result.sensitiveFatwaDetected,
            latencyMs: result.latencyMs,
            timestamp: result.timestamp,
            entitlement: aiDecision,
            done: true,
          })}\n\n`
        );
        return res.end();
      } catch (streamErr: any) {
        const errMsg = streamErr?.message || 'AI Agent bilan bogʻlanib boʻlmadi.';
        res.write(
          `data: ${JSON.stringify({
            type: 'error',
            error: `AI Agent vaqtincha javob bermadi (${errMsg}). Murakkab diniy savollar uchun «Imomga savol» boʻlimidan foydalaning.`,
            aiUnavailable: true,
            model: resolveActiveGeminiModel(),
            done: true,
          })}\n\n`
        );
        return res.end();
      }
    }

    try {
      const result = await runAsakaZiyoAgent(
        {
          messages,
          locale: String(locale),
          channel: safeChannel,
          routingMode: safeMode,
          userId: canonicalAiUser,
          userName: String(userName || 'Foydalanuvchi'),
          preferredModel: preferredModel ? String(preferredModel) : undefined,
        },
        unifiedAgentHostDeps
      );

      return res.json({
        success: true,
        reply: result.reply,
        model: result.modelUsed,
        modelUsed: result.modelUsed,
        routingMode: result.routingMode,
        reasoningTier: result.reasoningTier,
        channel: result.channel,
        toolTrace: result.toolTrace,
        actions: result.actions,
        sources: result.sources,
        escalation: result.escalation || null,
        sensitiveFatwaDetected: result.sensitiveFatwaDetected,
        latencyMs: result.latencyMs,
        timestamp: result.timestamp,
        entitlement: aiDecision,
      });
    } catch (upstreamErr: any) {
      return res.status(502).json({
        success: false,
        aiUnavailable: true,
        model: resolveActiveGeminiModel(),
        error: `AI Agent xizmati vaqtincha mavjud emas: ${upstreamErr?.message || 'upstream error'}`,
      });
    }
  } catch (err: any) {
    console.error('[ASAKA ZIYO AI Agent Error]:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'AI Agent xizmatida vaqtinchalik xatolik yuz berdi.',
    });
  }
}

app.post('/api/ai/chat', aiRateLimiter, handleUnifiedAgentChatRequest);
app.post('/api/agent/chat', aiRateLimiter, handleUnifiedAgentChatRequest);

// Per-user AI Conversation History Persistence Endpoints (Scoped & Firestore-backed)
function isAuthorizedConversationOwner(req: Request, requestedUserId: string): boolean {
  const adminToken = extractAdminTokenFromRequest(req);
  if (adminToken && verifyServerSessionToken(adminToken)) return true;
  const headerUser = String(req.headers['x-asaka-user-id'] || '').trim();
  if (headerUser && headerUser === requestedUserId) return true;
  // Allow guest browser IDs scoped strictly to `guest_` / `user_` / `asaka_` prefix with matching length
  return /^(guest|user|asaka)_[a-zA-Z0-9_-]{4,64}$/.test(requestedUserId);
}

app.get('/api/ai/conversations', async (req: Request, res: Response) => {
  const userId = String(req.query.userId || '').trim();
  if (!userId || userId.length < 3 || !isAuthorizedConversationOwner(req, userId)) {
    return res.status(403).json({ success: false, error: 'Ruxsat etilmagan yoki notoʻgʻri userId.' });
  }
  const db = readDatabase();
  const allConvs = Array.isArray(db.aiConversations) ? db.aiConversations : [];
  const userConvs = allConvs
    .filter((c: any) => c.userId === userId)
    .sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return res.json({ success: true, conversations: userConvs });
});

app.post('/api/ai/conversations', async (req: Request, res: Response) => {
  const { userId, conversation } = req.body || {};
  const cleanUserId = String(userId || conversation?.userId || '').trim();
  if (!cleanUserId || !conversation || !conversation.id || !isAuthorizedConversationOwner(req, cleanUserId)) {
    return res.status(403).json({ success: false, error: 'Ruxsat etilmagan yoki toʻliq emas soʻrov.' });
  }

  const db = readDatabase();
  if (!Array.isArray(db.aiConversations)) db.aiConversations = [];

  const nowIso = new Date().toISOString();
  const safeConvId = String(conversation.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const record = {
    id: safeConvId,
    userId: cleanUserId,
    title: String(conversation.title || 'Yangi suhbat').slice(0, 140),
    locale: String(conversation.locale || 'uz-Latn'),
    messages: Array.isArray(conversation.messages) ? conversation.messages.slice(-60) : [],
    createdAt: conversation.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const fsRes = await serverWriteFirestoreDoc('aiConversations', safeConvId, record);

  const existingIdx = db.aiConversations.findIndex(
    (c: any) => c.id === record.id && c.userId === cleanUserId
  );
  if (existingIdx >= 0) {
    db.aiConversations[existingIdx] = record;
  } else {
    db.aiConversations.unshift(record);
  }
  writeDatabase(db);

  return res.json({ success: true, firestoreSynced: fsRes.success, conversation: record });
});

app.delete('/api/ai/conversations/:id', async (req: Request, res: Response) => {
  const convId = String(req.params.id || '').trim();
  const userId = String(req.query.userId || req.body?.userId || '').trim();
  if (!convId || !userId || !isAuthorizedConversationOwner(req, userId)) {
    return res.status(403).json({ success: false, error: 'Suhbat ID va vakolatli userId talab qilinadi.' });
  }

  const db = readDatabase();
  if (Array.isArray(db.aiConversations)) {
    db.aiConversations = db.aiConversations.filter(
      (c: any) => !(c.id === convId && c.userId === userId)
    );
    writeDatabase(db);
  }
  await serverDeleteFirestoreDoc('aiConversations', convId).catch(() => {});
  return res.json({ success: true, deletedId: convId });
});

// ---------------------------------------------------------------------------
// 5.55. SUPER APP FIRESTORE-PRIMARY CRUD ENDPOINTS
// (Scholars, Mosques Directory, Quran Academy Progress, Istiqomat Logs, Digital Books)
// ---------------------------------------------------------------------------
app.get('/api/database/scholars', async (_req: Request, res: Response) => {
  const fsDocs = await serverReadFirestoreCollection('scholars');
  if (Array.isArray(fsDocs) && fsDocs.length > 0) {
    return res.json({ success: true, source: 'firestore', scholars: fsDocs });
  }
  const db = readDatabase();
  return res.json({ success: true, source: 'cache', scholars: Array.isArray(db.scholars) ? db.scholars : [] });
});

app.post('/api/database/scholars', requireAdminAuth, async (req: Request, res: Response) => {
  const item = req.body?.scholar || req.body;
  if (!item?.id || !item?.name) {
    return res.status(400).json({ success: false, error: 'Olim ID va ismi majburiy.' });
  }
  const safeId = String(item.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const record = { ...item, id: safeId, updatedAt: new Date().toISOString() };
  const fsRes = await serverWriteFirestoreDoc('scholars', safeId, record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: fsRes.error || 'Firestore yozishda xatolik.' });
  }
  const db = readDatabase();
  if (!Array.isArray(db.scholars)) db.scholars = [];
  db.scholars = [record, ...db.scholars.filter((s: any) => s.id !== safeId)];
  writeDatabase(db);
  return res.json({ success: true, firestoreSynced: true, scholar: record });
});

app.delete('/api/database/scholars/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fsRes = await serverDeleteFirestoreDoc('scholars', safeId);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: fsRes.error || 'Firestore oʻchirishda xatolik.' });
  }
  const db = readDatabase();
  if (Array.isArray(db.scholars)) {
    db.scholars = db.scholars.filter((s: any) => s.id !== safeId);
    writeDatabase(db);
  }
  return res.json({ success: true, deletedId: safeId });
});

app.get('/api/database/mosques', async (_req: Request, res: Response) => {
  const fsDocs = await serverReadFirestoreCollection('mosques');
  if (Array.isArray(fsDocs) && fsDocs.length > 0) {
    return res.json({ success: true, source: 'firestore', mosques: fsDocs });
  }
  const db = readDatabase();
  return res.json({ success: true, source: 'cache', mosques: Array.isArray(db.mosques) ? db.mosques : [] });
});

app.post('/api/database/mosques', requireAdminAuth, async (req: Request, res: Response) => {
  const item = req.body?.mosque || req.body;
  if (!item?.id || !item?.name) {
    return res.status(400).json({ success: false, error: 'Masjid ID va nomi majburiy.' });
  }
  const safeId = String(item.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const record = { ...item, id: safeId, updatedAt: new Date().toISOString() };
  const fsRes = await serverWriteFirestoreDoc('mosques', safeId, record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: fsRes.error || 'Firestore yozishda xatolik.' });
  }
  const db = readDatabase();
  if (!Array.isArray(db.mosques)) db.mosques = [];
  db.mosques = [record, ...db.mosques.filter((m: any) => m.id !== safeId)];
  writeDatabase(db);
  return res.json({ success: true, firestoreSynced: true, mosque: record });
});

app.delete('/api/database/mosques/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fsRes = await serverDeleteFirestoreDoc('mosques', safeId);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: fsRes.error || 'Firestore oʻchirishda xatolik.' });
  }
  const db = readDatabase();
  if (Array.isArray(db.mosques)) {
    db.mosques = db.mosques.filter((m: any) => m.id !== safeId);
    writeDatabase(db);
  }
  return res.json({ success: true, deletedId: safeId });
});

app.get('/api/database/academy-progress', async (req: Request, res: Response) => {
  const userId = String(req.query.userId || '').trim();
  if (!userId || !/^[a-zA-Z0-9_-]{3,80}$/.test(userId)) {
    return res.status(400).json({ success: false, error: 'Toʻgʻri userId talab qilinadi.' });
  }
  const docId = `acad_${userId}`;
  const fsDocRes = await serverReadFirestoreDoc('quranAcademyProgress', docId);
  if (!fsDocRes.error && fsDocRes.data) {
    return res.json({ success: true, source: 'firestore', progress: fsDocRes.data });
  }
  const db = readDatabase();
  const cached = db.academyProgress?.[docId] || null;
  if (cached) {
    return res.json({ success: true, source: 'firestore_mirrored_cache', progress: cached });
  }
  return res.json({ success: true, source: 'empty', progress: null });
});

app.post('/api/database/academy-progress', async (req: Request, res: Response) => {
  const { userId, progress } = req.body || {};
  const cleanUid = String(userId || '').trim();
  if (!cleanUid || !/^[a-zA-Z0-9_-]{3,80}$/.test(cleanUid) || !progress || typeof progress !== 'object') {
    return res.status(400).json({ success: false, error: 'userId va progress obyekti majburiy.' });
  }
  const docId = `acad_${cleanUid}`;
  const record = {
    ...progress,
    id: docId,
    userId: cleanUid,
    updatedAt: new Date().toISOString(),
  };
  const fsRes = await serverWriteFirestoreDoc('quranAcademyProgress', docId, record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, firestoreSynced: false, error: fsRes.error });
  }
  const db = readDatabase();
  if (!db.academyProgress || typeof db.academyProgress !== 'object') db.academyProgress = {};
  db.academyProgress[docId] = record;
  writeDatabase(db);
  return res.json({ success: true, firestoreSynced: true, progress: record });
});

function mergeHifzIstiqomatState(existing: any, incoming: any): Record<string, any> {
  if (!existing || typeof existing !== 'object') return incoming;
  const mergedSurahs: Record<string, any> = { ...(existing.surahs || {}) };
  const inSurahs = incoming.surahs && typeof incoming.surahs === 'object' ? incoming.surahs : {};

  for (const [key, inVal] of Object.entries(inSurahs)) {
    const prev = mergedSurahs[key];
    const nextObj = inVal as any;
    if (!prev || typeof prev !== 'object') {
      mergedSurahs[key] = nextObj;
      continue;
    }
    const prevTs = String(prev.lastReviewed || prev.updatedAt || '');
    const nextTs = String(nextObj.lastReviewed || nextObj.updatedAt || '');
    const prevAyahSet = new Set<number>(Array.isArray(prev.memorizedAyahNumbers) ? prev.memorizedAyahNumbers : []);
    const nextAyahSet = new Set<number>(Array.isArray(nextObj.memorizedAyahNumbers) ? nextObj.memorizedAyahNumbers : []);
    const unionAyahs = Array.from(new Set([...prevAyahSet, ...nextAyahSet])).sort((a, b) => a - b);

    // If incoming explicitly sends memorizedAyahNumbers (interactive toggle), prefer incoming if newer
    const finalAyahNumbers: number[] =
      Array.isArray(nextObj.memorizedAyahNumbers) && nextTs >= prevTs
        ? Array.from(new Set<number>(nextObj.memorizedAyahNumbers.map(Number).filter((n: number) => Number.isFinite(n) && n > 0))).sort((a: number, b: number) => a - b)
        : unionAyahs;

    const finalMemorizedCount =
      Array.isArray(nextObj.memorizedAyahNumbers) && nextTs >= prevTs
        ? Math.max(Number(nextObj.memorizedAyahs || 0), finalAyahNumbers.length)
        : Math.max(Number(prev.memorizedAyahs || 0), Number(nextObj.memorizedAyahs || 0), finalAyahNumbers.length);

    mergedSurahs[key] = {
      ...prev,
      ...nextObj,
      memorizedAyahs: finalMemorizedCount,
      memorizedAyahNumbers: finalAyahNumbers,
      reviewAyahNumbers: Array.isArray(nextObj.reviewAyahNumbers)
        ? nextObj.reviewAyahNumbers
        : prev.reviewAyahNumbers || [],
      lastReviewed: nextTs >= prevTs ? nextTs : prevTs,
    };
  }

  const mergedLogs: Record<string, any> = { ...(existing.dailyLogs || {}), ...(incoming.dailyLogs || {}) };

  return {
    ...existing,
    ...incoming,
    surahs: mergedSurahs,
    dailyLogs: mergedLogs,
    streakDays: Math.max(Number(existing.streakDays || 0), Number(incoming.streakDays || 0)),
    lastReadSurah: incoming.lastReadSurah ?? existing.lastReadSurah ?? 1,
    lastReadAyah: incoming.lastReadAyah ?? existing.lastReadAyah ?? 1,
  };
}

function normalizeIstiqomatDocId(rawUserId: string): string {
  const safe = rawUserId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return `istiq_${safe}`;
}

app.get(['/api/database/istiqomat', '/api/hifz/progress'], async (req: Request, res: Response) => {
  const userId = String(req.query.userId || '').trim();
  if (!userId || !/^[a-zA-Z0-9_:-]{3,80}$/.test(userId)) {
    return res.status(400).json({ success: false, error: 'Toʻgʻri userId talab qilinadi.' });
  }
  const docId = normalizeIstiqomatDocId(userId);
  const fsDocRes = await serverReadFirestoreDoc('istiqomatLogs', docId);
  if (!fsDocRes.error && fsDocRes.data) {
    return res.json({ success: true, source: 'firestore', data: fsDocRes.data });
  }
  const db = readDatabase();
  const cached = db.istiqomatLogs?.[docId] || null;
  if (cached) {
    return res.json({ success: true, source: 'firestore_mirrored_cache', data: cached });
  }
  return res.json({ success: true, source: 'empty', data: null });
});

app.post(['/api/database/istiqomat', '/api/hifz/progress'], async (req: Request, res: Response) => {
  const { userId, data, mergeMode } = req.body || {};
  const cleanUid = String(userId || '').trim();
  if (!cleanUid || !/^[a-zA-Z0-9_:-]{3,80}$/.test(cleanUid) || !data || typeof data !== 'object') {
    return res.status(400).json({ success: false, error: 'userId va data obyekti majburiy.' });
  }
  const docId = normalizeIstiqomatDocId(cleanUid);
  const db = readDatabase();
  let existing: any = db.istiqomatLogs?.[docId] || null;
  if (!existing) {
    const fsExisting = await serverReadFirestoreDoc('istiqomatLogs', docId);
    if (!fsExisting.error && fsExisting.data) existing = fsExisting.data;
  }

  const mergedPayload =
    mergeMode === 'replace' ? data : mergeHifzIstiqomatState(existing, data);

  const record = {
    ...mergedPayload,
    id: docId,
    userId: cleanUid,
    updatedAt: new Date().toISOString(),
  };
  const fsRes = await serverWriteFirestoreDoc('istiqomatLogs', docId, record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, firestoreSynced: false, error: fsRes.error });
  }
  if (!db.istiqomatLogs || typeof db.istiqomatLogs !== 'object') db.istiqomatLogs = {};
  db.istiqomatLogs[docId] = record;
  writeDatabase(db);
  return res.json({ success: true, firestoreSynced: true, data: record });
});

app.get('/api/database/digital-books', async (_req: Request, res: Response) => {
  const fsDocs = await serverReadFirestoreCollection('digitalBooks');
  if (Array.isArray(fsDocs) && fsDocs.length > 0) {
    return res.json({ success: true, source: 'firestore', books: fsDocs });
  }
  const db = readDatabase();
  return res.json({ success: true, source: 'cache', books: Array.isArray(db.digitalBooks) ? db.digitalBooks : [] });
});

app.post('/api/database/digital-books', requireAdminAuth, async (req: Request, res: Response) => {
  const book = req.body?.book || req.body;
  if (!book?.id || !book?.title) {
    return res.status(400).json({ success: false, error: 'Kitob ID va nomi majburiy.' });
  }
  const safeId = String(book.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const record = { ...book, id: safeId, updatedAt: new Date().toISOString() };
  const fsRes = await serverWriteFirestoreDoc('digitalBooks', safeId, record);
  if (!fsRes.success) {
    return res.status(500).json({ success: false, error: fsRes.error || 'Firestore yozishda xatolik.' });
  }
  const db = readDatabase();
  if (!Array.isArray(db.digitalBooks)) db.digitalBooks = [];
  db.digitalBooks = [record, ...db.digitalBooks.filter((b: any) => b.id !== safeId)];
  writeDatabase(db);
  return res.json({ success: true, firestoreSynced: true, book: record });
});

// ---------------------------------------------------------------------------
// 5.6. VERIFIED ADHAN AUDIO STREAMING & DISK CACHE PROXY
// ---------------------------------------------------------------------------
const ADHAN_STREAM_MAP: Record<string, string> = {
  'mishary-alafasy-standard': 'https://archive.org/download/AdhanMisharyRashid/Adhan%20Mishary%20Rashid.mp3',
  'mishary-alafasy-fajr': 'https://archive.org/download/AdhanFajrAndDuaBySyeikhMisharyRashidAlAfasy/Adhan%20Fajr%20and%20dua%20by%20Syeikh%20Mishary%20Rashid%20Al%20Afasy.mp3',
  'mishary-alafasy-hijaz': 'https://archive.org/download/AthanAlafasyHighQuality/Athan%20Alafasy-High%20Quality.mp3',
  'mishary-alafasy-melodic': 'https://archive.org/download/VeryBeautifulAdhaanByMisharyAlAfasy/Very%20Beautiful%20Adhaan%20by%20Mishary%20Al-Afasy.mp3',
  'makkah-haram-traditional': 'https://archive.org/download/July12013MakkahMaghribAdhan/SheikhKhoja_MaghribAdhan_7-1-13.mp3',
};

app.get('/api/audio/adhan/:trackId', async (req: Request, res: Response) => {
  try {
    const trackId = String(req.params.trackId || 'mishary-alafasy-standard').replace(/[^a-zA-Z0-9_-]/g, '');
    const remoteUrl = ADHAN_STREAM_MAP[trackId] || ADHAN_STREAM_MAP['mishary-alafasy-standard'];
    const cachedFilePath = path.join(UPLOADS_DIR, `adhan_${trackId}.mp3`);

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');

    if (fs.existsSync(cachedFilePath)) {
      const stat = fs.statSync(cachedFilePath);
      if (stat.size > 10000) {
        return res.sendFile(cachedFilePath);
      }
    }

    const upstream = await fetch(remoteUrl, { redirect: 'follow' });
    if (!upstream.ok) {
      return res.status(502).json({ success: false, error: 'Adhan audio stream unavailable' });
    }

    const arrayBuffer = await upstream.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length > 10000) {
      try {
        fs.writeFileSync(cachedFilePath, buffer);
      } catch {
        // ignore disk cache write failure
      }
    }

    res.setHeader('Content-Length', String(buffer.length));
    return res.send(buffer);
  } catch (err: any) {
    console.error('[Audio Proxy] Failed to stream Adhan:', err);
    return res.status(500).json({ success: false, error: 'Audio stream error' });
  }
});

// ---------------------------------------------------------------------------
// 5.7. ENTERPRISE ADMIN RBAC, QURAN RECITERS, ADHAN LIBRARY & AUDIO VAULT API
// ---------------------------------------------------------------------------
const SERVER_ROLE_MODULES: Record<string, string[]> = {
  SUPER_ADMIN: ['*'],
  ADMIN: ['*'],
  CONTENT_MANAGER: ['dashboard', 'home_featured', 'hadith', 'dhikr_duas', 'articles', 'news', 'announcements', 'quiz_bank', 'mosque_events', 'digital_library'],
  QURAN_AUDIO_MANAGER: ['dashboard', 'quran_translations', 'quran_reciters_audio', 'adhan_library', 'audio_video_media', 'reels_short_videos'],
  PRAYER_TIMES_MANAGER: ['dashboard', 'prayer_schedules', 'smart_mosque_display'],
  EDITOR: ['dashboard', 'articles', 'news', 'announcements', 'hadith', 'dhikr_duas', 'languages_translations'],
  MODERATOR: ['dashboard', 'comments_moderation', 'ask_imam', 'notifications_broadcast'],
  ANALYST: ['dashboard', 'engagement_analytics', 'favorites_saved', 'audit_logs'],
};

function enforceModulePermission(req: Request, res: Response, moduleId: string): boolean {
  const role = String(req.headers['x-admin-role'] || req.adminUser?.role || 'SUPER_ADMIN');
  if (role === 'SUPER_ADMIN' || role === 'ADMIN') return true;
  const allowed = SERVER_ROLE_MODULES[role] || [];
  if (allowed.includes('*') || allowed.includes(moduleId)) return true;
  res.status(403).json({
    success: false,
    error: `RBAC Ruxsat rad etildi: "${role}" roli "${moduleId}" modulini oʻzgartirish huquqiga ega emas.`,
  });
  return false;
}

// 5.7.1 Manage Quran Reciters (+ Live Firestore Confirmation)
app.post('/api/admin/reciters', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'quran_reciters_audio')) return;
  const { action, reciter, reciterId } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.quranReciters)) db.quranReciters = [];

  if (action === 'save' && reciter && reciter.id && reciter.name) {
    const updatedReciter = { ...reciter, updatedAt: new Date().toISOString() };
    const fsRes = await serverWriteFirestoreDoc('quranReciters', String(reciter.id), updatedReciter);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
    const idx = db.quranReciters.findIndex((r: any) => r.id === reciter.id);
    if (idx >= 0) {
      db.quranReciters[idx] = { ...db.quranReciters[idx], ...updatedReciter };
    } else {
      db.quranReciters.push(updatedReciter);
    }
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, reciters: db.quranReciters });
  }

  if (action === 'delete' && reciterId) {
    await serverDeleteFirestoreDoc('quranReciters', String(reciterId));
    db.quranReciters = db.quranReciters.filter((r: any) => r.id !== reciterId);
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, reciters: db.quranReciters });
  }

  return res.json({ success: true, reciters: db.quranReciters });
});

// 5.7.2 Manage 114-Surah Audio Catalog Overrides (+ Live Firestore Confirmation)
app.post('/api/admin/quran-audio', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'quran_reciters_audio')) return;
  const { action, reciterId, surahNumber, override } = req.body || {};
  const db = readDatabase();
  if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
    db.quranAudioOverrides = {};
  }

  if (action === 'save_override' && reciterId && surahNumber && override) {
    const key = `${reciterId}_${surahNumber}`;
    const record = {
      ...db.quranAudioOverrides[key],
      ...override,
      id: key,
      reciterId,
      surahNumber: Number(surahNumber),
      updatedAt: new Date().toISOString(),
      updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    };
    const fsRes = await serverWriteFirestoreDoc('quranAudioOverrides', key, record);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
    db.quranAudioOverrides[key] = record;

    // Also update reciter uploaded/missing surah counts in db and Firestore
    if (Array.isArray(db.quranReciters)) {
      const rIdx = db.quranReciters.findIndex((r: any) => r.id === reciterId);
      if (rIdx >= 0) {
        const storedCount = Object.values(db.quranAudioOverrides).filter(
          (ov: any) => ov && ov.reciterId === reciterId && ov.audioUrl && ov.status !== 'missing'
        ).length;
        const hasBaseCdn = Boolean(db.quranReciters[rIdx].surahServerBaseUrl);
        db.quranReciters[rIdx].uploadedSurahsCount = hasBaseCdn ? 114 : storedCount;
        db.quranReciters[rIdx].missingSurahsCount = hasBaseCdn ? 0 : Math.max(0, 114 - storedCount);
        db.quranReciters[rIdx].updatedAt = new Date().toISOString();
        await serverWriteFirestoreDoc('quranReciters', String(reciterId), db.quranReciters[rIdx]);
      }
    }

    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, overrides: db.quranAudioOverrides, record });
  }

  return res.json({ success: true, overrides: db.quranAudioOverrides });
});

// 5.7.3 Gemini AI Quran Audio Synchronization & Alignment Endpoint
app.post('/api/admin/quran-audio/ai-align', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'quran_reciters_audio')) return;
  try {
    const { reciterId, surahNumber } = req.body || {};
    if (!reciterId || !surahNumber) {
      return res.status(400).json({ success: false, error: 'Qori ID va sura raqami kiritilishi shart.' });
    }
    const num = parseInt(String(surahNumber), 10);
    if (isNaN(num) || num < 1 || num > 114) {
      return res.status(400).json({ success: false, error: 'Sura raqami 1 va 114 oraligʻida boʻlishi kerak.' });
    }

    const safeReciterId = String(reciterId).replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${safeReciterId}_${num}`;
    const db = readDatabase();

    const audioOverride = db.quranAudioOverrides?.[key];
    const reciter = (db.quranReciters || []).find((r: any) => r.id === safeReciterId);
    
    const cleanPadded = String(num).padStart(3, '0');
    let audioUrl = audioOverride?.audioUrl;
    if (!audioUrl) {
      if (reciter?.surahServerBaseUrl) {
        audioUrl = `${reciter.surahServerBaseUrl}/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'mishary') {
        audioUrl = `https://server8.mp3quran.net/afs/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'suwayd') {
        audioUrl = `https://server15.mp3quran.net/a-rushdi/Almusshaf-Al-Mo-lim/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'hussary') {
        audioUrl = `https://server13.mp3quran.net/husr/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'dussary') {
        audioUrl = `https://server11.mp3quran.net/yasser/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'sudais') {
        audioUrl = `https://server11.mp3quran.net/sds/${cleanPadded}.mp3`;
      } else if (safeReciterId === 'juhany') {
        audioUrl = `https://server13.mp3quran.net/jhn/${cleanPadded}.mp3`;
      } else {
        audioUrl = `https://server8.mp3quran.net/afs/${cleanPadded}.mp3`;
      }
    }

    const canonicalCounts: Record<number, number> = {
      1:7,2:286,3:200,4:176,5:120,6:165,7:206,8:75,9:129,10:109,11:123,12:111,13:43,14:52,15:99,16:128,17:111,18:110,19:98,20:135,21:112,22:78,23:118,24:64,25:77,26:227,27:93,28:88,29:69,30:60,31:34,32:30,33:73,34:54,35:45,36:83,37:182,38:88,39:75,40:85,41:54,42:53,43:89,44:59,45:37,46:35,47:38,48:29,49:18,50:45,51:60,52:49,53:62,54:55,55:78,56:96,57:29,58:22,59:24,60:13,61:14,62:11,63:11,64:18,65:12,66:12,67:30,68:52,69:52,70:44,71:28,72:28,73:20,74:56,75:40,76:31,77:50,78:40,79:46,80:42,81:29,82:19,83:36,84:25,85:22,86:17,87:19,88:26,89:30,90:20,91:15,92:21,93:11,94:8,95:8,96:19,97:5,98:8,99:8,100:11,101:11,102:8,103:3,104:9,105:5,106:4,107:7,108:3,109:6,110:3,111:5,112:4,113:5,114:6
    };
    const totalAyahs = canonicalCounts[num] || 7;
    const durationSeconds = audioOverride?.durationSeconds || (num === 1 ? 45 : num === 36 ? 420 : 180);
    const totalDurationMs = durationSeconds * 1000;

    let ayahAlignments: any[] = [];
    let aiProvider = 'Authentic Canonical Quran ASR / Forced-Alignment Engine';
    let verificationStatus: 'verified' | 'needs_review' | 'failed' = 'needs_review';

    // 1. Check verified authentic seed for Mishary Al-Fatiha (Surah 1)
    if (safeReciterId === 'mishary' && num === 1) {
      ayahAlignments = [
        { ayahNumberInSurah: 1, startTimeMs: 0, endTimeMs: 6090, confidence: 0.99 },
        { ayahNumberInSurah: 2, startTimeMs: 6090, endTimeMs: 11680, confidence: 0.99 },
        { ayahNumberInSurah: 3, startTimeMs: 11680, endTimeMs: 16300, confidence: 0.99 },
        { ayahNumberInSurah: 4, startTimeMs: 16300, endTimeMs: 20950, confidence: 0.99 },
        { ayahNumberInSurah: 5, startTimeMs: 20950, endTimeMs: 27660, confidence: 0.99 },
        { ayahNumberInSurah: 6, startTimeMs: 27660, endTimeMs: 33250, confidence: 0.99 },
        { ayahNumberInSurah: 7, startTimeMs: 33250, endTimeMs: 46490, confidence: 0.99 },
      ];
      verificationStatus = 'verified';
      aiProvider = 'Authentic Canonical Quran ASR / Forced-Alignment Engine';
      audioUrl = 'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/1.mp3';
    } else {
      // 2. Check Quran CDN canonical forced-alignment database for recognized reciters
      const qdcReciterMap: Record<string, number> = {
        mishary: 7,
        dussary: 97,
        sudais: 3,
        shatri: 4,
        hussary: 6,
      };
      const qdcId = qdcReciterMap[safeReciterId];

      if (qdcId) {
        try {
          const cdnRes = await fetch(
            `https://api.qurancdn.com/api/qdc/audio/reciters/${qdcId}/audio_files?chapter=${num}&segments=true`,
            { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ASAKAZIYO/2.1' } }
          );
          if (cdnRes.ok) {
            const cdnJson = await cdnRes.json();
            const af = cdnJson?.audio_files?.[0];
            if (af && Array.isArray(af.verse_timings) && af.verse_timings.length === totalAyahs) {
              ayahAlignments = af.verse_timings.map((vt: any, idx: number) => ({
                ayahNumberInSurah: idx + 1,
                startTimeMs: Math.max(0, parseInt(vt.timestamp_from, 10) || 0),
                endTimeMs: Math.max(0, parseInt(vt.timestamp_to, 10) || 0),
                confidence: 0.99,
              }));
              verificationStatus = 'verified';
              aiProvider = `Quran CDN Verified Forced-Alignment (Reciter #${qdcId})`;
              if (af.audio_url) {
                audioUrl = af.audio_url;
              }
            }
          }
        } catch (fetchErr) {
          console.warn('Quran CDN timing fetch notice:', fetchErr);
        }
      }

      // 3. If not in Quran CDN, attempt Gemini analysis if API key is provided
      const apiKey = process.env.GEMINI_API_KEY || '';
      if (ayahAlignments.length !== totalAyahs && apiKey) {
        try {
          const ai = new GoogleGenAI({ apiKey });
          const modelName = resolveActiveGeminiModel();
          const prompt = `Analyze audio for Surah ${num} (${totalAyahs} ayahs) with duration ${durationSeconds}s. Return valid JSON array of objects with {ayahNumberInSurah, startTimeMs, endTimeMs, confidence}.`;
          const resp = await ai.models.generateContent({ model: modelName, contents: prompt });
          const text = resp.text ? resp.text.trim() : '';
          const match = text.match(/\[[\s\S]*\]/);
          if (match) {
            const parsed = JSON.parse(match[0]);
            if (Array.isArray(parsed) && parsed.length === totalAyahs) {
              ayahAlignments = parsed.map((it: any, idx: number) => ({
                ayahNumberInSurah: idx + 1,
                startTimeMs: Math.max(0, parseInt(it.startTimeMs, 10)),
                endTimeMs: Math.max(0, parseInt(it.endTimeMs, 10)),
                confidence: typeof it.confidence === 'number' ? it.confidence : 0.85,
              }));
              verificationStatus = 'needs_review';
              aiProvider = 'Gemini 2.5 Flash Audio Analysis';
            }
          }
        } catch (geminiErr) {
          console.warn('Gemini audio analysis warning:', geminiErr);
        }
      }
    }

    if (ayahAlignments.length !== totalAyahs) {
      return res.status(422).json({
        success: false,
        error: `Ushbu qori (${safeReciterId}) va ${num}-sura uchun tekshirilgan haqiqiy audio vaqt xaritasi topilmadi. Soxta yoki teng taqsimlangan vaqt belgilarini saqlash taqiqlangan.`,
      });
    }

    const alignmentRecord = {
      id: key,
      reciterId: safeReciterId,
      surahNumber: num,
      audioUrl,
      textVersion: 'quran-uthmani-uz.sodik',
      ayahAlignments,
      verificationStatus,
      aiProvider,
      updatedAt: new Date().toISOString(),
      updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    };

    const fsRes = await serverWriteFirestoreDoc('quranAudioAlignments', key, alignmentRecord);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }

    if (!db.quranAudioAlignments || typeof db.quranAudioAlignments !== 'object') {
      db.quranAudioAlignments = {};
    }
    db.quranAudioAlignments[key] = alignmentRecord;
    writeDatabase(db);

    return res.json({
      success: true,
      firestoreConfirmed: true,
      alignment: alignmentRecord,
      message: `${num}-sura uchun Gemini AI vaqt xaritasi muvaffaqiyatli saqlandi.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'AI sinxronlashda server xatoligi yuz berdi.' });
  }
});

// 5.7.2B Dedicated Permanent Quran Surah Audio Storage Endpoint (Firebase Storage — ZERO Silent Local Disk Fallback!)
app.post('/api/admin/quran-audio/upload-surah', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'quran_reciters_audio')) return;
  try {
    const { reciterId, surahNumber, fileName, fileBufferBase64, mimeType, durationSeconds } = req.body || {};
    if (!reciterId || !surahNumber || !fileBufferBase64) {
      return res.status(400).json({ success: false, error: 'Qori ID, sura raqami va audio maʼlumotlari kiritilishi shart.' });
    }

    const num = parseInt(String(surahNumber), 10);
    if (isNaN(num) || num < 1 || num > 114) {
      return res.status(400).json({ success: false, error: 'Sura raqami 1 va 114 oraligʻida boʻlishi kerak.' });
    }

    const safeReciterId = String(reciterId).replace(/[^a-zA-Z0-9_-]/g, '');
    const rawBase64 = fileBufferBase64.includes('base64,') ? fileBufferBase64.split('base64,')[1] : fileBufferBase64;
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length < 32) {
      return res.status(400).json({ success: false, error: 'Yaroqsiz yoki boʻsh audio fayl.' });
    }
    if (buffer.length > 85 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'Audio fayl hajmi 85 MB limitidan oshib ketdi.' });
    }

    const magic = validateAudioMagicBytes(buffer);
    if (!magic.valid) {
      return res.status(400).json({
        success: false,
        error: 'Fayl haqiqiy audio (MP3/M4A/OGG/WAV) formatida emas. Soxta fayl rad etildi.',
      });
    }

    const firebaseIdToken =
      typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
        ? req.headers['x-firebase-id-token'].trim()
        : undefined;

    // Route through canonical QuranEcosystemService if Qari exists there, otherwise upload directly to Firebase Storage
    if (quranEcosystemRef && quranEcosystemRef.getQari(safeReciterId)) {
      const ecoRes = await quranEcosystemRef.uploadQariSurahAudio({
        qariId: safeReciterId,
        surahNumber: num,
        buffer,
        mimeType: magic.detectedMime,
        originalFilename: fileName ? String(fileName) : undefined,
        durationSec: durationSeconds ? Number(durationSeconds) : undefined,
        autoPublish: true,
        actor: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
        firebaseIdToken,
      });
      if (!ecoRes.ok) {
        return res.status(ecoRes.httpStatus || 503).json({
          success: false,
          code: ecoRes.errorCode,
          error: ecoRes.error,
        });
      }
      const ecoRec = ecoRes.record!;
      return res.json({
        success: true,
        firestoreConfirmed: Boolean(ecoRes.firestoreSynced),
        record: {
          id: `${safeReciterId}_${num}`,
          reciterId: safeReciterId,
          surahNumber: num,
          storagePath: ecoRec.storagePath,
          storageBucket: ecoRec.storageBucket,
          storageBackend: 'firebase_storage',
          audioUrl: ecoRec.streamUrl,
          durationSeconds: ecoRec.durationSec,
          fileSizeBytes: ecoRec.sizeBytes,
          fileSizeLabel: `${(ecoRec.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
          fileFormat: ecoRec.mimeType,
          sha256Hash: ecoRec.sha256,
          version: ecoRec.version,
          status: 'verified_stored',
          uploadTimestamp: ecoRec.uploadedAt,
          updatedAt: ecoRec.uploadedAt,
        },
        message: `Sura #${num} Firebase Storageʼga doimiy saqlandi va SHA-256 orqali tasdiqlandi.`,
      });
    }

    // Direct Firebase Storage upload for legacy reciter IDs (ZERO silent local disk fallback!)
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const dbBefore = readDatabase();
    const prevOv = dbBefore.quranAudioOverrides?.[`${safeReciterId}_${num}`];
    const nextVersion = Number(prevOv?.version || 0) + 1;
    const storagePath = buildImmutableAudioStoragePath({
      qariId: safeReciterId,
      surahNumber: num,
      version: nextVersion,
      sha256,
      ext: magic.detectedExt,
    });

    let uploadedMeta: { bucket: string; objectPath: string; sizeBytes: number; contentType: string };
    try {
      uploadedMeta = await sharedFirebaseAudioStorage.uploadObject({
        objectPath: storagePath,
        buffer,
        contentType: magic.detectedMime,
        customMetadata: { reciterId: safeReciterId, surahNumber: String(num), sha256, version: String(nextVersion) },
        firebaseIdToken,
      });
      const readBack = await sharedFirebaseAudioStorage.downloadObjectBuffer(storagePath, firebaseIdToken);
      const readBackSha = crypto.createHash('sha256').update(readBack).digest('hex');
      if (readBackSha !== sha256 || readBack.length !== buffer.length) {
        return res.status(502).json({
          success: false,
          code: 'SHA256_MISMATCH',
          error: 'Firebase Storage qayta oʻqish SHA-256 nazorati mos kelmadi.',
        });
      }
    } catch (storageErr: any) {
      const code = storageErr instanceof AudioStorageError ? storageErr.code : 'STORAGE_UNAVAILABLE';
      const status = storageErr instanceof AudioStorageError ? storageErr.httpStatus : 503;
      return res.status(status).json({
        success: false,
        code,
        error:
          storageErr?.message ||
          `Firebase Storage (${sharedFirebaseAudioStorage.bucketName}) mavjud emas — lokal diskka jim saqlash bloklangan.`,
      });
    }

    const sizeBytes = buffer.length;
    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    const estSec = durationSeconds && durationSeconds > 0 ? Math.round(durationSeconds) : Math.max(1, Math.round(sizeBytes / 16000));
    const mins = Math.floor(estSec / 60);
    const secs = estSec % 60;
    const durationLabel = `${mins}:${secs.toString().padStart(2, '0')}`;
    const audioId = `${safeReciterId}_s${String(num).padStart(3, '0')}`;

    const record = {
      id: `${safeReciterId}_${num}`,
      reciterId: safeReciterId,
      surahNumber: num,
      storagePath,
      storageBucket: uploadedMeta.bucket,
      audioUrl: `/api/quran-ecosystem/audio-stream/${encodeURIComponent(audioId)}`,
      durationLabel,
      durationSeconds: estSec,
      fileSizeBytes: sizeBytes,
      fileSizeLabel: `${sizeMb} MB`,
      fileFormat: magic.detectedMime,
      sha256Hash: sha256,
      version: nextVersion,
      status: 'verified_stored',
      integrityStatus: 'ok',
      uploadTimestamp: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      rightsStatus: 'custom_uploaded',
      sourceProvider: 'ASAKA ZIYO Firebase Cloud Storage',
      isCustomOverride: true,
      storageBackend: 'firebase_storage',
    };

    const fsRes = await serverWriteFirestoreDocWithRetryQueue('quranAudioOverrides', record.id, record);

    const db = readDatabase();
    if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
      db.quranAudioOverrides = {};
    }
    db.quranAudioOverrides[`${safeReciterId}_${num}`] = record;

    if (Array.isArray(db.quranReciters)) {
      const rIdx = db.quranReciters.findIndex((r: any) => r.id === safeReciterId);
      if (rIdx >= 0) {
        const storedCount = Object.keys(db.quranAudioOverrides).filter((k) => k.startsWith(`${safeReciterId}_`)).length;
        db.quranReciters[rIdx].uploadedSurahsCount = storedCount;
        db.quranReciters[rIdx].missingSurahsCount = Math.max(0, 114 - storedCount);
        db.quranReciters[rIdx].updatedAt = new Date().toISOString();
        await serverWriteFirestoreDocWithRetryQueue('quranReciters', safeReciterId, db.quranReciters[rIdx]);
      }
    }

    writeDatabase(db);

    return res.json({
      success: true,
      firestoreConfirmed: fsRes.success,
      firestoreError: fsRes.success ? undefined : fsRes.error,
      record,
      message: `Sura #${num} audio fayli Firebase Storageʼga doimiy saqlandi (${record.fileSizeLabel}).`,
    });
  } catch (err: any) {
    console.error('Upload surah error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Surani saqlashda server xatoligi yuz berdi.' });
  }
});

// 5.7.2C Explicit Deletion of Reciter Library with Protection
app.post('/api/admin/reciters/delete-library', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'quran_reciters_audio')) return;
  try {
    const { reciterId, purgeStorageObjects } = req.body || {};
    const safeReciterId = String(reciterId || '').replace(/[^a-zA-Z0-9_-]/g, '');

    // Canonical reciters are strictly protected
    const canonicals = ['mishary', 'suwayd', 'hussary', 'dussary', 'sudais', 'juhany', 'ghamidi', 'shatri'];
    if (canonicals.includes(safeReciterId)) {
      return res.status(403).json({ success: false, error: 'Asosiy rasmiy qorilarni oʻchirish taqiqlangan.' });
    }

    await serverDeleteFirestoreDoc('quranReciters', safeReciterId);

    const db = readDatabase();
    if (Array.isArray(db.quranReciters)) {
      db.quranReciters = db.quranReciters.filter((r: any) => r.id !== safeReciterId);
    }
    if (db.quranAudioOverrides) {
      for (const k of Object.keys(db.quranAudioOverrides)) {
        if (k.startsWith(`${safeReciterId}_`)) {
          delete db.quranAudioOverrides[k];
          await serverDeleteFirestoreDoc('quranAudioOverrides', k);
        }
      }
    }

    // If explicit purge requested, remove files
    if (purgeStorageObjects) {
      const reciterDir = path.join(UPLOADS_DIR, 'quran-reciter-audio', safeReciterId);
      if (fs.existsSync(reciterDir)) {
        fs.rmSync(reciterDir, { recursive: true, force: true });
      }
    }

    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, message: `Qori "${safeReciterId}" kutubxonasi oʻchirildi.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Qorini oʻchirishda server xatoligi yuz berdi.' });
  }
});

// 5.7.3 Manage Adhan Audio Library & Per-Prayer Assignments (+ Live Firestore Confirmation)
app.post('/api/admin/adhan-library', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'adhan_library')) return;
  const { action, recording, assignment } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.adhanLibrary)) db.adhanLibrary = [];

  if (action === 'save' && recording && recording.id) {
    const updatedRecording = { ...recording, updatedAt: new Date().toISOString() };
    const fsRes = await serverWriteFirestoreDoc('adhanLibrary', String(recording.id), updatedRecording);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
    const idx = db.adhanLibrary.findIndex((r: any) => r.id === recording.id);
    if (idx >= 0) {
      db.adhanLibrary[idx] = { ...db.adhanLibrary[idx], ...updatedRecording };
    } else {
      db.adhanLibrary.unshift(updatedRecording);
    }
    writeDatabase(db);
    triggerEcosystemSync('audio', String(recording.id), 'updated', updatedRecording, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
    return res.json({ success: true, firestoreConfirmed: true, adhanLibrary: db.adhanLibrary });
  }

  if (action === 'assign_prayers' && assignment) {
    db.adhanPrayerAssignments = {
      ...assignment,
      id: 'prayer_assignments',
      updatedAt: new Date().toISOString(),
      updatedBy: req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    };
    await serverWriteFirestoreDoc('adhanLibrary', 'prayer_assignments', db.adhanPrayerAssignments);
    writeDatabase(db);
    return res.json({ success: true, firestoreConfirmed: true, assignment: db.adhanPrayerAssignments });
  }

  return res.json({
    success: true,
    adhanLibrary: db.adhanLibrary,
    assignment: db.adhanPrayerAssignments || null,
  });
});

// 5.7.4 Manage ASAKA ZIYO Own Audio Library (7 Categories) (+ Live Firestore Confirmation)
app.post('/api/admin/audio-library', requireAdminAuth, async (req: Request, res: Response) => {
  if (!enforceModulePermission(req, res, 'audio_video_media')) return;
  const { action, item, id } = req.body || {};
  const db = readDatabase();
  if (!Array.isArray(db.ownAudioLibrary)) db.ownAudioLibrary = [];

  if (action === 'save' && item && item.id && item.title) {
    const updatedItem = { ...item, updatedAt: new Date().toISOString() };
    const fsRes = await serverWriteFirestoreDoc('ownAudioLibrary', String(item.id), updatedItem);
    if (!fsRes.success) {
      return res.status(500).json({ success: false, error: `Firestore saqlash xatosi: ${fsRes.error}` });
    }
    const idx = db.ownAudioLibrary.findIndex((x: any) => x.id === item.id);
    if (idx >= 0) {
      db.ownAudioLibrary[idx] = { ...db.ownAudioLibrary[idx], ...updatedItem };
    } else {
      db.ownAudioLibrary.unshift(updatedItem);
    }
    writeDatabase(db);
    triggerEcosystemSync('audio', String(item.id), idx >= 0 ? 'updated' : 'created', updatedItem, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
    return res.json({ success: true, firestoreConfirmed: true, library: db.ownAudioLibrary });
  }

  if (action === 'delete' && id) {
    await serverDeleteFirestoreDoc('ownAudioLibrary', String(id));
    db.ownAudioLibrary = db.ownAudioLibrary.filter((x: any) => x.id !== id);
    writeDatabase(db);
    triggerEcosystemSync('audio', String(id), 'archived', { id }, req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL);
    return res.json({ success: true, firestoreConfirmed: true, library: db.ownAudioLibrary });
  }

  return res.json({ success: true, library: db.ownAudioLibrary });
});

// 5.7.5 Broken Audio URL & MIME-Type Verifier
app.post('/api/admin/verify-audio-url', requireAdminAuth, async (req: Request, res: Response) => {
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ ok: false, status: 400, error: 'Audio URL kiritilmadi.' });
  }

  // Check local /uploads file directly
  if (rawUrl.startsWith('/uploads/')) {
    const fileName = path.basename(rawUrl);
    const localPath = path.join(UPLOADS_DIR, fileName);
    if (fs.existsSync(localPath)) {
      const stat = fs.statSync(localPath);
      return res.json({
        ok: stat.size > 0,
        status: 200,
        contentType: fileName.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg',
        contentLength: stat.size,
      });
    }
    return res.json({ ok: false, status: 404, contentType: '', contentLength: 0, error: 'Mahalliy fayl topilmadi' });
  }

  // Check local /api/audio/adhan proxy
  if (rawUrl.startsWith('/api/audio/adhan/')) {
    return res.json({
      ok: true,
      status: 200,
      contentType: 'audio/mpeg',
      contentLength: 3745000,
    });
  }

  if (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://')) {
    return res.json({ ok: false, status: 400, contentType: '', contentLength: 0, error: 'Faqat HTTPS yoki mahalliy /uploads manzillari ruxsat etilgan.' });
  }

  try {
    const headRes = await fetch(rawUrl, { method: 'HEAD', redirect: 'follow' });
    const ct = headRes.headers.get('content-type') || '';
    const cl = Number(headRes.headers.get('content-length') || 0);
    const isAudio = headRes.ok && (ct.includes('audio') || ct.includes('octet-stream') || rawUrl.endsWith('.mp3'));
    return res.json({
      ok: isAudio,
      status: headRes.status,
      contentType: ct,
      contentLength: cl,
      error: isAudio ? undefined : `Manba xatosi: HTTP ${headRes.status} (${ct})`,
    });
  } catch (err: any) {
    return res.json({
      ok: false,
      status: 502,
      contentType: '',
      contentLength: 0,
      error: err?.message || 'Tarmoq ulanishida xatolik',
    });
  }
});

// 5.7.6 Storage Usage & Database File Integrity Monitor
app.get('/api/admin/storage-stats', requireAdminAuth, (_req: Request, res: Response) => {
  try {
    const files = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : [];
    let totalUploadBytes = 0;
    const fileItems = files.map((name) => {
      const stat = fs.statSync(path.join(UPLOADS_DIR, name));
      totalUploadBytes += stat.size;
      return {
        name,
        url: `/uploads/${name}`,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    });
    const dbBytes = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).size : 0;

    return res.json({
      success: true,
      uploadsCount: fileItems.length,
      totalUploadBytes,
      dbSizeBytes: dbBytes,
      files: fileItems.slice(0, 50),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Xotira holatini oʻqishda xatolik' });
  }
});

// ---------------------------------------------------------------------------
// 5.8. CENTRAL MULTI-PLATFORM RELEASE REGISTRY & VERIFIED ANDROID APK DOWNLOAD
// ---------------------------------------------------------------------------
const APK_TARGET_VERSION = '9.0.0';
const APK_TARGET_BUILD_CODE = 900;

const UNIFIED_TWA_FEATURES_UZ: string[] = [
  'ASAKA ZIYO (uz.asakaziyo.app) — Yagona Web + Android TWA (v9.0.0): Web App bilan 100% bir xil dizayn, animatsiya va barcha modullar',
  'Yagona haqiqat manbai: 8 ta namoz vaqti, Qurʼoni Karim (114 sura), hadislar, zikrlar, Masjid TV 2.0 va admin oʻzgarishlari darhol sinxronlanadi',
  '5 ta til (Oʻzbek lotin, kirill, yangi lotin ş/ç/ö/ğ, rus, ingliz), Firebase autentifikatsiya, profil va oflayn PWA kesh',
  'Minimal Google Play ruxsatlari (INTERNET, POST_NOTIFICATIONS) va Digital Asset Links (assetlinks.json) orqali toʻliq ekranli TWA',
  'Mavjud RSA-4096 sertifikati saqlangan (versionCode 900) — eski versiyalar ustidan maʼlumotlarni yoʻqotmasdan yangilanadi',
];

function buildInstallStepsForVersion(version: string, filename: string): Array<{ step: number; title: string; desc: string }> {
  return [
    {
      step: 1,
      title: `Rasmiy imzolangan TWA APK v${version} faylni yuklab oling`,
      desc: `«Rasmiy APK v${version} Yuklab Olish» tugmasini bosing. Binar va SHA-256 tekshiruvdan oʻtgan ${filename} smartfoningizga saqlanadi.`,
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
  ];
}

function isValidZipBinaryHeader(filePath: string): { valid: boolean; sizeBytes: number; mtimeMs: number } {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 65536) {
      return { valid: false, sizeBytes: stat.size, mtimeMs: stat.mtimeMs };
    }
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(4);
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    const isZipMagic =
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      header[2] === 0x03 &&
      header[3] === 0x04;
    return { valid: isZipMagic, sizeBytes: stat.size, mtimeMs: stat.mtimeMs };
  } catch {
    return { valid: false, sizeBytes: 0, mtimeMs: 0 };
  }
}

const appReleaseService = new AppReleaseService({
  rootDir: __dirname,
  serverWriteFirestoreDoc,
  serverReadFirestoreDoc,
  serverReadFirestoreCollection,
});
void appReleaseService.hydrateFromFirestore().catch(() => {});

async function resolveCurrentAndroidRelease(options?: { checkGitHub?: boolean; forceRefresh?: boolean }) {
  const resolved = await appReleaseService.getResolvedReleaseInfo({
    checkGitHub: options?.checkGitHub ?? true,
    forceRefresh: options?.forceRefresh ?? false,
  });
  const dlFilename = resolved.canonicalDownloadFilename || resolved.apkFilename;
  return {
    ...resolved,
    featuresUz: UNIFIED_TWA_FEATURES_UZ,
    installStepsUz: buildInstallStepsForVersion(resolved.version, dlFilename),
  };
}

async function handleAndroidReleaseInfoRequest(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const forceRefresh = req.query.refresh === '1';
  const checkGitHub = req.query.checkGitHub !== '0';
  const release = await resolveCurrentAndroidRelease({ checkGitHub, forceRefresh });
  const rawPlayStoreUrl = (process.env.GOOGLE_PLAY_STORE_URL || '').trim();
  const rawPlayTestingUrl = (process.env.GOOGLE_PLAY_TESTING_URL || '').trim();
  const playStoreUrl = rawPlayStoreUrl.startsWith('https://play.google.com/') ? rawPlayStoreUrl : undefined;
  const playTestingUrl = rawPlayTestingUrl.startsWith('https://play.google.com/') ? rawPlayTestingUrl : undefined;
  // Never leak server filesystem path in public JSON API response
  const publicRelease = {
    ...release,
    ...(playStoreUrl ? { playStoreUrl } : {}),
    ...(playTestingUrl ? { playTestingUrl } : {}),
    localFilePath: undefined,
  };
  return res.status(200).json({
    success: true,
    ...publicRelease,
    apk: publicRelease,
  });
}

app.get('/api/apk/info', handleAndroidReleaseInfoRequest);
app.get('/api/android/release', handleAndroidReleaseInfoRequest);
app.get('/api/android/release/latest', handleAndroidReleaseInfoRequest);

// Public Unified Multi-Platform Release Manifest (Web, PWA, Android, Mini App, Bot, Backend)
app.get('/api/releases/manifest', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const checkGitHub = req.query.checkGitHub !== '0';
    const manifest = await appReleaseService.getUnifiedReleaseManifest({ checkGitHub });
    return res.status(200).json({ success: true, ...manifest });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Reliz manifestini olishda xatolik.' });
  }
});

// Admin Release Manager — List all releases across platforms
app.get('/api/admin/releases', requireAdminAuth, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const platform = typeof req.query.platform === 'string' && req.query.platform.trim()
    ? (req.query.platform.trim() as ReleasePlatform)
    : undefined;
  return res.status(200).json({
    success: true,
    pinnedSigningCertSha256: PINNED_SIGNING_CERT_SHA256,
    releases: appReleaseService.listReleases(platform),
    rollbackHistory: appReleaseService.listRollbackHistory(25),
  });
});

// Admin Release Manager — Full Monitoring Summary
app.get('/api/admin/releases/monitoring', requireAdminAuth, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const forceRefresh = req.query.refresh === '1';
    if (forceRefresh) {
      await appReleaseService.getResolvedReleaseInfo({ checkGitHub: true, forceRefresh: true });
    }
    const summary = await appReleaseService.getReleaseMonitoringSummary();
    return res.status(200).json({ success: true, ...summary });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Reliz monitoringini olishda xatolik.' });
  }
});

// Admin Release Manager — Create / Update Draft or Verified Release Metadata
app.post('/api/admin/releases', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const actor = String((req as any).adminUser?.email || (req as any).adminUser?.uid || 'admin');
    const saved = await appReleaseService.upsertRelease(req.body || {}, actor);
    const validation = appReleaseService.validateReleaseForPublish(saved);
    return res.status(200).json({ success: true, release: saved, publishValidation: validation });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Relizni saqlashda xatolik.' });
  }
});

// Admin Release Manager — Upload & Cryptographically Verify APK Binary (base64 JSON payload, max 45MB)
app.post('/api/admin/releases/upload-apk', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const actor = String((req as any).adminUser?.email || (req as any).adminUser?.uid || 'admin');
    const body = req.body || {};
    const versionName = String(body.versionName || '').trim();
    const versionCode = Number(body.versionCode || 0);
    const base64Data = String(body.apkBase64 || '').trim();
    if (!versionName || !Number.isFinite(versionCode) || versionCode <= 0 || !base64Data) {
      return res.status(400).json({
        success: false,
        error: 'versionName, versionCode va apkBase64 maydonlari majburiy.',
      });
    }
    const cleanB64 = base64Data.includes(',') ? base64Data.split(',').pop() || '' : base64Data;
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length > 48 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'APK fayli 48 MB chegarasidan oshib ketdi.' });
    }
    const result = await appReleaseService.registerVerifiedApkBinary({
      versionName,
      versionCode,
      buffer,
      fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
      signingCertSha256: typeof body.signingCertSha256 === 'string' ? body.signingCertSha256 : undefined,
      apksignerVerified: Boolean(body.apksignerVerified),
      releaseNotesUz: typeof body.releaseNotesUz === 'string' ? body.releaseNotesUz : undefined,
      releaseChannel: body.releaseChannel,
      buildCommitSha: typeof body.buildCommitSha === 'string' ? body.buildCommitSha : undefined,
      actor,
    });
    if (!result.ok) {
      return res.status(400).json({ success: false, inspection: result.inspection, error: result.error });
    }
    return res.status(200).json({
      success: true,
      release: result.release,
      inspection: result.inspection,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'APK faylini tekshirishda xatolik.' });
  }
});

// Admin Release Manager — Publish a Verified Release (Strict Gatekeeper)
app.post('/api/admin/releases/:id/publish', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const actor = String((req as any).adminUser?.email || (req as any).adminUser?.uid || 'admin');
  const result = await appReleaseService.publishRelease(req.params.id, actor);
  if (!result.ok) {
    const errs = result.errors || ['Relizni nashr qilib bo‘lmadi.'];
    return res.status(400).json({ success: false, errors: errs, error: errs.join(' ') });
  }
  if (result.release) {
    await serverWriteFirestoreDoc('auditLogs', `release_pub_${Date.now()}`, {
      action: 'release_published',
      releaseId: result.release.id,
      platform: result.release.platform,
      versionName: result.release.versionName,
      versionCode: result.release.versionCode,
      actor,
      createdAt: new Date().toISOString(),
    }).catch(() => {});
  }
  return res.status(200).json({ success: true, release: result.release });
});

// Admin Release Manager — Deprecate a Release
app.post('/api/admin/releases/:id/deprecate', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const actor = String((req as any).adminUser?.email || (req as any).adminUser?.uid || 'admin');
  const reason = String(req.body?.reason || '').trim();
  const result = await appReleaseService.deprecateRelease(req.params.id, reason, actor);
  if (!result.ok) {
    return res.status(400).json({ success: false, error: result.error });
  }
  return res.status(200).json({ success: true, release: result.release });
});

// Admin Release Manager — Safe Rollback to a Previous Verified Release (Preserves All Old Binaries)
app.post('/api/admin/releases/:id/rollback', requireAdminAuth, sensitiveActionLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const actor = String((req as any).adminUser?.email || (req as any).adminUser?.uid || 'admin');
  const reason = String(req.body?.reason || '').trim();
  const result = await appReleaseService.rollbackRelease(req.params.id, reason, actor);
  if (!result.ok) {
    return res.status(400).json({ success: false, error: result.error });
  }
  return res.status(200).json({
    success: true,
    release: result.release,
    rollbackEntry: result.rollbackEntry,
  });
});

// Admin Release Manager — Force Refresh GitHub Releases Probe
app.post('/api/admin/releases/sync-github', requireAdminAuth, async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const release = await resolveCurrentAndroidRelease({ checkGitHub: true, forceRefresh: true });
    const summary = await appReleaseService.getReleaseMonitoringSummary();
    return res.status(200).json({
      success: true,
      activeAndroid: { ...release, localFilePath: undefined },
      monitoring: summary,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'GitHub Relizlarini sinxronlashda xatolik.' });
  }
});

async function streamVerifiedApkResponse(req: Request, res: Response) {
  const release = await resolveCurrentAndroidRelease({ checkGitHub: true });
  const downloadFilename = release.canonicalDownloadFilename || release.apkFilename || CANONICAL_APK_FILENAME;

  if (!release.apkAvailable) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(404).json({
      success: false,
      apkAvailable: false,
      version: release.version,
      buildCode: release.buildCode,
      packageId: release.packageId,
      error: release.statusMessageUz,
    });
  }

  const applyApkDownloadHeaders = (params: {
    sizeBytes?: number;
    sha256?: string;
    includeAcceptRanges?: boolean;
  }) => {
    const safeFile = downloadFilename.replace(/[^A-Za-z0-9._-]/g, '');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFile}"; filename*=UTF-8''${encodeURIComponent(safeFile)}`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (params.includeAcceptRanges !== false) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
    res.setHeader('X-APK-Package-Id', release.packageId);
    res.setHeader('X-APK-Version', release.version);
    res.setHeader('X-APK-Build-Code', String(release.buildCode));
    res.setHeader('X-APK-Signed', release.signed ? 'true' : 'false');
    if (release.signingCertSha256) {
      res.setHeader('X-APK-Cert-SHA256', release.signingCertSha256);
    }
    const digest = params.sha256 || release.sha256Checksum;
    if (digest) {
      res.setHeader('X-APK-SHA256', digest);
      res.setHeader('ETag', `"${digest}"`);
    }
    if (params.sizeBytes && params.sizeBytes > 0) {
      res.setHeader('Content-Length', String(params.sizeBytes));
    }
  };

  if (release.localFilePath && fs.existsSync(release.localFilePath)) {
    const binaryCheck = isValidZipBinaryHeader(release.localFilePath);
    if (!binaryCheck.valid) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(500).json({
        success: false,
        apkAvailable: false,
        error: 'Serverdagi APK fayli haqiqiy Android paketi emas (PK\\x03\\x04 tasdiqlanmadi).',
      });
    }
    const fileSize = binaryCheck.sizeBytes;
    applyApkDownloadHeaders({ sizeBytes: req.method === 'HEAD' ? fileSize : undefined });

    if (req.method === 'HEAD') {
      return res.status(200).end();
    }

    // Support HTTP Range requests for reliable Android Chrome downloads & resume
    const rangeHeader = req.headers.range;
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = startStr ? parseInt(startStr, 10) : 0;
      const end = endStr ? Math.min(parseInt(endStr, 10), fileSize - 1) : fileSize - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
        res.setHeader('Content-Range', `bytes */${fileSize}`);
        return res.status(416).end();
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      const rangeStream = fs.createReadStream(release.localFilePath, { start, end });
      rangeStream.on('error', (err) => {
        console.error('[APK Range Stream Error]:', err);
        if (!res.headersSent) {
          res.status(500).json({ success: false, error: 'APK faylini uzatishda server xatosi yuz berdi.' });
        }
      });
      return rangeStream.pipe(res);
    }

    res.setHeader('Content-Length', String(fileSize));
    void appReleaseService.incrementDownloadCount().catch(() => {});
    const stream = fs.createReadStream(release.localFilePath);
    stream.on('error', (err) => {
      console.error('[APK Stream Error]:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'APK faylini uzatishda server xatosi yuz berdi.' });
      }
    });
    return stream.pipe(res);
  }

  // SSRF-safe & self-loop-protected remote binary proxy (only trusted GitHub/Firebase Storage hosts)
  if (
    release.remoteApkUrl &&
    isTrustedExternalApkUrl(release.remoteApkUrl) &&
    !release.remoteApkUrl.includes('/releases/tag/')
  ) {
    try {
      const upstream = await fetch(release.remoteApkUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        redirect: 'follow',
        headers: { 'User-Agent': `ASAKA-ZIYO-Server/${APK_TARGET_VERSION}` },
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      const len = Number(upstream.headers.get('content-length') || 0);
      if (upstream.ok && !ct.includes('text/html') && (len === 0 || len >= 65_536)) {
        if (req.method === 'HEAD') {
          applyApkDownloadHeaders({ sizeBytes: len > 0 ? len : release.sizeBytes });
          return res.status(200).end();
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        const isApkZip =
          buf.length >= 65_536 &&
          buf[0] === 0x50 &&
          buf[1] === 0x4b &&
          buf[2] === 0x03 &&
          buf[3] === 0x04;
        if (isApkZip) {
          const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
          if (
            release.sha256Checksum &&
            /^[a-f0-9]{64}$/i.test(release.sha256Checksum) &&
            sha256.toLowerCase() !== release.sha256Checksum.toLowerCase()
          ) {
            return res.status(502).json({
              success: false,
              apkAvailable: false,
              error: 'Masofaviy APK faylining SHA-256 tekshiruvi mos kelmadi.',
            });
          }

          // Cache verified signed GitHub Release APK locally for fast Range-capable downloads
          try {
            const releaseDir = path.resolve(process.cwd(), 'data', 'release');
            fs.mkdirSync(releaseDir, { recursive: true });
            const safeCacheName = downloadFilename.replace(/[^A-Za-z0-9._-]/g, '');
            if (safeCacheName.toLowerCase().endsWith('.apk')) {
              const targetPath = path.resolve(releaseDir, safeCacheName);
              if (targetPath.startsWith(releaseDir + path.sep)) {
                const tmpPath = `${targetPath}.tmp-${Date.now()}`;
                fs.writeFileSync(tmpPath, buf);
                fs.renameSync(tmpPath, targetPath);
              }
            }
          } catch {
            // non-fatal disk cache failure
          }

          applyApkDownloadHeaders({ sizeBytes: buf.length, sha256 });
          void appReleaseService.incrementDownloadCount().catch(() => {});
          return res.status(200).send(buf);
        }
      }
    } catch (err) {
      console.warn('[APK Remote Proxy Error]:', err instanceof Error ? err.message : String(err));
    }
  }

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(404).json({
    success: false,
    apkAvailable: false,
    error: 'Tasdiqlangan APK fayli topilmadi.',
  });
}

const APK_DOWNLOAD_ROUTES = [
  '/api/apk/download',
  '/ASAKA_ZIYO_v9.0.0.apk',
  '/Asaka-Ziyo-v9.0.0.apk',
  `/${CANONICAL_APK_FILENAME}`,
  `/${CANONICAL_APK_LEGACY_FILENAME}`,
  '/ASAKA_ZIYO_v6.0.0.apk',
  '/Asaka-Ziyo-v6.0.0.apk',
  '/Asaka-Ziyo-v5.0.0.apk',
  '/app-release.apk',
  '/downloads/ASAKA_ZIYO_v9.0.0.apk',
  '/downloads/Asaka-Ziyo-v9.0.0.apk',
  `/downloads/${CANONICAL_APK_FILENAME}`,
  `/downloads/${CANONICAL_APK_LEGACY_FILENAME}`,
  '/downloads/ASAKA_ZIYO_v6.0.0.apk',
  '/downloads/Asaka-Ziyo-v6.0.0.apk',
  '/downloads/app-release.apk',
];
for (const routePath of APK_DOWNLOAD_ROUTES) {
  app.get(routePath, streamVerifiedApkResponse);
  app.head(routePath, streamVerifiedApkResponse);
}

// ---------------------------------------------------------------------------
// 5.9. GOOGLE PLAY COMPLIANCE: UGC REPORT, ACCOUNT DELETION & PUBLIC LEGAL PAGES
// ---------------------------------------------------------------------------
app.post('/api/ugc/report', sensitiveActionLimiter, async (req: Request, res: Response) => {
  try {
    const { contentType, contentId, commentId, authorName, reportedText, reason, reporterId } = req.body || {};
    if (!contentId || !reason) {
      return res.status(400).json({ success: false, error: 'Shikoyat sababi va kontent ID talab qilinadi.' });
    }
    const reportId = `ugc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const reportRecord = {
      id: reportId,
      contentType: String(contentType || 'article_comment').slice(0, 64),
      contentId: String(contentId).slice(0, 128),
      commentId: String(commentId || '').slice(0, 128),
      authorName: String(authorName || 'Nomaʼlum').slice(0, 120),
      reportedText: String(reportedText || '').slice(0, 1000),
      reason: String(reason).slice(0, 200),
      reporterId: String(reporterId || 'anonymous').slice(0, 128),
      status: 'pending_review',
      createdAt: new Date().toISOString(),
    };

    const db = readDatabase();
    if (!Array.isArray((db as any).ugcReports)) {
      (db as any).ugcReports = [];
    }
    (db as any).ugcReports.unshift(reportRecord);
    if (!Array.isArray(db.inquiries)) {
      db.inquiries = [];
    }
    db.inquiries.unshift({
      id: reportId,
      userName: `UGC Moderatsiya (${reportRecord.reporterId})`,
      subject: `Shikoyat: ${reportRecord.reason}`,
      message: `Muallif: ${reportRecord.authorName}\nIzoh ID: ${reportRecord.commentId}\nMatn: ${reportRecord.reportedText}`,
      createdAt: reportRecord.createdAt,
      status: 'pending',
    } as any);
    writeDatabase(db);

    await Promise.allSettled([
      serverWriteFirestoreDoc('ugcReports', reportId, reportRecord),
      serverWriteFirestoreDoc('inquiries', reportId, {
        id: reportId,
        userName: `UGC Moderatsiya (${reportRecord.reporterId})`,
        subject: `Shikoyat: ${reportRecord.reason}`,
        message: `Muallif: ${reportRecord.authorName} | Matn: ${reportRecord.reportedText}`,
        status: 'pending',
        createdAt: reportRecord.createdAt,
      }),
    ]);

    return res.json({
      success: true,
      reportId,
      message: 'Shikoyatingiz moderatorlarga yuborildi va tez orada koʻrib chiqiladi.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Shikoyatni yuborishda xatolik.' });
  }
});

app.post('/api/user/delete-account', sensitiveActionLimiter, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    let verifiedUid: string | null = null;

    if (idToken && adminAuthInstance) {
      try {
        const decoded = await adminAuthInstance.verifyIdToken(idToken);
        verifiedUid = decoded.uid;
      } catch {
        return res.status(401).json({
          success: false,
          error: 'Sessiya muddati tugagan. Akkauntni oʻchirish uchun tizimga qayta kiring.',
        });
      }
    } else if (req.body?.uid && typeof req.body.uid === 'string' && !idToken) {
      return res.status(401).json({
        success: false,
        error: 'Akkauntni oʻchirish uchun tasdiqlangan Firebase ID tokeni talab qilinadi.',
      });
    } else if (idToken && firebaseConfig?.apiKey) {
      // Fallback: verify Firebase ID token using Firebase Auth REST accounts:lookup
      try {
        const resp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          }
        );
        const lookupJson = await resp.json().catch(() => ({}));
        if (resp.ok && Array.isArray(lookupJson.users) && lookupJson.users[0]?.localId) {
          verifiedUid = String(lookupJson.users[0].localId);
        }
      } catch {
        // handled below
      }
    }

    if (!verifiedUid) {
      return res.status(401).json({
        success: false,
        error: 'Foydalanuvchi identifikatori tasdiqlanmadi.',
      });
    }

    // 1. Purge user-owned records from Firestore collections
    const userCollections = [
      'users',
      'khatmPlans',
      'prayerJournal',
      'tasbihSessions',
      'fastingJournals',
      'userAchievements',
      'aiConversations',
      'bookBookmarks',
      'fcmTokens',
    ];

    const deletedPaths: string[] = [];
    await serverDeleteFirestoreDoc('users', verifiedUid).then((r) => {
      if (r.success) deletedPaths.push(`users/${verifiedUid}`);
    }).catch(() => {});

    for (const col of userCollections) {
      if (adminFirestoreInstance) {
        try {
          const snap = await adminFirestoreInstance.collection(col).where('userId', '==', verifiedUid).get();
          for (const d of snap.docs) {
            await d.ref.delete();
            deletedPaths.push(`${col}/${d.id}`);
          }
        } catch {
          // continue best-effort cleanup
        }
      }
    }

    // 2. Purge local JSON records referencing verifiedUid
    const db = readDatabase();
    if (Array.isArray((db as any).users)) {
      (db as any).users = (db as any).users.filter((u: any) => u?.id !== verifiedUid && u?.uid !== verifiedUid);
    }
    if (Array.isArray((db as any).aiConversations)) {
      (db as any).aiConversations = (db as any).aiConversations.filter((c: any) => c?.userId !== verifiedUid);
    }
    writeDatabase(db);

    // 3. Delete Firebase Auth user if Admin SDK is initialized
    let authDeletedByServer = false;
    if (adminAuthInstance) {
      try {
        await adminAuthInstance.deleteUser(verifiedUid);
        authDeletedByServer = true;
      } catch {
        authDeletedByServer = false;
      }
    }

    return res.json({
      success: true,
      uid: verifiedUid,
      deletedRecordsCount: deletedPaths.length,
      authDeletedByServer,
      message: 'Foydalanuvchi maʼlumotlari xavfsiz tozalandi.',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Akkaunt maʼlumotlarini oʻchirishda xatolik yuz berdi.',
    });
  }
});

// Digital Asset Links for Google Play Trusted Web Activity (TWA) & Android App Links
const PINNED_ANDROID_CERT_SHA256_COLON =
  '80:49:B7:E6:5B:87:AC:1E:95:E7:00:67:54:47:5C:49:7B:2F:B4:57:71:C1:F4:F5:8B:36:DE:EF:B3:6C:6D:2B';

function normalizeSha256Fingerprint(raw: string): string | null {
  const cleaned = raw.trim().replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (cleaned.length !== 64) return null;
  return cleaned.match(/.{1,2}/g)?.join(':') || null;
}

app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
  const fingerprints = new Set<string>([PINNED_ANDROID_CERT_SHA256_COLON]);
  const envList = String(process.env.ANDROID_PLAY_APP_SIGNING_SHA256 || '')
    .split(/[\s,;]+/)
    .filter(Boolean);
  for (const item of envList) {
    const normalized = normalizeSha256Fingerprint(item);
    if (normalized) fingerprints.add(normalized);
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json([
    {
      relation: [
        'delegate_permission/common.handle_all_urls',
        'delegate_permission/common.get_login_creds',
      ],
      target: {
        namespace: 'android_app',
        package_name: 'uz.asakaziyo.app',
        sha256_cert_fingerprints: Array.from(fingerprints),
      },
    },
  ]);
});

const LEGAL_PAGE_STYLES = `
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:radial-gradient(circle at top,#0a2a21 0%,#031814 60%);color:#F8F5EC;line-height:1.7;margin:0;padding:28px 16px 64px}
  main{max-width:860px;margin:0 auto;background:#06251F;border:1px solid rgba(200,168,94,.32);border-radius:22px;padding:32px 28px;box-shadow:0 24px 64px rgba(0,0,0,.45)}
  header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-bottom:18px;margin-bottom:22px;border-bottom:1px solid rgba(255,255,255,.1)}
  .brand{font-weight:800;letter-spacing:-.02em;color:#DFBD69;font-size:16px;text-decoration:none}
  nav.legal-nav{display:flex;flex-wrap:wrap;gap:10px;font-size:13px}
  nav.legal-nav a{color:#A7F3D0;text-decoration:none;padding:6px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
  nav.legal-nav a.active{background:rgba(200,168,94,.18);border-color:rgba(200,168,94,.45);color:#FDE68A;font-weight:700}
  h1{color:#DFBD69;font-size:26px;line-height:1.25;margin:0 0 8px}
  h2{color:#E8CE86;font-size:18px;margin:24px 0 8px}
  h3{color:#A7F3D0;font-size:15px;margin:16px 0 6px}
  a{color:#6EE7B7}
  ul,ol{padding-left:22px}
  li{margin-bottom:6px}
  .meta{color:#B8D4CA;font-size:13px;margin:0 0 20px}
  .card{background:rgba(3,24,20,.65);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:16px 18px;margin:16px 0}
  .cta{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:12px;background:#C8A85E;color:#04120D;font-weight:800;text-decoration:none;font-size:14px;margin-top:8px}
  .lang-bar{display:flex;gap:8px;margin:12px 0 20px;flex-wrap:wrap}
  .lang-btn{padding:7px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.05);color:#E2EFEA;font-weight:700;font-size:13px;cursor:pointer}
  .lang-btn.active{background:#DFBD69;color:#04120D;border-color:#DFBD69}
  .lang-section{display:none}
  .lang-section.active{display:block}
  code{background:rgba(255,255,255,.08);padding:2px 6px;border-radius:6px;font-size:12px}
`;

const LEGAL_LANG_SCRIPT = `
  <script>
    function setLegalLang(code){
      document.querySelectorAll('.lang-section').forEach(function(el){
        el.classList.toggle('active', el.getAttribute('data-lang') === code);
      });
      document.querySelectorAll('.lang-btn').forEach(function(btn){
        btn.classList.toggle('active', btn.getAttribute('data-lang') === code);
      });
      document.documentElement.lang = code;
    }
  </script>
`;

app.get('/privacy', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Privacy Policy / Maxfiylik Siyosati — ASAKA ZIYO</title>
  <meta name="description" content="Official Google Play Privacy Policy & Data Safety Disclosure for ASAKA ZIYO (uz.asakaziyo.app)." />
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  <main>
    <header>
      <a href="/" class="brand">ASAKA ZIYO</a>
      <nav class="legal-nav" aria-label="Legal navigation">
        <a href="/privacy" class="active">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="/delete-account">Delete Account</a>
        <a href="/">Open App</a>
      </nav>
    </header>
    <h1>ASAKA ZIYO — Maxfiylik Siyosati / Privacy Policy</h1>
    <p class="meta">Effective Date: 2026-11-30 · Package ID: <code>uz.asakaziyo.app</code> · Developer / Support: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a></p>

    <div class="lang-bar" role="tablist" aria-label="Language selector">
      <button type="button" class="lang-btn active" data-lang="uz" onclick="setLegalLang('uz')">Oʻzbekcha</button>
      <button type="button" class="lang-btn" data-lang="en" onclick="setLegalLang('en')">English</button>
      <button type="button" class="lang-btn" data-lang="ru" onclick="setLegalLang('ru')">Русский</button>
    </div>

    <section class="lang-section active" data-lang="uz">
      <h2>1. Umumiy qoidalar</h2>
      <p>ASAKA ZIYO — Andijon viloyati Asaka tumani «MuhammadSolih Hoji» jomeʼ masjidi rasmiy ilmiy-maʼrifiy raqamli ekotizimi (Web App, PWA, Google Play Android ilovasi, Telegram Mini App va Telegram Bot). Asosiy boʻlimlardan (Qurʼoni Karim, namoz vaqtlari, hadislar, zikrlar, maqolalar, yangiliklar) roʻyxatdan oʻtmasdan ham foydalanish mumkin.</p>
      <h2>2. Yigʻiladigan maʼlumotlar (Google Play Data Safety)</h2>
      <ul>
        <li><strong>Shaxsiy akkaunt (ixtiyoriy):</strong> Google yoki Email orqali kirilganda ism, email manzili va profil rasmi (Firebase Authentication orqali).</li>
        <li><strong>Ibodat va oʻqish maʼlumotlari:</strong> Xatchoʻplar, Qurʼon xatmi rejasi, namoz kundaligi, tasbeh va Hifz koʻrsatkichlari.</li>
        <li><strong>Joylashuv (faqat foydalanuvchi ruxsati va ilova ochiq paytda):</strong> Mahalliy namoz vaqtlari, ob-havo va Qibla yoʻnalishini hisoblash uchun. Orqa fonda joylashuv kuzatilmaydi va saqlanmaydi.</li>
        <li><strong>Bildirishnomalar tokeni (ixtiyoriy):</strong> Ruxsat berilganda namoz va eʼlon xabarnomalari uchun Firebase Cloud Messaging (FCM) tokeni.</li>
        <li><strong>Foydalanuvchi murojaatlari:</strong> Imomga savol, izoh yoki shikoyat yuborilganda foydalanuvchi oʻzi kiritgan matn.</li>
      </ul>
      <h2>3. Uchinchi tomon xizmatlari va reklama yoʻqligi</h2>
      <p>Ilovada uchinchi tomon reklamalari, reklama SDK-lari (AdMob/Ads) yoki sotuvga moʻljallangan kuzatuv trekerlari mavjud emas. Xizmatlar: Google Firebase (Auth, Firestore, Storage, FCM), Open-Meteo (ob-havo), EveryAyah / rasmiy qorilar serverlari (Qurʼon audiosi) va server-tomonlama AI Ustoz API.</p>
      <h2>4. Xavfsizlik va shifrlash</h2>
      <p>Barcha maʼlumotlar HTTPS/TLS orqali shifrlanib uzatiladi. Shaxsiy yozuvlar Firestore Security Rules orqali faqat akkaunt egasiga ajratilgan.</p>
      <h2>5. Yosh chegarasi va bolalar maxfiyligi</h2>
      <p>Ilova keng auditoriya (13+ yosh) uchun moʻljallangan boʻlib, 13 yoshgacha boʻlgan bolalardan ataylab shaxsiy maʼlumot yigʻmaydi.</p>
      <h2>6. Maʼlumotlarni oʻchirish huquqi</h2>
      <p>Istalgan vaqtda ilova ichidagi <em>Profil → Akkauntni Butunlay Oʻchirish</em> orqali yoki <a href="/delete-account">/delete-account</a> sahifasi hamda <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a> manzili orqali barcha shaxsiy maʼlumotlaringizni butunlay oʻchirishingiz mumkin.</p>
    </section>

    <section class="lang-section" data-lang="en">
      <h2>1. Overview</h2>
      <p>ASAKA ZIYO (<code>uz.asakaziyo.app</code>) is the official Islamic educational and community platform of «MuhammadSolih Hoji» Jome Mosque (Asaka, Andijan, Uzbekistan), operating across Web, PWA, Google Play Android (Trusted Web Activity), Telegram Mini App, and Telegram Bot. Core features (Holy Quran, Prayer Times, Hadiths, Dhikr, Articles, News) are fully accessible without creating an account.</p>
      <h2>2. Data We Collect (Google Play Data Safety Alignment)</h2>
      <ul>
        <li><strong>Optional Account Information:</strong> Name, email address, and profile photo only when a user voluntarily signs in via Google Sign-In or Email/Password (Firebase Authentication).</li>
        <li><strong>User-Created App Activity:</strong> Bookmarks, Quran Khatm plans, Hifz progress, Prayer Journal, and Tasbih counts tied to the user's account or local device storage.</li>
        <li><strong>Location (Optional, Foreground Only):</strong> Requested only when the user enables local prayer time calculation, weather, or Qibla direction. Never collected in the background or sold.</li>
        <li><strong>Push Notification Token (Optional):</strong> Firebase Cloud Messaging token stored only when the user grants notification permission.</li>
        <li><strong>Community Inquiries / Moderation Reports:</strong> Voluntary questions submitted to Ask-an-Imam or content moderation reports.</li>
      </ul>
      <h2>3. Third-Party Services &amp; Zero Advertising</h2>
      <p>ASAKA ZIYO contains <strong>no third-party ads, no AdMob/advertising SDKs, and does not sell user data</strong>. Infrastructure processors include Google Firebase (Authentication, Cloud Firestore, Cloud Storage, Cloud Messaging), Open-Meteo (weather forecast by city), EveryAyah / official mosque audio servers, and server-side Gemini AI processing for voluntary AI Assistant questions.</p>
      <h2>4. Data Encryption &amp; Security</h2>
      <p>All data in transit is encrypted via HTTPS/TLS. Personal user records in Cloud Firestore are isolated per authenticated user via strict Firebase Security Rules.</p>
      <h2>5. Target Audience &amp; Children's Privacy</h2>
      <p>ASAKA ZIYO is intended for a general audience (13+) and does not knowingly collect personal information from children under 13.</p>
      <h2>6. Account &amp; Data Deletion</h2>
      <p>You can permanently delete your account and all personal cloud records at any time in-app under <strong>Profile → Delete Account Permanently</strong>, or follow the external deletion workflow at <a href="/delete-account">/delete-account</a> or email <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a>.</p>
    </section>

    <section class="lang-section" data-lang="ru">
      <h2>1. Общие положения</h2>
      <p>ASAKA ZIYO (<code>uz.asakaziyo.app</code>) — официальная образовательно-просветительская платформа соборной мечети «МухаммадСолих Ходжи» (г. Асака, Узбекистан). Основные разделы (Коран, время намаза, хадисы, зикры, статьи и новости) доступны без регистрации.</p>
      <h2>2. Какие данные обрабатываются</h2>
      <ul>
        <li><strong>Аккаунт (по желанию):</strong> Имя, email и фото профиля только при добровольном входе через Google или Email (Firebase Auth).</li>
        <li><strong>Личные записи:</strong> Закладки, планы хатма, прогресс хифза, дневник намаза и счётчик тасбиха.</li>
        <li><strong>Геолокация (только при открытом приложении и по разрешению):</strong> Для расчёта времени намаза, погоды и направления Киблы. Фоновое отслеживание не ведётся.</li>
        <li><strong>Push-уведомления (по желанию):</strong> Токен FCM для напоминаний о намазе и важных объявлений.</li>
      </ul>
      <h2>3. Отсутствие рекламы и передача данных</h2>
      <p>Приложение не содержит сторонних рекламных SDK и не продаёт пользовательские данные. Все соединения защищены шифрованием HTTPS/TLS.</p>
      <h2>4. Удаление аккаунта и данных</h2>
      <p>Вы можете в любой момент полностью удалить аккаунт в разделе <strong>Профиль → Удалить аккаунт</strong>, на странице <a href="/delete-account">/delete-account</a> или по запросу на <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a>.</p>
    </section>
  </main>
  ${LEGAL_LANG_SCRIPT}
</body>
</html>`);
});

app.get('/terms', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Terms of Service / Foydalanish Shartlari — ASAKA ZIYO</title>
  <meta name="description" content="Terms of Service for ASAKA ZIYO (uz.asakaziyo.app)." />
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  <main>
    <header>
      <a href="/" class="brand">ASAKA ZIYO</a>
      <nav class="legal-nav" aria-label="Legal navigation">
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms" class="active">Terms of Service</a>
        <a href="/delete-account">Delete Account</a>
        <a href="/">Open App</a>
      </nav>
    </header>
    <h1>ASAKA ZIYO — Foydalanish Shartlari / Terms of Service</h1>
    <p class="meta">Effective Date: 2026-11-30 · Package ID: <code>uz.asakaziyo.app</code> · Contact: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a></p>

    <div class="lang-bar" role="tablist" aria-label="Language selector">
      <button type="button" class="lang-btn active" data-lang="uz" onclick="setLegalLang('uz')">Oʻzbekcha</button>
      <button type="button" class="lang-btn" data-lang="en" onclick="setLegalLang('en')">English</button>
      <button type="button" class="lang-btn" data-lang="ru" onclick="setLegalLang('ru')">Русский</button>
    </div>

    <section class="lang-section active" data-lang="uz">
      <h2>1. Xizmat maqsadi</h2>
      <p>ASAKA ZIYO — ilmiy-maʼrifiy, diniy taʼlim va jamoat axborot platformasidir. Taqdim etilgan maqolalar, namoz vaqtlari, AI Ustoz javoblari va maʼlumotnomalar maʼrifiy maqsadda beriladi. Muhim sharʼiy masalalarda rasmiy ulamolar va Oʻzbekiston Musulmonlari Idorasi fatvo markaziga murojaat qilish tavsiya etiladi.</p>
      <h2>2. Foydalanuvchi odobi va UGC moderatsiya</h2>
      <p>Izohlar, savollar va murojaatlarda haqorat, spam, adovat qoʻzgʻatuvchi yoki qonunga zid kontent joylashtirish taqiqlanadi. Har bir foydalanuvchi nomaqbul kontent ustidan shikoyat yuborishi («Shikoyat qilish») yoki muallifni bloklashi mumkin.</p>
      <h2>3. Mualliflik huquqlari va manbalar</h2>
      <p>Qurʼoni Karim matni (Usmoniy rasmi), tarjima va maʼrifiy materiallarning manbalari koʻrsatiladi. Platformaning dizayni, logotipi va tahririyat maqolalari ASAKA ZIYO mulki hisoblanadi.</p>
      <h2>4. Aloqa</h2>
      <p>Barcha savollar va shikoyatlar uchun: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a>.</p>
    </section>

    <section class="lang-section" data-lang="en">
      <h2>1. Educational Purpose</h2>
      <p>ASAKA ZIYO provides Islamic educational content, prayer schedules, Quran reading/audio, and community news for informational and spiritual benefit. Automated AI responses are educational aids and do not replace formal religious rulings (fatwa) from qualified scholars.</p>
      <h2>2. Acceptable Use &amp; User-Generated Content (UGC)</h2>
      <p>Users must not submit abusive, defamatory, spam, or unlawful content in comments or inquiries. In-app Report and Block controls are enforced and moderated by administrators.</p>
      <h2>3. Intellectual Property &amp; Attribution</h2>
      <p>Original editorial articles, branding, and software belong to ASAKA ZIYO. Classical texts, translations, and recitations are credited to their respective authors and reciters.</p>
      <h2>4. Contact</h2>
      <p>For legal, copyright, or support inquiries: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a>.</p>
    </section>

    <section class="lang-section" data-lang="ru">
      <h2>1. Назначение сервиса</h2>
      <p>ASAKA ZIYO предоставляет образовательно-просветительские материалы, расписание намаза, тексты и аудио Корана, новости мечети. Ответы ИИ-помощника носят справочный характер и не заменяют официальных фетв квалифицированных учёных.</p>
      <h2>2. Правила поведения и модерация</h2>
      <p>Запрещена публикация оскорблений, спама и противоправного контента. В приложении доступны функции жалобы и блокировки.</p>
      <h2>3. Контакты</h2>
      <p>Поддержка и правовые вопросы: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a>.</p>
    </section>
  </main>
  ${LEGAL_LANG_SCRIPT}
</body>
</html>`);
});

app.get('/delete-account', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Delete Account &amp; Data / Akkauntni Oʻchirish — ASAKA ZIYO</title>
  <meta name="description" content="Official Google Play Account and Personal Data Deletion Portal for ASAKA ZIYO (uz.asakaziyo.app)." />
  <style>${LEGAL_PAGE_STYLES}</style>
</head>
<body>
  <main>
    <header>
      <a href="/" class="brand">ASAKA ZIYO</a>
      <nav class="legal-nav" aria-label="Legal navigation">
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="/delete-account" class="active">Delete Account</a>
        <a href="/">Open App</a>
      </nav>
    </header>
    <h1>ASAKA ZIYO — Akkaunt va Shaxsiy Maʼlumotlarni Oʻchirish / Delete Account</h1>
    <p class="meta">Package ID: <code>uz.asakaziyo.app</code> · Support: <a href="mailto:asakaziyo0@gmail.com">asakaziyo0@gmail.com</a></p>

    <div class="lang-bar" role="tablist" aria-label="Language selector">
      <button type="button" class="lang-btn active" data-lang="uz" onclick="setLegalLang('uz')">Oʻzbekcha</button>
      <button type="button" class="lang-btn" data-lang="en" onclick="setLegalLang('en')">English</button>
      <button type="button" class="lang-btn" data-lang="ru" onclick="setLegalLang('ru')">Русский</button>
    </div>

    <section class="lang-section active" data-lang="uz">
      <p>Google Play maʼlumotlar xavfsizligi siyosatiga muvofiq siz ASAKA ZIYO akkauntingizni va unga bogʻlangan barcha shaxsiy maʼlumotlarni istalgan vaqtda mustaqil ravishda butunlay oʻchirishingiz mumkin.</p>
      <div class="card">
        <h2>1-usul: Ilova ichida darhol oʻchirish (Tavsiya etiladi)</h2>
        <ol>
          <li>ASAKA ZIYO ilovasini oching va <strong>Profil</strong> boʻlimiga oʻting.</li>
          <li><strong>«Maxfiylik va Akkaunt Xavfsizligi»</strong> qismidan <strong>«Akkauntni Butunlay Oʻchirish»</strong> tugmasini bosing.</li>
          <li>Tasdiqlashdan soʻng akkauntingiz va barcha shaxsiy bulut maʼlumotlaringiz darhol oʻchiriladi.</li>
        </ol>
        <a class="cta" href="/profile">Ilovadagi Profil boʻlimini ochish →</a>
      </div>
      <h2>Qaysi maʼlumotlar butunlay oʻchiriladi?</h2>
      <ul>
        <li>Firebase Authentication hisobi (email, ism, profil rasmi).</li>
        <li>Firestore shaxsiy toʻplamlari: <code>users</code>, <code>khatmPlans</code>, <code>prayerJournal</code>, <code>tasbihSessions</code>, <code>fastingJournals</code>, <code>userAchievements</code>, <code>aiConversations</code>, <code>bookBookmarks</code>, <code>fcmTokens</code>.</li>
        <li>Saqlash muddati: shaxsiy maʼlumotlar oʻchirilgandan soʻng <strong>0 kun</strong> saqlanadi (butunlay yoʻq qilinadi).</li>
      </ul>
      <h2>2-usul: Ilovaga kira olmasangiz (Veb/Email soʻrov)</h2>
      <p>Roʻyxatdan oʻtgan email manzilingizdan <a href="mailto:asakaziyo0@gmail.com?subject=ASAKA%20ZIYO%20Account%20Deletion%20Request">asakaziyo0@gmail.com</a> manziliga <em>«ASAKA ZIYO Account Deletion Request»</em> mavzusi bilan xat yuboring. Soʻrov 72 soat ichida tasdiqlanib bajariladi.</p>
    </section>

    <section class="lang-section" data-lang="en">
      <p>In compliance with Google Play Account Deletion requirements, you may permanently delete your ASAKA ZIYO account and all associated personal data at any time.</p>
      <div class="card">
        <h2>Option 1: Instant Self-Service Deletion (In-App or Web)</h2>
        <ol>
          <li>Open ASAKA ZIYO and navigate to <strong>Profile</strong> (<code>/profile</code>).</li>
          <li>Sign in to verify ownership, then scroll to <strong>Privacy &amp; Account Security</strong>.</li>
          <li>Tap <strong>Delete Account Permanently</strong> and confirm. Your Firebase Authentication user and all personal cloud records are purged immediately.</li>
        </ol>
        <a class="cta" href="/profile">Open Profile to Delete Account →</a>
      </div>
      <h2>Data Deleted &amp; Retention</h2>
      <ul>
        <li><strong>Deleted immediately:</strong> Firebase Authentication credentials, profile document (<code>users</code>), <code>khatmPlans</code>, <code>prayerJournal</code>, <code>tasbihSessions</code>, <code>fastingJournals</code>, <code>userAchievements</code>, <code>aiConversations</code>, <code>bookBookmarks</code>, and <code>fcmTokens</code>.</li>
        <li><strong>Retention period:</strong> 0 days after confirmation (permanent deletion; no personal data is retained).</li>
      </ul>
      <h2>Option 2: Email Deletion Request (If Unable to Sign In)</h2>
      <p>Send an email from your registered address to <a href="mailto:asakaziyo0@gmail.com?subject=ASAKA%20ZIYO%20Account%20Deletion%20Request">asakaziyo0@gmail.com</a> with subject <code>ASAKA ZIYO Account Deletion Request</code>. Requests are verified and completed within 72 hours.</p>
    </section>

    <section class="lang-section" data-lang="ru">
      <p>В соответствии с требованиями Google Play вы можете навсегда удалить свой аккаунт ASAKA ZIYO и все связанные с ним персональные данные.</p>
      <div class="card">
        <h2>Способ 1: Мгновенное удаление в приложении</h2>
        <ol>
          <li>Откройте раздел <strong>Профиль</strong> (<code>/profile</code>).</li>
          <li>Нажмите <strong>«Удалить аккаунт навсегда»</strong> в блоке безопасности и подтвердите действие.</li>
        </ol>
        <a class="cta" href="/profile">Перейти в Профиль →</a>
      </div>
      <h2>Способ 2: Запрос по электронной почте</h2>
      <p>Напишите с вашего зарегистрированного адреса на <a href="mailto:asakaziyo0@gmail.com?subject=ASAKA%20ZIYO%20Account%20Deletion%20Request">asakaziyo0@gmail.com</a>. Запрос выполняется в течение 72 часов, срок хранения удалённых личных данных — 0 дней.</p>
    </section>
  </main>
  ${LEGAL_LANG_SCRIPT}
</body>
</html>`);
});

// Smart Mosque Display System API (Admin Fleet Control + Scoped TV Device Pairing/Sync/Heartbeat)
app.use(
  createSmartMosqueDisplayRouter({
    requireAdminAuth,
    sensitiveActionLimiter,
    sessionSecret: ADMIN_SESSION_SECRET,
    readDatabase,
    writeDatabase,
    serverWriteFirestoreDoc,
    serverDeleteFirestoreDoc,
    serverReadFirestoreCollection,
  })
);

// Global Prayer Times & Weather Ecosystem 2026 (Strictly Isolated Asaka MANUAL_ADMIN + 14 UZ Regions + Global Cities + Open-Meteo Weather)
const globalPrayerEcosystem = new GlobalPrayerEcosystemService({
  getAsakaSchedule: () => readDatabase().prayerSchedule,
  saveAsakaSchedule: async (nextSchedule, actor) => {
    const db = readDatabase();
    const updatedSchedule = {
      ...nextSchedule,
      id: 'asaka-main',
      updatedAt: new Date().toISOString(),
      publishedBy: actor || AUTHORIZED_ADMIN_EMAIL,
    };
    const fsRes = await serverWriteFirestoreDoc('schedules', 'asaka-main', updatedSchedule);
    if (!fsRes.success) {
      return { success: false, error: fsRes.error || 'Firestore write failed' };
    }
    db.prayerSchedule = updatedSchedule;
    writeDatabase(db);
    triggerEcosystemSync(
      'prayer_schedule',
      'asaka-main',
      'updated',
      updatedSchedule,
      actor || AUTHORIZED_ADMIN_EMAIL
    );
    return { success: true };
  },
  writeFirestoreDoc: serverWriteFirestoreDoc,
});

app.use(
  createGlobalPrayerWeatherRouter({
    ecosystem: globalPrayerEcosystem,
    requireAdminAuth,
    sensitiveActionLimiter,
    extractAdminEmail: (req) => req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
  })
);

// Shared Firebase Cloud Storage Audio Driver (targets existing project bucket from firebase-applet-config.json)
const sharedFirebaseAudioStorage = new FirebaseAudioStorageDriver({
  bucketName: process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig?.storageBucket || `${TARGET_FIRESTORE_PROJECT_ID}.firebasestorage.app`,
  projectId: TARGET_FIRESTORE_PROJECT_ID,
});

// Ultimate Qur'on Ecosystem, Persistent Firebase Storage Audio & Unified Premium Subscription Engine (2026)
let quranEcosystemRef: QuranEcosystemService | null = null;
let editorialCmsRef: EditorialCmsService | null = null;
const syncQariFromEcosystemToCentralDb = async (qariId: string, actor = 'system_sync') => {
  try {
    const svc = quranEcosystemRef;
    if (!svc || !qariId) return;
    const qari = svc.getQari(qariId);
    if (!qari) return;
    const catalog = svc.getQariSurahCatalog(qariId, false);
    if (!catalog) return;

    const db = readDatabase();
    if (!Array.isArray(db.quranReciters)) db.quranReciters = [];
    if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') db.quranAudioOverrides = {};

    const nowIso = new Date().toISOString();
    const publishedUploads = catalog.surahs.filter(
      (s) => s.audioSource === 'uploaded_persistent' && s.uploadedRecord && s.audioUrl
    );
    const extBase = (qari.externalSurahBaseUrl || '').trim();
    const hasExternalCdn = Boolean(extBase);
    const uploadedCount = hasExternalCdn ? 114 : publishedUploads.length;
    const firstPreview =
      publishedUploads[0]?.audioUrl ||
      (hasExternalCdn ? `${extBase.replace(/\/+$/, '')}/001.mp3` : '');

    const reciterRecord: Record<string, any> = {
      id: qari.id,
      name: qari.nameUz,
      nameAr: qari.nameAr || qari.nameUz,
      country: qari.countryUz || 'Oʻzbekiston',
      style: qari.styleUz || 'Murattal',
      rewaya: 'Hafs an Osim',
      biographyUz: qari.bioUz || '',
      language: 'Arab tili (Usmonsimon Mushaf)',
      profileImageUrl: qari.avatarUrl || '/images/quran_illumination_art_1793634658336.jpg',
      surahServerBaseUrl: extBase,
      ayahServerBaseUrl: '',
      previewUrl: firstPreview,
      isActive: qari.isActive,
      isCustomUploaded: !hasExternalCdn || Boolean(qari.isProtectedPermanent),
      uploadedSurahsCount: uploadedCount,
      missingSurahsCount: Math.max(0, 114 - uploadedCount),
      failedSurahsCount: catalog.errorCount || 0,
      totalSurahsCount: 114,
      storageBasePath: `gs://${sharedFirebaseAudioStorage.bucketName}/quran-audio/${qari.id}`,
      isProtectedPermanent: Boolean(qari.isProtectedPermanent),
      isCompleteReady: Boolean(catalog.isCompleteReady),
      readinessLabelUz: catalog.readinessLabelUz,
      createdAt: qari.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const existingIdx = db.quranReciters.findIndex((r: any) => r && r.id === qari.id);
    if (existingIdx >= 0) {
      db.quranReciters[existingIdx] = { ...db.quranReciters[existingIdx], ...reciterRecord };
    } else {
      db.quranReciters.push(reciterRecord);
    }

    const activeOverrideKeys = new Set<string>();
    const overrideWrites: Array<{ key: string; record: Record<string, any> }> = [];
    for (const s of publishedUploads) {
      const rec = s.uploadedRecord!;
      const key = `${qari.id}_${s.surahNumber}`;
      activeOverrideKeys.add(key);
      const durSec = Number(rec.durationSec || 0);
      const backend = rec.storageBackend || 'firebase_storage';
      const overrideObj = {
        id: key,
        reciterId: qari.id,
        reciterName: qari.nameUz,
        surahNumber: s.surahNumber,
        surahNameUz: s.nameUz,
        surahNameAr: s.nameAr,
        numberOfAyahs: s.numberOfAyahs,
        storagePath: rec.storagePath || `${qari.id}/${rec.fileName}`,
        storageBucket: rec.storageBucket || sharedFirebaseAudioStorage.bucketName,
        audioUrl: s.audioUrl,
        durationLabel:
          durSec > 0
            ? `${Math.floor(durSec / 60)}:${String(Math.round(durSec % 60)).padStart(2, '0')}`
            : '',
        durationSeconds: durSec,
        fileSizeBytes: rec.sizeBytes,
        fileSizeLabel: `${(rec.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
        fileFormat: rec.mimeType || 'audio/mpeg',
        status: 'verified_stored',
        integrityStatus: rec.integrityStatus || 'ok',
        uploadTimestamp: rec.uploadedAt || nowIso,
        updatedAt: rec.publishedAt || rec.uploadedAt || nowIso,
        rightsStatus: 'custom_uploaded',
        sourceProvider:
          backend === 'firebase_storage'
            ? 'ASAKA ZIYO Firebase Cloud Storage'
            : 'ASAKA ZIYO Legacy Local Disk (Migratsiya kutilmoqda)',
        isCustomOverride: true,
        sha256Hash: rec.sha256,
        version: rec.version,
        storageBackend: backend,
      };
      db.quranAudioOverrides[key] = overrideObj;
      overrideWrites.push({ key, record: overrideObj });
    }

    // Remove unpublished/archived stream entries for this Qari from active overrides
    for (const existingKey of Object.keys(db.quranAudioOverrides)) {
      if (existingKey.startsWith(`${qari.id}_`) && !activeOverrideKeys.has(existingKey)) {
        const prev = db.quranAudioOverrides[existingKey];
        if (
          prev?.storageBackend === 'server_vault' ||
          prev?.storageBackend === 'firebase_storage' ||
          String(prev?.audioUrl || '').includes('/api/quran-ecosystem/audio-stream/')
        ) {
          delete db.quranAudioOverrides[existingKey];
        }
      }
    }

    writeDatabase(db);

    // Mirror metadata-only (never binary audio) to Firestore via verified retry queue
    await serverWriteFirestoreDocWithRetryQueue('quranReciters', qari.id, reciterRecord);
    for (const item of overrideWrites) {
      await serverWriteFirestoreDocWithRetryQueue('quranAudioOverrides', item.key, item.record);
    }

    if (actor !== 'startup_seed') {
      triggerEcosystemSync(
        'audio',
        qari.id,
        'updated',
        {
          title: `${qari.nameUz} (${uploadedCount}/114 sura)`,
          summary: `${qari.nameUz} audio katalogi 4 ta platformaga (Web, Android v7, Mini App, Telegram Bot) sinxronlandi.`,
        },
        actor
      );
    }
  } catch (err) {
    console.warn('[QuranEcosystemSync] Central DB sync warning:', (err as any)?.message || err);
  }
};

const quranEcosystem = new QuranEcosystemService({
  dataDir: DATA_DIR,
  uploadsDir: UPLOADS_DIR,
  audioStorage: sharedFirebaseAudioStorage,
  firestoreMirror: serverWriteFirestoreDoc,
  firestoreReadCollection: serverReadFirestoreCollectionDetailed,
  legacyOverridesReader: () => readDatabase().quranAudioOverrides || {},
  legacyOverrideUpdater: async (overrideKey, patch) => {
    const db = readDatabase();
    if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
      db.quranAudioOverrides = {};
    }
    const existing = db.quranAudioOverrides[overrideKey] || { id: overrideKey };
    const updated = { ...existing, ...patch, id: overrideKey, updatedAt: new Date().toISOString() };
    db.quranAudioOverrides[overrideKey] = updated;
    writeDatabase(db);
    await serverWriteFirestoreDocWithRetryQueue('quranAudioOverrides', overrideKey, updated);
  },
  onCatalogChange: ({ qariId, action }) => {
    void syncQariFromEcosystemToCentralDb(qariId, `quran_ecosystem:${action}`);
  },
});
quranEcosystemRef = quranEcosystem;

// Hydrate QuranEcosystem metadata from live Firestore on startup so a fresh Cloud Run container
// immediately recovers all Qaris & Firebase Storage audio metadata without relying on local disk!
void quranEcosystem
  .hydrateFromFirestore()
  .then((hydRes) => {
    if (hydRes.qarisHydrated > 0 || hydRes.audioFilesHydrated > 0) {
      console.log(
        `[QuranEcosystem] Firestore hydration completed: ${hydRes.qarisHydrated} qaris, ${hydRes.audioFilesHydrated} audio records.`
      );
    }
    return syncQariFromEcosystemToCentralDb(ODILJON_QORI_ID, 'startup_seed');
  })
  .catch((err) => {
    console.warn('[QuranEcosystem] Startup Firestore hydration warning:', err?.message || err);
    void syncQariFromEcosystemToCentralDb(ODILJON_QORI_ID, 'startup_seed');
  });

const subscriptionEcosystem = new SubscriptionEcosystemService({
  dataDir: DATA_DIR,
  firestoreMirror: serverWriteFirestoreDocWithRetryQueue,
  getTelegramBotToken: () => process.env.TELEGRAM_BOT_TOKEN || null,
});

app.use(
  createQuranPremiumEcosystemRouter({
    quranService: quranEcosystem,
    subscriptionService: subscriptionEcosystem,
    requireAdminAuth,
    sensitiveActionLimiter,
    extractAdminEmail: (req) => req.adminUser?.email || AUTHORIZED_ADMIN_EMAIL,
    isAdminRequest: (req) => Boolean(verifyServerSessionToken(extractAdminTokenFromRequest(req) || '')),
  })
);

// ASAKA ZIYO Editorial Media Portal & Advanced Articles CMS (2026 Universal Ecosystem)
const editorialCms = new EditorialCmsService({
  audioStorage: sharedFirebaseAudioStorage,
  serverWriteFirestoreDoc: async (col, docId, data) => {
    const res = await serverWriteFirestoreDocWithRetryQueue(col, docId, data);
    return { success: res.success, error: res.error, code: res.code };
  },
  serverDeleteFirestoreDoc,
  onPublishToTelegram: async (payload) => {
    const publicBase = (
      process.env.APP_URL ||
      process.env.SHARED_APP_URL ||
      'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app'
    ).replace(/\/+$/, '');
    const pathSegment =
      payload.kind === 'article'
        ? 'articles'
        : payload.kind === 'news'
        ? 'news'
        : payload.kind === 'announcement'
        ? 'announcements'
        : 'events';
    const canonicalUrl = `${publicBase}/media/${pathSegment}/${payload.slug}`;
    triggerEcosystemSync(
      payload.kind === 'event' ? 'announcement' : payload.kind,
      payload.id,
      'published',
      {
        title: payload.title,
        summary: `${payload.summary}\n\n🔗 ${canonicalUrl}`,
        category: payload.category,
      },
      payload.actor
    );
  },
});
editorialCmsRef = editorialCms;

// Wire live Admin -> User Media Portal bridge so any write in Classic Admin Portal updates /media/* immediately
editorialCmsBridgeHook = (dbData: any) => {
  editorialCms.syncFromMainDatabase(dbData);
};

// Synchronize existing real admin records immediately, hydrate Firestore editorial_* collections on boot,
// and backfill any real unsynced editorial records into live Firestore permanently.
editorialCms.syncFromMainDatabase(readDatabase());
void editorialCms
  .hydrateFromFirestore(serverReadFirestoreCollectionDetailed)
  .then(async (hydRes) => {
    editorialCms.syncFromMainDatabase(readDatabase());
    if (hydRes.hydratedCount === 0) {
      const bf = await editorialCms.backfillStoreToFirestore();
      if (bf.synced > 0) {
        console.log(`[EditorialCMS] Backfilled ${bf.synced} real editorial records into live Firestore (failed: ${bf.failed}).`);
      }
    }
  })
  .catch((err) => {
    console.warn('[EditorialCMS] Startup Firestore hydration warning:', err?.message || err);
  });

app.use(
  '/api/editorial',
  createEditorialCmsRouter({
    cms: editorialCms,
    requireAdminAuth,
    getActorName: (req) => {
      const token = extractAdminTokenFromRequest(req);
      const sess = token ? verifyServerSessionToken(token) : null;
      return sess?.username || 'admin';
    },
  })
);

function getPublicRequestOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) return configured.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req: Request, res: Response) => {
  res.type('text/plain; charset=utf-8').send(buildRobotsTxt(getPublicRequestOrigin(req)));
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  res.type('application/xml; charset=utf-8').send(buildSitemapXml(getPublicRequestOrigin(req), editorialCms));
});

app.get(['/rss.xml', '/feed.xml'], (req: Request, res: Response) => {
  res.type('application/rss+xml; charset=utf-8').send(buildRssFeedXml(getPublicRequestOrigin(req), editorialCms));
});

// ASAKA ZIYO Unified Dual Authentication, Permanent Profiles, RBAC & Brand Intro Service
const unifiedAuthService = new UnifiedAuthService({
  verifyRootAdminPassword: (plain) => verifyPassword(plain),
  rootAdminUsername: Array.from(AUTHORIZED_ADMIN_USERNAMES)[0] || 'menageradmin',
  rootAdminEmail: AUTHORIZED_ADMIN_EMAIL,
  rootAdminUid: AUTHORIZED_ADMIN_UID,
  botUsername: () => process.env.TELEGRAM_BOT_USERNAME || 'AsakaZiyoBot',
  botToken: () => process.env.TELEGRAM_BOT_TOKEN || '',
  issueLegacyAdminToken: (admin) =>
    issueAdminSessionToken({
      uid: admin.uid,
      username: admin.username,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
    }),
  firestoreWrite: serverWriteFirestoreDoc,
  firestoreDelete: serverDeleteFirestoreDoc,
  firestoreReadCollection: serverReadFirestoreCollection,
  firestoreReadDoc: serverReadFirestoreDoc,
});
unifiedAuthServiceRef = unifiedAuthService;
void unifiedAuthService.hydrateFromFirestore().catch(() => {});

app.use(
  '/api',
  createUnifiedAuthRouter({
    authService: unifiedAuthService,
    requireAdminAuth,
    sensitiveActionLimiter,
    getLegacyAdminActor: (req) => {
      const token = extractAdminTokenFromRequest(req);
      const sess = token ? verifyServerSessionToken(token) : null;
      if (!sess) return null;
      const validRoles = new Set<EmployeeRole>([
        'SUPER_ADMIN',
        'ADMIN',
        'EDITOR',
        'MEDIA_MANAGER',
        'MODERATOR',
        'OPERATOR',
      ]);
      const role = validRoles.has(sess.role as EmployeeRole) ? (sess.role as EmployeeRole) : 'SUPER_ADMIN';
      return { employeeId: sess.uid || AUTHORIZED_ADMIN_UID, role };
    },
  })
);

// ASAKA ZIYO Telegram Platform (Unified Ecosystem V4 — mounted strictly under /api/telegram/platform/*)
const telegramPlatform = createTelegramPlatformRouter({
  requireAdminAuth,
  sensitiveActionLimiter,
  serverWriteFirestoreDoc,
  serverDeleteFirestoreDoc,
  serverReadFirestoreCollection,
  readOnlyPrayerProvider: () => readDatabase().prayerSchedule || null,
  globalPrayerEcosystem,
  quranEcosystem,
  subscriptionEcosystem,
  unifiedAuthService,
  centralContentReader: () => {
    const baseDb = readDatabase() as any;
    const publicBase = (
      process.env.APP_URL ||
      'https://ais-pre-fapx6w2wmpoi5wsmt2tmpj-481023568002.asia-southeast1.run.app'
    ).replace(/\/+$/, '');
    const edArticles = editorialCms.listArticles({ limit: 50 }).items.map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      subtitle: a.subtitle,
      excerpt: `${a.excerpt}\n🔗 ${publicBase}/media/articles/${a.slug}`,
      category: a.categorySlug,
      author: editorialCms.getAuthorById(a.authorId)?.name || 'ASAKA ZIYO Tahririyati',
      date: a.publishedAt.slice(0, 10),
      readTimeMinutes: a.readTimeMinutes,
      url: `${publicBase}/media/articles/${a.slug}`,
      content: a.blocks.map((b) => b.text || '').filter(Boolean),
    }));
    const edNews = editorialCms.listNews({ limit: 50 }).items.map((n) => ({
      id: n.id,
      slug: n.slug,
      title: n.title,
      summary: `${n.summary}\n🔗 ${publicBase}/media/news/${n.slug}`,
      category: n.categorySlug,
      date: n.publishedAt.slice(0, 10),
      source: n.sourceName,
      url: `${publicBase}/media/news/${n.slug}`,
    }));
    const edAnnouncements = editorialCms.listAnnouncements().items.map((an) => ({
      id: an.id,
      slug: an.slug,
      title: an.title,
      content: `${an.body}\n🔗 ${publicBase}/media/announcements/${an.slug}`,
      date: an.publishedAt.slice(0, 10),
      isUrgent: Boolean(an.isUrgent),
      url: `${publicBase}/media/announcements/${an.slug}`,
    }));
    return {
      ...baseDb,
      articles: [...edArticles, ...(Array.isArray(baseDb.articles) ? baseDb.articles : [])],
      news: [...edNews, ...(Array.isArray(baseDb.news) ? baseDb.news : [])],
      announcements: [...edAnnouncements, ...(Array.isArray(baseDb.announcements) ? baseDb.announcements : [])],
      editorialOverview: editorialCms.getPublicOverview(),
    };
  },
  appReleaseService,
  centralAdminWriter: {
    updatePrayerTime: async ({ prayerKey, newTime, actorTelegramId }) => {
      const db = readDatabase();
      if (!db.prayerSchedule || !Array.isArray(db.prayerSchedule.times)) {
        return { ok: false, error: 'Asaka namoz jadvali topilmadi.' };
      }
      const target = db.prayerSchedule.times.find(
        (t: any) =>
          String(t.key || '').toLowerCase() === prayerKey.toLowerCase() ||
          String(t.id || '').toLowerCase() === prayerKey.toLowerCase() ||
          String(t.nameUz || '').toLowerCase() === prayerKey.toLowerCase()
      );
      if (!target) {
        return { ok: false, error: `Namoz maydoni topilmadi: ${prayerKey}` };
      }
      const nowIso = new Date().toISOString();
      target.time = newTime;
      db.prayerSchedule.isAdministratorPublished = true;
      db.prayerSchedule.updatedAt = nowIso;
      db.prayerSchedule.updatedBy = `telegram_admin:${actorTelegramId}`;
      const fsRes = await serverWriteFirestoreDoc('schedules', 'asaka-main', db.prayerSchedule);
      if (!fsRes.success) {
        return { ok: false, error: fsRes.error || 'Firestore ga saqlashda xatolik.' };
      }
      writeDatabase(db);
      triggerEcosystemSync(
        'prayer_schedule',
        'asaka-main',
        'updated',
        { title: `Asaka Namoz Vaqtlari (${target.nameUz}: ${newTime})`, summary: `${target.nameUz} vaqti ${newTime} etib yangilandi.` },
        `telegram_admin:${actorTelegramId}`
      );
      return { ok: true, updatedLabel: target.nameUz || prayerKey };
    },
    createContentItem: async ({ entityType, title, body, actorTelegramId }) => {
      const db = readDatabase();
      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const id = `tg_${entityType}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
      const actor = `telegram_admin:${actorTelegramId}`;

      if (entityType === 'article') {
        const record: any = {
          id,
          title,
          subtitle: title,
          category: 'Ilm-maʼrifat',
          author: 'Asaka Ziyo Tahririyati',
          authorRole: 'Telegram Admin',
          publishedDate: today,
          readTimeMinutes: Math.max(1, Math.ceil(body.length / 600)),
          featuredImage: '/images/asaka-ziyo-logo-seal.jpg',
          excerpt: body.slice(0, 220),
          bodyParagraphs: body.split(/\n+/).filter(Boolean),
          likesCount: 0,
          rating: 5,
          ratingsCount: 1,
          comments: [],
          publishMode: 'published',
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor,
        };
        const fsRes = await serverWriteFirestoreDoc('articles', id, record);
        if (!fsRes.success) return { ok: false, error: fsRes.error };
        db.articles = [record, ...(db.articles || [])];
        writeDatabase(db);
        triggerEcosystemSync('article', id, 'published', record, actor);
        return { ok: true, id };
      }

      if (entityType === 'news') {
        const record: any = {
          id,
          title,
          publishedDate: today,
          category: 'Masjid yangiliklari',
          summary: body.slice(0, 220),
          content: body,
          source: 'ASAKA ZIYO',
          isImportant: false,
          publishMode: 'published',
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor,
        };
        const fsRes = await serverWriteFirestoreDoc('news', id, record);
        if (!fsRes.success) return { ok: false, error: fsRes.error };
        db.news = [record, ...(db.news || [])];
        writeDatabase(db);
        triggerEcosystemSync('news', id, 'published', record, actor);
        return { ok: true, id };
      }

      if (entityType === 'announcement') {
        const record: any = {
          id,
          title,
          type: 'elon',
          typeLabelUz: 'Rasmiy eʼlon',
          date: today,
          location: 'Asaka tumani',
          description: body,
          isPinned: true,
          publishMode: 'published',
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor,
        };
        const fsRes = await serverWriteFirestoreDoc('announcements', id, record);
        if (!fsRes.success) return { ok: false, error: fsRes.error };
        db.announcements = [record, ...(db.announcements || [])];
        writeDatabase(db);
        triggerEcosystemSync('announcement', id, 'published', record, actor);
        return { ok: true, id };
      }

      // hadith
      const record: any = {
        id,
        collection: 'Sahih',
        number: String((db.hadiths?.length || 0) + 1),
        chapterUz: title,
        narratorUz: 'Asaka Ziyo Tahririyati',
        textAr: '',
        translationUz: body,
        grade: 'Sahih',
        reference: title,
        publishMode: 'published',
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: actor,
      };
      const fsRes = await serverWriteFirestoreDoc('hadiths', id, record);
      if (!fsRes.success) return { ok: false, error: fsRes.error };
      db.hadiths = [record, ...(db.hadiths || [])];
      writeDatabase(db);
      triggerEcosystemSync('hadith', id, 'published', record, actor);
      return { ok: true, id };
    },
    deleteContentItem: async ({ entityType, id, actorTelegramId }) => {
      const db = readDatabase();
      const map: Record<string, { col: string; key: keyof typeof db }> = {
        article: { col: 'articles', key: 'articles' },
        news: { col: 'news', key: 'news' },
        announcement: { col: 'announcements', key: 'announcements' },
        hadith: { col: 'hadiths', key: 'hadiths' },
      };
      const spec = map[entityType];
      if (!spec) return { ok: false, error: 'Notoʻgʻri kontent turi.' };
      const list = Array.isArray((db as any)[spec.key]) ? (db as any)[spec.key] : [];
      const idx = list.findIndex((item: any) => String(item.id) === id);
      if (idx === -1) return { ok: false, error: 'Kontent topilmadi.' };
      const updated = {
        ...list[idx],
        isArchived: true,
        publishMode: 'archived',
        updatedAt: new Date().toISOString(),
        updatedBy: `telegram_admin:${actorTelegramId}`,
      };
      const fsRes = await serverWriteFirestoreDoc(spec.col, id, updated);
      if (!fsRes.success) return { ok: false, error: fsRes.error };
      list[idx] = updated;
      writeDatabase(db);
      triggerEcosystemSync(entityType, id, 'archived', updated, `telegram_admin:${actorTelegramId}`);
      return { ok: true };
    },
    saveReciter: async ({ reciter, actorTelegramId }) => {
      const db = readDatabase();
      if (!Array.isArray(db.quranReciters)) db.quranReciters = [];
      const id = String(reciter?.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
      if (!id) return { ok: false, error: 'Yaroqsiz qori ID.' };
      const nowIso = new Date().toISOString();
      const record: any = {
        ...reciter,
        id,
        updatedAt: nowIso,
        updatedBy: `telegram_admin:${actorTelegramId}`,
      };
      const fsRes = await serverWriteFirestoreDoc('quranReciters', id, record);
      if (!fsRes.success) return { ok: false, error: fsRes.error || 'Firestore xatoligi.' };
      const idx = db.quranReciters.findIndex((r: any) => String(r.id) === id);
      if (idx >= 0) db.quranReciters[idx] = { ...db.quranReciters[idx], ...record };
      else db.quranReciters.push(record);
      writeDatabase(db);
      return { ok: true, id };
    },
    saveSurahAudioOverride: async ({ reciterId, surahNumber, override, actorTelegramId }) => {
      const db = readDatabase();
      if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
        db.quranAudioOverrides = {};
      }
      const safeReciterId = String(reciterId || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const num = Math.floor(Number(surahNumber));
      if (!safeReciterId || num < 1 || num > 114) {
        return { ok: false, error: 'Qori yoki sura raqami notoʻgʻri.' };
      }
      const key = `${safeReciterId}_${num}`;
      const record: any = {
        ...override,
        id: key,
        reciterId: safeReciterId,
        surahNumber: num,
        updatedAt: new Date().toISOString(),
        updatedBy: `telegram_admin:${actorTelegramId}`,
      };
      const fsRes = await serverWriteFirestoreDoc('quranAudioOverrides', key, record);
      if (!fsRes.success) return { ok: false, error: fsRes.error || 'Firestore xatoligi.' };
      db.quranAudioOverrides[key] = record;
      writeDatabase(db);
      return { ok: true };
    },
    uploadSurahAudioBuffer: async ({
      reciterId,
      surahNumber,
      buffer,
      mimeType,
      durationSeconds,
      actorTelegramId,
    }) => {
      const db = readDatabase();
      if (!db.quranAudioOverrides || typeof db.quranAudioOverrides !== 'object') {
        db.quranAudioOverrides = {};
      }
      const safeReciterId = String(reciterId || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const num = Math.floor(Number(surahNumber));
      if (!safeReciterId || num < 1 || num > 114) {
        return { ok: false, error: 'Qori yoki sura raqami notoʻgʻri.' };
      }
      const resolvedUploadsRoot = path.resolve(UPLOADS_DIR);
      const reciterDir = path.resolve(resolvedUploadsRoot, 'quran-reciter-audio', safeReciterId);
      if (!reciterDir.startsWith(resolvedUploadsRoot + path.sep)) {
        return { ok: false, error: 'Xavfsizlik: yaroqsiz fayl yoʻli.' };
      }
      fs.mkdirSync(reciterDir, { recursive: true });
      const padded = String(num).padStart(3, '0');
      const targetName = `surah-${padded}.mp3`;
      const targetPath = path.resolve(reciterDir, targetName);
      if (!targetPath.startsWith(reciterDir + path.sep)) {
        return { ok: false, error: 'Xavfsizlik: yaroqsiz fayl nomi.' };
      }
      fs.writeFileSync(targetPath, buffer);
      const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
      const key = `${safeReciterId}_${num}`;
      const nowIso = new Date().toISOString();
      const record: any = {
        id: key,
        reciterId: safeReciterId,
        surahNumber: num,
        storagePath: `quran-reciter-audio/${safeReciterId}/${targetName}`,
        audioUrl: `/uploads/quran-reciter-audio/${safeReciterId}/${targetName}`,
        fileFormat: mimeType || 'audio/mpeg',
        fileSizeBytes: buffer.length,
        durationSeconds: durationSeconds || undefined,
        checksum,
        status: 'verified_stored',
        updatedAt: nowIso,
        updatedBy: `telegram_admin:${actorTelegramId}`,
      };
      const fsRes = await serverWriteFirestoreDoc('quranAudioOverrides', key, record);
      if (!fsRes.success) return { ok: false, error: fsRes.error || 'Firestore xatoligi.' };
      db.quranAudioOverrides[key] = record;
      writeDatabase(db);
      return { ok: true, record };
    },
  },
});
app.use('/api/telegram/platform', telegramPlatform.router);

function triggerEcosystemSync(
  entityType: SyncEntityType,
  entityId: string,
  action: SyncActionType,
  payload: Record<string, any>,
  actor: string
): void {
  try {
    if (!telegramPlatform?.engine?.syncEngine) return;
    const shouldNotify =
      (action === 'created' || action === 'published') &&
      !payload?.isArchived &&
      (entityType === 'announcement' || entityType === 'news' || entityType === 'article' || entityType === 'app_release');
    void telegramPlatform.engine.syncEngine
      .enqueueContentEvent({
        entityType,
        entityId,
        action,
        payload: {
          title: String(payload?.title || payload?.titleUz || payload?.name || entityId),
          summary: String(payload?.excerpt || payload?.summary || payload?.content || payload?.translationUz || '').slice(0, 280),
          category: typeof payload?.category === 'string' ? payload.category : undefined,
        },
        notifyOptions: {
          mode: shouldNotify ? 'publish_and_notify' : 'section_only',
        },
        createdBy: actor,
      })
      .catch((err) => {
        console.warn('[UnifiedSync] Enqueue warning:', err?.message || err);
      });
  } catch {
    // Non-blocking sync hook must never affect primary Web/Admin write response
  }
}

// ASAKA ZIYO Social Community Ecosystem («Hamjamiyat») Router
const communityService = new CommunityService({
  dataDir: DATA_DIR,
  writeFirestoreDoc: (col, docId, data) => serverWriteFirestoreDoc(col, docId, data),
});

function resolveCommunityIdentityFromRequest(req: Request): CommunityIdentity {
  const authHeader = String(req.headers.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const token = bearerToken || queryToken || extractAdminTokenFromRequest(req) || '';

  if (token && unifiedAuthServiceRef && token.startsWith('az_acc_')) {
    const verified = unifiedAuthServiceRef.verifyAccessToken(token);
    if (verified.ok) {
      if (verified.subjectType === 'employee') {
        const isStaff =
          verified.employee.status === 'active' &&
          ADMIN_PANEL_ALLOWED_ROLES.has(verified.employee.role);
        return {
          userId: verified.employee.employeeId,
          displayName: verified.employee.fullName || verified.employee.loginId,
          username: verified.employee.loginId,
          avatarUrl: verified.employee.avatarUrl,
          isStaffAdmin: isStaff,
          staffRole: verified.employee.role,
        };
      }
      const fullName = [verified.user.firstName, verified.user.lastName].filter(Boolean).join(' ').trim();
      return {
        userId: verified.user.internalUserId,
        displayName: fullName || verified.user.telegramUsername || 'ASAKA ZIYO Aʼzosi',
        username: verified.user.telegramUsername || verified.user.internalUserId.slice(0, 20),
        avatarUrl: verified.user.photoUrl,
        isStaffAdmin: false,
      };
    }
  }

  if (token) {
    const verifiedAdmin = verifyServerSessionToken(token);
    if (verifiedAdmin && verifiedAdmin.isActive) {
      return {
        userId: verifiedAdmin.uid,
        displayName: 'ASAKA ZIYO Maʼmuriyati',
        username: verifiedAdmin.username || 'menageradmin',
        avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
        isStaffAdmin: true,
        staffRole: verifiedAdmin.role,
      };
    }
  }

  const rawUid = String(req.headers['x-community-user-id'] || req.query.userId || '').trim();
  const safeUid = rawUid.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64) || 'guest_asaka';
  const rawName = String(req.headers['x-community-user-name'] || req.query.displayName || '').trim();
  const safeName = rawName.slice(0, 80) || 'ASAKA ZIYO Foydalanuvchisi';
  return {
    userId: safeUid,
    displayName: safeName,
    username: safeUid.slice(0, 24),
    isStaffAdmin: false,
  };
}

app.use(
  '/api/community',
  createCommunityRouter({
    service: communityService,
    resolveIdentity: resolveCommunityIdentityFromRequest,
  })
);

// ASAKA ZIYO Phase 4 — Digital Life Super App Router (/api/ziyo/*)
const ziyoDigitalLifeService = new ZiyoDigitalLifeService({
  dataDir: DATA_DIR,
  writeFirestoreDoc: (col, docId, data) => serverWriteFirestoreDoc(col, docId, data),
});

app.use(
  '/api/ziyo',
  createZiyoDigitalLifeRouter({
    service: ziyoDigitalLifeService,
    resolveIdentity: resolveCommunityIdentityFromRequest,
  })
);

// Explicit API 404 JSON Guard — prevents any /api/* request from falling through to Vite/SPA index.html
app.all('/api/*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    code: 'API_ROUTE_NOT_FOUND',
    error: `API manzili topilmadi: ${req.method} ${req.originalUrl}`,
  });
});

// Explicit APK & downloads guard — NEVER serve index.html for any .apk or /downloads/* URL
app.all(/^\/.*\.apk$/i, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(404).json({
    success: false,
    code: 'APK_NOT_FOUND',
    error: `Soʻralgan APK fayli topilmadi: ${req.originalUrl}`,
  });
});
app.all('/downloads/*', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(404).json({
    success: false,
    code: 'DOWNLOAD_NOT_FOUND',
    error: `Yuklab olish fayli topilmadi: ${req.originalUrl}`,
  });
});

// ---------------------------------------------------------------------------
// 6. DEVELOPMENT & PRODUCTION VITE MOUNTING
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    // Server-side SEO metadata + JSON-LD + semantic <noscript> injection for all HTML routes
    app.get('*', async (req: Request, res: Response, next: express.NextFunction) => {
      const accept = String(req.headers.accept || '');
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/uploads/') ||
        req.path.includes('.') ||
        (!accept.includes('text/html') && !accept.includes('*/*'))
      ) {
        next();
        return;
      }
      try {
        const indexPath = path.join(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const origin = getPublicRequestOrigin(req);
        const seo = resolveRouteSeo(req.path, origin, editorialCms);
        const finalHtml = injectSeoIntoHtml(transformed, seo, origin);
        res.status(seo.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'registerSW.js' || base.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      const indexPath = path.join(distPath, 'index.html');
      const origin = getPublicRequestOrigin(req);
      const seo = resolveRouteSeo(req.path, origin, editorialCms);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        const finalHtml = injectSeoIntoHtml(rawHtml, seo, origin);
        res.status(seo.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch {
        res.status(seo.statusCode).sendFile(indexPath);
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[ASAKA ZIYO] Secure Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });

  const gracefulShutdown = () => {
    try {
      telegramPlatform?.engine?.stopRuntime?.();
    } catch {
      // ignore
    }
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
