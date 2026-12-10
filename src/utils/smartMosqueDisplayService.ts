/**
 * ASAKA ZIYO — Smart Mosque Display 2.0 Persistence, Multi-Mosque, Multi-Device & Sync Service
 *
 * Architecture:
 * - Primary cloud store: Firebase Firestore (`displayMosques`, `displayMonitors`,
 *   `displayConnections`, `displaySchedules`, `displayAnnouncements`, linked to `schedules/asaka-main`).
 * - Secondary backup store: Supabase (`syncDisplaySystemToSupabase`) — non-blocking fallback.
 * - Offline resilience: Scope-isolated localStorage snapshots (keyed per deviceKey / mosqueSlug)
 *   so internet drops never blank the TV and Mosque A's cache never bleeds into Mosque B.
 * - Zero admin leakage: Monitor devices hold only read-only device keys or scoped HMAC-signed
 *   monitor tokens (`asaka_disp_...`) and can NEVER access admin collections or other mosques.
 */

import {
  DEFAULT_SMART_DISPLAY_SETTINGS,
  DisplayAnnouncementItem,
  DisplayConnectionRecord,
  DisplayModeId,
  DisplayTargetResolution,
  MosqueDisplayProfile,
  ScheduleValidationResult,
  SmartDisplayMonitor,
  SmartMosqueScheduleProfile,
  buildDisplayScheduleFromMainSchedule,
  resolveVersionedConflict,
  validateDisplaySchedule,
} from './smartMosqueDisplayEngine';
import {
  getActiveAdminToken,
  listenToFirestoreCollection,
  listenToFirestoreDoc,
} from './firebaseClient';
import { getStoredPrayerSchedule } from './databaseService';
import { syncDisplaySystemToSupabase } from './supabaseService';
import { PrayerSchedule, SupportedLocale } from '../types';

const MONITOR_SESSION_KEY = 'asaka_ziyo_display_session_v1';
const MONITOR_SNAPSHOT_CACHE_PREFIX = 'asaka_ziyo_display_snapshot_v2';

export interface PairedMonitorSession {
  monitorId: string;
  monitorToken: string;
  monitorName: string;
  pairedAt: string;
}

export interface DisplaySyncSnapshot {
  mode: 'paired' | 'device' | 'mosque' | 'preview';
  monitorStatus: 'active' | 'disabled' | 'blocked';
  mosque?: MosqueDisplayProfile | null;
  monitor: SmartDisplayMonitor | null;
  schedule: SmartMosqueScheduleProfile;
  announcements: DisplayAnnouncementItem[];
  validation: ScheduleValidationResult;
  serverTimeIso: string;
  cachedAt: string;
}

export interface VerifiedMosqueWeather {
  temperatureC: number;
  feelsLikeC?: number;
  humidityPct?: number;
  windKmh?: number;
  weatherCode?: number;
  conditionLabel?: string;
  locationLabel?: string;
  updatedAt?: string;
}

export interface AdminDisplayOverview {
  mosques: MosqueDisplayProfile[];
  monitors: SmartDisplayMonitor[];
  schedules: SmartMosqueScheduleProfile[];
  announcements: DisplayAnnouncementItem[];
  connections: DisplayConnectionRecord[];
  scheduleValidations: Record<string, ScheduleValidationResult>;
  mainSchedule: PrayerSchedule;
  firestoreConnected: boolean;
  isSuperAdmin?: boolean;
  serverTimeIso: string;
}

function getDisplayApiBaseUrl(): string {
  const configured = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    window.location?.origin?.startsWith('http') &&
    window.location.hostname !== 'appassets.androidplatform.net'
  ) {
    return window.location.origin;
  }
  if (typeof process !== 'undefined' && Boolean((process as any)?.versions?.node)) {
    return (process.env?.API_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
  }
  return '';
}

function getAdminHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getActiveAdminToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function buildCacheKey(scopeKey = 'default'): string {
  const clean = scopeKey.replace(/[^a-zA-Z0-9_\-:]/g, '_').slice(0, 96) || 'default';
  return `${MONITOR_SNAPSHOT_CACHE_PREFIX}:${clean}`;
}

