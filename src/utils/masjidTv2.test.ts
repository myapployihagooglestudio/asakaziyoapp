/**
 * ASAKA ZIYO — MASJID TV 2.0 + MULTI-MOSQUE + MULTI-DISPLAY DEVICE MANAGEMENT
 * Comprehensive Automated Verification Suite
 */

import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  ALL_CANONICAL_DISPLAY_PROFILE_IDS,
  ALL_DISPLAY_MODE_IDS,
  MASJID_TV2_PROFILE_IDS,
  ORIGINAL_DISPLAY_PROFILE_IDS,
  PHASE2_PREMIUM_PROFILE_IDS,
  buildDisplayScheduleFromMainSchedule,
  computeSmartDisplayTimeline,
  isMasjidTv2Profile,
  isSafeDisplayMediaUrl,
  normalizeDisplayMode,
  normalizeDisplayTemplate,
  validateDisplaySchedule,
} from './smartMosqueDisplayEngine';
import { computeDisplayLayoutProfile } from './smartMosqueResponsiveEngine';
import { DISPLAY_SUPPORTED_LOCALES, getDisplayLocaleBundle } from './smartMosqueDisplayI18n';
import { DISPLAY_PROFILE_THEMES } from '../components/features/tv/display/displayProfiles';
import { createSmartMosqueDisplayRouter } from '../../server/smartMosqueDisplayRouter';
import { PrayerSchedule } from '../types';

