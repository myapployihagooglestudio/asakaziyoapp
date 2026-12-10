/**
 * ASAKA ZIYO — Unified Web + Android TWA (v9.0.0) Parity & Release Integrity Audit Suite
 *
 * Verifies:
 *  1. Single-repository boundary (`myapployihagooglestudio/asakaziyoapp`) across CI & scripts
 *  2. PWA Manifest parity (`public/manifest.webmanifest`, `public/manifest.json`, `vite.config.ts`)
 *  3. Digital Asset Links (`public/.well-known/assetlinks.json` + server dynamic Play App Signing hook)
 *  4. Unified Android TWA (`android-twa/`) identity (`uz.asakaziyo.app`), monotonic `versionCode 900`,
 *     `versionName '9.0.0'`, `minSdk 24`, `targetSdk 36`, minimal permissions, multi-origin `autoVerify`
 *  5. GitHub Actions workflow builds `android-twa`, enforces pinned RSA-4096 cert, never commits secrets,
 *     and restricts automated Play upload to `internal` track only
 *  6. Web App download fallback (`ASAKA_ZIYO_APK_RELEASE`) never fakes `apkAvailable: true` or `signed: true`
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ASAKA_ZIYO_APK_RELEASE } from './apkPackage';

const ROOT = process.cwd();
const PACKAGE_ID = 'uz.asakaziyo.app';
const PINNED_CERT_COLON =
  '80:49:B7:E6:5B:87:AC:1E:95:E7:00:67:54:47:5C:49:7B:2F:B4:57:71:C1:F4:F5:8B:36:DE:EF:B3:6C:6D:2B';
const PINNED_CERT_HEX = '8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('Running ASAKA ZIYO Unified Web + Android TWA (v9.0.0) Verification Suite...');

check('1. PWA manifests (webmanifest + json) are identical and TWA-compliant', () => {
  const webmanifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  const jsonManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8'));
  assert.deepEqual(webmanifest, jsonManifest);
  assert.equal(webmanifest.id, '/');
  assert.equal(webmanifest.start_url, '/');
  assert.equal(webmanifest.scope, '/');
  assert.equal(webmanifest.display, 'standalone');
  assert.equal(webmanifest.prefer_related_applications, false);
  assert.ok(webmanifest.icons.some((i: any) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(webmanifest.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(webmanifest.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'maskable'));
  const urls = (webmanifest.shortcuts || []).map((s: any) => s.url);
  for (const route of ['/quran', '/prayer-times', '/media', '/dhikr']) {
    assert.ok(urls.includes(route), `Missing shortcut ${route}`);
  }
});

check('2. Digital Asset Links binds uz.asakaziyo.app to pinned RSA-4096 cert & server supports Play App Signing env', () => {
  const assetLinks = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/.well-known/assetlinks.json'), 'utf8'));
  assert.ok(Array.isArray(assetLinks) && assetLinks.length >= 1);
  const stmt = assetLinks.find((item: any) => item?.target?.package_name === PACKAGE_ID);
  assert.ok(stmt, 'Missing uz.asakaziyo.app statement');
  assert.ok(stmt.relation.includes('delegate_permission/common.handle_all_urls'));
  assert.ok(stmt.target.sha256_cert_fingerprints.includes(PINNED_CERT_COLON));

  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  assert.match(serverSrc, /app\.get\('\/\.well-known\/assetlinks\.json'/);
  assert.match(serverSrc, /ANDROID_PLAY_APP_SIGNING_SHA256/);
});

check('3. android-twa Gradle & twa-manifest.json preserve identity and monotonically bump to v9.0.0 (900)', () => {
  const appGradle = fs.readFileSync(path.join(ROOT, 'android-twa/app/build.gradle'), 'utf8');
  const rootGradle = fs.readFileSync(path.join(ROOT, 'android-twa/build.gradle'), 'utf8');
  const twaManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'android-twa/twa-manifest.json'), 'utf8'));

  assert.match(appGradle, /applicationId\s+'uz\.asakaziyo\.app'/);
  assert.match(appGradle, /versionCode\s+900\b/);
  assert.match(appGradle, /versionName\s+'9\.0\.0'/);
  assert.match(appGradle, /webManifestUrl/);
  assert.match(appGradle, /signingConfig\s+null/);
  assert.match(rootGradle, /compileSdkVersion\s*=\s*36/);
  assert.match(rootGradle, /targetSdkVersion\s*=\s*36/);
  assert.match(rootGradle, /minSdkVersion\s*=\s*24/);

  assert.equal(twaManifest.packageId, PACKAGE_ID);
  assert.equal(twaManifest.appVersionCode, 900);
  assert.equal(twaManifest.appVersionName, '9.0.0');
  assert.equal(twaManifest.fallbackType, 'customtabs');
  assert.ok(
    (twaManifest.fingerprints || []).some((f: any) => f.value === PINNED_CERT_COLON),
    'Missing pinned upload fingerprint in twa-manifest.json'
  );
});

check('4. android-twa AndroidManifest.xml uses minimal Play permissions, HTTPS-only, autoVerify & ADDITIONAL_TRUSTED_ORIGINS', () => {
  const manifest = fs.readFileSync(path.join(ROOT, 'android-twa/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android\.permission\.INTERNET/);
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:autoVerify="true"/);
  assert.match(manifest, /@string\/webManifestUrl/);
  assert.match(manifest, /@array\/additional_trusted_origins/);
  assert.match(manifest, /android:configChanges=/);
  for (const forbidden of ['CAMERA', 'RECORD_AUDIO', 'READ_MEDIA_AUDIO', 'SCHEDULE_EXACT_ALARM', 'ACCESS_BACKGROUND_LOCATION']) {
    assert.ok(!manifest.includes(forbidden), `Forbidden permission present: ${forbidden}`);
  }
  const arraysXml = fs.readFileSync(path.join(ROOT, 'android-twa/app/src/main/res/values/arrays.xml'), 'utf8');
  assert.match(arraysXml, /https:\/\/asakaziyo\.uz/);
  assert.match(arraysXml, /https:\/\/www\.asakaziyo\.uz/);
});

check('5. GitHub Actions workflow builds android-twa in myapployihagooglestudio/asakaziyoapp, enforces pinned cert & internal-only Play upload', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/android-release.yml'), 'utf8');
  assert.match(wf, /myapployihagooglestudio\/asakaziyoapp/);
  assert.match(wf, /working-directory:\s*android-twa/);
  assert.match(wf, /versionCode='900'/);
  assert.match(wf, /versionName='9\.0\.0'/);
  assert.ok(wf.includes(PINNED_CERT_HEX), 'CI must pin RSA-4096 cert digest');
  assert.match(wf, /track:\s*internal/);
  assert.ok(!/track:\s*production/.test(wf), 'CI must never auto-upload to production track');
  assert.ok(!/working-directory:\s*android\s*$/m.test(wf), 'CI must not build legacy Compose /android directory');
});

check('6. Web App fallback metadata is truthful (never fabricates unbuilt APK/AAB availability)', () => {
  assert.equal(ASAKA_ZIYO_APK_RELEASE.packageId, PACKAGE_ID);
  assert.equal(ASAKA_ZIYO_APK_RELEASE.version, '9.0.0');
  assert.equal(ASAKA_ZIYO_APK_RELEASE.buildCode, 900);
  assert.equal(ASAKA_ZIYO_APK_RELEASE.apkAvailable, false);
  assert.equal(ASAKA_ZIYO_APK_RELEASE.aabAvailable, false);
  assert.equal(ASAKA_ZIYO_APK_RELEASE.signed, false);
  assert.equal(ASAKA_ZIYO_APK_RELEASE.status, 'awaiting_ci_artifact');
  assert.deepEqual(ASAKA_ZIYO_APK_RELEASE.permissions, [
    'android.permission.INTERNET',
    'android.permission.POST_NOTIFICATIONS',
  ]);
});

check('7. Google Play v9.0.0 release package & legacy Compose deprecation notice exist', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'android-twa/GOOGLE_PLAY_V9_UNIFIED_RELEASE.md')));
  assert.ok(fs.existsSync(path.join(ROOT, 'android/DEPRECATED_LEGACY_NATIVE_NOTICE.md')));
  assert.ok(fs.existsSync(path.join(ROOT, 'store-assets/play-store-icon-512x512.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'store-assets/feature-graphic-1024x500.png')));
});

console.log(`\nALL ${passed}/${passed} Unified Web + Android TWA (v9.0.0) checks PASSED.`);
