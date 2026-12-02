import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EditorialCmsService } from '../src/services/editorialCmsServer';
import { parseAppRoute, resolveTelegramStartParamPath, tabToCanonicalPath } from '../src/utils/appRouter';
import { resolveRouteSeo, buildSitemapXml, buildRssFeedXml, buildRobotsTxt } from '../src/services/seoRenderer';
import { toNewUzbekAlphabet } from '../src/utils/newUzbekAlphabet';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-cms-test-'));
const storePath = path.join(tmpDir, 'editorial_store.json');
const uploadsRoot = path.join(tmpDir, 'uploads');
let telegramPushes: Array<{ title: string; slug: string; kind: string }> = [];

const cms = new EditorialCmsService({
  storePath,
  uploadsRoot,
  onPublishToTelegram: async (payload) => {
    telegramPushes.push({ title: payload.title, slug: payload.slug, kind: payload.kind });
  },
});

test('1. Multi-page appRouter parses all canonical, nested, legacy, and Telegram start_param URLs + 404', () => {
  assert.equal(parseAppRoute('/').tab, 'home');
  assert.equal(parseAppRoute('/all').tab, 'all_sections');
  assert.equal(parseAppRoute('/barchasi').tab, 'all_sections');
  assert.equal(resolveTelegramStartParamPath('barchasi'), '/all');
  assert.equal(tabToCanonicalPath('all_sections'), '/all');
  assert.equal(resolveRouteSeo('/all', 'https://asakaziyo.uz', cms).statusCode, 200);
  assert.equal(parseAppRoute('/quran').tab, 'quran');
  assert.equal(parseAppRoute('/quran/surah/36').surahId, 36);
  assert.equal(parseAppRoute('/quran/audio').quranMode, 'audio');
  assert.equal(parseAppRoute('/hifz').tab, 'hifz_istiqomat');
  assert.equal(parseAppRoute('/prayer-times').tab, 'prayer');
  assert.equal(parseAppRoute('/dua').dhikrMode, 'dua');
  assert.equal(parseAppRoute('/media').mediaRoute?.view, 'hub');
  assert.equal(parseAppRoute('/media/articles/test-slug').mediaRoute?.view, 'article_detail');
  assert.equal(parseAppRoute('/media/categories/quron-va-tafsir').mediaRoute?.view, 'articles');
  assert.equal(parseAppRoute('/media/news/xabar-1').mediaRoute?.view, 'news_detail');
  assert.equal(parseAppRoute('/media/audio/tilovat-1').mediaRoute?.view, 'audio_detail');
  assert.equal(parseAppRoute('/media/reels/reel-1').mediaRoute?.view, 'reel_detail');
  assert.equal(parseAppRoute('/media/gallery/gal-1').mediaRoute?.view, 'gallery_detail');
  assert.equal(parseAppRoute('/media/photo-stories').mediaRoute?.view, 'gallery');
  assert.equal(parseAppRoute('/media/announcements/elon-1').mediaRoute?.view, 'announcement_detail');
  assert.equal(parseAppRoute('/media/events/tadbir-1').mediaRoute?.view, 'event_detail');
  assert.equal(parseAppRoute('/unknown-xyz-path').isNotFound, true);
  assert.equal(resolveTelegramStartParamPath('article_quron-odoblari'), '/media/articles/quron-odoblari');
  assert.equal(resolveTelegramStartParamPath('news_asaka-yangilik'), '/media/news/asaka-yangilik');
  assert.equal(resolveTelegramStartParamPath('surah_67'), '/quran/surah/67');
  assert.equal(tabToCanonicalPath('media_center'), '/media');
  assert.equal(tabToCanonicalPath('articles'), '/media/articles');
});

