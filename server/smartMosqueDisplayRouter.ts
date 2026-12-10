import express, { Request, Response, NextFunction, Router } from 'express';
import crypto from 'crypto';
import {
  ALL_DISPLAY_MODE_IDS,
  DEFAULT_SMART_DISPLAY_SETTINGS,
  DisplayAnnouncementItem,
  DisplayConnectionRecord,
  DisplayModeId,
  DisplayTargetResolution,
  MASJID_TV2_PROFILE_IDS,
  MosqueDisplayProfile,
  SmartDisplayMonitor,
  SmartDisplaySettings,
  SmartMosqueScheduleProfile,
  buildDisplayScheduleFromMainSchedule,
  buildPrimaryMosqueProfile,
  isMonitorOnline,
  isSafeDisplayMediaUrl,
  normalizeDisplayMode,
  resolveVersionedConflict,
  sanitizeSlug,
  validateDisplaySchedule,
} from '../src/utils/smartMosqueDisplayEngine';

export interface SmartDisplayRouterDeps {
  requireAdminAuth: (req: Request, res: Response, next: NextFunction) => void;
  sensitiveActionLimiter: (req: Request, res: Response, next: NextFunction) => void;
  sessionSecret: string;
  readDatabase: () => any;
  writeDatabase: (data: any) => boolean;
  serverWriteFirestoreDoc: (
    collectionName: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string; code?: string; path: string }>;
  serverDeleteFirestoreDoc: (
    collectionName: string,
    docId: string
  ) => Promise<{ success: boolean; error?: string; code?: string; path: string }>;
  serverReadFirestoreCollection: (collectionName: string) => Promise<any[]>;
}

const VALID_LANGUAGES = new Set(['uz-Latn', 'uz-Cyrl', 'uz-Latn-new', 'ru', 'en']);
const VALID_TEMPLATES = new Set([
  'royal_ivory',
  'emerald_royal',
  'modern_minimal',
  'madina_portrait',
  'sultan_royal',
  'noor_classic',
  'midnight_premium',
  'vision_modern',
  'islamic_heritage',
  'masjid_al_nabawi',
  'masjid_namoz_tablosa_uz_cyrl',
  'classic_mosque',
  'premium_emerald',
  'minimal_modern',
  ...MASJID_TV2_PROFILE_IDS,
]);
const VALID_DISPLAY_MODES = new Set<string>(ALL_DISPLAY_MODE_IDS);
const VALID_STATUSES = new Set(['active', 'disabled', 'blocked']);
const VALID_PRIORITIES = new Set(['normal', 'important', 'urgent']);
const VALID_ANNOUNCEMENT_CATEGORIES = new Set(['general', 'juma', 'charity', 'event', 'ramadan']);
const VALID_RESOLUTIONS = new Set<DisplayTargetResolution>([
  '1920x1080',
  '3840x2160',
  '1920x1200',
  '1080x1920',
  '2160x3840',
  'custom',
]);
const SCOPED_OPERATOR_ROLES = new Set(['mosque_operator', 'operator', 'editor', 'moderator']);

function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf-8'), Buffer.from(b, 'utf-8'));
  } catch {
    return a === b;
  }
}

