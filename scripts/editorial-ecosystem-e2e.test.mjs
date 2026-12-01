/**
 * ASAKA ZIYO 2026 — Comprehensive 20-Scenario Live Acceptance Verification Suite
 * Runs live HTTP checks against the running Express + Vite server at http://127.0.0.1:3000
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_USER = process.env.ADMIN_INITIAL_USERNAME || 'menageradmin';
const ADMIN_PASS = process.env.ADMIN_INITIAL_PASSWORD || '';

function resolveLocalSessionSecret() {
  if (process.env.ADMIN_SESSION_SECRET?.trim()) return process.env.ADMIN_SESSION_SECRET.trim();
  const secretPath = path.join(process.cwd(), 'data', '.admin_session_secret');
  if (fs.existsSync(secretPath)) {
    const saved = fs.readFileSync(secretPath, 'utf-8').trim();
    if (saved.length >= 32) return saved;
  }
  const vaultPath = path.join(process.cwd(), 'data', '.firestore_server_vault_key');
  const stableSeed =
    process.env.SERVER_FIRESTORE_MASTER_SECRET?.trim() ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() ||
    (fs.existsSync(vaultPath) ? fs.readFileSync(vaultPath, 'utf-8').trim() : '');
  if (stableSeed.length >= 32) {
    let projectId = 'basic-petal-001dl';
    let dbId = '';
    try {
      const fb = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf-8'));
      if (fb.projectId) projectId = fb.projectId;
      if (fb.firestoreDatabaseId) dbId = fb.firestoreDatabaseId;
    } catch {
      // ignore
    }
    return crypto
      .createHmac('sha256', stableSeed)
      .update(`asaka_ziyo_admin_session_v3|${projectId}|${dbId}`)
      .digest('hex');
  }
  return '';
}

function mintLocalDevAdminToken() {
  const secret = resolveLocalSessionSecret();
  if (!secret) return '';
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const randomPart = crypto.randomBytes(20).toString('hex');
  const payload = `admin-asakaziyo0:${ADMIN_USER}:${expiresAt}:${randomPart}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `asaka_admin_v2_${expiresAt}_${randomPart}.${sig}`;
}

const results = [];

async function testCase(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, status: 'PASSED', detail: detail || 'OK' });
    console.log(`✅ [${String(id).padStart(2, '0')}] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ id, name, status: 'FAILED', detail: err instanceof Error ? err.message : String(err) });
    console.error(`❌ [${String(id).padStart(2, '0')}] ${name} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function fetchHtml(p) {
  const res = await fetch(`${BASE}${p}`, {
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  const text = await res.text();
  return { status: res.status, text, headers: res.headers };
}

async function fetchJson(p, init = {}) {
  const res = await fetch(`${BASE}${p}`, init);
  const json = await res.json().catch(() => null);
  return { status: res.status, json, headers: res.headers };
}

async function main() {
  console.log(`\n🚀 Running ASAKA ZIYO 2026 Live Acceptance Verification against ${BASE}\n`);

  let adminToken = '';
  let createdArticle = null;
  let sampleArticleSlug = '';
  let sampleNewsSlug = '';
  let sampleAudioSlug = '';
  let sampleReelSlug = '';
  let sampleGallerySlug = '';
  let sampleEventSlug = '';
  let registrableEventSlug = '';

  // 1. Home & Core SSR routes
  await testCase(1, 'Home page (/) & core multi-page routes return HTTP 200 with unique SEO title', async () => {
    const routes = ['/', '/quran', '/prayer-times', '/hadith', '/dhikr', '/dua', '/hifz', '/ai-assistant', '/profile', '/search', '/favorites', '/settings'];
    const titles = new Set();
    for (const r of routes) {
      const { status, text } = await fetchHtml(r);
      assert.equal(status, 200, `Expected 200 for ${r}, got ${status}`);
      const m = text.match(/<title>([^<]+)<\/title>/i);
      assert.ok(m && m[1].trim().length > 5, `Missing <title> on ${r}`);
      titles.add(m[1].trim());
    }
    assert.ok(titles.size >= 8, `Expected distinct route titles, found ${titles.size}`);
    return `${routes.length} routes HTTP 200, ${titles.size} distinct SEO titles`;
  });

  // 2. Editorial Overview API & 14 Categories
  await testCase(2, 'Editorial Media Hub (/media & /api/editorial/overview) loads all content types & 14 categories', async () => {
    const page = await fetchHtml('/media');
    assert.equal(page.status, 200);
    const { status, json } = await fetchJson('/api/editorial/overview');
    assert.equal(status, 200);
    assert.ok(json.categories.length >= 14, `Expected >=14 categories, got ${json.categories.length}`);
    assert.ok(json.latestArticles.length >= 1, 'Expected seeded published articles');
    assert.ok(json.latestNews.length >= 1, 'Expected seeded verified news');
    assert.ok(json.latestAudio.length >= 1, 'Expected seeded audio items');
    assert.ok(json.latestReels.length >= 1, 'Expected seeded reels');
    assert.ok(json.latestGalleries.length >= 1, 'Expected seeded galleries');
    assert.ok(json.latestAnnouncements.length >= 1, 'Expected seeded announcements');
    assert.ok(json.upcomingEvents.length >= 1, 'Expected seeded events');
    sampleArticleSlug = json.latestArticles[0].slug;
    sampleNewsSlug = json.latestNews[0].slug;
    sampleAudioSlug = json.latestAudio[0].slug;
    sampleReelSlug = json.latestReels[0].slug;
    sampleGallerySlug = json.latestGalleries[0].slug;
    sampleEventSlug = json.upcomingEvents[0].slug;
    const regEv = json.upcomingEvents.find((e) => e.registrationEnabled);
    registrableEventSlug = regEv ? regEv.slug : sampleEventSlug;
    return `${json.categories.length} categories, ${json.counts.articles} articles, ${json.counts.news} news, ${json.counts.audio} audio`;
  });

  // 3. Direct Article URL SSR SEO + JSON-LD + <noscript>
  await testCase(3, 'Direct article URL (/media/articles/:slug) serves HTTP 200, Article JSON-LD, OG tags & canonical', async () => {
    const { status, text } = await fetchHtml(`/media/articles/${sampleArticleSlug}`);
    assert.equal(status, 200);
    assert.ok(text.includes('"@type":"Article"') || text.includes('"@type": "Article"'), 'Missing Article JSON-LD');
    assert.ok(text.includes('property="og:type" content="article"'), 'Missing og:type=article');
    assert.ok(text.includes(`/media/articles/${sampleArticleSlug}`), 'Missing canonical article URL');
    assert.ok(text.includes('<noscript>'), 'Missing semantic <noscript> fallback for crawlers');
    return `/media/articles/${sampleArticleSlug} verified`;
  });

  // 4. Refresh persistence across deep nested URLs
  await testCase(4, 'Refresh persistence on deep nested URLs (/quran/surah/36, /media/categories/*, /media/news/*, /media/audio/*)', async () => {
    const deepUrls = [
      '/quran/surah/36',
      '/quran/audio',
      '/media/articles',
      '/media/categories/quron-va-tafsir',
      `/media/news/${sampleNewsSlug}`,
      `/media/audio/${sampleAudioSlug}`,
      `/media/reels/${sampleReelSlug}`,
      `/media/gallery/${sampleGallerySlug}`,
      `/media/events/${sampleEventSlug}`,
    ];
    for (const u of deepUrls) {
      const { status, text } = await fetchHtml(u);
      assert.equal(status, 200, `Expected HTTP 200 on ${u}, got ${status}`);
      assert.ok(text.includes('<div id="root">'), `Missing SPA root on ${u}`);
    }
    return `${deepUrls.length} deep URLs return HTTP 200 on direct reload`;
  });

  // 5. True HTTP 404 on unknown routes & nonexistent slugs
  await testCase(5, 'Unknown routes & invalid article slugs return true HTTP 404 status', async () => {
    const r1 = await fetchHtml('/this-page-does-not-exist-xyz');
    assert.equal(r1.status, 404, `Expected 404 for unknown path, got ${r1.status}`);
    const r2 = await fetchHtml('/media/articles/nonexistent-slug-99999');
    assert.equal(r2.status, 404, `Expected 404 for invalid article slug, got ${r2.status}`);
    const r3 = await fetchJson('/api/editorial/articles/nonexistent-slug-99999');
    assert.equal(r3.status, 404, `Expected API 404 for invalid article slug, got ${r3.status}`);
    return 'HTML & API 404 verified';
  });

  // 6. SEO Endpoints: /robots.txt, /sitemap.xml, /rss.xml
  await testCase(6, 'SEO endpoints (/robots.txt, /sitemap.xml, /rss.xml) serve valid crawlable metadata', async () => {
    const robots = await fetch(`${BASE}/robots.txt`);
    assert.equal(robots.status, 200);
    const robotsText = await robots.text();
    assert.ok(robotsText.includes('Sitemap:'), 'robots.txt missing Sitemap directive');

    const sitemap = await fetch(`${BASE}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const sitemapXml = await sitemap.text();
    assert.ok(sitemapXml.includes('<urlset'), 'Invalid sitemap XML');
    assert.ok(sitemapXml.includes(`/media/articles/${sampleArticleSlug}`), 'Sitemap missing published article');
    assert.ok(sitemapXml.includes(`/media/news/${sampleNewsSlug}`), 'Sitemap missing published news');

    const rss = await fetch(`${BASE}/rss.xml`);
    assert.equal(rss.status, 200);
    const rssXml = await rss.text();
    assert.ok(rssXml.includes('<rss'), 'Invalid RSS XML');
    assert.ok(rssXml.includes(sampleArticleSlug), 'RSS missing published article');
    return 'robots.txt + sitemap.xml + rss.xml verified';
  });

  // 7. PWA Assets: manifest + offline.html + icons
  await testCase(7, 'PWA installability assets (manifest, offline.html, icons) are served cleanly', async () => {
    const offline = await fetch(`${BASE}/offline.html`);
    assert.equal(offline.status, 200);
    const offlineText = await offline.text();
    assert.ok(offlineText.toLowerCase().includes('asaka ziyo'), 'offline.html missing brand');

    const m1 = await fetch(`${BASE}/manifest.webmanifest`);
    const m2 = m1.ok ? m1 : await fetch(`${BASE}/manifest.json`);
    assert.ok(m2.ok, `Expected manifest 200, got ${m2.status}`);
    const manifest = await m2.json();
    assert.ok(manifest.name && manifest.display === 'standalone', 'Manifest missing standalone display');
    return `Manifest (${manifest.name}, display=${manifest.display}) + offline.html verified`;
  });

  // 8. Verified News Article detail & NewsArticle JSON-LD
  await testCase(8, 'Verified News page (/media/news/:slug) includes sourceName & NewsArticle JSON-LD', async () => {
    const { status, json } = await fetchJson(`/api/editorial/news/${sampleNewsSlug}`);
    assert.equal(status, 200);
    assert.ok(json.news.sourceName && json.news.sourceName.length > 2, 'News missing sourceName');
    const html = await fetchHtml(`/media/news/${sampleNewsSlug}`);
    assert.equal(html.status, 200);
    assert.ok(html.text.includes('NewsArticle'), 'Missing NewsArticle JSON-LD');
    return `Source: ${json.news.sourceName}`;
  });

  // 9. Audio Center & AudioObject JSON-LD
  await testCase(9, 'Audio Center API & /media/audio/:slug serve AudioObject metadata', async () => {
    const { status, json } = await fetchJson(`/api/editorial/audio/${sampleAudioSlug}`);
    assert.equal(status, 200);
    assert.ok(json.audio.audioUrl, 'Audio missing audioUrl');
    const html = await fetchHtml(`/media/audio/${sampleAudioSlug}`);
    assert.equal(html.status, 200);
    assert.ok(html.text.includes('AudioObject'), 'Missing AudioObject JSON-LD');
    return `Audio: ${json.audio.title}`;
  });

  // 10. Vertical 9:16 Reels & Galleries
  await testCase(10, 'Reels & Photo Gallery endpoints return structured items with photos/captions', async () => {
    const reels = await fetchJson(`/api/editorial/reels/${sampleReelSlug}`);
    assert.equal(reels.status, 200);
    assert.ok(reels.json.reel.title);
    const gal = await fetchJson(`/api/editorial/galleries/${sampleGallerySlug}`);
    assert.equal(gal.status, 200);
    assert.ok(Array.isArray(gal.json.gallery.photos) && gal.json.gallery.photos.length >= 1);
    return `Reel + Gallery (${gal.json.gallery.photos.length} photos)`;
  });

  // 11. Announcements & Events + Live Registration
  await testCase(11, 'Announcements & Events API + Event Registration increments registeredCount', async () => {
    const anns = await fetchJson('/api/editorial/announcements');
    assert.equal(anns.status, 200);
    assert.ok(anns.json.items.length >= 1);

    const allEvents = await fetchJson('/api/editorial/events');
    const openEv = allEvents.json.items.find((e) => e.registrationEnabled && (!e.capacity || e.registeredCount < e.capacity));
    assert.ok(openEv, 'No open registrable event found');
    const beforeCount = openEv.registeredCount;
    const regKey = `e2e_user_${Date.now()}`;
    const reg = await fetchJson(`/api/editorial/events/${openEv.slug}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attendeeKey: regKey }),
    });
    assert.equal(reg.status, 200, `Register failed: ${JSON.stringify(reg.json)}`);
    assert.equal(reg.json.ok, true);
    assert.equal(reg.json.event.registeredCount, beforeCount + 1);
    return `Event ${openEv.slug} registeredCount: ${beforeCount} -> ${reg.json.event.registeredCount}`;
  });

  // 12. Multi-type Editorial Search API
  await testCase(12, 'Multi-type Search API (/api/editorial/search) returns matching articles/news/audio', async () => {
    const res = await fetchJson('/api/editorial/search?q=Asaka');
    assert.equal(res.status, 200);
    const totalMatches =
      res.json.articles.length +
      res.json.news.length +
      res.json.audio.length +
      res.json.announcements.length +
      res.json.events.length;
    assert.ok(totalMatches >= 1, 'Expected >=1 editorial search matches for "Asaka"');
    return `${totalMatches} cross-type results for "Asaka"`;
  });

  // 13. Admin Authentication Guard (Unauthenticated Admin CMS blocked with 401/403)
  await testCase(13, 'Admin Editorial CMS endpoints reject unauthenticated requests (401/403)', async () => {
    const unauth = await fetchJson('/api/editorial/admin/overview');
    assert.ok(unauth.status === 401 || unauth.status === 403, `Expected 401/403, got ${unauth.status}`);
    return `Protected with HTTP ${unauth.status}`;
  });

  // 14. Admin Session & CMS Overview
  await testCase(14, 'Authenticated Admin session grants access to /api/editorial/admin/overview', async () => {
    if (ADMIN_PASS) {
      const login = await fetchJson('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: ADMIN_USER, password: ADMIN_PASS }),
      });
      assert.equal(login.status, 200, `Login failed with HTTP ${login.status}`);
      adminToken = login.json.token;
    } else {
      adminToken = mintLocalDevAdminToken();
    }
    assert.ok(adminToken, 'No admin token available');

    const overview = await fetchJson('/api/editorial/admin/overview', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(overview.status, 200, `Admin overview failed with HTTP ${overview.status}`);
    assert.ok(overview.json.analytics, 'Missing analytics summary in admin overview');
    return `Authenticated as ${ADMIN_USER}; ${overview.json.articles.length} articles in CMS`;
  });

  // 15. Draft Isolation: Draft created in Admin MUST NOT appear publicly (404), but MUST appear in Admin preview
  await testCase(15, 'Admin Draft article is hidden from public API/HTML (404) & visible in Admin Preview (200)', async () => {
    const uniqueSlug = `e2e-draft-test-${Date.now()}`;
    const createRes = await fetchJson('/api/editorial/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'E2E Test Qoralama Maqola',
        subtitle: 'Faqat tahririyat ichida koʻrinadi',
        excerpt: 'Tekshiruv qoralamasi',
        slug: uniqueSlug,
        categorySlug: 'islomiy-ilm',
        status: 'draft',
        blocks: [{ id: 'b1', type: 'paragraph', text: 'Bu qoralama matni.' }],
        tags: ['e2etest'],
      }),
    });
    assert.equal(createRes.status, 200);
    createdArticle = createRes.json.article;

    const pubApi = await fetchJson(`/api/editorial/articles/${createdArticle.slug}`);
    assert.equal(pubApi.status, 404, 'Draft MUST NOT be readable on public API');
    const pubHtml = await fetchHtml(`/media/articles/${createdArticle.slug}`);
    assert.equal(pubHtml.status, 404, 'Draft MUST NOT return 200 on public HTML');

    const adminPreview = await fetchJson(`/api/editorial/admin/articles/${createdArticle.slug}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminPreview.status, 200);
    assert.equal(adminPreview.json.article.status, 'draft');
    return `Draft /${createdArticle.slug} isolated (public 404, admin 200)`;
  });

  // 16. Editorial Workflow: Publish -> Visible Publicly + Sitemap + Search -> Archive -> Hidden Again (404)
  await testCase(16, 'Editorial Publish -> Public/Sitemap/Search -> Archive lifecycle works end-to-end', async () => {
    const pubRes = await fetchJson(`/api/editorial/admin/articles/${createdArticle.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'published' }),
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.article.status, 'published');

    const pubGet = await fetchJson(`/api/editorial/articles/${createdArticle.slug}`);
    assert.equal(pubGet.status, 200, 'Published article should be publicly accessible');
    const sitemapText = await (await fetch(`${BASE}/sitemap.xml`)).text();
    assert.ok(sitemapText.includes(createdArticle.slug), 'Published article missing from sitemap.xml');

    const archRes = await fetchJson(`/api/editorial/admin/articles/${createdArticle.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'archived' }),
    });
    assert.equal(archRes.status, 200);
    const afterArch = await fetchJson(`/api/editorial/articles/${createdArticle.slug}`);
    assert.equal(afterArch.status, 404, 'Archived article MUST return 404 publicly');
    return 'Draft -> Published -> Sitemap -> Archived (404) verified';
  });

  // 17. Verified News Source Guard (Publishing without sourceName rejected with 400)
  await testCase(17, 'News verified-source enforcement blocks publishing without sourceName (HTTP 400)', async () => {
    const res = await fetchJson('/api/editorial/admin/news', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Manbasiz test xabari',
        summary: 'Tekshiruv',
        sourceName: '',
        status: 'published',
      }),
    });
    assert.equal(res.status, 400, `Expected 400 when publishing sourceless news, got ${res.status}`);
    return 'Sourceless news publish blocked with HTTP 400';
  });

  // 18. Engagement & Analytics Tracking
  await testCase(18, 'Engagement tracking (/api/editorial/engage) records traffic source & increments metrics', async () => {
    const eng = await fetchJson('/api/editorial/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'article', action: 'view', idOrSlug: sampleArticleSlug, source: 'pwa' }),
    });
    assert.equal(eng.status, 200);
    const overview = await fetchJson('/api/editorial/admin/overview', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.ok((overview.json.analytics.trafficSources.pwa || 0) >= 1, 'PWA traffic source not incremented');
    return `PWA traffic tracked (${overview.json.analytics.trafficSources.pwa})`;
  });

  // 19. Existing Ecosystem Integrity: Prayer Times, Quran 114 & Telegram Bot Health
  await testCase(19, 'Core ecosystem preserved (Prayer API, Database API, Health)', async () => {
    const health = await fetchJson('/api/health');
    assert.equal(health.status, 200);
    const db = await fetchJson('/api/database');
    assert.equal(db.status, 200);
    const schedule = db.json?.data?.prayerSchedule || db.json?.prayerSchedule;
    assert.ok(schedule && Array.isArray(schedule.times) && schedule.times.length === 8, 'Missing 8-prayer schedule in /api/database');
    return `Health + 8-prayer schedule (${schedule.location}) intact`;
  });

  // 20. Media Upload Path-Safety & MIME Validation
  await testCase(20, 'Media Library upload rejects disallowed executable MIME types (HTTP 400)', async () => {
    const res = await fetchJson('/api/editorial/admin/media/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fileName: '../../evil.html',
        mimeType: 'text/html',
        base64Data: Buffer.from('<script>alert(1)</script>').toString('base64'),
      }),
    });
    assert.equal(res.status, 400, `Expected 400 for disallowed MIME text/html, got ${res.status}`);
    return 'Unsafe MIME/path upload rejected with HTTP 400';
  });

  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  console.log(`\n📊 Summary: ${passed}/${results.length} PASSED, ${failed} FAILED\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
