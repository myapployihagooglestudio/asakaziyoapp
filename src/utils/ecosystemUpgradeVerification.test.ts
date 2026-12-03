/**
 * ASAKA ZIYO — Automated Security, Persistence, Auth, Media Posts, Lenta, Hifz & PWA Verification Suite
 *
 * Uses isolated temporary directories in /tmp so real production data & Firestore are NEVER modified.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  UnifiedAuthService,
  verifyTelegramWebAppInitDataHMAC,
} from '../services/unifiedAuthService';
import {
  computeDownloadAllowed,
  detectSocialUrlStatic,
  resolveSocialPostUrl,
} from '../services/socialMediaPostsHelper';
import { EditorialCmsService } from '../services/editorialCmsServer';
import { SURAHS_LIST } from '../data/quranData';
import { parseAppRoute } from './appRouter';

interface TestResult {
  name: string;
  status: 'PASS' | 'FAIL';
  detail?: string;
}

const results: TestResult[] = [];

async function runCase(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    results.push({ name, status: 'FAIL', detail: err?.message || String(err) });
    console.error(`  [FAIL] ${name}: ${err?.message || err}`);
  }
}

function buildValidTelegramInitData(botToken: string, userObj: Record<string, any>): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(userObj));

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-ziyo-verify-'));
  const authStoreFile = path.join(tmpDir, 'unified-auth.json');
  const cmsStoreFile = path.join(tmpDir, 'editorial-cms.json');
  const cmsUploadsDir = path.join(tmpDir, 'uploads');
  fs.mkdirSync(cmsUploadsDir, { recursive: true });

  console.log('\n=== ASAKA ZIYO FULL-STACK SECURITY & FUNCTIONAL VERIFICATION ===\n');

  // 1. Brand Logo Video Intro Asset & Config
  await runCase('Brand Video Intro asset exists & config defaults valid', () => {
    const videoPath = path.resolve(
      process.cwd(),
      'public/assets/aistudio/gemini_generated_video_7af275c0_939dfe5e.mp4'
    );
    assert.equal(fs.existsSync(videoPath), true, 'Intro MP4 video must exist in public/assets/aistudio/');
    const stat = fs.statSync(videoPath);
    assert.ok(stat.size > 100_000, 'Intro MP4 video must be non-empty valid video file');

    const authSvc = new UnifiedAuthService({
      storePath: authStoreFile,
      verifyRootAdminPassword: (pwd) => pwd === 'TestRootPass!2026',
    });
    const cfg = authSvc.getBrandIntroConfig();
    assert.equal(cfg.active, true);
    assert.equal(cfg.videoUrl, '/assets/aistudio/gemini_generated_video_7af275c0_939dfe5e.mp4');
    assert.equal(cfg.showMode, 'first_visit');
  });

  // 2. Dual Auth: Employee PBKDF2-SHA512, RBAC, Anti-Escalation, Refresh Rotation & Revocation
  const authSvc = new UnifiedAuthService({
    storePath: authStoreFile,
    verifyRootAdminPassword: (pwd) => pwd === 'TestRootPass!2026',
    botUsername: () => 'AsakaZiyoTestBot',
    botToken: () => '123456:TEST_HMAC_SECRET_TOKEN_XYZ',
  });
  const rootEmp = authSvc.listEmployees()[0];
  assert.ok(rootEmp, 'Root Super Admin employee must be seeded');

  await runCase('Employee Auth: wrong password rejected, valid Super Admin login succeeds', async () => {
    const bad = await authSvc.loginEmployee({ loginId: rootEmp.loginId, password: 'WrongPassword!' });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.httpStatus, 401);

    const good = await authSvc.loginEmployee({ loginId: rootEmp.loginId, password: 'TestRootPass!2026' });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.employee.role, 'SUPER_ADMIN');
      assert.ok(good.accessToken.length > 20);
      assert.ok(good.refreshToken.length > 20);
    }
  });

  await runCase('RBAC & Anti-Escalation: ordinary ADMIN cannot create or promote SUPER_ADMIN', async () => {
    const superActor = { employeeId: rootEmp.employeeId, role: 'SUPER_ADMIN' as const };
    const createdAdmin = await authSvc.createEmployee(superActor, {
      loginId: 'subadmin1',
      fullName: 'Sub Admin',
      email: 'subadmin@asakaziyo.uz',
      password: 'SubAdminPassword!1',
      role: 'ADMIN',
    });
    assert.equal(createdAdmin.ok, true);
    if (!createdAdmin.ok) return;

    const createdEditor = await authSvc.createEmployee(superActor, {
      loginId: 'editor1',
      fullName: 'Editorial Staff',
      email: 'editor1@asakaziyo.uz',
      password: 'EditorPassword!1',
      role: 'EDITOR',
    });
    assert.equal(createdEditor.ok, true);
    if (!createdEditor.ok) return;

    // Ordinary ADMIN trying to create SUPER_ADMIN -> MUST FAIL 403
    const escCreate = await authSvc.createEmployee(
      { employeeId: createdAdmin.employee.employeeId, role: 'ADMIN' },
      {
        loginId: 'rogue_super',
        fullName: 'Rogue Super',
        password: 'RoguePassword!1',
        role: 'SUPER_ADMIN',
      }
    );
    assert.equal(escCreate.ok, false);
    if (!escCreate.ok) assert.equal(escCreate.httpStatus, 403);

    // Ordinary ADMIN trying to promote EDITOR to SUPER_ADMIN -> MUST FAIL 403
    const escPromote = await authSvc.updateEmployeeRole(
      { employeeId: createdAdmin.employee.employeeId, role: 'ADMIN' },
      createdEditor.employee.employeeId,
      'SUPER_ADMIN'
    );
    assert.equal(escPromote.ok, false);
    if (!escPromote.ok) assert.equal(escPromote.httpStatus, 403);

    // EDITOR trying to create any employee -> MUST FAIL 403
    const editorCreate = await authSvc.createEmployee(
      { employeeId: createdEditor.employee.employeeId, role: 'EDITOR' },
      {
        loginId: 'unauth_emp',
        fullName: 'Unauth Emp',
        password: 'Password!123',
        role: 'OPERATOR',
      }
    );
    assert.equal(editorCreate.ok, false);
    if (!editorCreate.ok) assert.equal(editorCreate.httpStatus, 403);
  });

  await runCase('Session Refresh Rotation & Logout Revocation work cryptographically', async () => {
    const login = await authSvc.loginEmployee({ loginId: 'editor1', password: 'EditorPassword!1' });
    assert.equal(login.ok, true);
    if (!login.ok) return;

    const verified1 = authSvc.verifyAccessToken(login.accessToken);
    assert.equal(verified1.ok, true);

    const refreshed = await authSvc.refreshSession(login.refreshToken);
    assert.equal(refreshed.ok, true);
    if (!refreshed.ok) return;
    assert.notEqual(refreshed.accessToken, login.accessToken, 'Access token must rotate');
    assert.notEqual(refreshed.refreshToken, login.refreshToken, 'Refresh token must rotate');

    // Old access token must be invalid after rotation
    assert.equal(authSvc.verifyAccessToken(login.accessToken).ok, false);
    assert.equal(authSvc.verifyAccessToken(refreshed.accessToken).ok, true);

    // Logout must revoke active session
    await authSvc.logoutSession(refreshed.accessToken);
    assert.equal(authSvc.verifyAccessToken(refreshed.accessToken).ok, false);
  });

  // 3. Telegram Auth: One-Time Token, Replay Protection, Mini App HMAC, Zero Duplicates, Permanent Profile & Explicit DELETE
  await runCase('Telegram Web Login: one-time token, bot confirm, replay blocked & zero duplicate profiles', async () => {
    const start1 = await authSvc.startTelegramLogin({ platform: 'web', deviceLabel: 'Chrome' });
    assert.equal(start1.ok, true);
    assert.ok(start1.deepLink.includes(`?start=auth_${start1.token}`));
    assert.ok(`auth_${start1.token}`.length <= 64, 'Telegram start payload must be <= 64 chars');

    // Confirm from Bot
    const confirmed = await authSvc.confirmTelegramLoginToken({
      token: start1.token,
      telegramUser: {
        id: 777001122,
        username: 'asaka_reader',
        first_name: 'Abdulloh',
        last_name: 'Karimov',
        language_code: 'uz',
      },
    });
    assert.equal(confirmed.ok, true);

    // Poll #1 succeeds and returns session
    const poll1 = await authSvc.pollTelegramLoginStatus(start1.token);
    assert.equal(poll1.ok, true);
    if (!poll1.ok || poll1.status !== 'confirmed') {
      assert.fail('Expected confirmed Telegram login status on first poll');
    }
    assert.ok(poll1.accessToken);
    assert.equal(poll1.profile.internalUserId, 'tg:777001122');

    // Replay attack: Poll #2 on same token MUST NOT issue another session
    const pollReplay = await authSvc.pollTelegramLoginStatus(start1.token);
    assert.equal(pollReplay.ok, true);
    if (pollReplay.ok) {
      assert.equal(pollReplay.status, 'consumed');
    }

    // Repeat login via Mini App HMAC -> MUST reuse the exact same permanent profile (ZERO duplicates)
    const validInitData = buildValidTelegramInitData('123456:TEST_HMAC_SECRET_TOKEN_XYZ', {
      id: 777001122,
      username: 'asaka_reader',
      first_name: 'Abdulloh',
      last_name: 'Karimov',
    });
    const miniAppRes = await authSvc.authenticateTelegramMiniApp({
      initData: validInitData,
      deviceLabel: 'Telegram Android',
    });
    assert.equal(miniAppRes.ok, true);
    if (miniAppRes.ok) {
      assert.equal(miniAppRes.profile.internalUserId, 'tg:777001122');
    }

    // Tampered Mini App initData MUST FAIL 401
    const tampered = verifyTelegramWebAppInitDataHMAC(
      validInitData.replace('Abdulloh', 'Hacker'),
      '123456:TEST_HMAC_SECRET_TOKEN_XYZ'
    );
    assert.equal(tampered.ok, false);

    // Verify ZERO duplicate profiles
    const allUsers = authSvc.listUsers().filter((u) => u.telegramUserId === 777001122);
    assert.equal(allUsers.length, 1, 'Must never create duplicate profiles for the same telegramUserId');

    // Logout preserves permanent profile
    await authSvc.logoutSession(poll1.accessToken);
    assert.equal(authSvc.listUsers().filter((u) => u.telegramUserId === 777001122).length, 1);

    // Explicit DELETE without confirmation fails; with 'DELETE' deletes profile & revokes sessions
    const badDel = await authSvc.deleteUserAccountExplicitly('tg:777001122', 'nope');
    assert.equal(badDel.ok, false);
    const goodDel = await authSvc.deleteUserAccountExplicitly('tg:777001122', 'DELETE');
    assert.equal(goodDel.ok, true);
    assert.equal(authSvc.listUsers().filter((u) => u.telegramUserId === 777001122).length, 0);
  });

  // 4. Media Posts Center: Platform Detection, SSRF Protection, Legal Download Separation
  await runCase('Media Posts: FB/IG/YT detection, SSRF private-IP block, and strict legal download policy', async () => {
    const yt = detectSocialUrlStatic('https://www.youtube.com/shorts/dQw4w9WgXcQ');
    assert.equal(yt.valid, true);
    assert.equal(yt.platform, 'youtube');
    assert.equal(yt.contentType, 'short');
    assert.ok(yt.embedUrl?.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));

    const ig = detectSocialUrlStatic('https://www.instagram.com/reel/Cxyz12345/');
    assert.equal(ig.valid, true);
    assert.equal(ig.platform, 'instagram');
    assert.equal(ig.contentType, 'reel');

    const fb = detectSocialUrlStatic('https://www.facebook.com/watch/?v=99887766');
    assert.equal(fb.valid, true);
    assert.equal(fb.platform, 'facebook');
    assert.equal(fb.contentType, 'video');

    // SSRF protection: localhost & private IPs must be rejected!
    const ssrfLocal = await resolveSocialPostUrl('http://127.0.0.1:3000/api/admin/employees');
    assert.equal(ssrfLocal.ok, false);
    const ssrfMeta = await resolveSocialPostUrl('http://169.254.169.254/latest/meta-data/');
    assert.equal(ssrfMeta.ok, false);

    // Strict legal download policy:
    assert.equal(computeDownloadAllowed({ platform: 'youtube', mediaUrl: 'https://youtu.be/abc' }), false);
    assert.equal(computeDownloadAllowed({ platform: 'instagram', mediaUrl: 'https://instagram.com/reel/abc' }), false);
    assert.equal(computeDownloadAllowed({ platform: 'facebook', mediaUrl: 'https://fb.watch/abc' }), false);
    assert.equal(computeDownloadAllowed({ platform: 'direct', mediaUrl: 'https://evil.example/video.mp4' }), false);
    assert.equal(computeDownloadAllowed({ platform: 'direct', mediaAssetId: 'asset_123', mediaUrl: '/api/editorial/media-stream/asset_123' }), true);
  });

  // 5. Media Persistence, Soft-Delete/Restore, Storage Manager & Unified Lenta Dedup/Pagination
  await runCase('Editorial CMS: Social Posts, Storage Manager soft/permanent delete & Unified Lenta dedup', async () => {
    const cms = new EditorialCmsService({ storePath: cmsStoreFile, uploadsRoot: cmsUploadsDir });

    // Upsert YouTube post & Direct post
    const ytRes = await cms.upsertSocialPost(
      {
        platform: 'youtube',
        originalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        contentType: 'video',
        title: 'Test YouTube Maʼruza',
        description: 'Rasmiy maʼruza',
        previewImage: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        status: 'published',
      },
      'test_admin'
    );
    assert.equal(ytRes.post.downloadAllowed, false);

    const directRes = await cms.upsertSocialPost(
      {
        platform: 'direct',
        originalUrl: '/api/editorial/media-stream/vid_1',
        mediaAssetId: 'vid_1',
        mediaUrl: '/api/editorial/media-stream/vid_1',
        contentType: 'video',
        title: 'ASAKA ZIYO Rasmiy Dars Video',
        description: 'Offline saqlash ruxsat etilgan',
        status: 'published',
      },
      'test_admin'
    );
    assert.equal(directRes.post.downloadAllowed, true);

    // Lenta merges and deduplicates without duplicates
    const lenta = cms.getLentaFeed({ filter: 'all', page: 1, limit: 50 });
    const keys = lenta.items.map((i) => i.feedKey);
    assert.equal(new Set(keys).size, keys.length, 'Lenta feed must contain zero duplicate feedKeys');
    assert.ok(lenta.items.some((i) => i.id === ytRes.post.id));
    assert.ok(lenta.items.some((i) => i.id === directRes.post.id));

    // Soft-delete & restore social post
    assert.equal(await cms.softDeleteSocialPost(ytRes.post.id, 'test_admin'), true);
    assert.equal(cms.listSocialPosts({}).items.some((p) => p.id === ytRes.post.id), false);
    assert.equal(await cms.restoreSocialPost(ytRes.post.id), true);
    assert.equal(cms.listSocialPosts({}).items.some((p) => p.id === ytRes.post.id), true);

    // Storage Manager report runs cleanly
    const report = await cms.getStorageManagerReport();
    assert.equal(typeof report.totalAssets, 'number');
    assert.equal(typeof report.orphanUrlsCount, 'number');
  });

  // 6. Routing & Hifz Integrity
  await runCase('Routing (10-section Media Center) & Hifz 114 Surah integrity', () => {
    assert.equal(parseAppRoute('/media/lenta').mediaRoute?.view, 'lenta');
    assert.equal(parseAppRoute('/media/posts').mediaRoute?.view, 'posts');
    assert.equal(parseAppRoute('/media/posts/juma-maruza').mediaRoute?.view, 'post_detail');
    assert.equal(parseAppRoute('/media/videos').mediaRoute?.view, 'posts');
    assert.equal(parseAppRoute('/media/youtube').mediaRoute?.view, 'posts');
    assert.equal(SURAHS_LIST.length, 114, 'All 114 surahs must be present');
    const totalAyahs = SURAHS_LIST.reduce((acc, s) => acc + s.numberOfAyahs, 0);
    assert.equal(totalAyahs, 6236, 'Total Quran ayahs across 114 surahs must equal 6236');
  });

  // 7. PWA Manifest & Icons + Service Worker NetworkOnly Rules
  await runCase('PWA assets on disk & vite.config.ts NetworkOnly API caching rules', () => {
    const requiredIcons = [
      'public/pwa-192x192.png',
      'public/pwa-512x512.png',
      'public/pwa-maskable-512x512.png',
      'public/apple-touch-icon.png',
    ];
    for (const rel of requiredIcons) {
      const full = path.resolve(process.cwd(), rel);
      assert.equal(fs.existsSync(full), true, `Missing PWA icon: ${rel}`);
    }
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    assert.ok(viteCfg.includes("handler: 'NetworkOnly'"), 'Admin/Auth/Hifz APIs must use NetworkOnly');
    assert.ok(viteCfg.includes("display: 'standalone'"), 'PWA manifest must specify standalone display');
  });

  // Cleanup temp directory
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.\n`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