test('1B. Fresh CMS store contains zero synthetic demo/seed content and bridges real Admin DB content cleanly', () => {
  const initialOverview = cms.getPublicOverview();
  assert.equal(initialOverview.latestArticles.length, 0, 'Fresh store must not auto-seed demo articles');
  assert.equal(initialOverview.latestNews.length, 0, 'Fresh store must not auto-seed demo news');
  assert.equal(initialOverview.latestAudio.length, 0, 'Fresh store must not auto-seed demo audio');
  assert.equal(initialOverview.latestReels.length, 0, 'Fresh store must not auto-seed demo reels');
  assert.equal(initialOverview.latestGalleries.length, 0, 'Fresh store must not auto-seed demo galleries');
  assert.ok(initialOverview.categories.length >= 10, 'Editorial taxonomy categories should be present');

  const syncStats = cms.syncFromMainDatabase({
    articles: [
      {
        id: 'real-admin-art-1',
        titleUz: 'Рамазон маърифати',
        excerptUz: 'Рамазон ойининг фазилатлари ҳақида мақола.',
        bodyParagraphsUz: ['Биринчи хатбоши.', 'Иккинчи хатбоши.'],
        author: 'Бош Имом',
        category: 'Maʼnaviyat',
        publishedAt: '2026-03-10',
        isPublished: true,
      },
      {
        id: 'debug-art-99999',
        titleUz: 'Debug Test Article',
        isPublished: true,
      },
    ],
    news: [
      {
        id: 'real-news-1',
        titleUz: 'Асакада маърифий тадбир',
        summaryUz: 'Расмий янгилик.',
        publishedAt: '2026-03-11',
        isPublished: true,
      },
    ],
    mediaPosts: [
      {
        id: 'post-1',
        type: 'photo',
        title: 'Legacy Seed Photo',
        mediaUrl: 'https://images.unsplash.com/photo-fake',
        isPublished: true,
      },
      {
        id: 'admin-photo-1',
        type: 'photo',
        title: 'Asaka Jome Masjidi Lavhasi',
        mediaUrl: '/uploads/real-masjid.jpg',
        isPublished: true,
      },
    ],
  });
  assert.ok(syncStats.syncedCount >= 3);
  const afterSync = cms.getPublicOverview();
  assert.equal(afterSync.latestArticles.length, 1, 'Only real admin article should sync (debug excluded)');
  assert.equal(afterSync.latestNews.length, 1, 'Real admin news should sync');
  assert.equal(afterSync.latestGalleries.length, 1, 'Only real admin photo should sync (post-1 seed excluded)');
});

test('2. Draft isolation -> Preview -> 6-state Workflow -> Publish (+Telegram) -> Archive -> Hidden (404)', async () => {
  telegramPushes = [];
  const draft = await cms.upsertArticle(
    {
      title: 'Test Tahririy Maqola',
      subtitle: 'Qoralama tekshiruvi',
      excerpt: 'Ushbu maqola faqat admin koʻrishi uchun yaratildi.',
      categorySlug: 'islomiy-ilm',
      status: 'draft',
      blocks: [
        { id: 'b1', type: 'paragraph', text: 'Birinchi paragraf matni.' },
        { id: 'b2', type: 'quote', text: 'Ilm olish har bir muslim uchun farzdir.', attribution: 'Hadis' },
      ],
      tags: ['ilm', 'asaka'],
    },
    'menageradmin'
  );

  // Draft must NOT appear publicly
  assert.equal(cms.getArticleBySlug(draft.slug, false), null);
  // Draft MUST appear in admin preview
  assert.ok(cms.getArticleBySlug(draft.slug, true));
  // SEO resolver returns 404 for unpublished draft
  const draftSeo = resolveRouteSeo(`/media/articles/${draft.slug}`, 'https://asakaziyo.uz', cms);
  assert.equal(draftSeo.statusCode, 404);

  // Transition through in_review -> approved -> published with Telegram push
  await cms.transitionArticleStatus(draft.id, 'in_review', 'menageradmin');
  await cms.transitionArticleStatus(draft.id, 'approved', 'menageradmin');
  const published = await cms.transitionArticleStatus(draft.id, 'published', 'menageradmin', {
    publishToTelegram: true,
  });
  assert.equal(published?.status, 'published');
  assert.ok((published?.revisions?.length || 0) >= 3, 'Revision history should record transitions');
  assert.equal(telegramPushes.length, 1, 'Telegram publish hook should fire once');
  assert.equal(telegramPushes[0].slug, draft.slug);

  // Now visible publicly + in SEO + Sitemap + RSS + Search
  assert.ok(cms.getArticleBySlug(draft.slug, false));
  const pubSeo = resolveRouteSeo(`/media/articles/${draft.slug}`, 'https://asakaziyo.uz', cms);
  assert.equal(pubSeo.statusCode, 200);
  assert.ok(buildSitemapXml('https://asakaziyo.uz', cms).includes(draft.slug));
  assert.ok(buildRssFeedXml('https://asakaziyo.uz', cms).includes(draft.slug));
  assert.ok(buildRobotsTxt('https://asakaziyo.uz').includes('Sitemap:'));

  // Archive -> Hidden from public again
  await cms.transitionArticleStatus(draft.id, 'archived', 'menageradmin');
  assert.equal(cms.getArticleBySlug(draft.slug, false), null);
  const archSeo = resolveRouteSeo(`/media/articles/${draft.slug}`, 'https://asakaziyo.uz', cms);
  assert.equal(archSeo.statusCode, 404);
});

