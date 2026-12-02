import express, { Request, Response, RequestHandler } from 'express';
import { EditorialCmsService } from '../src/services/editorialCmsServer';
import type { EditorialWorkflowStatus } from '../src/types/editorial';

export interface EditorialRouterDeps {
  cms: EditorialCmsService;
  requireAdminAuth: RequestHandler;
  getActorName?: (req: Request) => string;
}

const ALLOWED_ENGAGE_KINDS = new Set([
  'page',
  'article',
  'news',
  'audio',
  'reel',
  'gallery',
  'announcement',
  'event',
]);
const ALLOWED_ENGAGE_ACTIONS = new Set(['view', 'like', 'bookmark', 'play']);

export function createEditorialCmsRouter(deps: EditorialRouterDeps): express.Router {
  const router = express.Router();
  const { cms, requireAdminAuth } = deps;
  const actorOf = (req: Request) => deps.getActorName?.(req) || 'admin';

  // =========================================================================
  // PUBLIC READ & ENGAGEMENT ENDPOINTS (Never returns drafts/unpublished)
  // =========================================================================

  router.get('/overview', (_req: Request, res: Response) => {
    res.json(cms.getPublicOverview());
  });

  router.get('/categories', (_req: Request, res: Response) => {
    res.json({ items: cms.getCategories(false) });
  });

  router.get('/authors', (_req: Request, res: Response) => {
    res.json({ items: cms.getAuthors() });
  });

  router.get('/articles', (req: Request, res: Response) => {
    const sortParam = String(req.query.sort || 'latest');
    const sort = ['latest', 'popular', 'oldest', 'recommended', 'editors_pick'].includes(sortParam)
      ? (sortParam as 'latest' | 'popular' | 'oldest' | 'recommended' | 'editors_pick')
      : 'latest';
    res.json(
      cms.listArticles({
        includeAll: false,
        category: req.query.category ? String(req.query.category) : undefined,
        authorId: req.query.authorId ? String(req.query.authorId) : undefined,
        tag: req.query.tag ? String(req.query.tag) : undefined,
        sectionTag: req.query.sectionTag ? String(req.query.sectionTag) : undefined,
        q: req.query.q ? String(req.query.q) : undefined,
        sort,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 12,
      })
    );
  });

  router.get('/articles/:slug', (req: Request, res: Response) => {
    const detail = cms.getArticleBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Maqola topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/news', (req: Request, res: Response) => {
    const sortParam = String(req.query.sort || 'latest');
    const sort = ['latest', 'oldest', 'popular'].includes(sortParam)
      ? (sortParam as 'latest' | 'oldest' | 'popular')
      : 'latest';
    res.json(
      cms.listNews({
        includeAll: false,
        category: req.query.category ? String(req.query.category) : undefined,
        newsType: req.query.newsType ? String(req.query.newsType) : undefined,
        q: req.query.q ? String(req.query.q) : undefined,
        sort,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 12,
      })
    );
  });

  router.get('/news/:slug', (req: Request, res: Response) => {
    const detail = cms.getNewsBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Yangilik topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/audio', (req: Request, res: Response) => {
    res.json(
      cms.listAudio({
        includeAll: false,
        category: req.query.category ? String(req.query.category) : undefined,
        q: req.query.q ? String(req.query.q) : undefined,
      })
    );
  });

  router.get('/audio/:slug', (req: Request, res: Response) => {
    const detail = cms.getAudioBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Audio material topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/reels', (req: Request, res: Response) => {
    res.json(
      cms.listReels({
        includeAll: false,
        category: req.query.category ? String(req.query.category) : undefined,
      })
    );
  });

  router.get('/reels/:slug', (req: Request, res: Response) => {
    const detail = cms.getReelBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Reel videosi topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/galleries', (req: Request, res: Response) => {
    const rawKind = req.query.kind ? String(req.query.kind) : undefined;
    const kind = rawKind === 'photo_story' || rawKind === 'gallery' ? rawKind : undefined;
    res.json(cms.listGalleries({ includeAll: false, kind }));
  });

  router.get('/galleries/:slug', (req: Request, res: Response) => {
    const detail = cms.getGalleryBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Foto galereya topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/announcements', (req: Request, res: Response) => {
    res.json(
      cms.listAnnouncements({
        includeAll: false,
        category: req.query.category ? String(req.query.category) : undefined,
      })
    );
  });

  router.get('/announcements/:slug', (req: Request, res: Response) => {
    const detail = cms.getAnnouncementBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Eʼlon topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.get('/events', (req: Request, res: Response) => {
    const rawScope = String(req.query.scope || 'all');
    const scope = rawScope === 'upcoming' || rawScope === 'past' ? rawScope : 'all';
    res.json(cms.listEvents({ includeAll: false, scope }));
  });

  router.get('/events/:slug', (req: Request, res: Response) => {
    const detail = cms.getEventBySlug(String(req.params.slug || ''), false);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Tadbir topilmadi.' });
      return;
    }
    res.json(detail);
  });

  router.post('/events/:slug/register', (req: Request, res: Response) => {
    const attendeeKey = String(req.body?.attendeeKey || '').trim();
    const result = cms.registerForEvent(String(req.params.slug || ''), attendeeKey);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  router.get('/search', (req: Request, res: Response) => {
    res.json(cms.searchAll(String(req.query.q || '')));
  });

  router.post('/engage', (req: Request, res: Response) => {
    const kind = String(req.body?.kind || '');
    const action = String(req.body?.action || '');
    if (!ALLOWED_ENGAGE_KINDS.has(kind) || !ALLOWED_ENGAGE_ACTIONS.has(action)) {
      res.status(400).json({ ok: false, error: 'Notoʻgʻri engagement parametri.' });
      return;
    }
    const result = cms.recordEngagement({
      kind: kind as any,
      action: action as any,
      idOrSlug: req.body?.idOrSlug ? String(req.body.idOrSlug) : undefined,
      source: req.body?.source ? String(req.body.source) : 'web',
    });
    res.json(result);
  });

  // =========================================================================
  // ADMIN CMS ENDPOINTS (Strictly Protected by requireAdminAuth)
  // =========================================================================

  router.get('/admin/overview', requireAdminAuth, (_req: Request, res: Response) => {
    res.json(cms.getAdminOverview());
  });

  router.get('/admin/articles/:slug', requireAdminAuth, (req: Request, res: Response) => {
    const detail = cms.getArticleBySlug(String(req.params.slug || ''), true);
    if (!detail) {
      res.status(404).json({ ok: false, error: 'Maqola topilmadi.' });
      return;
    }
    res.json(detail);
  });

  // Public Range-capable Editorial Media Streaming & Download Endpoint (Firebase Storage primary)
  router.get('/media-stream/:assetId', async (req: Request, res: Response) => {
    try {
      const assetId = String(req.params.assetId || '').trim();
      const wantsDownload = req.query.download === '1';
      let start: number | undefined;
      let end: number | undefined;
      const range = req.headers.range;
      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        if (!match) {
          res.status(416).end();
          return;
        }
        start = match[1] ? parseInt(match[1], 10) : 0;
        end = match[2] ? parseInt(match[2], 10) : undefined;
      }
      const fbToken =
        typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
          ? req.headers['x-firebase-id-token'].trim()
          : undefined;
      const streamRes = await cms.readMediaAssetForStream(assetId, { start, end, firebaseIdToken: fbToken });
      if (!streamRes.ok) {
        if (streamRes.httpStatus === 416) {
          res.status(416).end();
          return;
        }
        res.status(streamRes.httpStatus).json({ ok: false, code: streamRes.errorCode, error: streamRes.error });
        return;
      }

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', streamRes.asset.mimeType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Range, Accept-Ranges');
      if (streamRes.asset.sha256) {
        res.setHeader('ETag', `"${streamRes.asset.sha256}"`);
      }
      if (wantsDownload) {
        const safeName = streamRes.asset.fileName.replace(/["\\\r\n]/g, '_');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
      }
      if (streamRes.isPartial) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${streamRes.start}-${streamRes.end}/${streamRes.totalSize}`);
        res.setHeader('Content-Length', streamRes.chunk.length);
        res.send(streamRes.chunk);
        return;
      }
      res.setHeader('Content-Length', streamRes.chunk.length);
      res.send(streamRes.chunk);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Media oqimida xatolik.' });
    }
  });

  router.get('/admin/diagnostics', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const fbToken =
        typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
          ? req.headers['x-firebase-id-token'].trim()
          : undefined;
      const diagnostics = await cms.getPersistenceDiagnostics(fbToken);
      res.json({ ok: true, diagnostics });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Diagnostika olishda xatolik.' });
    }
  });

  router.post('/admin/reconcile', requireAdminAuth, async (_req: Request, res: Response) => {
    try {
      const report = await cms.reconcilePendingFirestoreWrites();
      const backfill = await cms.backfillStoreToFirestore();
      res.json({ ok: true, report, backfill });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Qayta sinxronlashda xatolik.' });
    }
  });

  router.post('/admin/articles', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const article = await cms.upsertArticle(req.body || {}, actorOf(req), {
        publishToTelegram: Boolean(req.body?.publishToTelegram),
      });
      const sync = cms.getLastWriteSyncResult();
      res.json({ ok: true, article, firestoreSynced: sync.ok, firestoreError: sync.error });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Maqolani saqlashda xatolik.' });
    }
  });

  router.patch('/admin/articles/:id/status', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const status = String(req.body?.status || '') as EditorialWorkflowStatus;
      const updated = await cms.transitionArticleStatus(String(req.params.id || ''), status, actorOf(req), {
        scheduledAt: req.body?.scheduledAt ? String(req.body.scheduledAt) : undefined,
        publishToTelegram: Boolean(req.body?.publishToTelegram),
      });
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Maqola topilmadi.' });
        return;
      }
      const sync = cms.getLastWriteSyncResult();
      res.json({ ok: true, article: updated, firestoreSynced: sync.ok, firestoreError: sync.error });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Statusni oʻzgartirishda xatolik.' });
    }
  });

  router.post('/admin/news', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const news = await cms.upsertNews(req.body || {}, actorOf(req), {
        publishToTelegram: Boolean(req.body?.publishToTelegram),
      });
      const sync = cms.getLastWriteSyncResult();
      res.json({ ok: true, news, firestoreSynced: sync.ok, firestoreError: sync.error });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Yangilikni saqlashda xatolik.' });
    }
  });

  router.post('/admin/audio', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const audio = cms.upsertAudio(req.body || {});
      res.json({ ok: true, audio });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Audioni saqlashda xatolik.' });
    }
  });

  router.post('/admin/reels', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const reel = cms.upsertReel(req.body || {});
      res.json({ ok: true, reel });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Reelni saqlashda xatolik.' });
    }
  });

  router.post('/admin/galleries', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const gallery = cms.upsertGallery(req.body || {});
      res.json({ ok: true, gallery });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Galereyani saqlashda xatolik.' });
    }
  });

  router.post('/admin/announcements', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const announcement = cms.upsertAnnouncement(req.body || {});
      res.json({ ok: true, announcement });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Eʼlonni saqlashda xatolik.' });
    }
  });

  router.post('/admin/events', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const event = cms.upsertEvent(req.body || {});
      res.json({ ok: true, event });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Tadbirni saqlashda xatolik.' });
    }
  });

  router.post('/admin/categories', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const category = cms.upsertCategory(req.body || {});
      res.json({ ok: true, category });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Kategoriyani saqlashda xatolik.' });
    }
  });

  router.post('/admin/authors', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const author = cms.upsertAuthor(req.body || {});
      res.json({ ok: true, author });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Muallifni saqlashda xatolik.' });
    }
  });

  router.post('/admin/media/upload', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const fbToken =
        typeof req.headers['x-firebase-id-token'] === 'string' && req.headers['x-firebase-id-token'].trim().length > 20
          ? req.headers['x-firebase-id-token'].trim()
          : undefined;
      const result = await cms.uploadMediaAsset({
        fileName: String(req.body?.fileName || 'media'),
        mimeType: String(req.body?.mimeType || ''),
        base64Data: String(req.body?.base64Data || ''),
        altText: req.body?.altText,
        caption: req.body?.caption,
        credit: req.body?.credit,
        uploadedBy: actorOf(req),
        autoPublish: Boolean(req.body?.autoPublish),
        publishTitle: req.body?.publishTitle ? String(req.body.publishTitle) : undefined,
        publishCategory: req.body?.publishCategory ? String(req.body.publishCategory) : undefined,
        firebaseIdToken: fbToken,
      });
      res.json({
        ok: true,
        asset: result.asset,
        publishedItem: result.publishedItem || null,
        firestoreSynced: result.firestoreSynced,
        firestoreError: result.firestoreError,
      });
    } catch (err: any) {
      const status = typeof err?.httpStatus === 'number' ? err.httpStatus : 400;
      res.status(status).json({
        ok: false,
        code: err?.code || 'UPLOAD_FAILED',
        error: err?.message || 'Faylni yuklashda xatolik.',
      });
    }
  });

  router.patch('/admin/media/:id', requireAdminAuth, (req: Request, res: Response) => {
    const asset = cms.updateMediaAssetMeta(String(req.params.id || ''), {
      altText: req.body?.altText,
      caption: req.body?.caption,
      credit: req.body?.credit,
    });
    if (!asset) {
      res.status(404).json({ ok: false, error: 'Media fayl topilmadi.' });
      return;
    }
    res.json({ ok: true, asset });
  });

  router.post('/admin/archive', requireAdminAuth, (req: Request, res: Response) => {
    const ok = cms.archiveItem(String(req.body?.kind || ''), String(req.body?.id || ''));
    if (!ok) {
      res.status(404).json({ ok: false, error: 'Arxivlanadigan element topilmadi.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/admin/delete', requireAdminAuth, (req: Request, res: Response) => {
    const ok = cms.deleteItem(String(req.body?.kind || ''), String(req.body?.id || ''));
    if (!ok) {
      res.status(404).json({ ok: false, error: 'Oʻchiriladigan element topilmadi.' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