const BASE_MAIN_SCHEDULE: PrayerSchedule = {
  date: '2026-04-10',
  formattedDateUz: '10-aprel 2026',
  hijriDate: '22 Shavvol 1447',
  location: 'Asaka tumani, Andijon viloyati',
  qiblaAngleDeg: 244,
  timezone: 'Asia/Tashkent',
  disclaimer: 'Masjid administratsiyasi tomonidan tasdiqlangan.',
  isAdministratorPublished: true,
  times: [
    { id: 'tahajjud', key: 'tahajjud', nameUz: 'Tahajjud', nameAr: '', time: '03:15', descriptionUz: 'Tungi namoz' },
    { id: 'subh', key: 'subh', nameUz: 'Subh', nameAr: '', time: '04:00', descriptionUz: 'Tong otishi' },
    { id: 'bomdod', key: 'bomdod', nameUz: 'Bomdod', nameAr: '', time: '04:45', iqamahTime: '05:05', descriptionUz: 'Bomdod namozi' },
    { id: 'quyosh', key: 'quyosh', nameUz: 'Quyosh', nameAr: '', time: '05:55', descriptionUz: 'Quyosh chiqishi' },
    { id: 'peshin', key: 'peshin', nameUz: 'Peshin', nameAr: '', time: '12:30', iqamahTime: '12:45', descriptionUz: 'Peshin namozi' },
    { id: 'asr', key: 'asr', nameUz: 'Asr', nameAr: '', time: '16:40', iqamahTime: '16:55', descriptionUz: 'Asr namozi' },
    { id: 'shom', key: 'shom', nameUz: 'Shom', nameAr: '', time: '18:55', iqamahTime: '19:02', descriptionUz: 'Shom namozi' },
    { id: 'xufton', key: 'xufton', nameUz: 'Xufton', nameAr: '', time: '20:20', iqamahTime: '20:35', descriptionUz: 'Xufton namozi' },
  ],
};

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  };

  console.log('\n=== ASAKA ZIYO MASJID TV 2.0 TEST SUITE ===');

  // 1. Existing 11 profiles preserved + 10 new Masjid TV 2.0 designs registered
  await test('Preserves all 11 existing profiles and registers 10 new Masjid TV 2.0 designs (21 total)', () => {
    assert.equal(ORIGINAL_DISPLAY_PROFILE_IDS.length, 4);
    assert.equal(PHASE2_PREMIUM_PROFILE_IDS.length, 6);
    assert.equal(MASJID_TV2_PROFILE_IDS.length, 10);
    assert.equal(ALL_CANONICAL_DISPLAY_PROFILE_IDS.length, 21);

    for (const id of MASJID_TV2_PROFILE_IDS) {
      assert.equal(isMasjidTv2Profile(id), true, `Expected ${id} to be tv2 profile`);
      assert.equal(normalizeDisplayTemplate(id), id);
      assert.ok(DISPLAY_PROFILE_THEMES[id], `Missing DisplayProfileTheme for ${id}`);
    }
    assert.equal(isMasjidTv2Profile('royal_ivory'), false);
    assert.equal(isMasjidTv2Profile('masjid_al_nabawi'), false);
    assert.equal(normalizeDisplayTemplate('masjid_namoz_tablosa_uz_cyrl'), 'masjid_namoz_tablosa_uz_cyrl');
  });

  // 2. All 10 Display Modes + full 5-language localization coverage
  await test('All 10 display modes and 21 designs localized across all 5 official languages', () => {
    assert.equal(ALL_DISPLAY_MODE_IDS.length, 10);
    for (const mode of ALL_DISPLAY_MODE_IDS) {
      assert.equal(normalizeDisplayMode(mode), mode);
    }
    assert.equal(normalizeDisplayMode('unknown_mode_xyz'), 'classic_prayer_board');

    for (const locale of DISPLAY_SUPPORTED_LOCALES) {
      const bundle = getDisplayLocaleBundle(locale);
      for (const pid of ALL_CANONICAL_DISPLAY_PROFILE_IDS) {
        assert.ok(bundle.templates[pid], `Missing template label for ${pid} in ${locale}`);
        assert.ok(bundle.admin.profileDescriptions[pid], `Missing description for ${pid} in ${locale}`);
      }
      for (const mode of ALL_DISPLAY_MODE_IDS) {
        assert.ok(bundle.displayModes[mode], `Missing display mode label for ${mode} in ${locale}`);
      }
    }
  });

  // 3. Timezone accuracy, isPrayerTimeNow, explicit-only Iqamah (zero fabrication)
  await test('Computes accurate timezone-aware countdowns, isPrayerTimeNow, and never fabricates missing Iqamah', () => {
    const schedTashkent = buildDisplayScheduleFromMainSchedule(BASE_MAIN_SCHEDULE, {
      timezone: 'Asia/Tashkent',
    });
    // 12:30:05 Asia/Tashkent = 07:30:05 UTC
    const atPeshinAzan = new Date('2026-04-10T07:30:05.000Z');
    const tlAzan = computeSmartDisplayTimeline(schedTashkent, atPeshinAzan);
    assert.equal(tlAzan.isPrayerTimeNow, true);
    assert.equal(tlAzan.hasExplicitIqamah, true);
    assert.equal(tlAzan.isBetweenAzanAndIqamah, true);
    assert.equal(tlAzan.iqamahTime, '12:45');

    // Same instant in Europe/Istanbul (UTC+3 = 10:30:05) -> next Azan is Peshin (12:30)
    const schedIstanbul = {
      ...schedTashkent,
      timezone: 'Europe/Istanbul',
    };
    const tlIstanbul = computeSmartDisplayTimeline(schedIstanbul, atPeshinAzan);
    assert.equal(tlIstanbul.clock.hours, 10);
    // 2026-04-10 is Friday, so Juma replaces Peshin
    assert.equal(tlIstanbul.nextAzanKey, 'juma');
    assert.equal(tlIstanbul.isPrayerTimeNow, false);
    // On Thursday 2026-04-09 10:30 Istanbul (07:30 UTC), next prayer is Peshin
    const tlThursday = computeSmartDisplayTimeline(schedIstanbul, new Date('2026-04-09T07:30:05.000Z'));
    assert.equal(tlThursday.nextAzanKey, 'peshin');

    // Strip all Iqamah values -> hasExplicitIqamah MUST be false (never auto-calculated)
    const schedNoIqamah = {
      ...schedTashkent,
      jumaIqamahTime: '',
      times: schedTashkent.times.map((t) => ({ ...t, iqamahTime: '' })),
    };
    const tlNoIq = computeSmartDisplayTimeline(schedNoIqamah, atPeshinAzan);
    assert.equal(tlNoIq.hasExplicitIqamah, false);
    assert.equal(tlNoIq.isBetweenAzanAndIqamah, false);

    // Midnight rollover (23:50 Asia/Tashkent = 18:50 UTC) -> next prayer is tomorrow's Bomdod
    const lateNight = new Date('2026-04-10T18:50:00.000Z');
    const tlNight = computeSmartDisplayTimeline(schedTashkent, lateNight);
    assert.equal(tlNight.isNextAzanTomorrow, true);
    assert.equal(tlNight.nextAzanKey, 'bomdod');
  });

  // 4. URL Safety Guard
  await test('Rejects unsafe media/logo URLs (javascript:, data:, file:) and allows https://', () => {
    assert.equal(isSafeDisplayMediaUrl('https://cdn.example.com/logo.png'), true);
    assert.equal(isSafeDisplayMediaUrl('/assets/logo.png'), true);
    assert.equal(isSafeDisplayMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeDisplayMediaUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeDisplayMediaUrl('file:///etc/passwd'), false);
  });

  // 5. Responsive Layout Engine across TV/LED/Portrait/Tablet/Mobile screens
  await test('Adapts responsive layout accurately across FHD, 4K, 16:10, 9:16 Portrait, Tablet, and Mobile', () => {
    const fhd = computeDisplayLayoutProfile(1920, 1080, 1, 'auto');
    assert.equal(fhd.orientation, 'landscape');
    assert.equal(fhd.deviceTier, 'tv_fhd');

    const uhd = computeDisplayLayoutProfile(3840, 2160, 2, 'auto');
    assert.equal(uhd.is4KOrHigher, true);
    assert.equal(uhd.deviceTier, 'tv_4k_8k');

    const wide1610 = computeDisplayLayoutProfile(1920, 1200, 1, 'auto');
    assert.equal(wide1610.aspectCategory, 'landscape_16_10');

    const portraitTv = computeDisplayLayoutProfile(1080, 1920, 1, 'auto');
    assert.equal(portraitTv.isPortrait, true);
    assert.equal(portraitTv.deviceTier, 'portrait_tv');

    const tablet = computeDisplayLayoutProfile(768, 1024, 2, 'auto');
    assert.equal(tablet.deviceTier, 'tablet_portrait');

    const phone = computeDisplayLayoutProfile(390, 844, 3, 'auto');
    assert.equal(phone.isMobile, true);
    assert.equal(phone.deviceTier, 'mobile_portrait');
  });

  // 6. Live Express Router Integration Tests: Multi-Mosque (10 Mosques), Multi-Device Fleet, Security & RBAC
  let dbState: any = {
    prayerSchedule: BASE_MAIN_SCHEDULE,
    displayMosques: [],
    displayMonitors: [],
    displaySchedules: [],
    displayAnnouncements: [],
    displayConnections: [],
  };

  const app = express();
  app.use(express.json());

  const router = createSmartMosqueDisplayRouter({
    requireAdminAuth: (req: any, res, next) => {
      const auth = String(req.headers.authorization || '');
      if (auth === 'Bearer super-admin-token') {
        req.adminUser = {
          uid: 'u-super',
          username: 'superadmin',
          email: 'super@asakaziyo.uz',
          role: 'super_admin',
          isActive: true,
        };
        return next();
      }
      if (auth === 'Bearer mosque1-operator-token') {
        req.adminUser = {
          uid: 'u-op1',
          username: 'imam_masjid_1',
          email: 'imam1@mosque.uz',
          role: 'mosque_operator',
          isActive: true,
        };
        return next();
      }
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    },
    sensitiveActionLimiter: (_req, _res, next) => next(),
    sessionSecret: 'test-session-secret-masjid-tv-2',
    readDatabase: () => dbState,
    writeDatabase: (nextData) => {
      dbState = nextData;
      return true;
    },
    serverWriteFirestoreDoc: async (_c, id) => ({ success: true, path: id }),
    serverDeleteFirestoreDoc: async (_c, id) => ({ success: true, path: id }),
    serverReadFirestoreCollection: async () => [],
  });

  app.use(router);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const api = async (
    path: string,
    options?: { method?: string; token?: string; body?: any }
  ): Promise<{ status: number; json: any }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options?.token) headers.Authorization = `Bearer ${options.token}`;
    const resp = await fetch(`${baseUrl}${path}`, {
      method: options?.method || 'GET',
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = await resp.json().catch(() => ({}));
    return { status: resp.status, json };
  };

  try {
    await test('Blocks unauthenticated admin API requests with 401', async () => {
      const r = await api('/api/admin/display/mosques', {
        method: 'POST',
        body: { name: 'Unauthorized Mosque' },
      });
      assert.equal(r.status, 401);
    });

    const createdMosques: any[] = [];
    await test('Creates 10 independent mosques with isolated schedules and unique slugs', async () => {
      for (let i = 1; i <= 10; i++) {
        const res = await api('/api/admin/display/mosques', {
          method: 'POST',
          token: 'super-admin-token',
          body: {
            name: `Masjid Test #${i}`,
            slug: `mosque-test-${i}`,
            city: i % 2 === 0 ? 'Toshkent' : 'Andijon',
            timezone: i === 2 ? 'Europe/Istanbul' : 'Asia/Tashkent',
            defaultTemplate: MASJID_TV2_PROFILE_IDS[(i - 1) % 10],
            defaultDisplayMode: ALL_DISPLAY_MODE_IDS[(i - 1) % 10],
            operatorEmails: i === 1 ? ['imam1@mosque.uz'] : [`imam${i}@mosque.uz`],
          },
        });
        assert.ok(res.status === 200 || res.status === 201, `Failed creating mosque #${i}: ${JSON.stringify(res.json)}`);
        assert.equal(res.json.success, true);
        createdMosques.push(res.json.mosque);
      }
      assert.equal(createdMosques.length, 10);

      const ov = await api('/api/admin/display/overview', { token: 'super-admin-token' });
      assert.equal(ov.status, 200);
      assert.ok(ov.json.data.mosques.length >= 11, 'Expected primary asaka-main + 10 created mosques');
    });

    await test('Strictly isolates schedules and announcements across mosques (zero cross-mosque bleed)', async () => {
      const m1 = createdMosques[0];
      const m2 = createdMosques[1];

      // Customize Mosque 1 Bomdod to 04:11 and Mosque 2 Bomdod to 05:22
      const ov = await api('/api/admin/display/overview', { token: 'super-admin-token' });
      const sched1 = ov.json.data.schedules.find((s: any) => s.id === m1.scheduleId);
      const sched2 = ov.json.data.schedules.find((s: any) => s.id === m2.scheduleId);
      assert.ok(sched1 && sched2);

      const save1 = await api('/api/admin/display/schedules', {
        method: 'POST',
        token: 'super-admin-token',
        body: {
          ...sched1,
          ishraqTime: '', // Must NOT be auto-filled
          khutbahTime: '12:40',
          times: sched1.times.map((t: any) => (t.key === 'bomdod' ? { ...t, time: '04:11' } : t)),
        },
      });
      assert.equal(save1.status, 200);
      assert.equal(save1.json.schedule.ishraqTime, '', 'Unset ishraqTime must stay empty');
      assert.equal(save1.json.schedule.khutbahTime, '12:40');

      const save2 = await api('/api/admin/display/schedules', {
        method: 'POST',
        token: 'super-admin-token',
        body: {
          ...sched2,
          times: sched2.times.map((t: any) =>
            t.key === 'bomdod' ? { ...t, time: '05:22', iqamahTime: '05:40' } : t
          ),
        },
      });
      assert.equal(save2.status, 200);

      // Add Mosque 1 exclusive announcement & Mosque 2 exclusive announcement
      const ann1 = await api('/api/admin/display/announcements', {
        method: 'POST',
        token: 'super-admin-token',
        body: {
          mosqueId: m1.id,
          category: 'juma',
          title: 'Mosque 1 Exclusive Notice',
          body: 'Only for Mosque 1 screens',
          isActive: true,
        },
      });
      assert.ok(ann1.status === 200 || ann1.status === 201);

      const ann2 = await api('/api/admin/display/announcements', {
        method: 'POST',
        token: 'super-admin-token',
        body: {
          mosqueId: m2.id,
          category: 'charity',
          title: 'Mosque 2 Exclusive Notice',
          body: 'Only for Mosque 2 screens',
          isActive: true,
        },
      });
      assert.ok(ann2.status === 200 || ann2.status === 201);

      // Fetch public TV display payloads for Mosque 1 and Mosque 2
      const pub1 = await api(`/api/display/public?mosque=${encodeURIComponent(m1.slug)}`);
      const pub2 = await api(`/api/display/public?mosque=${encodeURIComponent(m2.slug)}`);
      assert.equal(pub1.status, 200);
      assert.equal(pub2.status, 200);

      const bomdod1 = pub1.json.schedule.times.find((t: any) => t.key === 'bomdod')?.time;
      const bomdod2 = pub2.json.schedule.times.find((t: any) => t.key === 'bomdod')?.time;
      assert.equal(bomdod1, '04:11');
      assert.equal(bomdod2, '05:22');

      assert.equal(pub1.json.announcements.length, 1);
      assert.equal(pub1.json.announcements[0].title, 'Mosque 1 Exclusive Notice');
      assert.equal(pub2.json.announcements.length, 1);
      assert.equal(pub2.json.announcements[0].title, 'Mosque 2 Exclusive Notice');

      // Security check: public payload MUST NEVER expose operatorEmails
      assert.equal((pub1.json.mosque.operatorEmails || []).length, 0);
    });

    await test('Multi-Display Device Management: 4 independent screens share 1 mosque schedule with unique designs/modes/URLs + heartbeat + block', async () => {
      const m1 = createdMosques[0];
      const configs = [
        {
          name: 'Main Hall 4K TV',
          placement: 'Asosiy namozxona',
          targetResolution: '3840x2160',
          template: 'tv2_al_masjid_an_nabawi',
          displayMode: 'classic_prayer_board',
        },
        {
          name: 'Womens Hall Vertical LED',
          placement: 'Ayollar namozxonasi',
          targetResolution: '1080x1920',
          template: 'tv2_minimal_emerald',
          displayMode: 'jamaat_iqamah_board',
        },
        {
          name: 'Entrance Notice Board',
          placement: 'Masjid kirish qismi',
          targetResolution: '1920x1080',
          template: 'tv2_ivory_architecture',
          displayMode: 'announcements_display',
        },
        {
          name: 'Corridor LED Countdown',
          placement: 'Yoʻlak LED',
          targetResolution: '1920x1200',
          template: 'tv2_modern_digital_led',
          displayMode: 'countdown_display',
        },
      ];

      const devices: any[] = [];
      for (const cfg of configs) {
        const res = await api('/api/admin/display/monitors', {
          method: 'POST',
          token: 'super-admin-token',
          body: {
            mosqueId: m1.id,
            mosqueName: m1.name,
            locationLabel: cfg.placement,
            scheduleId: m1.scheduleId,
            language: 'uz-Latn',
            ...cfg,
          },
        });
        assert.ok(res.status === 200 || res.status === 201);
        assert.ok(res.json.monitor.devicePublicKey, 'Device must receive unique devicePublicKey');
        devices.push(res.json.monitor);
      }

      // Verify all 4 devices have distinct public URL keys, independent designs/modes, yet identical shared schedule
      const uniqueKeys = new Set(devices.map((d) => d.devicePublicKey));
      assert.equal(uniqueKeys.size, 4);

      for (let i = 0; i < devices.length; i++) {
        const dev = devices[i];
        const pub = await api(`/api/display/public?device=${encodeURIComponent(dev.devicePublicKey)}`);
        assert.equal(pub.status, 200);
        assert.equal(pub.json.mode, 'device');
        assert.equal(pub.json.monitor.template, configs[i].template);
        assert.equal(pub.json.monitor.displayMode, configs[i].displayMode);
        assert.equal(pub.json.monitor.pairingCode || '', '', 'Public endpoint must strip pairingCode');
        assert.equal(pub.json.monitor.tokenHash || '', '', 'Public endpoint must strip tokenHash');
        const bomdod = pub.json.schedule.times.find((t: any) => t.key === 'bomdod')?.time;
        assert.equal(bomdod, '04:11', 'All 4 devices must share Mosque 1 verified schedule');
      }

      // Heartbeat marks device online
      const hb = await api('/api/display/device-heartbeat', {
        method: 'POST',
        body: {
          devicePublicKey: devices[0].devicePublicKey,
          resolution: '3840x2160',
          fullscreen: true,
          wakeLockActive: true,
        },
      });
      assert.equal(hb.status, 200);
      assert.equal(hb.json.status, 'active');

      // Blocking device immediately reflects on public device endpoint
      const blk = await api(`/api/admin/display/monitors/${devices[1].id}`, {
        method: 'PUT',
        token: 'super-admin-token',
        body: { status: 'blocked' },
      });
      assert.equal(blk.status, 200);

      const pubBlocked = await api(
        `/api/display/public?device=${encodeURIComponent(devices[1].devicePublicKey)}`
      );
      assert.equal(pubBlocked.status, 200);
      assert.equal(pubBlocked.json.monitorStatus, 'blocked');
    });

    await test('Enforces Mosque Operator RBAC: allows assigned mosque (200) and blocks other mosque (403)', async () => {
      const m1 = createdMosques[0];
      const m2 = createdMosques[1];

      // Operator 1 creates announcement for Mosque 1 -> allowed
      const okRes = await api('/api/admin/display/announcements', {
        method: 'POST',
        token: 'mosque1-operator-token',
        body: {
          mosqueId: m1.id,
          title: 'Operator 1 Notice',
          body: 'Allowed for Mosque 1',
        },
      });
      assert.ok(okRes.status === 200 || okRes.status === 201);

      // Operator 1 attempts to post announcement to Mosque 2 -> 403 Forbidden
      const forbiddenRes = await api('/api/admin/display/announcements', {
        method: 'POST',
        token: 'mosque1-operator-token',
        body: {
          mosqueId: m2.id,
          title: 'Cross Mosque Intrusion',
          body: 'Must be blocked',
        },
      });
      assert.equal(forbiddenRes.status, 403);

      // Operator 1 attempts to save javascript: logoUrl -> 400 Bad Request
      const xssRes = await api('/api/admin/display/mosques', {
        method: 'POST',
        token: 'mosque1-operator-token',
        body: {
          id: m1.id,
          name: m1.name,
          logoUrl: 'javascript:alert(1)',
        },
      });
      assert.equal(xssRes.status, 400);
    });

    await test('Schedule validation passes cleanly on confirmed schedule', () => {
      const sched = buildDisplayScheduleFromMainSchedule(BASE_MAIN_SCHEDULE);
      const v = validateDisplaySchedule(sched);
      assert.equal(v.isValid, true);
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\nALL ${passed} MASJID TV 2.0 TESTS PASSED SUCCESSFULLY.\n`);
}

runTests().catch((err) => {
  console.error('MASJID TV 2.0 TEST SUITE FAILED:', err);
  process.exit(1);
});