function generateSixDigitCode(existingCodes: Set<string>): string {
  for (let i = 0; i < 30; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!existingCodes.has(code)) return code;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function generateDevicePublicKey(mosqueSlug: string): string {
  const prefix = sanitizeSlug(mosqueSlug || 'asaka').slice(0, 18) || 'asaka';
  return `dev_${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function issueDisplayMonitorToken(monitorId: string, secret: string): string {
  const nonce = crypto.randomBytes(18).toString('hex');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`display_monitor:${monitorId}:${nonce}`)
    .digest('hex');
  return `asaka_disp_${monitorId}.${nonce}.${sig}`;
}

function verifyDisplayMonitorToken(token: string, secret: string): { monitorId: string } | null {
  if (!token || !token.startsWith('asaka_disp_')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [prefixAndId, nonce, sig] = parts;
  const monitorId = prefixAndId.slice('asaka_disp_'.length);
  if (!monitorId || !nonce || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`display_monitor:${monitorId}:${nonce}`)
    .digest('hex');
  if (!safeCompareHex(sig, expectedSig)) return null;
  return { monitorId };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isValidIanaTimezone(tz: string): boolean {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function sanitizeDisplaySettings(
  raw: any,
  base: SmartDisplaySettings = DEFAULT_SMART_DISPLAY_SETTINGS
): SmartDisplaySettings {
  const incoming = raw && typeof raw === 'object' ? raw : {};
  const merged: SmartDisplaySettings = {
    ...DEFAULT_SMART_DISPLAY_SETTINGS,
    ...base,
    ...incoming,
  };

  merged.displayMode = normalizeDisplayMode(merged.displayMode);
  if (Array.isArray(merged.rotationModes)) {
    const cleanRotation = merged.rotationModes
      .map((m) => normalizeDisplayMode(String(m)))
      .filter((m) => m !== 'rotating_multi_screen');
    merged.rotationModes =
      cleanRotation.length > 0 ? Array.from(new Set(cleanRotation)) : DEFAULT_SMART_DISPLAY_SETTINGS.rotationModes;
  } else {
    merged.rotationModes = DEFAULT_SMART_DISPLAY_SETTINGS.rotationModes;
  }
  merged.pageRotationSec = Math.min(180, Math.max(6, Number(merged.pageRotationSec) || 18));
  merged.announcementIntervalSec = Math.min(120, Math.max(5, Number(merged.announcementIntervalSec) || 10));
  merged.brightnessPct = Math.min(120, Math.max(40, Number(merged.brightnessPct) || 100));

  if (merged.logoUrl) {
    const trimmedLogo = String(merged.logoUrl).trim();
    merged.logoUrl = isSafeDisplayMediaUrl(trimmedLogo) ? trimmedLogo : '';
  } else {
    merged.logoUrl = '';
  }

  merged.tickerText = typeof merged.tickerText === 'string' ? merged.tickerText.trim().slice(0, 600) : '';
  merged.quranVerseTranslation =
    typeof merged.quranVerseTranslation === 'string' ? merged.quranVerseTranslation.trim().slice(0, 800) : '';
  merged.quranVerseReference =
    typeof merged.quranVerseReference === 'string' ? merged.quranVerseReference.trim().slice(0, 160) : '';
  merged.dhikrTitle = typeof merged.dhikrTitle === 'string' ? merged.dhikrTitle.trim().slice(0, 160) : '';
  merged.dhikrText = typeof merged.dhikrText === 'string' ? merged.dhikrText.trim().slice(0, 600) : '';
  merged.khutbahTopic = typeof merged.khutbahTopic === 'string' ? merged.khutbahTopic.trim().slice(0, 240) : '';
  merged.ramadanModeNote =
    typeof merged.ramadanModeNote === 'string' ? merged.ramadanModeNote.trim().slice(0, 320) : '';

  return merged;
}

function sanitizeMosqueForPublic(mosque: MosqueDisplayProfile): Omit<MosqueDisplayProfile, 'operatorEmails'> & {
  operatorEmails: string[];
} {
  return {
    id: mosque.id,
    slug: mosque.slug,
    name: mosque.name,
    city: mosque.city,
    address: mosque.address,
    timezone: mosque.timezone || 'Asia/Tashkent',
    logoUrl: mosque.logoUrl && isSafeDisplayMediaUrl(mosque.logoUrl) ? mosque.logoUrl : '',
    scheduleId: mosque.scheduleId,
    defaultTemplate: VALID_TEMPLATES.has(mosque.defaultTemplate) ? mosque.defaultTemplate : 'tv2_asaka_ziyo_signature',
    defaultDisplayMode: normalizeDisplayMode(mosque.defaultDisplayMode),
    defaultLanguage: VALID_LANGUAGES.has(mosque.defaultLanguage) ? mosque.defaultLanguage : 'uz-Latn',
    defaultSettings: sanitizeDisplaySettings(mosque.defaultSettings),
    operatorEmails: [], // Strictly stripped from public responses
    weatherCityKey: mosque.weatherCityKey || '',
    isActive: mosque.isActive !== false,
    isPrimary: Boolean(mosque.isPrimary),
    version: mosque.version || 1,
    createdAt: mosque.createdAt,
    updatedAt: mosque.updatedAt,
  };
}

function sanitizeMonitorForDevice(monitor: any): SmartDisplayMonitor {
  const settings = sanitizeDisplaySettings(monitor.settings);
  const displayMode: DisplayModeId = VALID_DISPLAY_MODES.has(monitor.displayMode)
    ? monitor.displayMode
    : settings.displayMode || 'classic_prayer_board';
  return {
    id: monitor.id,
    mosqueId: monitor.mosqueId || 'asaka-main',
    devicePublicKey: monitor.devicePublicKey || '',
    name: monitor.name,
    mosqueName: monitor.mosqueName || '«MuhammadSolih Hoji» Jomeʼ Masjidi',
    locationLabel: monitor.locationLabel || 'Asaka shahri',
    placement: monitor.placement || '',
    targetResolution: VALID_RESOLUTIONS.has(monitor.targetResolution) ? monitor.targetResolution : '1920x1080',
    scheduleId: monitor.scheduleId || 'asaka-main',
    pairingCode: '', // Never leak pairing code on device/public sync
    status: monitor.status || 'active',
    language: VALID_LANGUAGES.has(monitor.language) ? monitor.language : 'uz-Latn',
    template: VALID_TEMPLATES.has(monitor.template) ? monitor.template : 'royal_ivory',
    displayMode,
    settings: { ...settings, displayMode },
    lastHeartbeatAt: monitor.lastHeartbeatAt,
    lastSyncAt: monitor.lastSyncAt,
    pairedAt: monitor.pairedAt,
    deviceInfo: monitor.deviceInfo,
    onlineStatus: isMonitorOnline(monitor.lastHeartbeatAt) ? 'online' : 'offline',
    version: typeof monitor.version === 'number' ? monitor.version : 1,
    createdAt: monitor.createdAt || new Date().toISOString(),
    updatedAt: monitor.updatedAt || new Date().toISOString(),
  };
}

function resolveMosqueAccess(
  req: Request,
  mosques: MosqueDisplayProfile[]
): { isSuperAdmin: boolean; allowedMosqueIds: Set<string>; operatorEmail: string } {
  const adminUser = (req as any).adminUser;
  const role = String(adminUser?.role || '').toLowerCase();
  const operatorEmail = String(adminUser?.email || '').trim().toLowerCase();
  const isScopedOperator = SCOPED_OPERATOR_ROLES.has(role);

  if (!isScopedOperator) {
    return {
      isSuperAdmin: true,
      allowedMosqueIds: new Set(mosques.map((m) => m.id)),
      operatorEmail,
    };
  }

  const allowed = new Set<string>();
  for (const m of mosques) {
    const emails = Array.isArray(m.operatorEmails)
      ? m.operatorEmails.map((e) => String(e).trim().toLowerCase())
      : [];
    if (operatorEmail && emails.includes(operatorEmail)) {
      allowed.add(m.id);
    }
  }

  return {
    isSuperAdmin: false,
    allowedMosqueIds: allowed,
    operatorEmail,
  };
}

function ensureDisplayArrays(db: any): void {
  if (!Array.isArray(db.displayMosques)) db.displayMosques = [];
  if (!Array.isArray(db.displayMonitors)) db.displayMonitors = [];
  if (!Array.isArray(db.displayConnections)) db.displayConnections = [];
  if (!Array.isArray(db.displaySchedules)) db.displaySchedules = [];
  if (!Array.isArray(db.displayAnnouncements)) db.displayAnnouncements = [];
}

function mergeCollectionByVersion<T extends { id: string; version?: number; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of localItems || []) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const remote of remoteItems || []) {
    if (!remote || !remote.id) continue;
    const existing = map.get(remote.id);
    if (!existing) {
      map.set(remote.id, remote);
    } else {
      const resolved = resolveVersionedConflict(existing, remote);
      if (resolved.winner) map.set(remote.id, resolved.winner);
    }
  }
  return Array.from(map.values());
}

function getEffectiveMainDisplaySchedule(db: any, schedules: SmartMosqueScheduleProfile[]): SmartMosqueScheduleProfile {
  const existingMain = schedules.find((s) => s.id === 'asaka-main');
  const mainPrayer = db.prayerSchedule;
  if (!existingMain) {
    return buildDisplayScheduleFromMainSchedule(mainPrayer);
  }
  const mainUpdatedTs = mainPrayer?.verifiedAt ? Date.parse(mainPrayer.verifiedAt) || 0 : 0;
  const displayUpdatedTs = existingMain.updatedAt ? Date.parse(existingMain.updatedAt) || 0 : 0;
  if (mainUpdatedTs > displayUpdatedTs && Array.isArray(mainPrayer?.times) && mainPrayer.times.length > 0) {
    return {
      ...existingMain,
      mosqueId: existingMain.mosqueId || 'asaka-main',
      times: mainPrayer.times,
      hijriDate: mainPrayer.hijriDate || existingMain.hijriDate,
      location: mainPrayer.location || existingMain.location,
      isAdministratorPublished: Boolean(mainPrayer.isAdministratorPublished),
      updatedAt: mainPrayer.verifiedAt || existingMain.updatedAt,
    };
  }
  return {
    ...existingMain,
    mosqueId: existingMain.mosqueId || 'asaka-main',
  };
}

function filterAnnouncementsForMosqueAndDevice(
  announcements: DisplayAnnouncementItem[],
  mosqueId: string,
  monitorId?: string
): DisplayAnnouncementItem[] {
  const targetMosqueId = mosqueId || 'asaka-main';
  return announcements.filter((a) => {
    if (!a || a.isActive === false) return false;
    const itemMosqueId = a.mosqueId || 'asaka-main';
    if (itemMosqueId !== targetMosqueId) return false;
    if (Array.isArray(a.monitorIds) && a.monitorIds.length > 0) {
      if (!monitorId) return false;
      return a.monitorIds.includes(monitorId);
    }
    return true;
  });
}

export function createSmartMosqueDisplayRouter(deps: SmartDisplayRouterDeps): Router {
  const router = express.Router();

  async function loadMergedDisplayState(syncFromFirestore = false) {
    const db = deps.readDatabase();
    ensureDisplayArrays(db);

    let mosques: MosqueDisplayProfile[] = db.displayMosques;
    let monitors: any[] = db.displayMonitors;
    let schedules: SmartMosqueScheduleProfile[] = db.displaySchedules;
    let announcements: DisplayAnnouncementItem[] = db.displayAnnouncements;
    let connections: DisplayConnectionRecord[] = db.displayConnections;
    let firestoreConnected = false;

    if (syncFromFirestore) {
      try {
        const [fsMosques, fsMonitors, fsSchedules, fsAnnouncements, fsConnections] = await Promise.all([
          deps.serverReadFirestoreCollection('displayMosques').catch(() => []),
          deps.serverReadFirestoreCollection('displayMonitors'),
          deps.serverReadFirestoreCollection('displaySchedules'),
          deps.serverReadFirestoreCollection('displayAnnouncements'),
          deps.serverReadFirestoreCollection('displayConnections'),
        ]);
        firestoreConnected = true;
        mosques = mergeCollectionByVersion(mosques, fsMosques);
        monitors = mergeCollectionByVersion(monitors, fsMonitors);
        schedules = mergeCollectionByVersion(schedules, fsSchedules);
        announcements = mergeCollectionByVersion(announcements, fsAnnouncements);
        connections = mergeCollectionByVersion(connections as any, fsConnections as any) as any;

        db.displayMosques = mosques;
        db.displayMonitors = monitors;
        db.displaySchedules = schedules;
        db.displayAnnouncements = announcements;
        db.displayConnections = connections;
        deps.writeDatabase(db);
      } catch {
        firestoreConnected = false;
      }
    }

    const mainScheduleProfile = getEffectiveMainDisplaySchedule(db, schedules);
    let dirty = false;

    if (!schedules.some((s) => s.id === 'asaka-main')) {
      schedules = [mainScheduleProfile, ...schedules];
      dirty = true;
    } else {
      schedules = schedules.map((s) => (s.id === 'asaka-main' ? mainScheduleProfile : s));
    }

    // Ensure primary 'asaka-main' mosque profile always exists
    if (!mosques.some((m) => m.id === 'asaka-main')) {
      const primaryMosque = buildPrimaryMosqueProfile(mainScheduleProfile);
      mosques = [primaryMosque, ...mosques];
      dirty = true;
    }

    // Backfill mosqueId & devicePublicKey on any legacy monitor records without breaking them
    monitors = monitors.map((m) => {
      let changed = false;
      const copy = { ...m };
      if (!copy.mosqueId) {
        const matchingMosque = mosques.find((mq) => mq.scheduleId === copy.scheduleId);
        copy.mosqueId = matchingMosque ? matchingMosque.id : 'asaka-main';
        changed = true;
      }
      if (!copy.devicePublicKey) {
        const mq = mosques.find((x) => x.id === copy.mosqueId);
        copy.devicePublicKey = generateDevicePublicKey(mq?.slug || copy.mosqueId || 'asaka');
        changed = true;
      }
      if (changed) dirty = true;
      return copy;
    });

    if (dirty) {
      db.displayMosques = mosques;
      db.displayMonitors = monitors;
      db.displaySchedules = schedules;
      deps.writeDatabase(db);
    }

    return { db, mosques, monitors, schedules, announcements, connections, firestoreConnected };
  }

  // =========================================================================
  // 1. ADMIN OVERVIEW & MULTI-MOSQUE + MULTI-DEVICE MANAGEMENT
  // =========================================================================

  router.get('/api/admin/display/overview', deps.requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const { db, mosques, monitors, schedules, announcements, connections, firestoreConnected } =
        await loadMergedDisplayState(true);

      const access = resolveMosqueAccess(req, mosques);
      const visibleMosques = access.isSuperAdmin
        ? mosques
        : mosques.filter((m) => access.allowedMosqueIds.has(m.id));
      const allowedScheduleIds = new Set(visibleMosques.map((m) => m.scheduleId));

      const visibleMonitors = access.isSuperAdmin
        ? monitors
        : monitors.filter((m) => access.allowedMosqueIds.has(m.mosqueId || 'asaka-main'));
      const visibleSchedules = access.isSuperAdmin
        ? schedules
        : schedules.filter(
            (s) => allowedScheduleIds.has(s.id) || access.allowedMosqueIds.has(s.mosqueId || 'asaka-main')
          );
      const visibleAnnouncements = access.isSuperAdmin
        ? announcements
        : announcements.filter((a) => access.allowedMosqueIds.has(a.mosqueId || 'asaka-main'));
      const visibleMonitorIds = new Set(visibleMonitors.map((m) => m.id));
      const visibleConnections = access.isSuperAdmin
        ? connections
        : connections.filter((c) => visibleMonitorIds.has(c.monitorId));

      const nowMs = Date.now();
      const enrichedMonitors = visibleMonitors.map((m) => ({
        ...m,
        tokenHash: undefined,
        onlineStatus: isMonitorOnline(m.lastHeartbeatAt, nowMs) ? 'online' : 'offline',
      }));

      const scheduleValidations: Record<string, any> = {};
      for (const s of visibleSchedules) {
        scheduleValidations[s.id] = validateDisplaySchedule(s);
      }

      return res.json({
        success: true,
        data: {
          mosques: visibleMosques,
          monitors: enrichedMonitors,
          schedules: visibleSchedules,
          announcements: visibleAnnouncements,
          connections: visibleConnections.slice(0, 60),
          scheduleValidations,
          mainSchedule: db.prayerSchedule,
          firestoreConnected,
          isSuperAdmin: access.isSuperAdmin,
          serverTimeIso: new Date().toISOString(),
        },
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Smart Mosque Display maʼlumotlarini yuklashda xatolik.',
      });
    }
  });

  // Create or update a Mosque Profile (Multi-Mosque Architecture — 10+ independent mosques)
  router.post('/api/admin/display/mosques', deps.requireAdminAuth, async (req: Request, res: Response) => {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 200);
    if (!name) {
      return res.status(400).json({ success: false, error: 'Masjid nomi kiritilishi shart.' });
    }

    const { db, mosques, schedules } = await loadMergedDisplayState(false);
    const access = resolveMosqueAccess(req, mosques);

    const requestedId = body.id ? String(body.id).trim().replace(/[^a-zA-Z0-9_\-]/g, '') : '';
    const existing = requestedId ? mosques.find((m) => m.id === requestedId) : undefined;

    if (!access.isSuperAdmin) {
      if (!existing || !access.allowedMosqueIds.has(existing.id)) {
        return res.status(403).json({
          success: false,
          error: 'Ruxsat rad etildi: Faqat oʻzingizga biriktirilgan masjidni tahrirlashingiz mumkin.',
        });
      }
    }

    const rawLogo = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : existing?.logoUrl || '';
    if (rawLogo && !isSafeDisplayMediaUrl(rawLogo)) {
      return res.status(400).json({
        success: false,
        error: 'Masjid logotipi havolasi faqat xavfsiz http(s) yoki mahalliy yoʻl boʻlishi kerak.',
      });
    }

    const timezone =
      typeof body.timezone === 'string' && isValidIanaTimezone(body.timezone.trim())
        ? body.timezone.trim()
        : existing?.timezone || 'Asia/Tashkent';

    const baseSlug = sanitizeSlug(body.slug || name);
    let finalSlug = baseSlug;
    let suffix = 2;
    while (mosques.some((m) => m.slug === finalSlug && m.id !== existing?.id)) {
      finalSlug = `${baseSlug}-${suffix++}`;
    }

    const mosqueId = existing?.id || requestedId || `msq-${finalSlug.slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;
    const scheduleId =
      existing?.scheduleId ||
      (body.scheduleId ? String(body.scheduleId).trim().replace(/[^a-zA-Z0-9_\-.:]/g, '') : '') ||
      (mosqueId === 'asaka-main' ? 'asaka-main' : `sched-${mosqueId}`);

    const operatorEmails: string[] = Array.isArray(body.operatorEmails)
      ? Array.from(
          new Set(
            body.operatorEmails
              .map((e: any) => String(e || '').trim().toLowerCase())
              .filter((e: string) => e.includes('@') && e.length <= 160)
          )
        )
      : existing?.operatorEmails || [];

    const nowIso = new Date().toISOString();
    const defaultDisplayMode = normalizeDisplayMode(
      body.defaultDisplayMode || body.defaultSettings?.displayMode || existing?.defaultDisplayMode
    );
    const defaultSettings = sanitizeDisplaySettings(
      {
        ...(body.defaultSettings || {}),
        displayMode: defaultDisplayMode,
        logoUrl: rawLogo || body.defaultSettings?.logoUrl || existing?.logoUrl || '',
      },
      existing?.defaultSettings || DEFAULT_SMART_DISPLAY_SETTINGS
    );

    const savedMosque: MosqueDisplayProfile = {
      id: mosqueId,
      slug: mosqueId === 'asaka-main' ? 'asaka-main' : finalSlug,
      name,
      city: String(body.city || existing?.city || 'Asaka').trim().slice(0, 120),
      address: String(body.address || existing?.address || '').trim().slice(0, 240),
      timezone,
      logoUrl: rawLogo,
      scheduleId,
      defaultTemplate: VALID_TEMPLATES.has(body.defaultTemplate)
        ? body.defaultTemplate
        : existing?.defaultTemplate || 'tv2_asaka_ziyo_signature',
      defaultDisplayMode,
      defaultLanguage: VALID_LANGUAGES.has(body.defaultLanguage)
        ? body.defaultLanguage
        : existing?.defaultLanguage || 'uz-Latn',
      defaultSettings,
      operatorEmails: access.isSuperAdmin ? operatorEmails : existing?.operatorEmails || [],
      weatherCityKey: String(body.weatherCityKey ?? existing?.weatherCityKey ?? '').trim().slice(0, 120),
      isActive: body.isActive !== false,
      isPrimary: mosqueId === 'asaka-main',
      version: (existing?.version || 0) + 1,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const idx = db.displayMosques.findIndex((m: any) => m.id === mosqueId);
    if (idx >= 0) {
      db.displayMosques[idx] = savedMosque;
    } else {
      db.displayMosques.push(savedMosque);
    }

    // Ensure an isolated schedule exists for this mosque (cloning only core time slots with EMPTY extra fields so nothing is fabricated)
    let createdSchedule: SmartMosqueScheduleProfile | undefined;
    if (!schedules.some((s) => s.id === scheduleId)) {
      const mainSched = getEffectiveMainDisplaySchedule(db, schedules);
      createdSchedule = {
        id: scheduleId,
        mosqueId,
        mosqueName: savedMosque.name,
        location: [savedMosque.city, savedMosque.address].filter(Boolean).join(', ') || savedMosque.city,
        timezone: savedMosque.timezone,
        effectiveDate: nowIso.slice(0, 10),
        validUntil: nowIso.slice(0, 10),
        hijriDate: mainSched.hijriDate || '',
        qiblaAngleDeg: mainSched.qiblaAngleDeg || 241,
        ishraqTime: '',
        jumaTime: '',
        jumaIqamahTime: '',
        khutbahTime: '',
        saharlikTime: '',
        iftorlikTime: '',
        isAdministratorPublished: false,
        sourceScheduleId: scheduleId,
        times: mainSched.times.map((t) => ({
          ...t,
          iqamah: '', // Never fabricate iqamah for a newly created mosque
        })),
        version: 1,
        updatedAt: nowIso,
        updatedBy: (req as any).adminUser?.email || 'admin',
      };
      db.displaySchedules.push(createdSchedule);
    }

    deps.writeDatabase(db);
    await Promise.allSettled([
      deps.serverWriteFirestoreDoc('displayMosques', mosqueId, savedMosque as any),
      createdSchedule
        ? deps.serverWriteFirestoreDoc('displaySchedules', createdSchedule.id, createdSchedule as any)
        : Promise.resolve(),
    ]);

    return res.status(existing ? 200 : 201).json({
      success: true,
      mosque: savedMosque,
      schedule: createdSchedule,
    });
  });

  // Delete non-primary mosque
  router.delete('/api/admin/display/mosques/:mosqueId', deps.requireAdminAuth, async (req: Request, res: Response) => {
    const mosqueId = String(req.params.mosqueId || '').trim();
    if (mosqueId === 'asaka-main') {
      return res.status(400).json({
        success: false,
        error: 'Asosiy «asaka-main» masjid profilini oʻchirib boʻlmaydi.',
      });
    }

    const { db, mosques } = await loadMergedDisplayState(false);
    const access = resolveMosqueAccess(req, mosques);
    if (!access.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Masjid profilini faqat bosh administrator oʻchira oladi.',
      });
    }

    const target = db.displayMosques.find((m: any) => m.id === mosqueId);
    if (!target) {
      return res.status(404).json({ success: false, error: 'Masjid topilmadi.' });
    }

    db.displayMosques = db.displayMosques.filter((m: any) => m.id !== mosqueId);
    deps.writeDatabase(db);
    await deps.serverDeleteFirestoreDoc('displayMosques', mosqueId);

    return res.json({ success: true, deletedId: mosqueId });
  });

  // Create new monitor / display device
  router.post('/api/admin/display/monitors', deps.requireAdminAuth, async (req: Request, res: Response) => {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 160);
    if (!name) {
      return res.status(400).json({ success: false, error: 'Monitor nomi kiritilishi shart.' });
    }

    const { db, mosques, monitors } = await loadMergedDisplayState(false);
    const access = resolveMosqueAccess(req, mosques);

    const requestedMosqueId = String(body.mosqueId || 'asaka-main').trim();
    const targetMosque =
      mosques.find((m) => m.id === requestedMosqueId) ||
      mosques.find((m) => m.id === 'asaka-main')!;

    if (!access.isSuperAdmin && !access.allowedMosqueIds.has(targetMosque.id)) {
      return res.status(403).json({
        success: false,
        error: 'Ruxsat rad etildi: Boshqa masjidga ekran qoʻshib boʻlmaydi.',
      });
    }

    const existingCodes = new Set<string>(monitors.map((m: any) => String(m.pairingCode || '')));
    const nowIso = new Date().toISOString();
    const monitorId = `mon-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const pairingCode = generateSixDigitCode(existingCodes);
    const devicePublicKey = generateDevicePublicKey(targetMosque.slug);
    const displayMode = normalizeDisplayMode(
      body.displayMode || body.settings?.displayMode || targetMosque.defaultDisplayMode
    );
    const settings = sanitizeDisplaySettings(
      { ...(body.settings || {}), displayMode },
      targetMosque.defaultSettings || DEFAULT_SMART_DISPLAY_SETTINGS
    );

    const newMonitor: SmartDisplayMonitor & { tokenHash?: string } = {
      id: monitorId,
      mosqueId: targetMosque.id,
      devicePublicKey,
      name,
      mosqueName: String(body.mosqueName || targetMosque.name).trim().slice(0, 200),
      locationLabel: String(
        body.locationLabel || [targetMosque.city, body.placement].filter(Boolean).join(' · ') || targetMosque.city
      )
        .trim()
        .slice(0, 200),
      placement: String(body.placement || '').trim().slice(0, 120),
      targetResolution: VALID_RESOLUTIONS.has(body.targetResolution) ? body.targetResolution : '1920x1080',
      scheduleId: String(body.scheduleId || targetMosque.scheduleId || 'asaka-main').trim().slice(0, 128),
      pairingCode,
      pairingCodeExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      status: VALID_STATUSES.has(body.status) ? body.status : 'active',
      language: VALID_LANGUAGES.has(body.language) ? body.language : targetMosque.defaultLanguage || 'uz-Latn',
      template: VALID_TEMPLATES.has(body.template) ? body.template : targetMosque.defaultTemplate || 'tv2_asaka_ziyo_signature',
      displayMode,
      settings,
      onlineStatus: 'offline',
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.displayMonitors = [newMonitor, ...db.displayMonitors.filter((m: any) => m.id !== monitorId)];
    deps.writeDatabase(db);

    await deps.serverWriteFirestoreDoc('displayMonitors', monitorId, newMonitor as any);

    return res.status(201).json({
      success: true,
      monitor: { ...newMonitor, tokenHash: undefined },
    });
  });

  // Update monitor settings / mode / mosque / status / pairing code / public key
  router.put(
    '/api/admin/display/monitors/:monitorId',
    deps.requireAdminAuth,
    async (req: Request, res: Response) => {
      const monitorId = String(req.params.monitorId || '').trim();
      const body = req.body || {};
      const { db, mosques } = await loadMergedDisplayState(false);
      const access = resolveMosqueAccess(req, mosques);

      const idx = db.displayMonitors.findIndex((m: any) => m.id === monitorId);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Monitor topilmadi.' });
      }

      const current = db.displayMonitors[idx];
      const currentMosqueId = current.mosqueId || 'asaka-main';
      if (!access.isSuperAdmin && !access.allowedMosqueIds.has(currentMosqueId)) {
        return res.status(403).json({
          success: false,
          error: 'Ruxsat rad etildi: Ushbu monitor boshqa masjidga tegishli.',
        });
      }

      let nextMosqueId = currentMosqueId;
      let nextScheduleId = current.scheduleId;
      let nextMosqueName = current.mosqueName;
      if (body.mosqueId !== undefined && body.mosqueId !== currentMosqueId) {
        const targetMosque = mosques.find((m) => m.id === String(body.mosqueId).trim());
        if (!targetMosque) {
          return res.status(400).json({ success: false, error: 'Tanlangan masjid topilmadi.' });
        }
        if (!access.isSuperAdmin && !access.allowedMosqueIds.has(targetMosque.id)) {
          return res.status(403).json({ success: false, error: 'Boshqa masjidga koʻchirishga ruxsat yoʻq.' });
        }
        nextMosqueId = targetMosque.id;
        nextScheduleId = targetMosque.scheduleId;
        nextMosqueName = targetMosque.name;
      }

      const existingCodes = new Set<string>(
        db.displayMonitors.filter((m: any) => m.id !== monitorId).map((m: any) => String(m.pairingCode || ''))
      );

      const nextPairingCode = body.regeneratePairingCode
        ? generateSixDigitCode(existingCodes)
        : current.pairingCode;

      const targetMosqueObj = mosques.find((m) => m.id === nextMosqueId);
      const nextPublicKey = body.regeneratePublicKey
        ? generateDevicePublicKey(targetMosqueObj?.slug || nextMosqueId)
        : current.devicePublicKey || generateDevicePublicKey(targetMosqueObj?.slug || nextMosqueId);

      const nextDisplayMode =
        body.displayMode !== undefined
          ? normalizeDisplayMode(body.displayMode)
          : body.settings?.displayMode !== undefined
          ? normalizeDisplayMode(body.settings.displayMode)
          : normalizeDisplayMode(current.displayMode || current.settings?.displayMode);

      const nextSettings = sanitizeDisplaySettings(
        {
          ...(current.settings || {}),
          ...(body.settings && typeof body.settings === 'object' ? body.settings : {}),
          displayMode: nextDisplayMode,
        },
        current.settings || DEFAULT_SMART_DISPLAY_SETTINGS
      );

      const updated = {
        ...current,
        mosqueId: nextMosqueId,
        devicePublicKey: nextPublicKey,
        name: body.name !== undefined ? String(body.name).trim().slice(0, 160) || current.name : current.name,
        mosqueName:
          body.mosqueName !== undefined
            ? String(body.mosqueName).trim().slice(0, 200)
            : nextMosqueName,
        locationLabel:
          body.locationLabel !== undefined
            ? String(body.locationLabel).trim().slice(0, 200)
            : current.locationLabel,
        placement:
          body.placement !== undefined
            ? String(body.placement).trim().slice(0, 120)
            : current.placement || '',
        targetResolution: VALID_RESOLUTIONS.has(body.targetResolution)
          ? body.targetResolution
          : current.targetResolution || '1920x1080',
        scheduleId:
          body.scheduleId !== undefined
            ? String(body.scheduleId).trim().slice(0, 128) || nextScheduleId
            : nextScheduleId,
        status: VALID_STATUSES.has(body.status) ? body.status : current.status,
        language: VALID_LANGUAGES.has(body.language) ? body.language : current.language,
        template: VALID_TEMPLATES.has(body.template) ? body.template : current.template,
        displayMode: nextDisplayMode,
        settings: nextSettings,
        pairingCode: nextPairingCode,
        pairingCodeExpiresAt: body.regeneratePairingCode
          ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
          : current.pairingCodeExpiresAt,
        tokenHash: body.status === 'blocked' || body.revokeToken ? '' : current.tokenHash || '',
        version: (typeof current.version === 'number' ? current.version : 1) + 1,
        updatedAt: new Date().toISOString(),
      };

      db.displayMonitors[idx] = updated;
      deps.writeDatabase(db);
      await deps.serverWriteFirestoreDoc('displayMonitors', monitorId, updated);

      return res.json({
        success: true,
        monitor: {
          ...updated,
          tokenHash: undefined,
          onlineStatus: isMonitorOnline(updated.lastHeartbeatAt) ? 'online' : 'offline',
        },
      });
    }
  );

  // Delete monitor
  router.delete(
    '/api/admin/display/monitors/:monitorId',
    deps.requireAdminAuth,
    async (req: Request, res: Response) => {
      const monitorId = String(req.params.monitorId || '').trim();
      const { db, mosques } = await loadMergedDisplayState(false);
      const access = resolveMosqueAccess(req, mosques);

      const target = db.displayMonitors.find((m: any) => m.id === monitorId);
      if (!target) {
        return res.status(404).json({ success: false, error: 'Monitor topilmadi.' });
      }
      if (!access.isSuperAdmin && !access.allowedMosqueIds.has(target.mosqueId || 'asaka-main')) {
        return res.status(403).json({ success: false, error: 'Boshqa masjid monitorini oʻchirishga ruxsat yoʻq.' });
      }

      db.displayMonitors = db.displayMonitors.filter((m: any) => m.id !== monitorId);
      deps.writeDatabase(db);
      await deps.serverDeleteFirestoreDoc('displayMonitors', monitorId);

      return res.json({ success: true, deletedId: monitorId });
    }
  );

  // Create or update Display Schedule (strictly preserves admin-configured values; zero fabrication)
  router.post('/api/admin/display/schedules', deps.requireAdminAuth, async (req: Request, res: Response) => {
    const body = req.body || {};
    if (!Array.isArray(body.times) || body.times.length < 5) {
      return res.status(400).json({
        success: false,
        error: 'Namoz jadvali kamida 5 ta asosiy namoz vaqtini oʻz ichiga olishi shart.',
      });
    }

    const { db, mosques } = await loadMergedDisplayState(false);
    const access = resolveMosqueAccess(req, mosques);
    const scheduleId = String(body.id || `sched-${Date.now().toString(36)}`).trim().replace(/[^a-zA-Z0-9_\-.:]/g, '');
    const existing = db.displaySchedules.find((s: any) => s.id === scheduleId);

    const linkedMosque =
      mosques.find((m) => m.id === body.mosqueId) ||
      mosques.find((m) => m.scheduleId === scheduleId);
    const ownerMosqueId = String(body.mosqueId || existing?.mosqueId || linkedMosque?.id || 'asaka-main').trim();

    if (!access.isSuperAdmin && !access.allowedMosqueIds.has(ownerMosqueId)) {
      return res.status(403).json({
        success: false,
        error: 'Ruxsat rad etildi: Faqat oʻzingizga biriktirilgan masjid jadvalini tahrirlashingiz mumkin.',
      });
    }

    if (
      existing &&
      typeof body.version === 'number' &&
      typeof existing.version === 'number' &&
      body.version < existing.version &&
      !body.forceOverwrite
    ) {
      return res.status(409).json({
        success: false,
        code: 'SCHEDULE_VERSION_CONFLICT',
        error: 'Jadval boshqa qurilmada yangilangan. Avval sahifani yangilab qayta saqlang.',
        serverVersion: existing.version,
      });
    }

    const timezone =
      typeof body.timezone === 'string' && isValidIanaTimezone(body.timezone.trim())
        ? body.timezone.trim()
        : existing?.timezone || linkedMosque?.timezone || 'Asia/Tashkent';

    const nowIso = new Date().toISOString();
    const rawRamadanDay = body.ramadanDay !== undefined && body.ramadanDay !== '' ? Number(body.ramadanDay) : undefined;
    const savedSchedule: SmartMosqueScheduleProfile = {
      id: scheduleId,
      mosqueId: ownerMosqueId,
      mosqueName: String(body.mosqueName || linkedMosque?.name || '«MuhammadSolih Hoji» Jomeʼ Masjidi')
        .trim()
        .slice(0, 200),
      location: String(body.location || existing?.location || 'Asaka shahri, Andijon viloyati').trim().slice(0, 200),
      timezone,
      effectiveDate: String(body.effectiveDate || nowIso.slice(0, 10)).trim().slice(0, 32),
      validUntil: String(body.validUntil || nowIso.slice(0, 10)).trim().slice(0, 32),
      hijriDate: String(body.hijriDate ?? existing?.hijriDate ?? '').trim().slice(0, 120),
      qiblaAngleDeg: Number(body.qiblaAngleDeg) || existing?.qiblaAngleDeg || 241,
      // Strictly preserve exact admin strings (empty '' if unset — NEVER fabricate defaults!)
      ishraqTime: body.ishraqTime !== undefined ? String(body.ishraqTime).trim().slice(0, 16) : existing?.ishraqTime || '',
      jumaTime: body.jumaTime !== undefined ? String(body.jumaTime).trim().slice(0, 16) : existing?.jumaTime || '',
      jumaIqamahTime:
        body.jumaIqamahTime !== undefined ? String(body.jumaIqamahTime).trim().slice(0, 16) : existing?.jumaIqamahTime || '',
      khutbahTime:
        body.khutbahTime !== undefined ? String(body.khutbahTime).trim().slice(0, 16) : existing?.khutbahTime || '',
      saharlikTime:
        body.saharlikTime !== undefined ? String(body.saharlikTime).trim().slice(0, 16) : existing?.saharlikTime || '',
      iftorlikTime:
        body.iftorlikTime !== undefined ? String(body.iftorlikTime).trim().slice(0, 16) : existing?.iftorlikTime || '',
      ramadanDay:
        rawRamadanDay !== undefined && Number.isFinite(rawRamadanDay) && rawRamadanDay >= 1 && rawRamadanDay <= 30
          ? Math.floor(rawRamadanDay)
          : existing?.ramadanDay,
      isAdministratorPublished: Boolean(body.isAdministratorPublished),
      sourceScheduleId: body.sourceScheduleId || scheduleId,
      times: body.times,
      version: (existing?.version || 0) + 1,
      updatedAt: nowIso,
      updatedBy: (req as any).adminUser?.email || 'asakaziyo0@gmail.com',
    };

    const validation = validateDisplaySchedule(savedSchedule);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: validation.warnings[0] || 'Namoz vaqtlari tartibi yoki formati notoʻgʻri.',
        validation,
      });
    }

    const idx = db.displaySchedules.findIndex((s: any) => s.id === scheduleId);
    if (idx >= 0) {
      db.displaySchedules[idx] = savedSchedule;
    } else {
      db.displaySchedules.push(savedSchedule);
    }

    if (scheduleId === 'asaka-main' && body.syncToMainSchedule) {
      db.prayerSchedule = {
        ...db.prayerSchedule,
        date: savedSchedule.effectiveDate,
        hijriDate: savedSchedule.hijriDate || db.prayerSchedule.hijriDate,
        location: savedSchedule.location,
        times: savedSchedule.times,
        isAdministratorPublished: savedSchedule.isAdministratorPublished,
        verifiedAt: nowIso,
      };
      await deps.serverWriteFirestoreDoc('schedules', 'asaka-main', db.prayerSchedule);
    }

    deps.writeDatabase(db);
    await deps.serverWriteFirestoreDoc('displaySchedules', scheduleId, savedSchedule as any);

    return res.json({
      success: true,
      schedule: savedSchedule,
      validation,
    });
  });

  router.delete(
    '/api/admin/display/schedules/:scheduleId',
    deps.requireAdminAuth,
    async (req: Request, res: Response) => {
      const scheduleId = String(req.params.scheduleId || '').trim();
      if (scheduleId === 'asaka-main') {
        return res.status(400).json({
          success: false,
          error: 'Asosiy «asaka-main» namoz jadvalini oʻchirib boʻlmaydi.',
        });
      }
      const { db, mosques } = await loadMergedDisplayState(false);
      const access = resolveMosqueAccess(req, mosques);
      const target = db.displaySchedules.find((s: any) => s.id === scheduleId);
      if (target && !access.isSuperAdmin && !access.allowedMosqueIds.has(target.mosqueId || 'asaka-main')) {
        return res.status(403).json({ success: false, error: 'Boshqa masjid jadvalini oʻchirishga ruxsat yoʻq.' });
      }
      db.displaySchedules = db.displaySchedules.filter((s: any) => s.id !== scheduleId);
      deps.writeDatabase(db);
      await deps.serverDeleteFirestoreDoc('displaySchedules', scheduleId);
      return res.json({ success: true, deletedId: scheduleId });
    }
  );

  // Create or update Display Announcement (strictly isolated per mosqueId)
  router.post(
    '/api/admin/display/announcements',
    deps.requireAdminAuth,
    async (req: Request, res: Response) => {
      const body = req.body || {};
      const title = String(body.title || '').trim().slice(0, 240);
      const textBody = String(body.body || '').trim().slice(0, 1500);
      if (!title || !textBody) {
        return res.status(400).json({ success: false, error: 'Eʼlon sarlavhasi va matni shart.' });
      }

      const { db, mosques } = await loadMergedDisplayState(false);
      const access = resolveMosqueAccess(req, mosques);
      const annId = String(body.id || `dann-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`)
        .trim()
        .replace(/[^a-zA-Z0-9_\-.:]/g, '');
      const existing = db.displayAnnouncements.find((a: any) => a.id === annId);
      const mosqueId = String(body.mosqueId || existing?.mosqueId || 'asaka-main').trim();

      if (!access.isSuperAdmin && !access.allowedMosqueIds.has(mosqueId)) {
        return res.status(403).json({
          success: false,
          error: 'Ruxsat rad etildi: Boshqa masjid uchun eʼlon yaratib boʻlmaydi.',
        });
      }

      const rawMedia = body.mediaUrl ? String(body.mediaUrl).trim().slice(0, 1000) : '';
      if (rawMedia && !isSafeDisplayMediaUrl(rawMedia)) {
        return res.status(400).json({
          success: false,
          error: 'Eʼlon rasm havolasi xavfsiz http(s) yoki mahalliy yoʻl boʻlishi shart.',
        });
      }

      const nowIso = new Date().toISOString();
      const item: DisplayAnnouncementItem = {
        id: annId,
        mosqueId,
        category: VALID_ANNOUNCEMENT_CATEGORIES.has(body.category) ? body.category : existing?.category || 'general',
        title,
        body: textBody,
        translations: body.translations && typeof body.translations === 'object' ? body.translations : undefined,
        priority: VALID_PRIORITIES.has(body.priority) ? body.priority : 'normal',
        mediaUrl: rawMedia || undefined,
        isActive: body.isActive !== false,
        startsAt: body.startsAt ? String(body.startsAt).trim().slice(0, 32) : undefined,
        expiresAt: body.expiresAt ? String(body.expiresAt).trim().slice(0, 32) : undefined,
        displayDurationSec: Math.min(60, Math.max(5, Number(body.displayDurationSec) || 10)),
        monitorIds: Array.isArray(body.monitorIds) ? body.monitorIds.map(String) : undefined,
        version: (existing?.version || 0) + 1,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const idx = db.displayAnnouncements.findIndex((a: any) => a.id === annId);
      if (idx >= 0) {
        db.displayAnnouncements[idx] = item;
      } else {
        db.displayAnnouncements.unshift(item);
      }

      deps.writeDatabase(db);
      await deps.serverWriteFirestoreDoc('displayAnnouncements', annId, item as any);

      return res.json({ success: true, announcement: item });
    }
  );

  router.delete(
    '/api/admin/display/announcements/:announcementId',
    deps.requireAdminAuth,
    async (req: Request, res: Response) => {
      const announcementId = String(req.params.announcementId || '').trim();
      const { db, mosques } = await loadMergedDisplayState(false);
      const access = resolveMosqueAccess(req, mosques);
      const target = db.displayAnnouncements.find((a: any) => a.id === announcementId);
      if (target && !access.isSuperAdmin && !access.allowedMosqueIds.has(target.mosqueId || 'asaka-main')) {
        return res.status(403).json({ success: false, error: 'Boshqa masjid eʼlonini oʻchirishga ruxsat yoʻq.' });
      }
      db.displayAnnouncements = db.displayAnnouncements.filter((a: any) => a.id !== announcementId);
      deps.writeDatabase(db);
      await deps.serverDeleteFirestoreDoc('displayAnnouncements', announcementId);
      return res.json({ success: true, deletedId: announcementId });
    }
  );

  // =========================================================================
  // 2. MONITOR DEVICE RUNTIME API (STRICTLY READ-ONLY / ZERO ADMIN DATA)
  // =========================================================================

  // Public Read-Only Direct Display Endpoint (supports ?device=<devicePublicKey> OR ?mosque=<slugOrId>)
  router.get('/api/display/public', async (req: Request, res: Response) => {
    const deviceKey = String(req.query.device || '').trim().slice(0, 128);
    const mosqueParam = String(req.query.mosque || '').trim().slice(0, 128);

    const { db, mosques, monitors, schedules, announcements } = await loadMergedDisplayState(false);
    const nowIso = new Date().toISOString();

    if (deviceKey) {
      const monitor = monitors.find(
        (m: any) => m.devicePublicKey === deviceKey || m.id === deviceKey
      );
      if (!monitor) {
        return res.status(404).json({
          success: false,
          code: 'DEVICE_NOT_FOUND',
          error: 'Koʻrsatilgan ekran qurilmasi topilmadi.',
        });
      }

      const mosqueId = monitor.mosqueId || 'asaka-main';
      const mosque =
        mosques.find((mq) => mq.id === mosqueId) ||
        mosques.find((mq) => mq.id === 'asaka-main')!;
      const assignedSchedule =
        schedules.find((s) => s.id === monitor.scheduleId) ||
        schedules.find((s) => s.id === mosque.scheduleId) ||
        getEffectiveMainDisplaySchedule(db, schedules);

      const activeAnnouncements = filterAnnouncementsForMosqueAndDevice(
        announcements,
        mosque.id,
        monitor.id
      );

      return res.json({
        success: true,
        mode: 'device',
        monitorStatus: monitor.status || 'active',
        mosque: sanitizeMosqueForPublic(mosque),
        monitor: sanitizeMonitorForDevice(monitor),
        schedule: assignedSchedule,
        announcements: activeAnnouncements,
        serverTimeIso: nowIso,
      });
    }

    if (mosqueParam) {
      const normalizedParam = mosqueParam.toLowerCase();
      const mosque = mosques.find(
        (mq) => mq.id.toLowerCase() === normalizedParam || mq.slug.toLowerCase() === normalizedParam
      );
      if (!mosque) {
        return res.status(404).json({
          success: false,
          code: 'MOSQUE_NOT_FOUND',
          error: 'Koʻrsatilgan masjid ekrani topilmadi.',
        });
      }

      const assignedSchedule =
        schedules.find((s) => s.id === mosque.scheduleId) ||
        getEffectiveMainDisplaySchedule(db, schedules);
      const activeAnnouncements = filterAnnouncementsForMosqueAndDevice(
        announcements,
        mosque.id
      );

      return res.json({
        success: true,
        mode: 'mosque',
        monitorStatus: mosque.isActive !== false ? 'active' : 'disabled',
        mosque: sanitizeMosqueForPublic(mosque),
        monitor: null,
        schedule: assignedSchedule,
        announcements: activeAnnouncements,
        serverTimeIso: nowIso,
      });
    }

    // Default fallback to primary mosque
    const primaryMosque = mosques.find((mq) => mq.id === 'asaka-main')!;
    const mainSchedule = getEffectiveMainDisplaySchedule(db, schedules);
    const primaryAnnouncements = filterAnnouncementsForMosqueAndDevice(
      announcements,
      primaryMosque.id
    );

    return res.json({
      success: true,
      mode: 'preview',
      monitorStatus: 'active',
      mosque: sanitizeMosqueForPublic(primaryMosque),
      monitor: null,
      schedule: mainSchedule,
      announcements: primaryAnnouncements,
      serverTimeIso: nowIso,
    });
  });

  // Public Device Heartbeat (for direct-URL TV devices identified by devicePublicKey)
  router.post('/api/display/device-heartbeat', async (req: Request, res: Response) => {
    const body = req.body || {};
    const devicePublicKey = String(body.devicePublicKey || '').trim().slice(0, 128);
    if (!devicePublicKey) {
      return res.status(400).json({ success: false, error: 'devicePublicKey talab qilinadi.' });
    }

    const { db } = await loadMergedDisplayState(false);
    const idx = db.displayMonitors.findIndex((m: any) => m.devicePublicKey === devicePublicKey);
    if (idx < 0) {
      return res.status(404).json({ success: false, error: 'Qurilma topilmadi.' });
    }

    const monitor = db.displayMonitors[idx];
    const nowIso = new Date().toISOString();
    monitor.lastHeartbeatAt = nowIso;
    monitor.deviceInfo = {
      ...(monitor.deviceInfo || {}),
      resolution: body.resolution ? String(body.resolution).slice(0, 64) : monitor.deviceInfo?.resolution,
      fullscreen: typeof body.fullscreen === 'boolean' ? body.fullscreen : monitor.deviceInfo?.fullscreen,
      wakeLockActive:
        typeof body.wakeLockActive === 'boolean' ? body.wakeLockActive : monitor.deviceInfo?.wakeLockActive,
      currentMode: VALID_DISPLAY_MODES.has(body.currentMode)
        ? body.currentMode
        : monitor.deviceInfo?.currentMode,
    };

    const connId = `conn-${monitor.id}`;
    const connRecord: DisplayConnectionRecord = {
      id: connId,
      monitorId: monitor.id,
      monitorName: monitor.name,
      pairedAt: monitor.pairedAt || nowIso,
      lastHeartbeatAt: nowIso,
      resolution: monitor.deviceInfo.resolution,
      fullscreen: monitor.deviceInfo.fullscreen,
      wakeLockActive: monitor.deviceInfo.wakeLockActive,
      status: monitor.status === 'blocked' ? 'revoked' : 'connected',
    };
    db.displayConnections = [
      connRecord,
      ...db.displayConnections.filter((c: any) => c.id !== connId),
    ].slice(0, 100);

    deps.writeDatabase(db);
    deps.serverWriteFirestoreDoc('displayMonitors', monitor.id, monitor).catch(() => {});

    return res.json({
      success: true,
      status: monitor.status || 'active',
      latestVersion: monitor.version || 1,
      serverTimeIso: nowIso,
    });
  });

  // Pair a TV / Monitor using 6-digit code
  router.post('/api/display/pair', deps.sensitiveActionLimiter, async (req: Request, res: Response) => {
    const body = req.body || {};
    const code = String(body.pairingCode || '').replace(/\D/g, '');
    if (code.length !== 6) {
      return res.status(400).json({
        success: false,
        error: '6 xonali ulash kodi toʻgʻri kiritilishi shart.',
      });
    }

    const { db, mosques, schedules, announcements } = await loadMergedDisplayState(false);
    const monitorIdx = db.displayMonitors.findIndex((m: any) => String(m.pairingCode) === code);
    if (monitorIdx < 0) {
      return res.status(404).json({
        success: false,
        error: 'Ushbu 6 xonali ulash kodi topilmadi yoki muddati tugagan.',
      });
    }

    const monitor = db.displayMonitors[monitorIdx];
    if (monitor.status === 'blocked') {
      return res.status(403).json({
        success: false,
        error: 'Ushbu monitor maʼmuriyat tomonidan bloklangan.',
      });
    }

    const nowIso = new Date().toISOString();
    const monitorToken = issueDisplayMonitorToken(monitor.id, deps.sessionSecret);
    const tokenHash = hashToken(monitorToken);

    const deviceInfo = {
      resolution: String(body.deviceInfo?.resolution || '1920x1080').slice(0, 64),
      userAgent: String(body.deviceInfo?.userAgent || req.headers['user-agent'] || '').slice(0, 160),
      fullscreen: Boolean(body.deviceInfo?.fullscreen),
      wakeLockActive: Boolean(body.deviceInfo?.wakeLockActive),
    };

    const updatedMonitor = {
      ...monitor,
      tokenHash,
      pairedAt: nowIso,
      lastHeartbeatAt: nowIso,
      lastSyncAt: nowIso,
      deviceInfo,
      version: (monitor.version || 1) + 1,
      updatedAt: nowIso,
    };
    db.displayMonitors[monitorIdx] = updatedMonitor;

    const connId = `conn-${monitor.id}`;
    const connRecord: DisplayConnectionRecord = {
      id: connId,
      monitorId: monitor.id,
      monitorName: monitor.name,
      pairedAt: nowIso,
      lastHeartbeatAt: nowIso,
      resolution: deviceInfo.resolution,
      fullscreen: deviceInfo.fullscreen,
      wakeLockActive: deviceInfo.wakeLockActive,
      status: 'connected',
    };

    db.displayConnections = [
      connRecord,
      ...db.displayConnections.filter((c: any) => c.id !== connId),
    ].slice(0, 100);
    deps.writeDatabase(db);

    await Promise.allSettled([
      deps.serverWriteFirestoreDoc('displayMonitors', monitor.id, updatedMonitor),
      deps.serverWriteFirestoreDoc('displayConnections', connId, connRecord as any),
    ]);

    const mosqueId = updatedMonitor.mosqueId || 'asaka-main';
    const mosque =
      mosques.find((mq) => mq.id === mosqueId) ||
      mosques.find((mq) => mq.id === 'asaka-main')!;

    const assignedSchedule =
      schedules.find((s) => s.id === updatedMonitor.scheduleId) ||
      schedules.find((s) => s.id === mosque.scheduleId) ||
      getEffectiveMainDisplaySchedule(db, schedules);

    const activeAnnouncements = filterAnnouncementsForMosqueAndDevice(
      announcements,
      mosque.id,
      updatedMonitor.id
    );

    return res.json({
      success: true,
      monitorToken,
      pairedAt: nowIso,
      mosque: sanitizeMosqueForPublic(mosque),
      monitor: sanitizeMonitorForDevice(updatedMonitor),
      schedule: assignedSchedule,
      announcements: activeAnnouncements,
      serverTimeIso: nowIso,
    });
  });

  // Sync latest schedule, settings, and announcements for a paired monitor or public preview
  router.get('/api/display/sync', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const isPreview = req.query.preview === '1' || !bearerToken;

    const { db, mosques, schedules, announcements } = await loadMergedDisplayState(false);
    const nowIso = new Date().toISOString();

    if (bearerToken) {
      const verified = verifyDisplayMonitorToken(bearerToken, deps.sessionSecret);
      if (!verified) {
        return res.status(401).json({
          success: false,
          code: 'MONITOR_REVOKED',
          error: 'Monitor tokeni yaroqsiz.',
        });
      }

      const monitorIdx = db.displayMonitors.findIndex((m: any) => m.id === verified.monitorId);
      if (monitorIdx < 0) {
        return res.status(404).json({
          success: false,
          code: 'MONITOR_NOT_FOUND',
          error: 'Monitor roʻyxatdan oʻchirilgan.',
        });
      }

      const monitor = db.displayMonitors[monitorIdx];
      const expectedHash = hashToken(bearerToken);
      if (monitor.tokenHash && !safeCompareHex(monitor.tokenHash, expectedHash)) {
        return res.status(403).json({
          success: false,
          code: 'MONITOR_REVOKED',
          error: 'Monitor ulanishi qayta tiklanishi kerak.',
        });
      }

      monitor.lastSyncAt = nowIso;
      deps.writeDatabase(db);

      const mosqueId = monitor.mosqueId || 'asaka-main';
      const mosque =
        mosques.find((mq) => mq.id === mosqueId) ||
        mosques.find((mq) => mq.id === 'asaka-main')!;

      const assignedSchedule =
        schedules.find((s) => s.id === monitor.scheduleId) ||
        schedules.find((s) => s.id === mosque.scheduleId) ||
        getEffectiveMainDisplaySchedule(db, schedules);

      const activeAnnouncements = filterAnnouncementsForMosqueAndDevice(
        announcements,
        mosque.id,
        monitor.id
      );

      return res.json({
        success: true,
        mode: 'paired',
        monitorStatus: monitor.status || 'active',
        mosque: sanitizeMosqueForPublic(mosque),
        monitor: sanitizeMonitorForDevice(monitor),
        schedule: assignedSchedule,
        announcements: activeAnnouncements,
        serverTimeIso: nowIso,
      });
    }

    if (isPreview) {
      const primaryMosque = mosques.find((mq) => mq.id === 'asaka-main')!;
      const mainSchedule = getEffectiveMainDisplaySchedule(db, schedules);
      const activeAnnouncements = filterAnnouncementsForMosqueAndDevice(
        announcements,
        primaryMosque.id
      );
      return res.json({
        success: true,
        mode: 'preview',
        monitorStatus: 'active',
        mosque: sanitizeMosqueForPublic(primaryMosque),
        monitor: null,
        schedule: mainSchedule,
        announcements: activeAnnouncements,
        serverTimeIso: nowIso,
      });
    }

    return res.status(401).json({ success: false, error: 'Monitor autentifikatsiyasi talab qilinadi.' });
  });

  // Live Monitor Heartbeat Telemetry (paired bearer token)
  router.post('/api/display/heartbeat', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = verifyDisplayMonitorToken(bearerToken, deps.sessionSecret);
    if (!verified) {
      return res.status(401).json({ success: false, error: 'Monitor tokeni notoʻgʻri.' });
    }

    const { db } = await loadMergedDisplayState(false);
    const idx = db.displayMonitors.findIndex((m: any) => m.id === verified.monitorId);
    if (idx < 0) {
      return res.status(404).json({ success: false, error: 'Monitor topilmadi.' });
    }

    const monitor = db.displayMonitors[idx];
    const expectedHash = hashToken(bearerToken);
    if (monitor.tokenHash && !safeCompareHex(monitor.tokenHash, expectedHash)) {
      return res.status(403).json({ success: false, status: 'blocked', error: 'Token bekor qilingan.' });
    }

    const nowIso = new Date().toISOString();
    const body = req.body || {};
    monitor.lastHeartbeatAt = nowIso;
    monitor.deviceInfo = {
      ...(monitor.deviceInfo || {}),
      resolution: body.resolution ? String(body.resolution).slice(0, 64) : monitor.deviceInfo?.resolution,
      fullscreen: typeof body.fullscreen === 'boolean' ? body.fullscreen : monitor.deviceInfo?.fullscreen,
      wakeLockActive:
        typeof body.wakeLockActive === 'boolean'
          ? body.wakeLockActive
          : monitor.deviceInfo?.wakeLockActive,
      currentMode: VALID_DISPLAY_MODES.has(body.currentMode)
        ? body.currentMode
        : monitor.deviceInfo?.currentMode,
    };

    const connId = `conn-${monitor.id}`;
    const connIdx = db.displayConnections.findIndex((c: any) => c.id === connId);
    if (connIdx >= 0) {
      db.displayConnections[connIdx] = {
        ...db.displayConnections[connIdx],
        lastHeartbeatAt: nowIso,
        resolution: monitor.deviceInfo.resolution,
        fullscreen: monitor.deviceInfo.fullscreen,
        wakeLockActive: monitor.deviceInfo.wakeLockActive,
        status: monitor.status === 'blocked' ? 'revoked' : 'connected',
      };
    }

    deps.writeDatabase(db);
    deps.serverWriteFirestoreDoc('displayMonitors', monitor.id, monitor).catch(() => {});

    return res.json({
      success: true,
      status: monitor.status || 'active',
      latestVersion: monitor.version || 1,
      serverTimeIso: nowIso,
    });
  });

  return router;
}