// ============================================================================
// MONITOR SESSION & SCOPE-ISOLATED OFFLINE CACHE
// ============================================================================

export function getSavedMonitorSession(): PairedMonitorSession | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(MONITOR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.monitorId === 'string' &&
      typeof parsed.monitorToken === 'string' &&
      parsed.monitorToken.startsWith('asaka_disp_')
    ) {
      return parsed as PairedMonitorSession;
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

export function saveMonitorSession(session: PairedMonitorSession): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MONITOR_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearMonitorSession(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(MONITOR_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function getCachedDisplaySnapshot(scopeKey = 'default'): DisplaySyncSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw =
      window.localStorage.getItem(buildCacheKey(scopeKey)) ||
      (scopeKey === 'default' ? window.localStorage.getItem('asaka_ziyo_display_snapshot_v1') : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.schedule && Array.isArray(parsed.schedule.times)) {
      return {
        ...parsed,
        validation: validateDisplaySchedule(parsed.schedule),
      } as DisplaySyncSnapshot;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveCachedDisplaySnapshot(
  incoming: DisplaySyncSnapshot,
  scopeKey = 'default'
): DisplaySyncSnapshot {
  const existing = getCachedDisplaySnapshot(scopeKey);
  let mergedSchedule = incoming.schedule;
  if (existing?.schedule && existing.schedule.id === incoming.schedule.id) {
    const resolved = resolveVersionedConflict(existing.schedule, incoming.schedule);
    if (resolved.winner) {
      mergedSchedule = resolved.winner;
    }
  }

  let mergedMonitor = incoming.monitor;
  if (existing?.monitor && incoming.monitor && existing.monitor.id === incoming.monitor.id) {
    const resolvedMonitor = resolveVersionedConflict(existing.monitor, incoming.monitor);
    if (resolvedMonitor.winner) {
      mergedMonitor = resolvedMonitor.winner;
    }
  }

  const finalSnapshot: DisplaySyncSnapshot = {
    ...incoming,
    monitor: mergedMonitor,
    schedule: mergedSchedule,
    validation: validateDisplaySchedule(mergedSchedule),
    cachedAt: new Date().toISOString(),
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(buildCacheKey(scopeKey), JSON.stringify(finalSnapshot));
    }
  } catch {
    // ignore
  }

  return finalSnapshot;
}

export function buildFallbackLocalSnapshot(scopeKey = 'default'): DisplaySyncSnapshot {
  const cached = getCachedDisplaySnapshot(scopeKey);
  if (cached) return cached;
  const mainSchedule = getStoredPrayerSchedule();
  const profile = buildDisplayScheduleFromMainSchedule(mainSchedule);
  return {
    mode: 'preview',
    monitorStatus: 'active',
    mosque: null,
    monitor: null,
    schedule: profile,
    announcements: [],
    validation: validateDisplaySchedule(profile),
    serverTimeIso: new Date().toISOString(),
    cachedAt: new Date().toISOString(),
  };
}

// ============================================================================
// MONITOR DEVICE RUNTIME API (PAIR, PUBLIC URL, SYNC, HEARTBEAT, WEATHER)
// ============================================================================

export async function pairMonitorWithCode(
  pairingCode: string,
  deviceInfo?: { resolution?: string; userAgent?: string; fullscreen?: boolean; wakeLockActive?: boolean }
): Promise<{ success: boolean; session?: PairedMonitorSession; snapshot?: DisplaySyncSnapshot; error?: string }> {
  const cleanCode = pairingCode.replace(/\D/g, '').slice(0, 6);
  if (cleanCode.length !== 6) {
    return { success: false, error: '6 xonali ulash kodini toʻliq kiriting.' };
  }

  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/display/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairingCode: cleanCode,
        deviceInfo: {
          resolution:
            deviceInfo?.resolution ||
            (typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '1920x1080'),
          userAgent:
            deviceInfo?.userAgent ||
            (typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 160) : 'SmartTV'),
          fullscreen: Boolean(deviceInfo?.fullscreen),
          wakeLockActive: Boolean(deviceInfo?.wakeLockActive),
        },
      }),
    });

    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success || !json.monitorToken) {
      return {
        success: false,
        error: json.error || 'Ulash kodi notoʻgʻri yoki muddati tugagan.',
      };
    }

    const session: PairedMonitorSession = {
      monitorId: json.monitor.id,
      monitorToken: json.monitorToken,
      monitorName: json.monitor.name,
      pairedAt: json.pairedAt || new Date().toISOString(),
    };
    saveMonitorSession(session);

    const scopeKey = `paired:${json.monitor.id}`;
    const snapshot = saveCachedDisplaySnapshot(
      {
        mode: 'paired',
        monitorStatus: json.monitor.status || 'active',
        mosque: json.mosque || null,
        monitor: json.monitor,
        schedule: json.schedule,
        announcements: Array.isArray(json.announcements) ? json.announcements : [],
        validation: validateDisplaySchedule(json.schedule),
        serverTimeIso: json.serverTimeIso || new Date().toISOString(),
        cachedAt: new Date().toISOString(),
      },
      scopeKey
    );

    return { success: true, session, snapshot };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Server bilan aloqa oʻrnatilmadi. Internetni tekshiring.',
    };
  }
}

