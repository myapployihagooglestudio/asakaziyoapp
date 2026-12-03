/**
 * ASAKA ZIYO — Unified Dual Authentication, Permanent Session & Brand Intro Client (2026)
 */

import { setCanonicalEcosystemUserId } from './userIdentityClient';
import { getTelegramWebApp } from './telegramMiniApp';
import { detectClientPlatform } from './userIdentityClient';

export type UnifiedRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'EDITOR'
  | 'MEDIA_MANAGER'
  | 'MODERATOR'
  | 'OPERATOR'
  | 'USER';

export interface UnifiedEmployeeClientProfile {
  employeeId: string;
  loginId: string;
  fullName: string;
  email: string;
  role: Exclude<UnifiedRole, 'USER'>;
  permissions: string[];
  avatarUrl: string;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
}

export interface UnifiedUserClientProfile {
  internalUserId: string;
  telegramUserId: number;
  telegramUsername?: string;
  firstName: string;
  lastName?: string;
  photoUrl?: string;
  language: string;
  authProvider: 'telegram_bot' | 'telegram_miniapp';
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt: string;
}

export interface StoredUnifiedAuthSession {
  subjectType: 'employee' | 'user';
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresAt: string;
  employee?: UnifiedEmployeeClientProfile;
  user?: UnifiedUserClientProfile;
}

export interface BrandIntroClientConfig {
  id: 'brandIntro';
  active: boolean;
  videoUrl: string;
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

const AUTH_STORAGE_KEY = 'asaka_ziyo_unified_auth_v1';
const INTRO_SEEN_KEY = 'asaka_ziyo_intro_seen_version_v1';
const GUEST_PASS_KEY = 'asaka_ziyo_guest_gate_pass_v1';
const ADMIN_TOKEN_STORAGE_KEY = 'asaka_ziyo_admin_token_v1';
const ADMIN_SESSION_STORAGE_KEY = 'asaka_ziyo_admin_session_v1';

const AUTH_CHANGE_EVENT = 'asaka-unified-auth-changed';
const INTRO_REPLAY_EVENT = 'asaka-brand-intro-replay';

export function getStoredUnifiedAuth(): StoredUnifiedAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredUnifiedAuthSession;
    if (!parsed?.accessToken || !parsed?.subjectType) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveUnifiedAuthSession(
  session: StoredUnifiedAuthSession,
  legacyAdminToken?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    window.sessionStorage.removeItem(GUEST_PASS_KEY);

    if (session.subjectType === 'user' && session.user?.internalUserId) {
      setCanonicalEcosystemUserId(session.user.internalUserId);
      // Ensure standard users never retain stale admin credentials in browser storage
      window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } else if (session.subjectType === 'employee' && session.employee?.employeeId) {
      setCanonicalEcosystemUserId(session.employee.employeeId);
      const adminToken = legacyAdminToken || session.accessToken;
      const canAccessAdmin =
        session.employee.status === 'active' &&
        ['SUPER_ADMIN', 'ADMIN', 'EDITOR', 'MEDIA_MANAGER', 'MODERATOR', 'OPERATOR'].includes(
          session.employee.role
        );
      if (canAccessAdmin && adminToken) {
        const nowIso = new Date().toISOString();
        const adminProfile = {
          uid: session.employee.employeeId,
          username: session.employee.loginId,
          email: session.employee.email,
          displayName: session.employee.fullName || session.employee.loginId,
          role: session.employee.role,
          isActive: session.employee.status === 'active',
          createdAt: session.employee.createdAt || nowIso,
          updatedAt: nowIso,
          lastLoginAt: session.employee.lastLoginAt || nowIso,
        };
        const serialized = JSON.stringify({ admin: adminProfile, token: adminToken });
        window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, adminToken);
        window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, serialized);
        window.sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, serialized);
      } else {
        window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      }
    }
    window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT, { detail: session }));
    window.dispatchEvent(new CustomEvent('asaka-admin-auth-changed', { detail: session }));
  } catch {
    // ignore storage errors
  }
}

export function clearUnifiedAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT, { detail: null }));
    window.dispatchEvent(new CustomEvent('asaka-admin-auth-changed', { detail: null }));
  } catch {
    // ignore
  }
}

export function subscribeToUnifiedAuth(
  cb: (session: StoredUnifiedAuthSession | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getStoredUnifiedAuth());
  window.addEventListener(AUTH_CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function getActiveUnifiedUserId(): string | null {
  const s = getStoredUnifiedAuth();
  if (!s) return null;
  if (s.subjectType === 'user' && s.user?.internalUserId) return s.user.internalUserId;
  if (s.subjectType === 'employee' && s.employee?.employeeId) return s.employee.employeeId;
  return null;
}

export function hasGuestGatePass(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(GUEST_PASS_KEY) === '1';
  } catch {
    return false;
  }
}

export function grantGuestGatePass(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GUEST_PASS_KEY, '1');
  } catch {
    // ignore
  }
}

export function hasSeenBrandIntro(version = 1): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(INTRO_SEEN_KEY);
    return val === String(version);
  } catch {
    return false;
  }
}

export function markBrandIntroSeen(version = 1): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, String(version));
  } catch {
    // ignore
  }
}

export function triggerReplayBrandIntro(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(INTRO_REPLAY_EVENT));
}

export function subscribeToReplayBrandIntro(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(INTRO_REPLAY_EVENT, cb);
  return () => window.removeEventListener(INTRO_REPLAY_EVENT, cb);
}