test('3. Verified News requires sourceName before publishing', async () => {
  await assert.rejects(
    async () => {
      await cms.upsertNews(
        {
          title: 'Manbasiz yangilik',
          summary: 'Tekshiruv',
          sourceName: '',
          status: 'published',
        },
        'menageradmin'
      );
    },
    /manba/i
  );

  const verified = await cms.upsertNews(
    {
      title: 'Asaka tumanida rasmiy maʼrifiy uchrashuv oʻtkazildi',
      summary: 'Rasmiy manbali tasdiqlangan yangilik.',
      bodyParagraphs: ['Batafsil maʼlumotlar.'],
      sourceName: 'Oʻzbekiston musulmonlari idorasi',
      sourceUrl: 'https://muslim.uz',
      status: 'published',
      newsType: 'official',
    },
    'menageradmin'
  );
  assert.equal(verified.status, 'published');
  assert.ok(cms.getNewsBySlug(verified.slug, false));
});

test('4. Media Library rejects unsafe MIME types & path traversal, accepts valid PNG upload + autoPublish', async () => {
  await assert.rejects(async () => {
    await cms.uploadMediaAsset({
      fileName: '../../../etc/passwd.html',
      mimeType: 'text/html',
      base64Data: Buffer.from('<script>alert(1)</script>').toString('base64'),
      uploadedBy: 'menageradmin',
    });
  }, /ruxsat etilmagan|format/i);

  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  ).toString('base64');
  const uploaded = await cms.uploadMediaAsset({
    fileName: '../safe-cover.png',
    mimeType: 'image/png',
    base64Data: tinyPng,
    altText: 'Asaka Jome Masjidi Tashqi Koʻrinishi',
    uploadedBy: 'menageradmin',
    autoPublish: true,
  });
  const asset = uploaded.asset;
  assert.ok(asset.url.startsWith('/uploads/editorial/') || asset.url.startsWith('/api/editorial/media-stream/'));
  assert.ok(!asset.fileName.includes('..'));
  assert.ok(fs.existsSync(path.join(uploadsRoot, path.basename(asset.url))));
  assert.ok(uploaded.publishedItem, 'autoPublish should create a public gallery item immediately');
  assert.ok(
    cms.getPublicOverview().latestGalleries.some((g) => g.id === uploaded.publishedItem?.id),
    'Auto-published gallery item must appear immediately in public overview'
  );
});

test('5. Engagement analytics & New Uzbek Alphabet (uz-Latn-new) accuracy', () => {
  const overview = cms.getPublicOverview();
  const slug = overview.latestArticles[0].slug;
  cms.recordEngagement({ kind: 'article', action: 'view', idOrSlug: slug, source: 'pwa' });
  cms.recordEngagement({ kind: 'page', action: 'view', idOrSlug: '/media', source: 'telegram_miniapp' });
  const summary = cms.getAnalyticsSummary();
  assert.ok((summary.trafficSources.pwa || 0) >= 1);
  assert.ok((summary.trafficSources.telegram_miniapp || 0) >= 1);

  assert.equal(toNewUzbekAlphabet('shahar chiroyli oʻzbekiston gʻalaba'), 'şahar çiroyli özbekiston ğalaba');
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