export async function syncPublicDisplayFromServer(options: {
  deviceKey?: string;
  mosqueSlug?: string;
}): Promise<{ success: boolean; snapshot?: DisplaySyncSnapshot; error?: string }> {
  const params = new URLSearchParams();
  if (options.deviceKey) params.set('device', options.deviceKey);
  if (options.mosqueSlug) params.set('mosque', options.mosqueSlug);
  const scopeKey = options.deviceKey
    ? `device:${options.deviceKey}`
    : options.mosqueSlug
    ? `mosque:${options.mosqueSlug}`
    : 'default';

  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/display/public?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success || !json.schedule) {
      return { success: false, error: json.error || 'Ekran maʼlumotlarini yuklab boʻlmadi.' };
    }

    const snapshot = saveCachedDisplaySnapshot(
      {
        mode: json.mode || (options.deviceKey ? 'device' : options.mosqueSlug ? 'mosque' : 'preview'),
        monitorStatus: json.monitorStatus || json.monitor?.status || 'active',
        mosque: json.mosque || null,
        monitor: json.monitor || null,
        schedule: json.schedule,
        announcements: Array.isArray(json.announcements) ? json.announcements : [],
        validation: validateDisplaySchedule(json.schedule),
        serverTimeIso: json.serverTimeIso || new Date().toISOString(),
        cachedAt: new Date().toISOString(),
      },
      scopeKey
    );

    return { success: true, snapshot };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Oflayn holat: tasdiqlangan keshdan foydalanilmoqda.',
    };
  }
}

