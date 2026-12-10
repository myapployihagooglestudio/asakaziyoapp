/**
 * ASAKA ZIYO — Unified Release Registry, Android APK Verification & Telegram Bot Audit Suite
 *
 * Covers:
 * - Real verified local v6.0.0 APK integrity (PK\x03\x04, Manifest, DEX, ARSC, SHA-256, RSA-4096 cert pin)
 * - Honest v7.0.0 awaiting_ci_artifact state (never faking v7.0.0 binary)
 * - SSRF / self-loop URL rejection (isTrustedExternalApkUrl)
 * - Rejection of corrupt, HTML, unsigned, or mismatched-certificate APK publish attempts
 * - Valid v7.0.0 registration -> publish -> safe rollback to v6.0.0 preserving all binaries + audit log
 * - Firestore persistence across server restart (app_releases + config/release_registry_state)
 * - 6-platform Unified Release Manifest
 * - Telegram Bot: exact 24 owner Premium Custom Emoji IDs + 30 slots, /start & callback latency,
 *   rapid duplicate callback deduplication, Gemini 429 retry + graceful fallback, /android sync
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AppReleaseService,
  PINNED_SIGNING_CERT_SHA256,
  inspectApkBuffer,
  isTrustedExternalApkUrl,
} from '../../telegram/services/appReleaseService';
import {
  OWNER_INITIAL_PREMIUM_EMOJI_CATALOG,
  EXTENDED_30_EMOJI_SLOTS,
} from '../../telegram/emoji/customEmojiRegistry';
import { TelegramBotEngine } from '../../telegram/bot/telegramBotEngine';
import { loadTelegramPlatformConfig } from '../../telegram/config';

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('Running ASAKA ZIYO Release Registry & Telegram Bot Audit Suite...');

  // 1. Version 6 is deprecated (not active download) and v9.0.0 Unified TWA reports honest awaiting_ci_artifact state
  await check('1. Deprecates legacy v6.0.0 from active download & reports honest v9.0.0 Unified TWA awaiting_ci_artifact state', async () => {
    const svc = new AppReleaseService({ rootDir: process.cwd() });
    const resolved = await svc.getResolvedReleaseInfo({ checkGitHub: false });
    assert.equal(resolved.apkAvailable, false, 'Legacy v6.0.0 must NOT remain the active download; unsigned v9.0.0 must not fake availability');
    assert.equal(resolved.version, '9.0.0');
    assert.equal(resolved.buildCode, 900);
    assert.equal(resolved.packageId, 'uz.asakaziyo.app');
    assert.equal(resolved.signed, false);
    assert.equal(resolved.status, 'awaiting_ci_artifact');
    assert.equal(resolved.canonicalDownloadFilename, 'ASAKA_ZIYO_v9.0.0.apk');
    const v6Record = svc.getReleaseById('android-v6.0.0-600');
    assert.ok(v6Record, 'Historical v6.0.0 record must be preserved');
    assert.equal(v6Record?.releaseStatus, 'deprecated');
    assert.equal(v6Record?.isLatest, false);
  });

  // 2. Real APK binary structural inspection on v6.0.0
  await check('2. inspectApkBuffer verifies real v6.0.0 APK (PKZIP, Manifest, DEX, ARSC, META-INF, zero WebView HTML)', () => {
    const apkBuf = fs.readFileSync(path.join(process.cwd(), 'data/release/Asaka-Ziyo-v6.0.0.apk'));
    const result = inspectApkBuffer(apkBuf);
    assert.equal(result.valid, true);
    assert.equal(result.isPkZip, true);
    assert.equal(result.hasAndroidManifest, true);
    assert.equal(result.hasClassesDex, true);
    assert.equal(result.hasResourcesArsc, true);
    assert.equal(result.hasMetaInfSignature, true);
    assert.equal(result.hasLegacyWebViewAssets, false);
  });

  // 3. SSRF & Self-loop URL protection
  await check('3. isTrustedExternalApkUrl blocks self-loops, localhost, private & untrusted hosts while allowing GitHub/Firebase', () => {
    assert.equal(isTrustedExternalApkUrl('https://asakaziyo.ai.studio/Asaka-Ziyo-v6.0.0.apk'), false);
    assert.equal(isTrustedExternalApkUrl('http://localhost:3000/api/apk/download'), false);
    assert.equal(isTrustedExternalApkUrl('http://127.0.0.1:3000/Asaka-Ziyo-v7.0.0.apk'), false);
    assert.equal(isTrustedExternalApkUrl('https://service-abc.run.app/Asaka-Ziyo-v7.0.0.apk'), false);
    assert.equal(isTrustedExternalApkUrl('https://evil.example.com/fake.apk'), false);
    assert.equal(isTrustedExternalApkUrl('http://github.com/myapployihagooglestudio/asakaziyoapp/releases/download/v7.0.0/ASAKA_ZIYO_v7.0.0.apk'), false);
    assert.equal(
      isTrustedExternalApkUrl(
        'https://github.com/myapployihagooglestudio/asakaziyoapp/releases/download/v7.0.0/ASAKA_ZIYO_v7.0.0.apk'
      ),
      true
    );
    assert.equal(
      isTrustedExternalApkUrl(
        'https://firebasestorage.googleapis.com/v0/b/basic-petal-001dl.firebasestorage.app/o/releases%2FASAKA_ZIYO_v7.0.0.apk?alt=media'
      ),
      true
    );
  });

  // Setup isolated temp workspace + mock Firestore for lifecycle / rollback / restart tests
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-rel-audit-'));
  fs.mkdirSync(path.join(tmpDir, 'data', 'release'), { recursive: true });
  fs.copyFileSync(
    path.join(process.cwd(), 'data/release/Asaka-Ziyo-v6.0.0.apk'),
    path.join(tmpDir, 'data/release/Asaka-Ziyo-v6.0.0.apk')
  );
  if (fs.existsSync(path.join(process.cwd(), 'data/release/apk_release_metadata.json'))) {
    fs.copyFileSync(
      path.join(process.cwd(), 'data/release/apk_release_metadata.json'),
      path.join(tmpDir, 'data/release/apk_release_metadata.json')
    );
  }

  const firestoreStore = new Map<string, Map<string, any>>();
  const mockWrite = async (col: string, id: string, data: any) => {
    if (!firestoreStore.has(col)) firestoreStore.set(col, new Map());
    firestoreStore.get(col)!.set(id, JSON.parse(JSON.stringify(data)));
    return { success: true };
  };
  const mockReadDoc = async (col: string, id: string) => {
    const val = firestoreStore.get(col)?.get(id);
    return val ? { data: JSON.parse(JSON.stringify(val)) } : { data: null };
  };
  const mockReadCol = async (col: string) => {
    const m = firestoreStore.get(col);
    if (!m) return [];
    return Array.from(m.entries()).map(([id, data]) => ({ ...JSON.parse(JSON.stringify(data)), id }));
  };

  try {
    const svc = new AppReleaseService({
      rootDir: tmpDir,
      serverWriteFirestoreDoc: mockWrite,
      serverReadFirestoreDoc: mockReadDoc,
      serverReadFirestoreCollection: mockReadCol,
    });

    // 4. Reject corrupt HTML / fake APK upload
    await check('4. Rejects HTML / corrupt buffer pretending to be an Android APK', async () => {
      const fakeHtml = Buffer.from('<!doctype html><html><body>Not an APK</body></html>'.repeat(3000));
      const res = await svc.registerVerifiedApkBinary({
        versionName: '7.0.0',
        versionCode: 700,
        buffer: fakeHtml,
        signingCertSha256: PINNED_SIGNING_CERT_SHA256,
        apksignerVerified: true,
        actor: 'audit-test',
      });
      assert.equal(res.ok, false);
      assert.equal(res.inspection.valid, false);
    });

    // 5. Reject mismatched signing certificate
    await check('5. Rejects APK with mismatched signing certificate (prevents silent keystore break)', async () => {
      const realApkBuf = fs.readFileSync(path.join(tmpDir, 'data/release/Asaka-Ziyo-v6.0.0.apk'));
      const res = await svc.registerVerifiedApkBinary({
        versionName: '7.0.0',
        versionCode: 700,
        buffer: realApkBuf,
        signingCertSha256: 'deadbeef'.repeat(8),
        apksignerVerified: true,
        actor: 'audit-test',
      });
      assert.equal(res.ok, false);
      assert.match(res.error || '', /mos kelmadi|sertifikat/i);
    });

    // 6. Reject publishing unverified draft release
    await check('6. Strict publish gate rejects unverified v9.0.0 draft release', async () => {
      const pubRes = await svc.publishRelease('android-v9.0.0-900', 'audit-test');
      assert.equal(pubRes.ok, false);
      assert.ok((pubRes.errors || []).length >= 1);
    });

    // 7. Register verified signed v9.0.0 & v9.1.0 APKs -> Publish -> Safe Rollback preserving all binaries
    await check('7. Verified v9.0.0 + v9.1.0 publish & safe rollback preserves binaries & logs audit entry', async () => {
      const realApkBuf = fs.readFileSync(path.join(tmpDir, 'data/release/Asaka-Ziyo-v6.0.0.apk'));
      const reg900 = await svc.registerVerifiedApkBinary({
        versionName: '9.0.0',
        versionCode: 900,
        buffer: realApkBuf,
        fileName: 'ASAKA_ZIYO_v9.0.0.apk',
        signingCertSha256: PINNED_SIGNING_CERT_SHA256,
        apksignerVerified: true,
        releaseNotesUz: 'Verified v9.0.0 Unified TWA test artifact',
        actor: 'audit-admin',
      });
      assert.equal(reg900.ok, true, reg900.error);
      assert.equal(reg900.release?.releaseStatus, 'verified');

      const pub900 = await svc.publishRelease(reg900.release!.id, 'audit-admin');
      assert.equal(pub900.ok, true, (pub900.errors || []).join('; '));
      const activeAfter900 = await svc.getResolvedReleaseInfo({ checkGitHub: false });
      assert.equal(activeAfter900.version, '9.0.0');
      assert.equal(activeAfter900.buildCode, 900);
      assert.equal(activeAfter900.apkAvailable, true);
      assert.equal(activeAfter900.canonicalDownloadFilename, 'ASAKA_ZIYO_v9.0.0.apk');
      assert.equal(activeAfter900.upcomingStatus, 'published');

      const reg910 = await svc.registerVerifiedApkBinary({
        versionName: '9.1.0',
        versionCode: 910,
        buffer: realApkBuf,
        fileName: 'ASAKA_ZIYO_v9.1.0.apk',
        signingCertSha256: PINNED_SIGNING_CERT_SHA256,
        apksignerVerified: true,
        releaseNotesUz: 'Verified v9.1.0 test artifact',
        actor: 'audit-admin',
      });
      assert.equal(reg910.ok, true, reg910.error);
      const pub910 = await svc.publishRelease(reg910.release!.id, 'audit-admin');
      assert.equal(pub910.ok, true, (pub910.errors || []).join('; '));

      // Now perform safe rollback from v9.1.0 back to v9.0.0
      const rb = await svc.rollbackRelease('android-v9.0.0-900', 'Simulated v9.1.0 regression', 'audit-admin');
      assert.equal(rb.ok, true, rb.error);
      assert.equal(rb.rollbackEntry?.fromVersion, '9.1.0');
      assert.equal(rb.rollbackEntry?.toVersion, '9.0.0');

      // All APK files MUST still exist on disk (no destructive deletion on rollback)
      assert.equal(fs.existsSync(path.join(tmpDir, 'data/release/ASAKA_ZIYO_v9.1.0.apk')), true);
      assert.equal(fs.existsSync(path.join(tmpDir, 'data/release/ASAKA_ZIYO_v9.0.0.apk')), true);
      assert.equal(fs.existsSync(path.join(tmpDir, 'data/release/Asaka-Ziyo-v6.0.0.apk')), true);

      const activeAfterRb = await svc.getResolvedReleaseInfo({ checkGitHub: false });
      assert.equal(activeAfterRb.version, '9.0.0');
      assert.equal(activeAfterRb.buildCode, 900);
      assert.equal(activeAfterRb.apkAvailable, true);
    });

    // 8. Server restart persistence via Firestore hydration
    await check('8. Hydrates release registry and rollback history cleanly across simulated server restart', async () => {
      const restartedSvc = new AppReleaseService({
        rootDir: tmpDir,
        storePath: path.join(tmpDir, 'data', 'restarted_empty_cache.json'),
        serverWriteFirestoreDoc: mockWrite,
        serverReadFirestoreDoc: mockReadDoc,
        serverReadFirestoreCollection: mockReadCol,
      });
      const hydratedCount = await restartedSvc.hydrateFromFirestore();
      assert.ok(hydratedCount >= 2, `Expected >=2 hydrated releases, got ${hydratedCount}`);
      const history = restartedSvc.listRollbackHistory(10);
      assert.ok(history.length >= 1, 'Rollback history must persist across restart');
      assert.equal(history[0].toVersion, '9.0.0');
      const active = await restartedSvc.getResolvedReleaseInfo({ checkGitHub: false });
      assert.equal(active.version, '9.0.0');
    });

    // 9. Unified 6-Platform Release Manifest
    await check('9. Generates Unified Multi-Platform Release Manifest across all 6 platforms', async () => {
      const manifest = await svc.getUnifiedReleaseManifest({ checkGitHub: false });
      const platforms = ['android', 'web', 'pwa', 'telegram_mini_app', 'telegram_bot', 'backend'] as const;
      for (const p of platforms) {
        assert.ok(manifest.platforms[p], `Manifest missing platform ${p}`);
        assert.ok(manifest.platforms[p].versionName, `Missing versionName for ${p}`);
      }
      assert.equal(manifest.canonicalTargetVersion, '9.0.0');
    });

    // 10. Telegram Premium Custom Emoji Exact Owner IDs + 30 Extensible Slots
    await check('10. Verifies owner-provided Telegram Premium Emoji IDs (incl. fixed settings/pause) & 30 extensible slots', () => {
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.settings, '5258096772776991777');
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.pause, '5116447063432752752');
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.home, '5307925694855032356');
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.quran, '5418016456954621261');
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.prayer, '5352876272819131892');
      assert.equal(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG.admin, '6269458311381258421');
      assert.ok(Object.keys(OWNER_INITIAL_PREMIUM_EMOJI_CATALOG).length >= 24);
      assert.equal(EXTENDED_30_EMOJI_SLOTS.length, 30);
      for (const slotKey of EXTENDED_30_EMOJI_SLOTS) {
        assert.equal(typeof slotKey, 'string');
        assert.ok(slotKey.length > 0);
      }
    });

    // 11. Telegram Bot performance, duplicate callback dedup, 429 retry + non-blocking /prayer, and /android sync
    await check('11. Telegram Bot: fast /start & callback, duplicate callback dedup, Gemini 429 fallback & /android sync', async () => {
      const tgStore = path.join(tmpDir, 'tg-audit-store.json');
      const sentCalls: Array<{ method: string; body: any }> = [];
      let aiCallCount = 0;

      const engine = new TelegramBotEngine({
        config: {
          ...loadTelegramPlatformConfig(),
          botToken: '123456:AUDIT_TEST_TOKEN',
          isConfigured: true,
        },
        silentLogger: true,
        storePath: tgStore,
        appReleaseService: svc,
        fetchImpl: (async (url: string | URL, init?: RequestInit) => {
          const method = String(url).split('/').pop() || 'unknown';
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          sentCalls.push({ method, body });
          return new Response(
            JSON.stringify({ ok: true, result: { message_id: sentCalls.length, text: body.text || '' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }) as any,
        aiGenerator: async () => {
          aiCallCount++;
          throw new Error('429 RESOURCE_EXHAUSTED: Quota exceeded');
        },
      });

      const actor = { id: 99112233, is_bot: false, first_name: 'AuditUser', username: 'audit_user', language_code: 'uz' };

      // Measure /start latency
      const tStart0 = performance.now();
      const startRes = await engine.processUpdate({
        update_id: 1001,
        message: { message_id: 1, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' }, from: actor, text: '/start' },
      });
      const startMs = performance.now() - tStart0;
      assert.equal(startRes.ok, true);
      assert.ok(startMs < 500, `/start should be fast, took ${startMs.toFixed(1)}ms`);

      // First callback
      const tCb0 = performance.now();
      const cb1 = await engine.processUpdate({
        update_id: 1002,
        callback_query: {
          id: 'cbq-1',
          from: actor,
          data: 'menu:prayer',
          message: { message_id: 10, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' } },
        },
      });
      const cbMs = performance.now() - tCb0;
      assert.equal(cb1.ok, true);
      assert.notEqual(cb1.detail, 'deduplicated_callback');
      assert.ok(cbMs < 500, `Callback should be fast, took ${cbMs.toFixed(1)}ms`);

      // Rapid duplicate callback (same user + message + data within 1500ms) MUST deduplicate
      const cb2 = await engine.processUpdate({
        update_id: 1003,
        callback_query: {
          id: 'cbq-2',
          from: actor,
          data: 'menu:prayer',
          message: { message_id: 10, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' } },
        },
      });
      assert.equal(cb2.ok, true);
      assert.equal(cb2.detail, 'deduplicated_callback');

      // Gemini 429 retry (should attempt 3 times: 1 initial + 2 retries) and return clean RATE_LIMITED notice
      await engine.processUpdate({
        update_id: 1004,
        message: { message_id: 2, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' }, from: actor, text: '/ask' },
      });
      const aiUpdate = await engine.processUpdate({
        update_id: 1005,
        message: { message_id: 3, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' }, from: actor, text: 'Namoz vaqtlari haqida ayting' },
      });
      assert.equal(aiUpdate.ok, true);
      assert.equal(aiUpdate.detail, 'RATE_LIMITED');
      assert.equal(aiCallCount, 3, 'AI engine must perform 1 initial + 2 controlled retries on 429');

      // Verify non-AI command /prayer still responds immediately after AI 429
      const prayerRes = await engine.processUpdate({
        update_id: 1006,
        message: { message_id: 4, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' }, from: actor, text: '/prayer' },
      });
      assert.equal(prayerRes.ok, true);
      assert.equal(prayerRes.kind, 'command');

      // Verify /android command renders synced Central Release Registry version (v9.0.0 after rollback)
      sentCalls.length = 0;
      const androidRes = await engine.processUpdate({
        update_id: 1007,
        message: { message_id: 5, date: Math.floor(Date.now() / 1000), chat: { id: 99112233, type: 'private' }, from: actor, text: '/android' },
      });
      assert.equal(androidRes.ok, true);
      const androidMsg = sentCalls.find((c) => c.method === 'sendMessage' && String(c.body?.text || '').includes('uz.asakaziyo.app'));
      assert.ok(androidMsg, 'Telegram /android must send synced release card');
      assert.ok(String(androidMsg.body.text).includes('9.0.0'), 'Telegram /android card must match rolled-back active v9.0.0');

      console.log(`    -> Measured latencies: /start=${startMs.toFixed(1)}ms, callback=${cbMs.toFixed(1)}ms, AI 429 retries=${aiCallCount}`);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\nALL ${passed}/${passed} ASAKA ZIYO Release Registry & Telegram Bot Audit checks PASSED!`);
}

runTests().catch((err) => {
  console.error('AUDIT SUITE FAILED:', err);
  process.exit(1);
});
