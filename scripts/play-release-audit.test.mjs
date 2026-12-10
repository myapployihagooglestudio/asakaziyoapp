import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const BASE_URL = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
const EXPECTED_PACKAGE = 'uz.asakaziyo.app';
const PINNED_SHA256 =
  '80:49:B7:E6:5B:87:AC:1E:95:E7:00:67:54:47:5C:49:7B:2F:B4:57:71:C1:F4:F5:8B:36:DE:EF:B3:6C:6D:2B';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name} -> ${err?.message || err}`);
  }
}

async function main() {
  // 1. Live HTTP Endpoint Audits
  await test('GET /api/health returns 200 and Firestore ready', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.firestoreReady, true);
  });

  await test('GET /.well-known/assetlinks.json returns valid TWA statement for uz.asakaziyo.app', async () => {
    const res = await fetch(`${BASE_URL}/.well-known/assetlinks.json`);
    assert.equal(res.status, 200);
    const ct = res.headers.get('content-type') || '';
    assert.match(ct, /application\/json/i);
    const body = await res.json();
    assert.ok(Array.isArray(body) && body.length > 0);
    const stmt = body.find((item) => item?.target?.package_name === EXPECTED_PACKAGE);
    assert.ok(stmt, 'Missing uz.asakaziyo.app target');
    assert.ok(stmt.relation.includes('delegate_permission/common.handle_all_urls'));
    assert.ok(
      stmt.target.sha256_cert_fingerprints.includes(PINNED_SHA256),
      'Missing pinned SHA-256 fingerprint',
    );
  });

  await test('GET /privacy returns 200 HTML with multilingual policy & support email', async () => {
    const res = await fetch(`${BASE_URL}/privacy`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /asakaziyo0@gmail\.com/i);
    assert.match(html, /data-lang="uz"/i);
    assert.match(html, /data-lang="en"/i);
    assert.match(html, /data-lang="ru"/i);
  });

  await test('GET /terms returns 200 HTML with Terms of Service', async () => {
    const res = await fetch(`${BASE_URL}/terms`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /Terms of Service|Foydalanish shartlari/i);
    assert.match(html, /asakaziyo0@gmail\.com/i);
  });

  await test('GET /delete-account returns 200 HTML with account deletion instructions', async () => {
    const res = await fetch(`${BASE_URL}/delete-account`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /delete|oʻchirish|удалени/i);
    assert.match(html, /asakaziyo0@gmail\.com/i);
  });

  await test('POST /api/user/delete-account rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${BASE_URL}/api/user/delete-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 401);
  });

  await test('GET /offline.html returns 200 standalone offline fallback HTML', async () => {
    const res = await fetch(`${BASE_URL}/offline.html`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /ASAKA ZIYO/i);
    assert.match(html, /offline|oflayn|офлайн/i);
  });

  await test('GET /manifest.webmanifest meets TWA & PWA requirements', async () => {
    const res = await fetch(`${BASE_URL}/manifest.webmanifest`);
    assert.equal(res.status, 200);
    const m = await res.json();
    assert.equal(m.display, 'standalone');
    assert.equal(m.start_url, '/');
    assert.equal(m.scope, '/');
    assert.ok(m.icons.some((i) => i.sizes === '192x192'));
    assert.ok(m.icons.some((i) => i.sizes === '512x512'));
    assert.ok(m.icons.some((i) => String(i.purpose || '').includes('maskable')));
    const shortcutUrls = (m.shortcuts || []).map((s) => s.url);
    assert.ok(shortcutUrls.includes('/quran'));
    assert.ok(shortcutUrls.includes('/prayer-times'));
    assert.ok(shortcutUrls.includes('/media'));
    assert.equal(m.prefer_related_applications, false);
  });

  // 2. Store Graphic Assets Audits
  await test('store-assets/play-store-icon-512x512.png is exact 512x512 PNG', async () => {
    const meta = await sharp(path.join(ROOT, 'store-assets/play-store-icon-512x512.png')).metadata();
    assert.equal(meta.format, 'png');
    assert.equal(meta.width, 512);
    assert.equal(meta.height, 512);
  });

  await test('store-assets/feature-graphic-1024x500.png is exact 1024x500 PNG', async () => {
    const meta = await sharp(path.join(ROOT, 'store-assets/feature-graphic-1024x500.png')).metadata();
    assert.equal(meta.format, 'png');
    assert.equal(meta.width, 1024);
    assert.equal(meta.height, 500);
  });

  // 3. Android TWA Module Configuration Audits
  await test('android-twa/app/build.gradle defines API 36, minSdk 24, version 9.0.0 (900), uz.asakaziyo.app', async () => {
    const gradle = fs.readFileSync(path.join(ROOT, 'android-twa/app/build.gradle'), 'utf8');
    const rootGradle = fs.readFileSync(path.join(ROOT, 'android-twa/build.gradle'), 'utf8');
    assert.match(gradle, /applicationId\s+['"]uz\.asakaziyo\.app['"]/);
    assert.match(gradle, /versionCode\s+900/);
    assert.match(gradle, /versionName\s+['"]9\.0\.0['"]/);
    assert.match(gradle, /debuggable\s+false/);
    assert.match(rootGradle, /compileSdkVersion\s*=\s*36/);
    assert.match(rootGradle, /targetSdkVersion\s*=\s*36/);
    assert.match(rootGradle, /minSdkVersion\s*=\s*24/);
  });

  await test('android-twa/app/src/main/AndroidManifest.xml uses minimal permissions & strict HTTPS', async () => {
    const manifest = fs.readFileSync(
      path.join(ROOT, 'android-twa/app/src/main/AndroidManifest.xml'),
      'utf8',
    );
    assert.match(manifest, /android\.permission\.INTERNET/);
    assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
    assert.match(manifest, /android:allowBackup="false"/);
    assert.match(manifest, /android:usesCleartextTraffic="false"/);
    assert.match(manifest, /android:autoVerify="true"/);
    for (const forbidden of [
      'CAMERA',
      'RECORD_AUDIO',
      'READ_MEDIA_IMAGES',
      'READ_MEDIA_VIDEO',
      'READ_MEDIA_AUDIO',
      'SCHEDULE_EXACT_ALARM',
      'ACCESS_BACKGROUND_LOCATION',
    ]) {
      assert.ok(!manifest.includes(forbidden), `Forbidden high-risk permission found: ${forbidden}`);
    }
  });

  await test('android-twa has Gradle wrapper (8.11.1) and launcher mipmap icons', async () => {
    assert.ok(fs.existsSync(path.join(ROOT, 'android-twa/gradlew')));
    assert.ok(fs.existsSync(path.join(ROOT, 'android-twa/gradle/wrapper/gradle-wrapper.jar')));
    const wrapperProps = fs.readFileSync(
      path.join(ROOT, 'android-twa/gradle/wrapper/gradle-wrapper.properties'),
      'utf8',
    );
    assert.match(wrapperProps, /gradle-8\.11\.1/);
    assert.ok(
      fs.existsSync(
        path.join(ROOT, 'android-twa/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'),
      ),
    );
  });

  // 4. Release Metadata Honesty Audit
  await test('Release metadata accurately reflects aabAvailable: false (no fabricated AAB)', async () => {
    for (const rel of ['data/apk_release_metadata.json', 'data/release/apk_release_metadata.json']) {
      const json = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
      assert.equal(json.aabAvailable, false, `${rel} must report aabAvailable: false`);
    }
  });

  console.log(`\nPlay Release Audit Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