export async function syncDisplaySnapshotFromServer(options?: {
  monitorToken?: string;
  preview?: boolean;
  scopeKey?: string;
}): Promise<{ success: boolean; snapshot?: DisplaySyncSnapshot; revoked?: boolean; error?: string }> {
  try {
    const headers: Record<string, string> = {};
    if (options?.monitorToken) {
      headers.Authorization = `Bearer ${options.monitorToken}`;
    }
    const query = options?.preview ? '?preview=1' : '';
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/display/sync${query}`, {
      method: 'GET',
      cache: 'no-store',
      headers,
    });

    const json = await resp.json().catch(() => ({}));
    if (resp.status === 401 || resp.status === 403) {
      if (json.code === 'MONITOR_REVOKED' || json.code === 'MONITOR_NOT_FOUND') {
        clearMonitorSession();
        return { success: false, revoked: true, error: json.error || 'Monitor sessiyasi bekor qilingan.' };
      }
    }
    if (!resp.ok || !json.success || !json.schedule) {
      return { success: false, error: json.error || 'Sinxronlashda xatolik yuz berdi.' };
    }

    const scopeKey =
      options?.scopeKey || (json.monitor?.id ? `paired:${json.monitor.id}` : 'default');

    const snapshot = saveCachedDisplaySnapshot(
      {
        mode: json.mode === 'paired' ? 'paired' : 'preview',
        monitorStatus: json.monitorStatus || json.monitor?.status || 'active',
        mosque: json.mosque || null,
        monitor: json.monitor || null,
        schedule: json.schedule,
        announcements: Array.isArray(json.announcements) ? json.announcements : [],
        validation: validateDisplaySchedule(json.schedule),
        serverTimeIso: json.serverTimeIso || new Date().toISOString(),
        cachedAt: new Date().toISOString(),
      },
      scopeKey
    );

    return { success: true, snapshot };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Oflayn holat: keshdan foydalanilmoqda.',
    };
  }
}

export async function sendMonitorHeartbeat(
  monitorToken: string,
  telemetry: {
    resolution?: string;
    fullscreen?: boolean;
    wakeLockActive?: boolean;
    scheduleVersion?: number;
    currentMode?: DisplayModeId;
  }
): Promise<{ success: boolean; status?: 'active' | 'disabled' | 'blocked'; latestVersion?: number }> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/display/heartbeat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify(telemetry),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false };
    }
    return {
      success: true,
      status: json.status,
      latestVersion: json.latestVersion,
    };
  } catch {
    return { success: false };
  }
}

export async function sendPublicDeviceHeartbeat(
  devicePublicKey: string,
  telemetry: {
    resolution?: string;
    fullscreen?: boolean;
    wakeLockActive?: boolean;
    currentMode?: DisplayModeId;
  }
): Promise<{ success: boolean; status?: 'active' | 'disabled' | 'blocked'; latestVersion?: number }> {
  if (!devicePublicKey) return { success: false };
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/display/device-heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ devicePublicKey, ...telemetry }),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) return { success: false };
    return {
      success: true,
      status: json.status,
      latestVersion: json.latestVersion,
    };
  } catch {
    return { success: false };
  }
}

/**
 * Fetches real verified weather from the existing ASAKA ZIYO Open-Meteo server cache (/api/weather).
 * Returns null cleanly when weather is unavailable — never fabricates weather readings.
 */
export async function fetchVerifiedMosqueWeather(options?: {
  cityId?: string;
  label?: string;
  timezone?: string;
}): Promise<VerifiedMosqueWeather | null> {
  try {
    const params = new URLSearchParams();
    if (options?.cityId) params.set('cityId', options.cityId);
    if (options?.label) params.set('label', options.label);
    if (options?.timezone) params.set('tz', options.timezone);

    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/weather?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => ({}));
    const w = json?.weather;
    if (!w) return null;

    const current = w.current || w;
    const temp = Number(current.temperatureC ?? current.temperature ?? current.temp);
    if (!Number.isFinite(temp)) return null;

    return {
      temperatureC: Math.round(temp),
      feelsLikeC: Number.isFinite(Number(current.apparentTemperatureC ?? current.feelsLike))
        ? Math.round(Number(current.apparentTemperatureC ?? current.feelsLike))
        : undefined,
      humidityPct: Number.isFinite(Number(current.humidityPct ?? current.humidity))
        ? Math.round(Number(current.humidityPct ?? current.humidity))
        : undefined,
      windKmh: Number.isFinite(Number(current.windSpeedKmh ?? current.windSpeed))
        ? Math.round(Number(current.windSpeedKmh ?? current.windSpeed))
        : undefined,
      weatherCode: Number.isFinite(Number(current.weatherCode)) ? Number(current.weatherCode) : undefined,
      conditionLabel:
        typeof current.conditionLabel === 'string'
          ? current.conditionLabel
          : typeof current.description === 'string'
          ? current.description
          : undefined,
      locationLabel: w.locationLabel || options?.label,
      updatedAt: w.fetchedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Attaches real-time Firestore listeners scoped strictly to a mosque's schedule & announcements
 * so changes made in AdminPortal appear on the TV screen within seconds without cross-mosque leakage.
 */
export function subscribeToLiveDisplayFirestoreUpdates(
  scheduleId: string,
  callbacks: {
    onScheduleUpdate: (schedule: SmartMosqueScheduleProfile) => void;
    onAnnouncementsUpdate: (announcements: DisplayAnnouncementItem[]) => void;
  },
  mosqueId?: string,
  monitorId?: string
): () => void {
  const effectiveMosqueId = mosqueId || (scheduleId === 'asaka-main' ? 'asaka-main' : undefined);

  const unsubDisplaySchedule = listenToFirestoreDoc<SmartMosqueScheduleProfile>(
    'displaySchedules',
    scheduleId || 'asaka-main',
    (docData) => {
      if (docData && Array.isArray(docData.times) && docData.times.length > 0) {
        callbacks.onScheduleUpdate(docData);
      }
    }
  );

  const unsubMainSchedule =
    (scheduleId || 'asaka-main') === 'asaka-main'
      ? listenToFirestoreDoc<PrayerSchedule>('schedules', 'asaka-main', (mainDoc) => {
          if (mainDoc && Array.isArray(mainDoc.times) && mainDoc.times.length > 0) {
            const cached = getCachedDisplaySnapshot();
            const merged = buildDisplayScheduleFromMainSchedule(mainDoc, {
              ishraqTime: cached?.schedule?.ishraqTime,
              jumaTime: cached?.schedule?.jumaTime,
              jumaIqamahTime: cached?.schedule?.jumaIqamahTime,
              validUntil: cached?.schedule?.validUntil,
              mosqueName: cached?.schedule?.mosqueName,
            });
            callbacks.onScheduleUpdate(merged);
          }
        })
      : () => {};

  const unsubAnnouncements = listenToFirestoreCollection<DisplayAnnouncementItem>(
    'displayAnnouncements',
    (items) => {
      if (Array.isArray(items)) {
        const active = items
          .filter((a) => {
            if (!a || a.isActive === false) return false;
            if (effectiveMosqueId) {
              const itemMosque = a.mosqueId || 'asaka-main';
              if (itemMosque !== effectiveMosqueId) return false;
            }
            if (Array.isArray(a.monitorIds) && a.monitorIds.length > 0) {
              if (!monitorId) return false;
              if (!a.monitorIds.includes(monitorId)) return false;
            }
            return true;
          })
          .sort((a, b) => {
            const pWeight = { urgent: 3, important: 2, normal: 1 };
            return (pWeight[b.priority] || 1) - (pWeight[a.priority] || 1);
          });
        callbacks.onAnnouncementsUpdate(active);
      }
    }
  );

  return () => {
    unsubDisplaySchedule();
    unsubMainSchedule();
    unsubAnnouncements();
  };
}

// ============================================================================
// ADMIN CONTROL PANEL API (STRICTLY ADMIN-AUTHENTICATED)
// ============================================================================

export async function fetchAdminDisplayOverview(): Promise<{
  success: boolean;
  data?: AdminDisplayOverview;
  error?: string;
}> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/admin/display/overview`, {
      method: 'GET',
      credentials: 'include',
      headers: getAdminHeaders(),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || `HTTP ${resp.status}: Maʼlumotlarni yuklab boʻlmadi.` };
    }
    return { success: true, data: json.data as AdminDisplayOverview };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Serverga ulanishda xatolik.' };
  }
}

