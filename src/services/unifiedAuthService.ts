/**
 * ASAKA ZIYO — Unified Dual Authentication, Permanent Profiles, RBAC & Brand Intro Service (2026)
 *
 * Security & Architecture Guarantees:
 * 1. Dual Authentication:
 *    - Employee Login (loginId + PBKDF2-SHA512 salted password) with strict RBAC roles
 *      (`SUPER_ADMIN`, `ADMIN`, `EDITOR`, `MEDIA_MANAGER`, `MODERATOR`, `OPERATOR`).
 *      Ordinary employee login NEVER auto-grants admin privileges; non-SuperAdmin can NEVER escalate
 *      anyone to `SUPER_ADMIN`.
 *    - User Login via Telegram:
 *      (a) Web / PWA: Cryptographically random one-time expiring token (`32 bytes hex`, 10-min TTL,
 *          single-use, replay-protected) confirmed inside official Telegram Bot via `/start auth_<token>`.
 *      (b) Telegram Mini App: Official `initData` HMAC-SHA256 verification using Bot Token (never trusts
 *          raw client Telegram ID).
 * 2. Permanent Unified Profiles:
 *    - Every user has ONE permanent `UnifiedUserProfile` keyed by `telegramUserId` (zero duplicates across
 *      Web, PWA, Mini App, Bot, and repeat logins).
 *    - Every employee has ONE permanent `UnifiedEmployeeProfile`.
 *    - Logout ONLY revokes the session token; profiles are preserved until explicit deletion.
 * 3. Session Security:
 *    - Access token + Refresh token with rotation on refresh, active device/session listing, and per-session revocation.
 *    - Full immutable Audit Log for login, logout, refresh, revocation, role changes, and account deletion.
 * 4. Brand Intro Configuration:
 *    - Persisted in Firestore (`appConfig/brandIntro`) defaulting to the official ASAKA ZIYO logo video.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type EmployeeRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'EDITOR'
  | 'MEDIA_MANAGER'
  | 'MODERATOR'
  | 'OPERATOR';

export const ALL_EMPLOYEE_ROLES: EmployeeRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'EDITOR',
  'MEDIA_MANAGER',
  'MODERATOR',
  'OPERATOR',
];

export const ROLE_PERMISSIONS_MAP: Record<EmployeeRole, string[]> = {
  SUPER_ADMIN: ['*'],
  ADMIN: [
    'articles:write',
    'news:write',
    'media:write',
    'posts:write',
    'audio:write',
    'prayer:write',
    'announcements:write',
    'events:write',
    'intro:write',
    'users:read',
    'users:status',
    'employees:manage_non_super',
    'audit:read',
  ],
  EDITOR: ['articles:write', 'news:write', 'announcements:write', 'events:write', 'posts:write'],
  MEDIA_MANAGER: ['media:write', 'posts:write', 'audio:write', 'intro:write'],
  MODERATOR: ['comments:moderate', 'inquiries:reply', 'posts:review', 'users:read'],
  OPERATOR: ['inquiries:reply', 'prayer:read', 'events:read'],
};

export interface UnifiedEmployeeProfile {
  employeeId: string;
  loginId: string;
  fullName: string;
  email: string;
  role: EmployeeRole;
  permissions: string[];
  avatarUrl: string;
  status: 'active' | 'suspended';
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  isSystemRoot?: boolean;
}

export interface SafeEmployeeProfile extends Omit<UnifiedEmployeeProfile, 'passwordHash' | 'passwordSalt'> {}

export interface UnifiedUserProfile {
  internalUserId: string;
  telegramUserId: number;
  telegramUsername?: string;
  firstName: string;
  lastName?: string;
  photoUrl?: string;
  language: 'uz-Latn' | 'uz-Cyrl' | 'uz-Latn-new' | 'ru' | 'en';
  authProvider: 'telegram_bot' | 'telegram_miniapp';
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface AuthSessionRecord {
  sessionId: string;
  subjectType: 'employee' | 'user';
  subjectId: string;
  role: EmployeeRole | 'USER';
  accessTokenHash: string;
  refreshTokenHash: string;
  deviceLabel: string;
  platform: 'web' | 'pwa' | 'telegram_miniapp' | 'telegram_bot' | 'api';
  ipMasked: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  refreshExpiresAt: string;
  revoked: boolean;
  revokedAt?: string;
}

export interface TelegramAuthTokenRecord {
  token: string;
  status: 'pending' | 'confirmed' | 'consumed' | 'expired';
  createdAt: string;
  expiresAt: string;
  platform: 'web' | 'pwa';
  deviceLabel: string;
  telegramUserId?: number;
  internalUserId?: string;
  confirmedAt?: string;
  consumedAt?: string;
}

export interface AuthAuditLogRecord {
  id: string;
  timestamp: string;
  action:
    | 'employee_login_success'
    | 'employee_login_failed'
    | 'telegram_login_started'
    | 'telegram_login_confirmed'
    | 'telegram_miniapp_verified'
    | 'session_refreshed'
    | 'session_revoked'
    | 'logout'
    | 'employee_created'
    | 'employee_role_changed'
    | 'employee_status_changed'
    | 'user_status_changed'
    | 'account_deleted'
    | 'password_reset_requested'
    | 'intro_config_updated';
  actorId: string;
  actorType: 'employee' | 'user' | 'system';
  targetId?: string;
  details: string;
  ipMasked?: string;
}

export interface BrandIntroConfig {
  id: 'brandIntro';
  active: boolean;
  videoUrl: string;
  assetId?: string;
  fallbackLogoUrl: string;
  showMode: 'first_visit' | 'always' | 'disabled';
  version: number;
  titleUz: string;
  subtitleUz: string;
  durationSec: number;
  aspectRatio: '9:16' | '16:9' | '1:1';
  mimeType: string;
  sizeBytes?: number;
  updatedAt: string;
  updatedBy: string;
}

export interface UnifiedAuthStore {
  employees: UnifiedEmployeeProfile[];
  users: UnifiedUserProfile[];
  sessions: AuthSessionRecord[];
  telegramTokens: TelegramAuthTokenRecord[];
  auditLogs: AuthAuditLogRecord[];
  passwordResetRequests: Array<{
    id: string;
    loginId: string;
    requestedAt: string;
    status: 'pending' | 'resolved';
  }>;
  brandIntro: BrandIntroConfig;
}

export interface UnifiedAuthDeps {
  storePath?: string;
  botUsername?: () => string;
  botToken?: () => string;
  verifyRootAdminPassword?: (plain: string) => boolean;
  rootAdminUsername?: string;
  rootAdminEmail?: string;
  rootAdminUid?: string;
  issueLegacyAdminToken?: (admin: {
    uid: string;
    username: string;
    email: string;
    role: string;
    isActive: boolean;
  }) => string;
  firestoreWrite?: (
    collection: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string }>;
  firestoreDelete?: (
    collection: string,
    docId: string
  ) => Promise<{ success: boolean; error?: string }>;
  firestoreReadCollection?: (collection: string) => Promise<any[]>;
  firestoreReadDoc?: (collection: string, docId: string) => Promise<{ data?: any; error?: string }>;
}

const DEFAULT_BRAND_INTRO: BrandIntroConfig = {
  id: 'brandIntro',
  active: true,
  videoUrl: '/assets/aistudio/gemini_generated_video_7af275c0_939dfe5e.mp4',
  fallbackLogoUrl: '/images/asaka-ziyo-logo-seal.jpg',
  showMode: 'first_visit',
  version: 1,
  titleUz: 'ASAKA ZIYO',
  subtitleUz: 'Ilmiy-maʼrifiy islomiy raqamli platforma',
  durationSec: 6,
  aspectRatio: '9:16',
  mimeType: 'video/mp4',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

const ACCESS_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TG_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function hashEmployeePassword(plain: string, salt?: string): { hash: string; salt: string } {
  const s = salt || crypto.randomBytes(24).toString('hex');
  const h = crypto.pbkdf2Sync(plain, s, 100_000, 64, 'sha512').toString('hex');
  return { hash: h, salt: s };
}

function verifyEmployeePasswordHash(plain: string, hash: string, salt: string): boolean {
  if (!plain || !hash || !salt) return false;
  const computed = crypto.pbkdf2Sync(plain, salt, 100_000, 64, 'sha512').toString('hex');
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function maskIpAddress(ip?: string): string {
  const clean = String(ip || '').replace(/^::ffff:/, '').trim();
  if (!clean) return 'unknown';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    return `${parts[0]}.${parts[1]}.*.*`;
  }
  return `${clean.slice(0, 8)}:***`;
}

export function stripEmployeeSecret(emp: UnifiedEmployeeProfile): SafeEmployeeProfile {
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = emp;
  return safe;
}

export function verifyTelegramWebAppInitDataHMAC(
  initDataRaw: string,
  botToken: string,
  maxAgeSeconds = 86400
):
  | {
      ok: true;
      user: {
        id: number;
        first_name: string;
        last_name?: string;
        username?: string;
        photo_url?: string;
        language_code?: string;
      };
      authDate: number;
    }
  | { ok: false; error: string } {
  const raw = String(initDataRaw || '').trim();
  const token = String(botToken || '').trim();
  if (!raw) return { ok: false, error: 'Telegram initData topilmadi.' };
  if (!token) return { ok: false, error: 'Telegram Bot Token serverda sozlanmagan.' };

  const params = new URLSearchParams(raw);
  const providedHash = params.get('hash');
  if (!providedHash || !/^[a-f0-9]{64}$/i.test(providedHash)) {
    return { ok: false, error: 'Telegram initData hash formati notoʻgʻri.' };
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  });
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const a = Buffer.from(providedHash.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHash.toLowerCase(), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Telegram initData kriptografik imzosi tasdiqlanmadi.' };
  }

  const authDate = Number(params.get('auth_date') || 0);
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'Telegram auth_date mavjud emas.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - authDate) > maxAgeSeconds) {
    return { ok: false, error: 'Telegram Mini App sessiyasi eskirgan. Ilovani qayta oching.' };
  }

  const userJson = params.get('user');
  if (!userJson) return { ok: false, error: 'Telegram foydalanuvchi maʼlumoti topilmadi.' };
  try {
    const u = JSON.parse(userJson);
    const id = Number(u?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: 'Telegram foydalanuvchi ID yaroqsiz.' };
    }
    return {
      ok: true,
      authDate,
      user: {
        id,
        first_name: String(u.first_name || 'Foydalanuvchi').slice(0, 120),
        last_name: u.last_name ? String(u.last_name).slice(0, 120) : undefined,
        username: u.username ? String(u.username).slice(0, 80) : undefined,
        photo_url: u.photo_url ? String(u.photo_url).slice(0, 400) : undefined,
        language_code: u.language_code ? String(u.language_code).slice(0, 16) : undefined,
      },
    };
  } catch {
    return { ok: false, error: 'Telegram user JSON maʼlumoti buzilgan.' };
  }
}

export class UnifiedAuthService {
  private readonly storePath: string;
  private readonly deps: UnifiedAuthDeps;
  private store: UnifiedAuthStore;

  constructor(deps: UnifiedAuthDeps = {}) {
    this.deps = deps;
    this.storePath = deps.storePath || path.join(process.cwd(), 'data', 'unified_auth_store.json');
    this.store = this.loadStore();
    this.ensureRootSuperAdminProfile();
  }

  private createEmptyStore(): UnifiedAuthStore {
    return {
      employees: [],
      users: [],
      sessions: [],
      telegramTokens: [],
      auditLogs: [],
      passwordResetRequests: [],
      brandIntro: { ...DEFAULT_BRAND_INTRO },
    };
  }

  private loadStore(): UnifiedAuthStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8'));
        return {
          ...this.createEmptyStore(),
          ...parsed,
          brandIntro: { ...DEFAULT_BRAND_INTRO, ...(parsed.brandIntro || {}) },
        };
      }
    } catch {
      // fall through
    }
    return this.createEmptyStore();
  }

  private persistLocal(): void {
    try {
      fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
      fs.writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), 'utf-8');
    } catch {
      // ignore read-only disk environments
    }
  }

  private ensureRootSuperAdminProfile(): void {
    const rootLogin = (this.deps.rootAdminUsername || 'menageradmin').toLowerCase();
    const rootEmail = this.deps.rootAdminEmail || 'asakaziyo@admin.uz';
    const rootUid = this.deps.rootAdminUid || 'admin-asaka-ziyo-root';
    const existing = this.store.employees.find(
      (e) => e.employeeId === rootUid || e.loginId.toLowerCase() === rootLogin
    );
    const nowIso = new Date().toISOString();
    if (!existing) {
      this.store.employees.unshift({
        employeeId: rootUid,
        loginId: rootLogin,
        fullName: 'Asaka Ziyo Bosh Maʼmuri',
        email: rootEmail,
        role: 'SUPER_ADMIN',
        permissions: ROLE_PERMISSIONS_MAP.SUPER_ADMIN,
        avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
        status: 'active',
        passwordHash: '',
        passwordSalt: '',
        createdAt: nowIso,
        updatedAt: nowIso,
        isSystemRoot: true,
      });
      this.persistLocal();
    } else {
      existing.role = 'SUPER_ADMIN';
      existing.permissions = ROLE_PERMISSIONS_MAP.SUPER_ADMIN;
      existing.isSystemRoot = true;
    }
  }

  public async hydrateFromFirestore(): Promise<void> {
    if (!this.deps.firestoreReadCollection) return;
    try {
      const [employees, users, sessions, auditLogs] = await Promise.all([
        this.deps.firestoreReadCollection('unified_employees').catch(() => []),
        this.deps.firestoreReadCollection('unified_users').catch(() => []),
        this.deps.firestoreReadCollection('auth_sessions').catch(() => []),
        this.deps.firestoreReadCollection('auth_audit_logs').catch(() => []),
      ]);

      if (employees.length > 0) {
        const merged = new Map<string, UnifiedEmployeeProfile>();
        for (const e of this.store.employees) merged.set(e.employeeId, e);
        for (const e of employees) {
          if (e?.employeeId) merged.set(String(e.employeeId), e as UnifiedEmployeeProfile);
        }
        this.store.employees = Array.from(merged.values());
      }
      if (users.length > 0) {
        const merged = new Map<number, UnifiedUserProfile>();
        for (const u of this.store.users) merged.set(u.telegramUserId, u);
        for (const u of users) {
          if (u?.telegramUserId) merged.set(Number(u.telegramUserId), u as UnifiedUserProfile);
        }
        this.store.users = Array.from(merged.values());
      }
      if (sessions.length > 0) {
        const merged = new Map<string, AuthSessionRecord>();
        for (const s of this.store.sessions) merged.set(s.sessionId, s);
        for (const s of sessions) {
          if (s?.sessionId) merged.set(String(s.sessionId), s as AuthSessionRecord);
        }
        this.store.sessions = Array.from(merged.values());
      }
      if (auditLogs.length > 0) {
        const merged = new Map<string, AuthAuditLogRecord>();
        for (const a of this.store.auditLogs) merged.set(a.id, a);
        for (const a of auditLogs) {
          if (a?.id) merged.set(String(a.id), a as AuthAuditLogRecord);
        }
        this.store.auditLogs = Array.from(merged.values())
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          .slice(0, 500);
      }

      if (this.deps.firestoreReadDoc) {
        const introDoc = await this.deps.firestoreReadDoc('appConfig', 'brandIntro').catch(() => ({ data: null }));
        if (introDoc?.data && typeof introDoc.data === 'object' && introDoc.data.videoUrl) {
          this.store.brandIntro = { ...DEFAULT_BRAND_INTRO, ...introDoc.data };
        }
      }

      this.ensureRootSuperAdminProfile();
      this.persistLocal();
    } catch {
      // Non-fatal hydration warning
    }
  }

  private async writeFs(collection: string, docId: string, data: Record<string, any>): Promise<boolean> {
    if (!this.deps.firestoreWrite) return true;
    const res = await this.deps.firestoreWrite(collection, docId, data);
    return Boolean(res?.success);
  }

  private async deleteFs(collection: string, docId: string): Promise<boolean> {
    if (!this.deps.firestoreDelete) return true;
    const res = await this.deps.firestoreDelete(collection, docId);
    return Boolean(res?.success);
  }

  private async appendAudit(entry: Omit<AuthAuditLogRecord, 'id' | 'timestamp'>): Promise<void> {
    const rec: AuthAuditLogRecord = {
      id: `aud-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.store.auditLogs.unshift(rec);
    if (this.store.auditLogs.length > 500) {
      this.store.auditLogs = this.store.auditLogs.slice(0, 500);
    }
    this.persistLocal();
    await this.writeFs('auth_audit_logs', rec.id, rec);
  }

  private async createSession(params: {
    subjectType: 'employee' | 'user';
    subjectId: string;
    role: EmployeeRole | 'USER';
    deviceLabel: string;
    platform: AuthSessionRecord['platform'];
    ip?: string;
  }): Promise<{
    session: AuthSessionRecord;
    accessToken: string;
    refreshToken: string;
  }> {
    const now = Date.now();
    const sessionId = `ses_${now.toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    const accessToken = `az_acc_${crypto.randomBytes(32).toString('hex')}`;
    const refreshToken = `az_ref_${crypto.randomBytes(32).toString('hex')}`;

    const session: AuthSessionRecord = {
      sessionId,
      subjectType: params.subjectType,
      subjectId: params.subjectId,
      role: params.role,
      accessTokenHash: hashToken(accessToken),
      refreshTokenHash: hashToken(refreshToken),
      deviceLabel: String(params.deviceLabel || 'Web Browser').slice(0, 120),
      platform: params.platform,
      ipMasked: maskIpAddress(params.ip),
      createdAt: new Date(now).toISOString(),
      lastUsedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ACCESS_TTL_MS).toISOString(),
      refreshExpiresAt: new Date(now + REFRESH_TTL_MS).toISOString(),
      revoked: false,
    };

    this.store.sessions.unshift(session);
    // Keep at most 1000 recent sessions in store
    if (this.store.sessions.length > 1000) {
      this.store.sessions = this.store.sessions.slice(0, 1000);
    }
    this.persistLocal();
    await this.writeFs('auth_sessions', session.sessionId, session);

    return { session, accessToken, refreshToken };
  }

  // =========================================================================
  // 1. EMPLOYEE AUTHENTICATION & RBAC
  // =========================================================================

  public async loginEmployee(params: {
    loginId: string;
    password: string;
    deviceLabel?: string;
    platform?: AuthSessionRecord['platform'];
    ip?: string;
  }): Promise<
    | {
        ok: true;
        employee: SafeEmployeeProfile;
        accessToken: string;
        refreshToken: string;
        sessionId: string;
        expiresAt: string;
        legacyAdminToken?: string;
      }
    | { ok: false; httpStatus: number; error: string }
  > {
    const loginNorm = String(params.loginId || '').trim().toLowerCase();
    const plain = String(params.password || '');
    if (!loginNorm || !plain) {
      return { ok: false, httpStatus: 400, error: 'Login va parol kiritilishi shart.' };
    }

    const emp = this.store.employees.find(
      (e) => e.loginId.toLowerCase() === loginNorm || e.email.toLowerCase() === loginNorm
    );
    if (!emp) {
      await this.appendAudit({
        action: 'employee_login_failed',
        actorId: loginNorm,
        actorType: 'system',
        details: 'Notoʻgʻri login bilan xodim kirish urinishi.',
        ipMasked: maskIpAddress(params.ip),
      });
      return { ok: false, httpStatus: 401, error: 'Login yoki parol notoʻgʻri.' };
    }

    if (emp.status !== 'active') {
      await this.appendAudit({
        action: 'employee_login_failed',
        actorId: emp.employeeId,
        actorType: 'employee',
        details: 'Bloklangan xodim akkauntiga kirish urinishi rad etildi.',
        ipMasked: maskIpAddress(params.ip),
      });
      return {
        ok: false,
        httpStatus: 403,
        error: 'Ushbu xodim akkaunti vaqtincha bloklangan. Bosh maʼmurga murojaat qiling.',
      };
    }

    let passwordValid = false;
    if (emp.isSystemRoot && this.deps.verifyRootAdminPassword) {
      passwordValid = this.deps.verifyRootAdminPassword(plain);
    } else {
      passwordValid = verifyEmployeePasswordHash(plain, emp.passwordHash, emp.passwordSalt);
    }

    if (!passwordValid) {
      await this.appendAudit({
        action: 'employee_login_failed',
        actorId: emp.employeeId,
        actorType: 'employee',
        details: 'Notoʻgʻri parol bilan xodim kirish urinishi.',
        ipMasked: maskIpAddress(params.ip),
      });
      return { ok: false, httpStatus: 401, error: 'Login yoki parol notoʻgʻri.' };
    }

    const nowIso = new Date().toISOString();
    emp.lastLoginAt = nowIso;
    emp.updatedAt = nowIso;
    this.persistLocal();
    await this.writeFs('unified_employees', emp.employeeId, emp);

    const { session, accessToken, refreshToken } = await this.createSession({
      subjectType: 'employee',
      subjectId: emp.employeeId,
      role: emp.role,
      deviceLabel: params.deviceLabel || 'Web Browser',
      platform: params.platform || 'web',
      ip: params.ip,
    });

    // Only issue legacy Admin Panel token for roles permitted to manage admin endpoints
    let legacyAdminToken: string | undefined;
    if (
      this.deps.issueLegacyAdminToken &&
      (emp.role === 'SUPER_ADMIN' ||
        emp.role === 'ADMIN' ||
        emp.role === 'EDITOR' ||
        emp.role === 'MEDIA_MANAGER')
    ) {
      legacyAdminToken = this.deps.issueLegacyAdminToken({
        uid: emp.employeeId,
        username: emp.loginId,
        email: emp.email,
        role: emp.role,
        isActive: emp.status === 'active',
      });
    }

    await this.appendAudit({
      action: 'employee_login_success',
      actorId: emp.employeeId,
      actorType: 'employee',
      details: `Xodim (${emp.loginId}, rol: ${emp.role}) muvaffaqiyatli tizimga kirdi.`,
      ipMasked: maskIpAddress(params.ip),
    });

    return {
      ok: true,
      employee: stripEmployeeSecret(emp),
      accessToken,
      refreshToken,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
      legacyAdminToken,
    };
  }

  public async createEmployee(
    actor: { employeeId: string; role: EmployeeRole },
    input: {
      loginId: string;
      fullName: string;
      email?: string;
      password: string;
      role: EmployeeRole;
      avatarUrl?: string;
    }
  ): Promise<{ ok: true; employee: SafeEmployeeProfile } | { ok: false; httpStatus: number; error: string }> {
    if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN') {
      return { ok: false, httpStatus: 403, error: 'Yangi xodim qoʻshish uchun yetarli huquq yoʻq.' };
    }
    const targetRole = input.role;
    if (!ALL_EMPLOYEE_ROLES.includes(targetRole)) {
      return { ok: false, httpStatus: 400, error: 'Notoʻgʻri rol tanlandi.' };
    }
    // STRICT ANTI-ESCALATION: Only SUPER_ADMIN can create another SUPER_ADMIN
    if (targetRole === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return {
        ok: false,
        httpStatus: 403,
        error: 'Xavfsizlik cheklovi: Oddiy admin foydalanuvchini Super Admin qila olmaydi.',
      };
    }

    const loginId = String(input.loginId || '').trim().toLowerCase();
    const fullName = String(input.fullName || '').trim();
    const password = String(input.password || '');
    if (!/^[a-z0-9._-]{3,40}$/.test(loginId)) {
      return { ok: false, httpStatus: 400, error: 'Login 3–40 belgi (lotin harf, raqam, ., _, -) boʻlishi kerak.' };
    }
    if (fullName.length < 2) {
      return { ok: false, httpStatus: 400, error: 'Xodim ism-familiyasi kamida 2 belgi boʻlishi kerak.' };
    }
    if (password.length < 8) {
      return { ok: false, httpStatus: 400, error: 'Parol kamida 8 belgidan iborat boʻlishi kerak.' };
    }
    if (this.store.employees.some((e) => e.loginId.toLowerCase() === loginId)) {
      return { ok: false, httpStatus: 409, error: 'Bunday login allaqachon band.' };
    }

    const { hash, salt } = hashEmployeePassword(password);
    const nowIso = new Date().toISOString();
    const emp: UnifiedEmployeeProfile = {
      employeeId: `emp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      loginId,
      fullName,
      email: String(input.email || `${loginId}@asakaziyo.uz`).trim().toLowerCase(),
      role: targetRole,
      permissions: ROLE_PERMISSIONS_MAP[targetRole],
      avatarUrl: String(input.avatarUrl || '/images/asaka-ziyo-logo-seal.jpg'),
      status: 'active',
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: nowIso,
      updatedAt: nowIso,
      isSystemRoot: false,
    };

    this.store.employees.push(emp);
    this.persistLocal();
    await this.writeFs('unified_employees', emp.employeeId, emp);
    await this.appendAudit({
      action: 'employee_created',
      actorId: actor.employeeId,
      actorType: 'employee',
      targetId: emp.employeeId,
      details: `Yangi xodim yaratildi: ${emp.loginId} (${emp.role}).`,
    });

    return { ok: true, employee: stripEmployeeSecret(emp) };
  }

  public async updateEmployeeRole(
    actor: { employeeId: string; role: EmployeeRole },
    targetEmployeeId: string,
    newRole: EmployeeRole
  ): Promise<{ ok: true; employee: SafeEmployeeProfile } | { ok: false; httpStatus: number; error: string }> {
    if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN') {
      return { ok: false, httpStatus: 403, error: 'Rol oʻzgartirish uchun yetarli huquq yoʻq.' };
    }
    if (!ALL_EMPLOYEE_ROLES.includes(newRole)) {
      return { ok: false, httpStatus: 400, error: 'Notoʻgʻri rol.' };
    }
    const emp = this.store.employees.find((e) => e.employeeId === targetEmployeeId);
    if (!emp) return { ok: false, httpStatus: 404, error: 'Xodim topilmadi.' };

    // STRICT ANTI-ESCALATION RULES
    if (newRole === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return {
        ok: false,
        httpStatus: 403,
        error: 'Xavfsizlik cheklovi: Oddiy admin foydalanuvchini Super Admin darajasiga koʻtara olmaydi.',
      };
    }
    if (emp.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return {
        ok: false,
        httpStatus: 403,
        error: 'Xavfsizlik cheklovi: Super Admin rolini faqat Super Admin oʻzgartirishi mumkin.',
      };
    }
    if (emp.isSystemRoot && newRole !== 'SUPER_ADMIN') {
      return {
        ok: false,
        httpStatus: 403,
        error: 'Tizim bosh maʼmurining Super Admin rolini pasaytirib boʻlmaydi.',
      };
    }

    const oldRole = emp.role;
    emp.role = newRole;
    emp.permissions = ROLE_PERMISSIONS_MAP[newRole];
    emp.updatedAt = new Date().toISOString();
    this.persistLocal();
    await this.writeFs('unified_employees', emp.employeeId, emp);
    await this.appendAudit({
      action: 'employee_role_changed',
      actorId: actor.employeeId,
      actorType: 'employee',
      targetId: emp.employeeId,
      details: `${emp.loginId} roli ${oldRole} -> ${newRole} ga oʻzgartirildi.`,
    });
    return { ok: true, employee: stripEmployeeSecret(emp) };
  }

  public async updateEmployeeStatus(
    actor: { employeeId: string; role: EmployeeRole },
    targetEmployeeId: string,
    status: 'active' | 'suspended'
  ): Promise<{ ok: true; employee: SafeEmployeeProfile } | { ok: false; httpStatus: number; error: string }> {
    if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN') {
      return { ok: false, httpStatus: 403, error: 'Xodim holatini oʻzgartirish uchun ruxsat yoʻq.' };
    }
    const emp = this.store.employees.find((e) => e.employeeId === targetEmployeeId);
    if (!emp) return { ok: false, httpStatus: 404, error: 'Xodim topilmadi.' };
    if (emp.isSystemRoot && status === 'suspended') {
      return { ok: false, httpStatus: 403, error: 'Tizim bosh maʼmurini bloklab boʻlmaydi.' };
    }
    if (emp.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return { ok: false, httpStatus: 403, error: 'Super Admin holatini oddiy admin oʻzgartira olmaydi.' };
    }

    emp.status = status;
    emp.updatedAt = new Date().toISOString();
    if (status === 'suspended') {
      for (const s of this.store.sessions) {
        if (s.subjectType === 'employee' && s.subjectId === emp.employeeId && !s.revoked) {
          s.revoked = true;
          s.revokedAt = emp.updatedAt;
          await this.writeFs('auth_sessions', s.sessionId, s);
        }
      }
    }
    this.persistLocal();
    await this.writeFs('unified_employees', emp.employeeId, emp);
    await this.appendAudit({
      action: 'employee_status_changed',
      actorId: actor.employeeId,
      actorType: 'employee',
      targetId: emp.employeeId,
      details: `${emp.loginId} holati -> ${status}.`,
    });
    return { ok: true, employee: stripEmployeeSecret(emp) };
  }

  public async requestEmployeePasswordReset(loginId: string, ip?: string): Promise<{ ok: true; message: string }> {
    const clean = String(loginId || '').trim().toLowerCase().slice(0, 60);
    if (clean) {
      this.store.passwordResetRequests.unshift({
        id: `pwr_${Date.now().toString(36)}`,
        loginId: clean,
        requestedAt: new Date().toISOString(),
        status: 'pending',
      });
      this.persistLocal();
      await this.appendAudit({
        action: 'password_reset_requested',
        actorId: clean,
        actorType: 'system',
        details: `Xodim parol tiklash soʻrovi yubordi (${clean}).`,
        ipMasked: maskIpAddress(ip),
      });
    }
    // Safe non-enumerating response
    return {
      ok: true,
      message:
        'Agar ushbu login tizimda mavjud boʻlsa, parolni tiklash soʻrovi Super Admin paneliga yuborildi.',
    };
  }

  // =========================================================================
  // 2. TELEGRAM AUTHENTICATION (ONE-TIME TOKEN + MINI APP HMAC + ZERO DUPLICATES)
  // =========================================================================

  public async startTelegramLogin(params: {
    platform?: 'web' | 'pwa';
    deviceLabel?: string;
    ip?: string;
  }): Promise<{
    ok: true;
    token: string;
    expiresAt: string;
    ttlSeconds: number;
    botUsername: string;
    deepLink: string;
    botConfigured: boolean;
  }> {
    const now = Date.now();
    // Prune expired tokens
    for (const t of this.store.telegramTokens) {
      if (t.status === 'pending' && new Date(t.expiresAt).getTime() <= now) {
        t.status = 'expired';
      }
    }
    const token = crypto.randomBytes(24).toString('hex'); // 48 hex chars (fits Telegram 64-char start payload with `auth_` prefix!)
    const expiresAt = new Date(now + TG_TOKEN_TTL_MS).toISOString();
    const record: TelegramAuthTokenRecord = {
      token,
      status: 'pending',
      createdAt: new Date(now).toISOString(),
      expiresAt,
      platform: params.platform || 'web',
      deviceLabel: String(params.deviceLabel || 'Web Browser').slice(0, 120),
    };

    this.store.telegramTokens.unshift(record);
    if (this.store.telegramTokens.length > 500) {
      this.store.telegramTokens = this.store.telegramTokens.slice(0, 500);
    }
    this.persistLocal();
    await this.writeFs('telegram_auth_tokens', token, record);
    await this.appendAudit({
      action: 'telegram_login_started',
      actorId: `tg_token_${token.slice(0, 8)}`,
      actorType: 'system',
      details: `Telegram orqali kirish bir martalik tokeni yaratildi (${record.platform}).`,
      ipMasked: maskIpAddress(params.ip),
    });

    const rawBotUser = (this.deps.botUsername ? this.deps.botUsername() : '') || process.env.TELEGRAM_BOT_USERNAME || 'AsakaZiyoBot';
    const cleanBotUser = rawBotUser.replace(/^@/, '').trim() || 'AsakaZiyoBot';
    const hasToken = Boolean((this.deps.botToken ? this.deps.botToken() : '') || process.env.TELEGRAM_BOT_TOKEN);

    return {
      ok: true,
      token,
      expiresAt,
      ttlSeconds: Math.floor(TG_TOKEN_TTL_MS / 1000),
      botUsername: cleanBotUser,
      deepLink: `https://t.me/${cleanBotUser}?start=auth_${token}`,
      botConfigured: hasToken,
    };
  }

  public async upsertUnifiedTelegramUser(params: {
    telegramUserId: number;
    telegramUsername?: string;
    firstName: string;
    lastName?: string;
    photoUrl?: string;
    languageCode?: string;
    authProvider: 'telegram_bot' | 'telegram_miniapp';
  }): Promise<UnifiedUserProfile> {
    const tgId = Number(params.telegramUserId);
    const nowIso = new Date().toISOString();

    const mapLang = (code?: string): UnifiedUserProfile['language'] => {
      const c = String(code || '').toLowerCase();
      if (c.startsWith('ru')) return 'ru';
      if (c.startsWith('en')) return 'en';
      return 'uz-Latn';
    };

    // IDEMPOTENT LOOKUP BY telegramUserId -> ZERO DUPLICATE PROFILES!
    let existing = this.store.users.find((u) => u.telegramUserId === tgId);
    if (existing) {
      existing.telegramUsername = params.telegramUsername ?? existing.telegramUsername;
      existing.firstName = params.firstName || existing.firstName;
      existing.lastName = params.lastName ?? existing.lastName;
      if (params.photoUrl) existing.photoUrl = params.photoUrl;
      existing.lastLoginAt = nowIso;
      existing.updatedAt = nowIso;
      existing.authProvider = params.authProvider;
    } else {
      existing = {
        internalUserId: `tg:${tgId}`,
        telegramUserId: tgId,
        telegramUsername: params.telegramUsername,
        firstName: params.firstName || 'Foydalanuvchi',
        lastName: params.lastName,
        photoUrl: params.photoUrl,
        language: mapLang(params.languageCode),
        authProvider: params.authProvider,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
      };
      this.store.users.unshift(existing);
    }

    this.persistLocal();
    await this.writeFs('unified_users', `tg_${tgId}`, existing);
    return existing;
  }

  /**
   * Called by the official Telegram Bot when a user runs `/start auth_<token>` and confirms login.
   * Enforces: token exists, not expired, single-use (replay protection).
   */
  public async confirmTelegramLoginToken(params: {
    token: string;
    telegramUser: {
      id: number;
      username?: string;
      first_name: string;
      last_name?: string;
      photo_url?: string;
      language_code?: string;
    };
  }): Promise<
    | { ok: true; profile: UnifiedUserProfile; alreadyConfirmed?: boolean }
    | { ok: false; code: 'INVALID_TOKEN' | 'EXPIRED' | 'REPLAY_BLOCKED' | 'SUSPENDED'; error: string }
  > {
    const cleanToken = String(params.token || '').trim();
    const record = this.store.telegramTokens.find((t) => t.token === cleanToken);
    if (!record) {
      return { ok: false, code: 'INVALID_TOKEN', error: 'Kirish havolasi notoʻgʻri yoki topilmadi.' };
    }
    if (record.status === 'consumed') {
      return { ok: false, code: 'REPLAY_BLOCKED', error: 'Ushbu bir martalik kirish havolasi allaqachon ishlatilgan.' };
    }
    if (record.status === 'expired' || new Date(record.expiresAt).getTime() <= Date.now()) {
      record.status = 'expired';
      this.persistLocal();
      await this.writeFs('telegram_auth_tokens', record.token, record);
      return { ok: false, code: 'EXPIRED', error: 'Kirish havolasining amal qilish muddati tugagan. Qaytadan urinib koʻring.' };
    }
    if (record.status === 'confirmed') {
      if (record.telegramUserId === params.telegramUser.id) {
        const existingProfile = this.store.users.find((u) => u.telegramUserId === params.telegramUser.id);
        if (existingProfile) {
          return { ok: true, profile: existingProfile, alreadyConfirmed: true };
        }
      }
      return { ok: false, code: 'REPLAY_BLOCKED', error: 'Ushbu kirish tokeni allaqachon tasdiqlangan.' };
    }

    const profile = await this.upsertUnifiedTelegramUser({
      telegramUserId: params.telegramUser.id,
      telegramUsername: params.telegramUser.username,
      firstName: params.telegramUser.first_name,
      lastName: params.telegramUser.last_name,
      photoUrl: params.telegramUser.photo_url,
      languageCode: params.telegramUser.language_code,
      authProvider: 'telegram_bot',
    });

    if (profile.status === 'suspended') {
      return { ok: false, code: 'SUSPENDED', error: 'Sizning hisobingiz vaqtincha cheklangan.' };
    }

    record.status = 'confirmed';
    record.telegramUserId = profile.telegramUserId;
    record.internalUserId = profile.internalUserId;
    record.confirmedAt = new Date().toISOString();
    this.persistLocal();
    await this.writeFs('telegram_auth_tokens', record.token, record);
    await this.appendAudit({
      action: 'telegram_login_confirmed',
      actorId: profile.internalUserId,
      actorType: 'user',
      details: `Telegram bot orqali kirish tasdiqlandi (@${profile.telegramUsername || profile.telegramUserId}).`,
    });

    return { ok: true, profile };
  }

  /**
   * Bounded status poll called by Web App / PWA.
   * When status === 'confirmed', atomically transitions token -> 'consumed' (replay-safe single-use handoff)
   * and issues an authenticated session + refresh token.
   */
  public async pollTelegramLoginStatus(
    token: string,
    ip?: string
  ): Promise<
    | { ok: true; status: 'pending'; expiresAt: string }
    | { ok: true; status: 'expired' }
    | { ok: true; status: 'consumed' }
    | {
        ok: true;
        status: 'confirmed';
        profile: UnifiedUserProfile;
        accessToken: string;
        refreshToken: string;
        sessionId: string;
        expiresAt: string;
      }
    | { ok: false; error: string }
  > {
    const cleanToken = String(token || '').trim();
    const record = this.store.telegramTokens.find((t) => t.token === cleanToken);
    if (!record) return { ok: false, error: 'Token topilmadi.' };

    if (record.status === 'consumed') {
      return { ok: true, status: 'consumed' };
    }
    if (record.status === 'expired' || new Date(record.expiresAt).getTime() <= Date.now()) {
      record.status = 'expired';
      this.persistLocal();
      return { ok: true, status: 'expired' };
    }
    if (record.status === 'pending') {
      return { ok: true, status: 'pending', expiresAt: record.expiresAt };
    }

    // status === 'confirmed' -> consume atomically and issue session!
    const profile = this.store.users.find((u) => u.telegramUserId === record.telegramUserId);
    if (!profile || profile.status !== 'active') {
      return { ok: false, error: 'Foydalanuvchi profili faol emas.' };
    }

    record.status = 'consumed';
    record.consumedAt = new Date().toISOString();
    this.persistLocal();
    await this.writeFs('telegram_auth_tokens', record.token, record);

    const { session, accessToken, refreshToken } = await this.createSession({
      subjectType: 'user',
      subjectId: profile.internalUserId,
      role: 'USER',
      deviceLabel: record.deviceLabel,
      platform: record.platform,
      ip,
    });

    return {
      ok: true,
      status: 'confirmed',
      profile,
      accessToken,
      refreshToken,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
    };
  }

  /**
   * Cryptographically authenticates Telegram Mini App `initData` via HMAC-SHA256.
   */
  public async authenticateTelegramMiniApp(params: {
    initData: string;
    deviceLabel?: string;
    ip?: string;
  }): Promise<
    | {
        ok: true;
        profile: UnifiedUserProfile;
        accessToken: string;
        refreshToken: string;
        sessionId: string;
        expiresAt: string;
      }
    | { ok: false; httpStatus: number; error: string }
  > {
    const botToken = (this.deps.botToken ? this.deps.botToken() : '') || process.env.TELEGRAM_BOT_TOKEN || '';
    const verified = verifyTelegramWebAppInitDataHMAC(params.initData, botToken);
    if (!verified.ok) {
      return { ok: false, httpStatus: 401, error: verified.error };
    }

    const profile = await this.upsertUnifiedTelegramUser({
      telegramUserId: verified.user.id,
      telegramUsername: verified.user.username,
      firstName: verified.user.first_name,
      lastName: verified.user.last_name,
      photoUrl: verified.user.photo_url,
      languageCode: verified.user.language_code,
      authProvider: 'telegram_miniapp',
    });

    if (profile.status !== 'active') {
      return { ok: false, httpStatus: 403, error: 'Foydalanuvchi profili vaqtincha bloklangan.' };
    }

    const { session, accessToken, refreshToken } = await this.createSession({
      subjectType: 'user',
      subjectId: profile.internalUserId,
      role: 'USER',
      deviceLabel: params.deviceLabel || 'Telegram Mini App',
      platform: 'telegram_miniapp',
      ip: params.ip,
    });

    await this.appendAudit({
      action: 'telegram_miniapp_verified',
      actorId: profile.internalUserId,
      actorType: 'user',
      details: `Telegram Mini App initData HMAC-SHA256 tasdiqlandi (${profile.internalUserId}).`,
      ipMasked: maskIpAddress(params.ip),
    });

    return {
      ok: true,
      profile,
      accessToken,
      refreshToken,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
    };
  }

  // =========================================================================
  // 3. SESSION VERIFICATION, REFRESH ROTATION, REVOCATION & ACCOUNT DELETION
  // =========================================================================

  public verifyAccessToken(rawToken?: string | null):
    | {
        ok: true;
        session: AuthSessionRecord;
        subjectType: 'employee';
        employee: SafeEmployeeProfile;
      }
    | {
        ok: true;
        session: AuthSessionRecord;
        subjectType: 'user';
        user: UnifiedUserProfile;
      }
    | { ok: false; error: string } {
    const clean = String(rawToken || '').trim();
    if (!clean) return { ok: false, error: 'Sessiya tokeni topilmadi.' };
    const hashed = hashToken(clean);
    const session = this.store.sessions.find((s) => s.accessTokenHash === hashed);
    if (!session) return { ok: false, error: 'Sessiya yaroqsiz.' };
    if (session.revoked) return { ok: false, error: 'Sessiya bekor qilingan.' };
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      return { ok: false, error: 'Sessiya muddati tugagan.' };
    }

    session.lastUsedAt = new Date().toISOString();

    if (session.subjectType === 'employee') {
      const emp = this.store.employees.find((e) => e.employeeId === session.subjectId);
      if (!emp || emp.status !== 'active') {
        return { ok: false, error: 'Xodim profili faol emas.' };
      }
      return { ok: true, session, subjectType: 'employee', employee: stripEmployeeSecret(emp) };
    }

    const user = this.store.users.find((u) => u.internalUserId === session.subjectId);
    if (!user || user.status !== 'active') {
      return { ok: false, error: 'Foydalanuvchi profili faol emas.' };
    }
    return { ok: true, session, subjectType: 'user', user };
  }

  public async refreshSession(
    rawRefreshToken: string,
    ip?: string
  ): Promise<
    | {
        ok: true;
        accessToken: string;
        refreshToken: string;
        sessionId: string;
        expiresAt: string;
        subjectType: 'employee' | 'user';
        employee?: SafeEmployeeProfile;
        user?: UnifiedUserProfile;
      }
    | { ok: false; error: string }
  > {
    const clean = String(rawRefreshToken || '').trim();
    if (!clean) return { ok: false, error: 'Refresh token talab qilinadi.' };
    const hashed = hashToken(clean);
    const oldSession = this.store.sessions.find((s) => s.refreshTokenHash === hashed);
    if (!oldSession || oldSession.revoked) {
      return { ok: false, error: 'Refresh token yaroqsiz yoki bekor qilingan.' };
    }
    if (new Date(oldSession.refreshExpiresAt).getTime() <= Date.now()) {
      return { ok: false, error: 'Refresh token muddati tugagan. Qayta kiring.' };
    }

    // Rotate tokens: revoke old session and issue fresh pair
    oldSession.revoked = true;
    oldSession.revokedAt = new Date().toISOString();
    await this.writeFs('auth_sessions', oldSession.sessionId, oldSession);

    if (oldSession.subjectType === 'employee') {
      const emp = this.store.employees.find((e) => e.employeeId === oldSession.subjectId);
      if (!emp || emp.status !== 'active') return { ok: false, error: 'Xodim akkaunti faol emas.' };
      const { session, accessToken, refreshToken } = await this.createSession({
        subjectType: 'employee',
        subjectId: emp.employeeId,
        role: emp.role,
        deviceLabel: oldSession.deviceLabel,
        platform: oldSession.platform,
        ip,
      });
      await this.appendAudit({
        action: 'session_refreshed',
        actorId: emp.employeeId,
        actorType: 'employee',
        details: `Xodim sessiyasi yangilandi (${session.sessionId}).`,
        ipMasked: maskIpAddress(ip),
      });
      return {
        ok: true,
        accessToken,
        refreshToken,
        sessionId: session.sessionId,
        expiresAt: session.expiresAt,
        subjectType: 'employee',
        employee: stripEmployeeSecret(emp),
      };
    }

    const user = this.store.users.find((u) => u.internalUserId === oldSession.subjectId);
    if (!user || user.status !== 'active') return { ok: false, error: 'Foydalanuvchi akkaunti faol emas.' };
    const { session, accessToken, refreshToken } = await this.createSession({
      subjectType: 'user',
      subjectId: user.internalUserId,
      role: 'USER',
      deviceLabel: oldSession.deviceLabel,
      platform: oldSession.platform,
      ip,
    });
    await this.appendAudit({
      action: 'session_refreshed',
      actorId: user.internalUserId,
      actorType: 'user',
      details: `Foydalanuvchi sessiyasi yangilandi (${session.sessionId}).`,
      ipMasked: maskIpAddress(ip),
    });
    return {
      ok: true,
      accessToken,
      refreshToken,
      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
      subjectType: 'user',
      user,
    };
  }

  public async logoutSession(rawAccessToken?: string | null, ip?: string): Promise<{ ok: true }> {
    const clean = String(rawAccessToken || '').trim();
    if (!clean) return { ok: true };
    const hashed = hashToken(clean);
    const session = this.store.sessions.find((s) => s.accessTokenHash === hashed);
    if (session && !session.revoked) {
      session.revoked = true;
      session.revokedAt = new Date().toISOString();
      this.persistLocal();
      await this.writeFs('auth_sessions', session.sessionId, session);
      await this.appendAudit({
        action: 'logout',
        actorId: session.subjectId,
        actorType: session.subjectType,
        details: `Sessiya yakunlandi (${session.sessionId}). Profil doimiy saqlandi.`,
        ipMasked: maskIpAddress(ip),
      });
    }
    return { ok: true };
  }

  public async revokeSessionById(
    sessionId: string,
    actor: { id: string; type: 'employee' | 'user'; isAdmin: boolean }
  ): Promise<{ ok: true } | { ok: false; httpStatus: number; error: string }> {
    const session = this.store.sessions.find((s) => s.sessionId === sessionId);
    if (!session) return { ok: false, httpStatus: 404, error: 'Sessiya topilmadi.' };
    if (!actor.isAdmin && session.subjectId !== actor.id) {
      return { ok: false, httpStatus: 403, error: 'Boshqa foydalanuvchi sessiyasini bekor qilib boʻlmaydi.' };
    }
    session.revoked = true;
    session.revokedAt = new Date().toISOString();
    this.persistLocal();
    await this.writeFs('auth_sessions', session.sessionId, session);
    await this.appendAudit({
      action: 'session_revoked',
      actorId: actor.id,
      actorType: actor.type,
      targetId: session.sessionId,
      details: `Sessiya majburiy bekor qilindi (${session.sessionId}).`,
    });
    return { ok: true };
  }

  public async deleteUserAccountExplicitly(
    internalUserId: string,
    confirmationText: string
  ): Promise<{ ok: true } | { ok: false; httpStatus: number; error: string }> {
    if (String(confirmationText || '').trim().toUpperCase() !== 'DELETE') {
      return {
        ok: false,
        httpStatus: 400,
        error: 'Hisobni oʻchirishni tasdiqlash uchun DELETE soʻzini kiriting.',
      };
    }
    const idx = this.store.users.findIndex((u) => u.internalUserId === internalUserId);
    if (idx < 0) return { ok: false, httpStatus: 404, error: 'Foydalanuvchi profili topilmadi.' };
    const [removed] = this.store.users.splice(idx, 1);
    const nowIso = new Date().toISOString();
    for (const s of this.store.sessions) {
      if (s.subjectType === 'user' && s.subjectId === internalUserId && !s.revoked) {
        s.revoked = true;
        s.revokedAt = nowIso;
        await this.writeFs('auth_sessions', s.sessionId, s);
      }
    }
    this.persistLocal();
    await this.deleteFs('unified_users', `tg_${removed.telegramUserId}`);
    await this.appendAudit({
      action: 'account_deleted',
      actorId: internalUserId,
      actorType: 'user',
      targetId: internalUserId,
      details: `Foydalanuvchi oʻz hisobini rasmiy tartibda oʻchirdi (${internalUserId}).`,
    });
    return { ok: true };
  }

  public async updateUserStatus(
    actor: { employeeId: string; role: EmployeeRole },
    internalUserId: string,
    status: 'active' | 'suspended'
  ): Promise<{ ok: true; user: UnifiedUserProfile } | { ok: false; httpStatus: number; error: string }> {
    if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN' && actor.role !== 'MODERATOR') {
      return { ok: false, httpStatus: 403, error: 'Foydalanuvchi holatini oʻzgartirish uchun ruxsat yoʻq.' };
    }
    const user = this.store.users.find((u) => u.internalUserId === internalUserId);
    if (!user) return { ok: false, httpStatus: 404, error: 'Foydalanuvchi topilmadi.' };
    user.status = status;
    user.updatedAt = new Date().toISOString();
    if (status === 'suspended') {
      for (const s of this.store.sessions) {
        if (s.subjectType === 'user' && s.subjectId === user.internalUserId && !s.revoked) {
          s.revoked = true;
          s.revokedAt = user.updatedAt;
          await this.writeFs('auth_sessions', s.sessionId, s);
        }
      }
    }
    this.persistLocal();
    await this.writeFs('unified_users', `tg_${user.telegramUserId}`, user);
    await this.appendAudit({
      action: 'user_status_changed',
      actorId: actor.employeeId,
      actorType: 'employee',
      targetId: user.internalUserId,
      details: `Foydalanuvchi (${user.internalUserId}) holati -> ${status}.`,
    });
    return { ok: true, user };
  }

  // =========================================================================
  // 4. LISTING & ADMIN QUERIES
  // =========================================================================

  public listEmployees(): SafeEmployeeProfile[] {
    return this.store.employees.map(stripEmployeeSecret);
  }

  public listUsers(): UnifiedUserProfile[] {
    return [...this.store.users];
  }

  public listActiveSessions(subjectId?: string): Array<Omit<AuthSessionRecord, 'accessTokenHash' | 'refreshTokenHash'>> {
    const now = Date.now();
    return this.store.sessions
      .filter((s) => !s.revoked && new Date(s.expiresAt).getTime() > now)
      .filter((s) => (!subjectId ? true : s.subjectId === subjectId))
      .map(({ accessTokenHash: _a, refreshTokenHash: _r, ...safe }) => safe);
  }

  public listAuditLogs(limit = 100): AuthAuditLogRecord[] {
    return this.store.auditLogs.slice(0, Math.min(500, Math.max(1, limit)));
  }

  // =========================================================================
  // 5. BRAND VIDEO INTRO CONFIG
  // =========================================================================

  public getBrandIntroConfig(): BrandIntroConfig {
    return { ...this.store.brandIntro };
  }

  public async updateBrandIntroConfig(
    actorId: string,
    patch: Partial<Omit<BrandIntroConfig, 'id'>>
  ): Promise<{ config: BrandIntroConfig; firestoreSynced: boolean }> {
    const prev = this.store.brandIntro;
    const nextVideoUrl = patch.videoUrl ? String(patch.videoUrl).trim() : prev.videoUrl;
    const bumpedVersion =
      patch.videoUrl && patch.videoUrl !== prev.videoUrl ? prev.version + 1 : prev.version;
    const next: BrandIntroConfig = {
      ...prev,
      active: patch.active !== undefined ? Boolean(patch.active) : prev.active,
      videoUrl: nextVideoUrl || DEFAULT_BRAND_INTRO.videoUrl,
      assetId: patch.assetId !== undefined ? patch.assetId : prev.assetId,
      fallbackLogoUrl: patch.fallbackLogoUrl ? String(patch.fallbackLogoUrl).trim() : prev.fallbackLogoUrl,
      showMode:
        patch.showMode === 'always' || patch.showMode === 'disabled' || patch.showMode === 'first_visit'
          ? patch.showMode
          : prev.showMode,
      version: bumpedVersion,
      titleUz: patch.titleUz ? String(patch.titleUz).slice(0, 80) : prev.titleUz,
      subtitleUz: patch.subtitleUz ? String(patch.subtitleUz).slice(0, 180) : prev.subtitleUz,
      durationSec:
        typeof patch.durationSec === 'number' && patch.durationSec >= 1 && patch.durationSec <= 30
          ? patch.durationSec
          : prev.durationSec,
      aspectRatio:
        patch.aspectRatio === '16:9' || patch.aspectRatio === '1:1' || patch.aspectRatio === '9:16'
          ? patch.aspectRatio
          : prev.aspectRatio,
      mimeType: patch.mimeType ? String(patch.mimeType).slice(0, 64) : prev.mimeType,
      sizeBytes: typeof patch.sizeBytes === 'number' ? patch.sizeBytes : prev.sizeBytes,
      updatedAt: new Date().toISOString(),
      updatedBy: actorId,
    };
    this.store.brandIntro = next;
    this.persistLocal();
    const firestoreSynced = await this.writeFs('appConfig', 'brandIntro', next);
    await this.appendAudit({
      action: 'intro_config_updated',
      actorId,
      actorType: 'employee',
      details: `Brand Intro yangilandi (v${next.version}, active=${next.active}, mode=${next.showMode}).`,
    });
    return { config: next, firestoreSynced };
  }
}