export async function fetchBrandIntroConfig(): Promise<BrandIntroClientConfig> {
  const fallback: BrandIntroClientConfig = {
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
  try {
    const res = await fetch('/api/intro/config', { cache: 'no-store' });
    if (!res.ok) return fallback;
    const json = await res.json();
    if (json?.ok && json?.config) {
      return { ...fallback, ...json.config };
    }
  } catch {
    // offline fallback
  }
  return fallback;
}

export async function verifyOrRefreshUnifiedSession(): Promise<StoredUnifiedAuthSession | null> {
  const current = getStoredUnifiedAuth();
  if (!current) return null;

  try {
    const res = await fetch('/api/auth/session', {
      headers: { Authorization: `Bearer ${current.accessToken}` },
      cache: 'no-store',
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.authenticated) {
        const updated: StoredUnifiedAuthSession = {
          ...current,
          expiresAt: json.expiresAt || current.expiresAt,
          employee: json.employee || current.employee,
          user: json.user || current.user,
        };
        saveUnifiedAuthSession(updated);
        return updated;
      }
    }

    // Try refresh token rotation if access token expired
    if (current.refreshToken) {
      const refRes = await fetch('/api/auth/session/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (refRes.ok) {
        const refJson = await refRes.json();
        if (refJson?.ok && refJson?.accessToken) {
          const rotated: StoredUnifiedAuthSession = {
            subjectType: refJson.subjectType,
            accessToken: refJson.accessToken,
            refreshToken: refJson.refreshToken,
            sessionId: refJson.sessionId,
            expiresAt: refJson.expiresAt,
            employee: refJson.employee,
            user: refJson.user,
          };
          saveUnifiedAuthSession(rotated);
          return rotated;
        }
      }
    }

    // Server explicitly rejected session -> clear local tokens
    if (res.status === 401 || res.status === 403) {
      clearUnifiedAuthSession();
      return null;
    }
  } catch {
    // Offline: keep cached valid session for PWA offline use!
    return current;
  }

  return current;
}

export async function loginAsEmployee(loginId: string, password: string): Promise<{
  ok: boolean;
  session?: StoredUnifiedAuthSession;
  error?: string;
}> {
  try {
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)')?.matches ||
        (window.navigator as any)?.standalone === true);
    const res = await fetch('/api/auth/employee/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loginId,
        password,
        platform: isStandalone ? 'pwa' : 'web',
        deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 90) : 'Web',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || 'Kirish amalga oshmadi.' };
    }
    const session: StoredUnifiedAuthSession = {
      subjectType: 'employee',
      accessToken: json.accessToken,
      refreshToken: json.refreshToken,
      sessionId: json.sessionId,
      expiresAt: json.expiresAt,
      employee: json.employee,
    };
    saveUnifiedAuthSession(session, json.legacyAdminToken);
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'Server bilan ulanishda xatolik yuz berdi.' };
  }
}

export async function startTelegramWebLogin(): Promise<{
  ok: boolean;
  token?: string;
  deepLink?: string;
  botUsername?: string;
  expiresAt?: string;
  ttlSeconds?: number;
  botConfigured?: boolean;
  error?: string;
}> {
  try {
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)')?.matches ||
        (window.navigator as any)?.standalone === true);
    const res = await fetch('/api/auth/telegram/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: isStandalone ? 'pwa' : 'web',
        deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 90) : 'Web',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || 'Telegram kirish havolasini yaratib boʻlmadi.' };
    }
    return json;
  } catch {
    return { ok: false, error: 'Internet aloqasini tekshiring.' };
  }
}

export async function checkTelegramLoginStatus(token: string): Promise<{
  ok: boolean;
  status?: 'pending' | 'confirmed' | 'expired' | 'consumed';
  session?: StoredUnifiedAuthSession;
  error?: string;
}> {
  try {
    const res = await fetch(`/api/auth/telegram/status/${encodeURIComponent(token)}`, {
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || 'Statusni tekshirib boʻlmadi.' };
    }
    if (json.status === 'confirmed' && json.accessToken && json.profile) {
      const session: StoredUnifiedAuthSession = {
        subjectType: 'user',
        accessToken: json.accessToken,
        refreshToken: json.refreshToken,
        sessionId: json.sessionId,
        expiresAt: json.expiresAt,
        user: json.profile,
      };
      saveUnifiedAuthSession(session);
      return { ok: true, status: 'confirmed', session };
    }
    return { ok: true, status: json.status };
  } catch {
    return { ok: false, error: 'Tarmoq xatoligi.' };
  }
}

export async function authenticateMiniAppIfPresent(): Promise<StoredUnifiedAuthSession | null> {
  const webApp = getTelegramWebApp();
  if (!webApp?.initData) return null;
  try {
    const res = await fetch('/api/auth/telegram/miniapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        initData: webApp.initData,
        deviceLabel: `Telegram Mini App (${detectClientPlatform()})`,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.ok && json?.accessToken && json?.profile) {
      const session: StoredUnifiedAuthSession = {
        subjectType: 'user',
        accessToken: json.accessToken,
        refreshToken: json.refreshToken,
        sessionId: json.sessionId,
        expiresAt: json.expiresAt,
        user: json.profile,
      };
      saveUnifiedAuthSession(session);
      return session;
    }
  } catch {
    // non-fatal
  }
  return null;
}

export async function logoutUnifiedSession(): Promise<void> {
  const current = getStoredUnifiedAuth();
  try {
    if (current?.accessToken) {
      await fetch('/api/auth/session/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${current.accessToken}`,
        },
        body: JSON.stringify({ accessToken: current.accessToken }),
      });
    }
  } catch {
    // still clear locally
  }
  clearUnifiedAuthSession();
}