export async function saveAdminDisplayMosque(
  mosque: Partial<MosqueDisplayProfile> & { name: string }
): Promise<{
  success: boolean;
  mosque?: MosqueDisplayProfile;
  schedule?: SmartMosqueScheduleProfile;
  error?: string;
}> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/admin/display/mosques`, {
      method: 'POST',
      credentials: 'include',
      headers: getAdminHeaders(),
      body: JSON.stringify(mosque),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Masjid profilini saqlab boʻlmadi.' };
    }
    return { success: true, mosque: json.mosque, schedule: json.schedule };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function deleteAdminDisplayMosque(
  mosqueId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const resp = await fetch(
      `${getDisplayApiBaseUrl()}/api/admin/display/mosques/${encodeURIComponent(mosqueId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminHeaders(),
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Masjidni oʻchirib boʻlmadi.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function createAdminDisplayMonitor(payload: {
  mosqueId?: string;
  name: string;
  mosqueName: string;
  locationLabel: string;
  placement?: string;
  targetResolution?: DisplayTargetResolution;
  scheduleId: string;
  language: SupportedLocale;
  template: SmartDisplayMonitor['template'];
  displayMode?: DisplayModeId;
  settings?: Partial<typeof DEFAULT_SMART_DISPLAY_SETTINGS>;
}): Promise<{ success: boolean; monitor?: SmartDisplayMonitor; error?: string }> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/admin/display/monitors`, {
      method: 'POST',
      credentials: 'include',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Monitor yaratib boʻlmadi.' };
    }
    syncDisplaySystemToSupabase({ monitors: [json.monitor] }).catch(() => {});
    return { success: true, monitor: json.monitor };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function updateAdminDisplayMonitor(
  monitorId: string,
  payload: Partial<SmartDisplayMonitor> & {
    regeneratePairingCode?: boolean;
    regeneratePublicKey?: boolean;
    revokeToken?: boolean;
  }
): Promise<{ success: boolean; monitor?: SmartDisplayMonitor; error?: string }> {
  try {
    const resp = await fetch(
      `${getDisplayApiBaseUrl()}/api/admin/display/monitors/${encodeURIComponent(monitorId)}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Monitor sozlamalari saqlanmadi.' };
    }
    syncDisplaySystemToSupabase({ monitors: [json.monitor] }).catch(() => {});
    return { success: true, monitor: json.monitor };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function deleteAdminDisplayMonitor(
  monitorId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const resp = await fetch(
      `${getDisplayApiBaseUrl()}/api/admin/display/monitors/${encodeURIComponent(monitorId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminHeaders(),
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Monitorni oʻchirib boʻlmadi.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function saveAdminDisplaySchedule(
  schedule: SmartMosqueScheduleProfile & { syncToMainSchedule?: boolean; forceOverwrite?: boolean }
): Promise<{
  success: boolean;
  schedule?: SmartMosqueScheduleProfile;
  validation?: ScheduleValidationResult;
  error?: string;
}> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/admin/display/schedules`, {
      method: 'POST',
      credentials: 'include',
      headers: getAdminHeaders(),
      body: JSON.stringify(schedule),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Namoz jadvali saqlanmadi.' };
    }
    syncDisplaySystemToSupabase({ displaySchedules: [json.schedule] }).catch(() => {});
    return { success: true, schedule: json.schedule, validation: json.validation };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function deleteAdminDisplaySchedule(
  scheduleId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const resp = await fetch(
      `${getDisplayApiBaseUrl()}/api/admin/display/schedules/${encodeURIComponent(scheduleId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminHeaders(),
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Jadvalni oʻchirib boʻlmadi.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function saveAdminDisplayAnnouncement(
  announcement: Partial<DisplayAnnouncementItem> & { title: string; body: string }
): Promise<{ success: boolean; announcement?: DisplayAnnouncementItem; error?: string }> {
  try {
    const resp = await fetch(`${getDisplayApiBaseUrl()}/api/admin/display/announcements`, {
      method: 'POST',
      credentials: 'include',
      headers: getAdminHeaders(),
      body: JSON.stringify(announcement),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Eʼlon saqlanmadi.' };
    }
    syncDisplaySystemToSupabase({ displayAnnouncements: [json.announcement] }).catch(() => {});
    return { success: true, announcement: json.announcement };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}

export async function deleteAdminDisplayAnnouncement(
  announcementId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const resp = await fetch(
      `${getDisplayApiBaseUrl()}/api/admin/display/announcements/${encodeURIComponent(announcementId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminHeaders(),
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.success) {
      return { success: false, error: json.error || 'Eʼlonni oʻchirib boʻlmadi.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tarmoq xatoligi.' };
  }
}
