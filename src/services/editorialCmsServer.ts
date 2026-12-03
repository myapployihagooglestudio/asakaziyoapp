import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  EditorialAnnouncementItem,
  EditorialAnalyticsSummary,
  EditorialArticle,
  EditorialAudioItem,
  EditorialAuthor,
  EditorialCategory,
  EditorialEventItem,
  EditorialGalleryItem,
  EditorialNewsItem,
  EditorialPersistenceDiagnostics,
  EditorialReelItem,
  EditorialRevision,
  EditorialSearchQueryStat,
  EditorialWorkflowStatus,
  LentaFeedItem,
  LentaFilterKey,
  MediaLibraryAsset,
} from '../types/editorial';
import {
  AudioObjectStorageDriver,
  AudioStorageError,
  buildImmutableEditorialMediaPath,
} from './firebaseAudioStorage';
import {
  SocialMediaPost,
  SocialMediaPlatform,
  SocialMediaContentType,
  computeDownloadAllowed,
  detectSocialUrlStatic,
  resolveSocialPostUrl,
  checkExternalPostAvailability,
} from './socialMediaPostsHelper';

export interface EditorialCmsStore {
  version: number;
  updatedAt: string;
  categories: EditorialCategory[];
  authors: EditorialAuthor[];
  articles: EditorialArticle[];
  news: EditorialNewsItem[];
  audio: EditorialAudioItem[];
  reels: EditorialReelItem[];
  galleries: EditorialGalleryItem[];
  announcements: EditorialAnnouncementItem[];
  events: EditorialEventItem[];
  socialPosts: SocialMediaPost[];
  mediaLibrary: MediaLibraryAsset[];
  analytics: {
    pageViews: number;
    searchQueries: EditorialSearchQueryStat[];
    trafficSources: Record<string, number>;
  };
}

export interface EditorialReconciliationItem {
  collection: string;
  docId: string;
  payload: Record<string, any>;
  attempts: number;
  lastError: string;
  lastAttemptAt: string;
}

export interface EditorialErrorLogEntry {
  id: string;
  operation: string;
  targetId: string;
  code: string;
  message: string;
  createdAt: string;
}

export interface EditorialCmsDeps {
  storePath?: string;
  uploadsRoot?: string;
  audioStorage?: AudioObjectStorageDriver;
  serverWriteFirestoreDoc?: (
    collectionName: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string; code?: string }>;
  serverDeleteFirestoreDoc?: (
    collectionName: string,
    docId: string
  ) => Promise<{ success: boolean; error?: string; code?: string }>;
  onPublishToTelegram?: (payload: {
    kind: 'article' | 'news' | 'announcement' | 'event';
    id: string;
    slug: string;
    title: string;
    summary: string;
    category: string;
    actor: string;
  }) => Promise<void>;
}

const VALID_STATUSES = new Set<EditorialWorkflowStatus>([
  'draft',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'archived',
]);

/**
 * Exact IDs of legacy synthetic seed records that previously shipped in buildDefaultStore().
 * Used strictly for deterministic one-time/startup cleanup without ever touching real admin content.
 */
const PROVEN_SEED_ARTICLE_IDS = new Set([
  'ed-art-1',
  'ed-art-2',
  'ed-art-3',
  'ed-art-4',
  'ed-art-5',
  'ed-art-6',
]);
const PROVEN_SEED_NEWS_IDS = new Set(['ed-news-1', 'ed-news-2', 'ed-news-3']);
const PROVEN_SEED_AUDIO_IDS = new Set(['ed-aud-1', 'ed-aud-2', 'ed-aud-3', 'ed-aud-4', 'ed-aud-5']);
const PROVEN_SEED_REEL_IDS = new Set(['ed-reel-1', 'ed-reel-2', 'ed-reel-3']);
const PROVEN_SEED_GALLERY_IDS = new Set(['ed-gal-1', 'ed-gal-2']);
const PROVEN_SEED_ANNOUNCEMENT_IDS = new Set(['ed-ann-1', 'ed-ann-2', 'ed-ann-3']);
const PROVEN_SEED_EVENT_IDS = new Set(['ed-evt-1', 'ed-evt-2', 'ed-evt-3']);
const PROVEN_SEED_ASSET_IDS = new Set(['asset-1', 'asset-2', 'asset-3', 'asset-4']);
const PROVEN_SEED_AUTHOR_IDS = new Set(['author-abdulloh', 'author-muzaffarxon', 'author-faxriddin']);
const PROVEN_SEED_LEGACY_MEDIA_IDS = new Set(['media-1', 'media-2', 'media-3', 'post-1', 'post-2', 'post-3']);

const PROVEN_SEED_SEARCH_QUERIES = new Set([
  'Qurʼon tadabbur',
  'Asaka namoz vaqtlari',
  'Fargʻona allomalari',
  'Juma maʼruzasi',
]);

function isProvenTestId(id?: string): boolean {
  const s = String(id || '').trim().toLowerCase();
  if (!s) return false;
  return (
    s.startsWith('debug-') ||
    s.startsWith('e2e-test-') ||
    s.startsWith('diag-') ||
    s.startsWith('audit-test-') ||
    s.includes('_e2e_test_')
  );
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

function transliterateToLatin(input: string): string {
  return String(input || '')
    .toLowerCase()
    .split('')
    .map((ch) => (ch in CYRILLIC_TO_LATIN ? CYRILLIC_TO_LATIN[ch] : ch))
    .join('');
}

export function slugifyEditorialText(input: string, fallbackPrefix = 'item'): string {
  const cleaned = transliterateToLatin(input)
    .replace(/o['ʻʼ‘’`]/g, 'o')
    .replace(/g['ʻʼ‘’`]/g, 'g')
    .replace(/[ʻʼ‘’`'"]/g, '')
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .replace(/ö/g, 'o')
    .replace(/ğ/g, 'g')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 88);
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function mapLegacyCategoryToSlug(rawCategory?: string): string {
  const norm = transliterateToLatin(String(rawCategory || '')).toLowerCase();
  if (!norm) return 'islom-va-marifat';
  if (norm.includes('quron') || norm.includes('tafsir') || norm.includes('tilovat')) return 'quron-va-tafsir';
  if (norm.includes('hadis') || norm.includes('sunnat')) return 'hadis-va-sunnat';
  if (norm.includes('ilm') || norm.includes('talim')) return 'ilm-va-talim';
  if (norm.includes('oila') || norm.includes('jamiyat') || norm.includes('farzand')) return 'oila-va-jamiyat';
  if (norm.includes('tarix') || norm.includes('meros')) return 'tarix-va-meros';
  if (norm.includes('masjid') || norm.includes('juma')) return 'masjid-va-diniy-hayot';
  if (norm.includes('asaka') || norm.includes('hudud')) return 'asaka-va-hududiy-xabarlar';
  if (norm.includes('tarbiya') || norm.includes('manaviyat') || norm.includes('axloq') || norm.includes('odob')) {
    return 'manaviyat-va-tarbiya';
  }
  return 'islom-va-marifat';
}

function buildDefaultCategories(): EditorialCategory[] {
  const raw: Array<[string, string, string, string, string]> = [
    ['islom-va-marifat', 'Islom va maʼrifat', 'Ислом ва маърифат', 'Ислам и просвещение', 'Islam & Enlightenment'],
    ['quron-va-tafsir', 'Qurʼon va tafsir', 'Қуръон ва тафсир', 'Коран и тафсир', 'Quran & Tafsir'],
    ['hadis-va-sunnat', 'Hadis va sunnat', 'Ҳадис ва суннат', 'Хадисы и Сунна', 'Hadith & Sunnah'],
    ['ilm-va-talim', 'Ilm va taʼlim', 'Илм ва таълим', 'Знание и образование', 'Knowledge & Education'],
    ['manaviyat-va-tarbiya', 'Maʼnaviyat va tarbiya', 'Маънавият ва тарбия', 'Духовность и воспитание', 'Spirituality & Upbringing'],
    ['oila-va-jamiyat', 'Oila va jamiyat', 'Оила ва жамият', 'Семья и общество', 'Family & Society'],
    ['tarix-va-meros', 'Tarix va meros', 'Тарих ва мерос', 'История и наследие', 'History & Heritage'],
    ['masjid-va-diniy-hayot', 'Masjid va diniy hayot', 'Масжид ва диний ҳаёт', 'Мечеть и религиозная жизнь', 'Mosque & Community Life'],
    ['soglom-turmush-va-odob', 'Sogʻlom turmush va odob', 'Соғлом турмуш ва одоб', 'Здоровый образ жизни и этикет', 'Wellbeing & Adab'],
    ['texnologiya-va-zamonaviy-hayot', 'Texnologiya va zamonaviy hayot', 'Технология ва замонавий ҳаёт', 'Технологии и современная жизнь', 'Technology & Modern Life'],
    ['asaka-va-hududiy-xabarlar', 'Asaka va hududiy xabarlar', 'Асака ва ҳудудий хабарлар', 'Новости Асаки и региона', 'Asaka & Regional News'],
    ['tahliliy-maqolalar', 'Tahliliy maqolalar', 'Таҳлилий мақолалар', 'Аналитические статьи', 'Analytical Essays'],
    ['intervyular', 'Intervyular', 'Интервьюлар', 'Интервью', 'Interviews'],
    ['maxsus-loyihalar', 'Maxsus loyihalar', 'Махсус лойиҳалар', 'Спецпроекты', 'Special Projects'],
  ];

  return raw.map(([slug, uz, cyrl, ru, en], idx) => ({
    id: `cat-${slug}`,
    slug,
    name: uz,
    description: `${uz} yoʻnalishidagi tahririyat tomonidan tasdiqlangan ilmiy-maʼrifiy materiallar.`,
    order: idx + 1,
    isActive: true,
    translations: {
      'uz-Cyrl': { name: cyrl },
      ru: { name: ru },
      en: { name: en },
    },
  }));
}

function buildDefaultAuthors(): EditorialAuthor[] {
  return [
    {
      id: 'author-tahririyat',
      slug: 'asaka-ziyo-tahririyati',
      name: 'ASAKA ZIYO Tahririyati',
      role: 'Rasmiy tahririyat jamoasi',
      bio: 'ASAKA ZIYO raqamli maʼrifiy portalining rasmiy tahririyati.',
      avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
      verified: true,
    },
  ];
}

/**
 * Clean production store — ZERO demo, seed, mock, or placeholder content records.
 * Only official taxonomy categories and the ASAKA ZIYO Tahririyati author profile are initialized.
 */
function buildDefaultStore(): EditorialCmsStore {
  const now = new Date().toISOString();
  return {
    version: 2,
    updatedAt: now,
    categories: buildDefaultCategories(),
    authors: buildDefaultAuthors(),
    articles: [],
    news: [],
    audio: [],
    reels: [],
    galleries: [],
    announcements: [],
    events: [],
    socialPosts: [],
    mediaLibrary: [],
    analytics: {
      pageViews: 0,
      searchQueries: [],
      trafficSources: {},
    },
  };
}

export class EditorialCmsService {
  private readonly storePath: string;
  private readonly reconciliationQueuePath: string;
  private readonly uploadsRoot: string;
  private readonly deps: EditorialCmsDeps;
  private store: EditorialCmsStore;
  private reconciliationQueue: EditorialReconciliationItem[] = [];
  private recentErrors: EditorialErrorLogEntry[] = [];
  private lastHydratedFromFirestoreAt: string | null = null;
  private lastWriteSyncResult: { ok: boolean; error?: string } = { ok: true };

  constructor(deps: EditorialCmsDeps = {}) {
    this.deps = deps;
    this.storePath = deps.storePath || path.resolve(process.cwd(), 'data', 'editorial_cms_store.json');
    this.reconciliationQueuePath = path.join(path.dirname(this.storePath), 'editorial_reconciliation_queue.json');
    this.uploadsRoot = deps.uploadsRoot || path.resolve(process.cwd(), 'data', 'uploads', 'editorial');
    this.reconciliationQueue = this.loadReconciliationQueue();
    this.store = this.loadStore();
    this.purgeKnownSeedAndTestData();
  }

  private loadReconciliationQueue(): EditorialReconciliationItem[] {
    try {
      if (fs.existsSync(this.reconciliationQueuePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.reconciliationQueuePath, 'utf8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore corrupted queue file
    }
    return [];
  }

  private persistReconciliationQueue(): void {
    try {
      const dir = path.dirname(this.reconciliationQueuePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.reconciliationQueuePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.reconciliationQueue.slice(0, 500), null, 2), 'utf8');
      fs.renameSync(tmp, this.reconciliationQueuePath);
    } catch (err) {
      console.error('[EditorialCMS] Failed persisting reconciliation queue:', err);
    }
  }

  private recordError(operation: string, targetId: string, code: string, message: string): void {
    this.recentErrors.unshift({
      id: `ederr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      operation,
      targetId,
      code,
      message,
      createdAt: new Date().toISOString(),
    });
    if (this.recentErrors.length > 150) {
      this.recentErrors = this.recentErrors.slice(0, 150);
    }
    console.error(`[EditorialCMS Error] [${operation}] (${targetId}) ${code}: ${message}`);
  }

  public getLastWriteSyncResult(): { ok: boolean; error?: string } {
    return this.lastWriteSyncResult;
  }

  private loadStore(): EditorialCmsStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as EditorialCmsStore;
        if (parsed && Array.isArray(parsed.articles) && Array.isArray(parsed.categories)) {
          if (!Array.isArray(parsed.authors) || parsed.authors.length === 0) {
            parsed.authors = buildDefaultAuthors();
          }
          if (!Array.isArray(parsed.socialPosts)) {
            parsed.socialPosts = [];
          }
          if (!parsed.analytics) {
            parsed.analytics = { pageViews: 0, searchQueries: [], trafficSources: {} };
          }
          return parsed;
        }
      }
    } catch {
      // fall through to clean empty store
    }
    const clean = buildDefaultStore();
    this.persistStore(clean);
    return clean;
  }

  private persistStore(nextStore?: EditorialCmsStore): void {
    const data = nextStore || this.store;
    data.updatedAt = new Date().toISOString();
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, this.storePath);
    } catch (err) {
      console.error('[EditorialCMS] Persist warning:', err);
    }
  }

  private enqueueReconciliation(collection: string, docId: string, payload: Record<string, any>, errMsg: string): void {
    const now = new Date().toISOString();
    const existing = this.reconciliationQueue.find((i) => i.collection === collection && i.docId === docId);
    if (existing) {
      existing.payload = payload;
      existing.attempts += 1;
      existing.lastError = errMsg;
      existing.lastAttemptAt = now;
    } else {
      this.reconciliationQueue.unshift({
        collection,
        docId,
        payload,
        attempts: 1,
        lastError: errMsg,
        lastAttemptAt: now,
      });
    }
    this.persistReconciliationQueue();
  }

  /**
   * Verified Firestore write: NEVER swallows errors! Logs failures and enqueues them in
   * `editorial_reconciliation_queue.json` for deterministic retry & admin observability.
   */
  public async writeFirestoreVerified(
    collectionName: string,
    docId: string,
    docData: Record<string, any>,
    operationLabel = 'editorial_write'
  ): Promise<{ ok: boolean; error?: string; code?: string }> {
    if (!this.deps.serverWriteFirestoreDoc) {
      this.lastWriteSyncResult = { ok: true };
      return { ok: true };
    }
    const cleanDoc: Record<string, any> = { ...docData };
    delete cleanDoc.base64Data;
    delete cleanDoc.dataUrl;
    delete cleanDoc.base64;

    try {
      const res = await this.deps.serverWriteFirestoreDoc(collectionName, docId, cleanDoc);
      if (!res || res.success === false) {
        const errMsg = res?.error || `Firestore write rejected for ${collectionName}/${docId}`;
        const errCode = res?.code || 'firestore_write_failed';
        this.enqueueReconciliation(collectionName, docId, cleanDoc, errMsg);
        this.recordError(operationLabel, `${collectionName}/${docId}`, errCode, errMsg);
        this.lastWriteSyncResult = { ok: false, error: errMsg };
        return { ok: false, error: errMsg, code: errCode };
      }
      const idx = this.reconciliationQueue.findIndex((i) => i.collection === collectionName && i.docId === docId);
      if (idx >= 0) {
        this.reconciliationQueue.splice(idx, 1);
        this.persistReconciliationQueue();
      }
      this.lastWriteSyncResult = { ok: true };
      return { ok: true };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const errCode = String(err?.code || 'firestore_exception');
      this.enqueueReconciliation(collectionName, docId, cleanDoc, errMsg);
      this.recordError(operationLabel, `${collectionName}/${docId}`, errCode, errMsg);
      this.lastWriteSyncResult = { ok: false, error: errMsg };
      return { ok: false, error: errMsg, code: errCode };
    }
  }

  private mirrorToFirestore(collectionName: string, docId: string, docData: Record<string, any>): void {
    void this.writeFirestoreVerified(collectionName, docId, docData, 'editorial_mirror');
  }

  private async deleteFromFirestoreVerified(
    collectionName: string,
    docId: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.deps.serverDeleteFirestoreDoc) return { ok: true };
    try {
      const res = await this.deps.serverDeleteFirestoreDoc(collectionName, docId);
      if (res && res.success === false) {
        this.recordError(
          'editorial_delete',
          `${collectionName}/${docId}`,
          res.code || 'firestore_delete_failed',
          res.error || 'Delete failed'
        );
        return { ok: false, error: res.error || 'Delete failed' };
      }
      return { ok: true };
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.recordError('editorial_delete', `${collectionName}/${docId}`, 'firestore_exception', msg);
      return { ok: false, error: msg };
    }
  }

  /**
   * Deterministically purges ONLY proven legacy hardcoded seed/demo/test items from the store.
   * NEVER removes real administrator-created content.
   */
  public purgeKnownSeedAndTestData(): { removedCount: number; details: Record<string, number> } {
    const details: Record<string, number> = {
      articles: 0,
      news: 0,
      audio: 0,
      reels: 0,
      galleries: 0,
      announcements: 0,
      events: 0,
      mediaLibrary: 0,
      authors: 0,
      analyticsReset: 0,
    };

    const filterList = <T extends { id: string }>(
      list: T[],
      seedSet: Set<string>,
      bucket: keyof typeof details
    ): T[] => {
      const next = (Array.isArray(list) ? list : []).filter((item) => {
        const drop = seedSet.has(item.id) || PROVEN_SEED_LEGACY_MEDIA_IDS.has(item.id) || isProvenTestId(item.id);
        if (drop) details[bucket] += 1;
        return !drop;
      });
      return next;
    };

    this.store.articles = filterList(this.store.articles, PROVEN_SEED_ARTICLE_IDS, 'articles');
    this.store.news = filterList(this.store.news, PROVEN_SEED_NEWS_IDS, 'news');
    this.store.audio = filterList(this.store.audio, PROVEN_SEED_AUDIO_IDS, 'audio');
    this.store.reels = filterList(this.store.reels, PROVEN_SEED_REEL_IDS, 'reels');
    this.store.galleries = filterList(this.store.galleries, PROVEN_SEED_GALLERY_IDS, 'galleries');
    this.store.announcements = filterList(this.store.announcements, PROVEN_SEED_ANNOUNCEMENT_IDS, 'announcements');
    this.store.events = filterList(this.store.events, PROVEN_SEED_EVENT_IDS, 'events');
    this.store.mediaLibrary = filterList(this.store.mediaLibrary, PROVEN_SEED_ASSET_IDS, 'mediaLibrary');
    this.store.authors = filterList(this.store.authors, PROVEN_SEED_AUTHOR_IDS, 'authors');

    if (!this.store.authors.some((a) => a.id === 'author-tahririyat')) {
      this.store.authors.unshift(buildDefaultAuthors()[0]);
    }
    if (!Array.isArray(this.store.categories) || this.store.categories.length === 0) {
      this.store.categories = buildDefaultCategories();
    }

    // Reset synthetic seeded analytics (the hardcoded 14820 pageViews & 4 fake search queries)
    if (
      this.store.analytics &&
      (this.store.analytics.pageViews === 14820 ||
        (Array.isArray(this.store.analytics.searchQueries) &&
          this.store.analytics.searchQueries.some((sq) => PROVEN_SEED_SEARCH_QUERIES.has(sq.query) && sq.count >= 60)))
    ) {
      this.store.analytics = {
        pageViews: 0,
        searchQueries: (this.store.analytics.searchQueries || []).filter(
          (sq) => !PROVEN_SEED_SEARCH_QUERIES.has(sq.query)
        ),
        trafficSources: {},
      };
      details.analyticsReset = 1;
    }

    const removedCount = Object.values(details).reduce((sum, n) => sum + n, 0);
    if (removedCount > 0 || this.store.version < 2) {
      this.store.version = 2;
      this.persistStore();
    }
    return { removedCount, details };
  }

  /**
   * Hydrates all editorial_* Firestore collections into the local store on startup so that
   * administrator uploads survive restarts and synchronize across instances/devices.
   */
  public async hydrateFromFirestore(
    readCollection: (colName: string) => Promise<{ ok: boolean; docs: any[]; error?: string }>
  ): Promise<{ hydratedCount: number }> {
    let hydratedCount = 0;
    const targets: Array<{
      col: string;
      key: keyof Pick<
        EditorialCmsStore,
        'articles' | 'news' | 'audio' | 'reels' | 'galleries' | 'announcements' | 'events' | 'socialPosts' | 'mediaLibrary' | 'categories' | 'authors'
      >;
      seedSet: Set<string>;
    }> = [
      { col: 'editorial_articles', key: 'articles', seedSet: PROVEN_SEED_ARTICLE_IDS },
      { col: 'editorial_news', key: 'news', seedSet: PROVEN_SEED_NEWS_IDS },
      { col: 'editorial_audio', key: 'audio', seedSet: PROVEN_SEED_AUDIO_IDS },
      { col: 'editorial_reels', key: 'reels', seedSet: PROVEN_SEED_REEL_IDS },
      { col: 'editorial_galleries', key: 'galleries', seedSet: PROVEN_SEED_GALLERY_IDS },
      { col: 'editorial_announcements', key: 'announcements', seedSet: PROVEN_SEED_ANNOUNCEMENT_IDS },
      { col: 'editorial_events', key: 'events', seedSet: PROVEN_SEED_EVENT_IDS },
      { col: 'editorial_social_posts', key: 'socialPosts', seedSet: new Set() },
      { col: 'editorial_media_library', key: 'mediaLibrary', seedSet: PROVEN_SEED_ASSET_IDS },
      { col: 'editorial_categories', key: 'categories', seedSet: new Set() },
      { col: 'editorial_authors', key: 'authors', seedSet: PROVEN_SEED_AUTHOR_IDS },
    ];

    for (const target of targets) {
      try {
        const res = await readCollection(target.col);
        if (!res.ok || !Array.isArray(res.docs) || res.docs.length === 0) continue;
        const currentList = (this.store[target.key] as any[]) || [];
        const byId = new Map<string, any>();
        for (const item of currentList) {
          if (item?.id) byId.set(String(item.id), item);
        }
        for (const docItem of res.docs) {
          const id = String(docItem?.id || '').trim();
          if (!id || target.seedSet.has(id) || isProvenTestId(id)) continue;
          const prev = byId.get(id);
          const remoteTs = String(docItem?.updatedAt || docItem?.uploadedAt || docItem?.publishedAt || '');
          const localTs = String(prev?.updatedAt || prev?.uploadedAt || prev?.publishedAt || '');
          if (!prev || !localTs || (remoteTs && remoteTs >= localTs)) {
            byId.set(id, { ...(prev || {}), ...docItem, id });
            hydratedCount += 1;
          }
        }
        (this.store as any)[target.key] = Array.from(byId.values());
      } catch (err) {
        console.warn(`[EditorialCMS] Hydrate warning for ${target.col}:`, err);
      }
    }

    if (hydratedCount > 0) {
      this.persistStore();
    }
    this.lastHydratedFromFirestoreAt = new Date().toISOString();
    return { hydratedCount };
  }

  /**
   * Non-destructively backfills any real existing editorial items (articles, news, announcements,
   * authors, categories, audio, reels, galleries, events, mediaLibrary) into live Firestore
   * `editorial_*` collections so they survive Cloud Run restarts permanently.
   */
  public async backfillStoreToFirestore(): Promise<{ synced: number; failed: number }> {
    if (!this.deps.serverWriteFirestoreDoc) return { synced: 0, failed: 0 };
    let synced = 0;
    let failed = 0;
    const collections: Array<{ col: string; list: Array<{ id: string }> }> = [
      { col: 'editorial_articles', list: this.store.articles },
      { col: 'editorial_news', list: this.store.news },
      { col: 'editorial_announcements', list: this.store.announcements },
      { col: 'editorial_audio', list: this.store.audio },
      { col: 'editorial_reels', list: this.store.reels },
      { col: 'editorial_galleries', list: this.store.galleries },
      { col: 'editorial_events', list: this.store.events },
      { col: 'editorial_social_posts', list: this.store.socialPosts || [] },
      { col: 'editorial_media_library', list: this.store.mediaLibrary },
      { col: 'editorial_categories', list: this.store.categories },
      { col: 'editorial_authors', list: this.store.authors },
    ];
    for (const entry of collections) {
      for (const item of entry.list) {
        if (!item?.id || isProvenTestId(item.id)) continue;
        const res = await this.writeFirestoreVerified(entry.col, item.id, item as any, 'editorial_backfill');
        if (res.ok) synced += 1;
        else failed += 1;
      }
    }
    return { synced, failed };
  }

  public async reconcilePendingFirestoreWrites(): Promise<{
    totalBefore: number;
    reconciled: number;
    remaining: number;
    errors: Array<{ target: string; error: string }>;
  }> {
    const items = [...this.reconciliationQueue];
    let reconciled = 0;
    const errors: Array<{ target: string; error: string }> = [];
    for (const item of items) {
      const res = await this.writeFirestoreVerified(item.collection, item.docId, item.payload, 'editorial_reconcile');
      if (res.ok) reconciled += 1;
      else errors.push({ target: `${item.collection}/${item.docId}`, error: res.error || 'Sync failed' });
    }
    return {
      totalBefore: items.length,
      reconciled,
      remaining: this.reconciliationQueue.length,
      errors,
    };
  }

  public scanBrokenLegacyMediaReferences(): Array<{
    kind: string;
    id: string;
    title: string;
    missingUrl: string;
  }> {
    const broken: Array<{ kind: string; id: string; title: string; missingUrl: string }> = [];
    const dataUploadsRoot = path.resolve(process.cwd(), 'data', 'uploads');

    const checkUrl = (url?: string): boolean => {
      if (!url || !url.startsWith('/uploads/')) return true;
      const rel = url.replace(/^\/uploads\//, '').split('?')[0];
      const abs = path.resolve(dataUploadsRoot, rel);
      if (!abs.startsWith(dataUploadsRoot + path.sep)) return false;
      return fs.existsSync(abs);
    };

    for (const a of this.store.articles) {
      if (a.status !== 'archived' && !checkUrl(a.coverImage)) {
        broken.push({ kind: 'article', id: a.id, title: a.title, missingUrl: a.coverImage });
      }
    }
    for (const n of this.store.news) {
      if (n.status !== 'archived' && !checkUrl(n.coverImage)) {
        broken.push({ kind: 'news', id: n.id, title: n.title, missingUrl: n.coverImage });
      }
    }
    for (const m of this.store.mediaLibrary) {
      if (m.storageBackend !== 'firebase_storage' && !checkUrl(m.url)) {
        broken.push({ kind: 'media', id: m.id, title: m.fileName, missingUrl: m.url });
      }
    }
    return broken;
  }

  public async getPersistenceDiagnostics(firebaseIdToken?: string): Promise<EditorialPersistenceDiagnostics> {
    const storageHealth = this.deps.audioStorage
      ? await this.deps.audioStorage.getHealthStatus({ forceProbe: true, firebaseIdToken })
      : null;
    const brokenLegacy = this.scanBrokenLegacyMediaReferences();
    return {
      firestoreHydratedAt: this.lastHydratedFromFirestoreAt,
      pendingReconciliationCount: this.reconciliationQueue.length,
      pendingReconciliations: this.reconciliationQueue.slice(0, 50).map(({ payload: _omit, ...rest }) => rest),
      recentErrors: this.recentErrors.slice(0, 50),
      storageHealth,
      brokenLegacyMediaCount: brokenLegacy.length,
      brokenLegacyMediaItems: brokenLegacy.slice(0, 50),
      counts: {
        articles: this.store.articles.length,
        news: this.store.news.length,
        audio: this.store.audio.length,
        reels: this.store.reels.length,
        galleries: this.store.galleries.length,
        announcements: this.store.announcements.length,
        events: this.store.events.length,
        mediaLibrary: this.store.mediaLibrary.length,
      },
    };
  }

  /**
   * Unified Bridge: Synchronizes all real administrator-created content from the main database
   * (`asaka_ziyo_db.json` / Firestore: `articles`, `news`, `announcements`, `mediaPosts`,
   * `mosqueEvents`, `ownAudioLibrary`) into the Editorial Media Portal so that ANY upload from
   * EITHER the Classic Admin Portal OR the Editorial CMS appears immediately in `/media/*`.
   */
  public syncFromMainDatabase(mainDb: Record<string, any>): { syncedCount: number } {
    if (!mainDb || typeof mainDb !== 'object') return { syncedCount: 0 };
    let syncedCount = 0;
    let changed = false;
    const nowIso = new Date().toISOString();

    // Helper: ensure unique slug without colliding with other IDs
    const uniqueSlugFor = (
      list: Array<{ id: string; slug: string }>,
      rawTitle: string,
      id: string,
      prefix: string
    ) => {
      const existing = list.find((x) => x.id === id);
      if (existing?.slug) return existing.slug;
      const base = slugifyEditorialText(rawTitle, prefix);
      let candidate = base;
      let n = 2;
      while (list.some((x) => x.slug === candidate && x.id !== id)) {
        candidate = `${base}-${n++}`;
      }
      return candidate;
    };

    const resolveIsoDate = (raw?: string): string => {
      if (!raw) return nowIso;
      const parsed = Date.parse(raw);
      if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T09:00:00.000Z`;
      return nowIso;
    };

    // 1. Sync mainDb.articles -> store.articles
    const mainArticleIds = new Set<string>();
    if (Array.isArray(mainDb.articles)) {
      for (const raw of mainDb.articles) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || raw?.titleUz || '').trim();
        if (!id || !title || isProvenTestId(id) || PROVEN_SEED_ARTICLE_IDS.has(id)) continue;
        mainArticleIds.add(id);

        const isArchived = Boolean(raw.isArchived) || raw.status === 'archived';
        const isDraft = raw.publishMode === 'draft' || raw.status === 'draft';
        const status: EditorialWorkflowStatus = isArchived ? 'archived' : isDraft ? 'draft' : 'published';

        const rawParagraphs = Array.isArray(raw.bodyParagraphs)
          ? raw.bodyParagraphs
          : Array.isArray(raw.bodyParagraphsUz)
          ? raw.bodyParagraphsUz
          : null;
        const paragraphs: string[] = rawParagraphs
          ? rawParagraphs.map((p: any) => String(p || '').trim()).filter(Boolean)
          : String(raw.content || raw.excerpt || raw.excerptUz || '')
              .split(/\n{2,}/)
              .map((p) => p.trim())
              .filter(Boolean);

        const blocks = paragraphs.map((text, idx) => ({
          id: `${id}-p-${idx + 1}`,
          type: 'paragraph' as const,
          text,
        }));

        const wordCount = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
        const readTime = Number(raw.readTimeMinutes) || Math.max(2, Math.ceil(wordCount / 180));
        const excerpt =
          String(raw.excerpt || raw.excerptUz || '').trim() ||
          (paragraphs[0] ? paragraphs[0].slice(0, 240) : title);
        const publishedAt = resolveIsoDate(raw.publishedDate || raw.publishedAt || raw.createdAt || raw.updatedAt);
        const updatedAt = resolveIsoDate(raw.updatedAt || raw.publishedDate || raw.publishedAt || raw.createdAt);

        const existingIdx = this.store.articles.findIndex((a) => a.id === id);
        const prev = existingIdx >= 0 ? this.store.articles[existingIdx] : null;
        // Skip overwriting if Editorial CMS copy was edited more recently
        if (prev && !(prev as any)._syncedFromMainDb && prev.updatedAt && prev.updatedAt > updatedAt) {
          continue;
        }

        const candidateCover =
          typeof raw.featuredImage === 'string' && raw.featuredImage.trim()
            ? raw.featuredImage.trim()
            : typeof raw.mediaUrl === 'string' && raw.mediaUrl.trim() && (!raw.mediaType || raw.mediaType === 'image')
            ? raw.mediaUrl.trim()
            : '';
        const coverImage =
          candidateCover && !candidateCover.includes('images.unsplash.com')
            ? candidateCover
            : prev?.coverImage || '/images/editorial_manuscript_study.jpg';

        const mapped: EditorialArticle & { _syncedFromMainDb?: boolean } = {
          id,
          slug: uniqueSlugFor(this.store.articles, title, id, 'maqola'),
          originalLocale: raw.originalLocale || prev?.originalLocale || 'uz-Cyrl',
          title,
          subtitle: String(raw.subtitle || prev?.subtitle || '').trim(),
          excerpt,
          categorySlug: mapLegacyCategoryToSlug(raw.category),
          sectionTag: prev?.sectionTag || 'article',
          authorId: prev?.authorId || 'author-tahririyat',
          coverImage,
          coverCaption: raw.coverCaption || prev?.coverCaption,
          coverCredit: raw.author || prev?.coverCredit || 'ASAKA ZIYO Tahririyati',
          blocks: blocks.length > 0 ? blocks : prev?.blocks || [{ id: `${id}-p-1`, type: 'paragraph', text: excerpt }],
          sources: Array.isArray(prev?.sources) ? prev.sources : [],
          tags: Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags : [String(raw.category || 'Maʼrifat')],
          readTimeMinutes: readTime,
          status,
          isFeatured: prev?.isFeatured ?? false,
          isEditorsPick: prev?.isEditorsPick ?? false,
          isRecommended: prev?.isRecommended ?? true,
          publishedAt,
          updatedAt,
          viewsCount: Math.max(Number(raw.viewsCount) || 0, prev?.viewsCount || 0),
          likesCount: Math.max(Number(raw.likesCount) || 0, prev?.likesCount || 0),
          bookmarksCount: prev?.bookmarksCount || 0,
          revisions: prev?.revisions || [],
          _syncedFromMainDb: true,
        };

        if (existingIdx >= 0) {
          if (
            prev?.title !== mapped.title ||
            prev?.status !== mapped.status ||
            prev?.excerpt !== mapped.excerpt ||
            prev?.coverImage !== mapped.coverImage
          ) {
            this.store.articles[existingIdx] = mapped;
            changed = true;
            syncedCount += 1;
          }
        } else {
          this.store.articles.push(mapped);
          changed = true;
          syncedCount += 1;
        }
      }
      // Archive previously synced articles that were deleted from mainDb
      for (const art of this.store.articles as Array<EditorialArticle & { _syncedFromMainDb?: boolean }>) {
        if (art._syncedFromMainDb && !mainArticleIds.has(art.id) && art.status !== 'archived') {
          art.status = 'archived';
          art.updatedAt = nowIso;
          changed = true;
        }
      }
    }

    // 2. Sync mainDb.news -> store.news
    const mainNewsIds = new Set<string>();
    if (Array.isArray(mainDb.news)) {
      for (const raw of mainDb.news) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || raw?.titleUz || '').trim();
        if (!id || !title || isProvenTestId(id) || PROVEN_SEED_NEWS_IDS.has(id)) continue;
        mainNewsIds.add(id);

        const isArchived = Boolean(raw.isArchived) || raw.status === 'archived';
        const status: EditorialWorkflowStatus = isArchived ? 'archived' : 'published';
        const bodyText = String(raw.body || raw.content || raw.summary || raw.summaryUz || '').trim();
        const bodyParagraphs = Array.isArray(raw.bodyParagraphs)
          ? raw.bodyParagraphs
          : bodyText
              .split(/\n{2,}/)
              .map((p: string) => p.trim())
              .filter(Boolean);

        const existingIdx = this.store.news.findIndex((n) => n.id === id);
        const prev = existingIdx >= 0 ? this.store.news[existingIdx] : null;
        const coverImage =
          typeof raw.imageUrl === 'string' && raw.imageUrl.trim()
            ? raw.imageUrl.trim()
            : typeof raw.coverImage === 'string' && raw.coverImage.trim()
            ? raw.coverImage.trim()
            : typeof raw.mediaUrl === 'string' && raw.mediaUrl.trim() && (!raw.mediaType || raw.mediaType === 'image')
            ? raw.mediaUrl.trim()
            : prev?.coverImage || '/images/editorial_mosque_courtyard.jpg';

        const mapped: EditorialNewsItem & { _syncedFromMainDb?: boolean } = {
          id,
          slug: uniqueSlugFor(this.store.news, title, id, 'yangilik'),
          originalLocale: raw.originalLocale || prev?.originalLocale || 'uz-Cyrl',
          title,
          summary: String(raw.summary || raw.summaryUz || bodyParagraphs[0] || title).trim().slice(0, 320),
          bodyParagraphs: bodyParagraphs.length > 0 ? bodyParagraphs : [title],
          categorySlug: mapLegacyCategoryToSlug(raw.category || 'asaka'),
          newsType: raw.isUrgent ? 'breaking' : 'regional',
          sourceName: String(raw.source || raw.sourceName || 'ASAKA ZIYO Rasmiy tahririyati'),
          sourceUrl: raw.sourceUrl || prev?.sourceUrl,
          isVerifiedFact: true,
          authorId: 'author-tahririyat',
          coverImage,
          tags: Array.isArray(raw.tags) ? raw.tags : [String(raw.category || 'Yangilik')],
          status,
          isImportant: Boolean(raw.isImportant ?? true),
          isBreaking: Boolean(raw.isUrgent ?? false),
          publishedAt: resolveIsoDate(raw.date || raw.publishedDate || raw.publishedAt || raw.createdAt),
          updatedAt: resolveIsoDate(raw.updatedAt || raw.date || raw.publishedAt || raw.createdAt),
          viewsCount: Math.max(Number(raw.viewsCount) || 0, prev?.viewsCount || 0),
          likesCount: Math.max(Number(raw.likesCount) || 0, prev?.likesCount || 0),
          _syncedFromMainDb: true,
        };

        if (existingIdx >= 0) {
          if (
            prev?.title !== mapped.title ||
            prev?.status !== mapped.status ||
            prev?.coverImage !== mapped.coverImage ||
            prev?.summary !== mapped.summary
          ) {
            this.store.news[existingIdx] = mapped;
            changed = true;
            syncedCount += 1;
          }
        } else {
          this.store.news.unshift(mapped);
          changed = true;
          syncedCount += 1;
        }
      }
      for (const n of this.store.news as Array<EditorialNewsItem & { _syncedFromMainDb?: boolean }>) {
        if (n._syncedFromMainDb && !mainNewsIds.has(n.id) && n.status !== 'archived') {
          n.status = 'archived';
          n.updatedAt = nowIso;
          changed = true;
        }
      }
    }

    // 3. Sync mainDb.announcements -> store.announcements
    const mainAnnIds = new Set<string>();
    if (Array.isArray(mainDb.announcements)) {
      for (const raw of mainDb.announcements) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || raw?.titleUz || '').trim();
        if (!id || !title || isProvenTestId(id) || PROVEN_SEED_ANNOUNCEMENT_IDS.has(id)) continue;
        mainAnnIds.add(id);

        const isArchived = Boolean(raw.isArchived) || raw.status === 'archived';
        const status: EditorialWorkflowStatus = isArchived ? 'archived' : 'published';
        const body = String(raw.description || raw.body || raw.content || raw.summary || title).trim();
        const existingIdx = this.store.announcements.findIndex((a) => a.id === id);
        const prev = existingIdx >= 0 ? this.store.announcements[existingIdx] : null;
        const coverImage =
          typeof raw.imageUrl === 'string' && raw.imageUrl.trim()
            ? raw.imageUrl.trim()
            : typeof raw.coverImage === 'string' && raw.coverImage.trim()
            ? raw.coverImage.trim()
            : typeof raw.mediaUrl === 'string' && raw.mediaUrl.trim() && (!raw.mediaType || raw.mediaType === 'image')
            ? raw.mediaUrl.trim()
            : prev?.coverImage;

        const mapped: EditorialAnnouncementItem & { _syncedFromMainDb?: boolean } = {
          id,
          slug: uniqueSlugFor(this.store.announcements, title, id, 'elon'),
          title,
          summary: String(raw.summary || body).slice(0, 260),
          body,
          category: (['juma', 'mosque', 'community', 'portal', 'general'].includes(raw.category)
            ? raw.category
            : 'general') as EditorialAnnouncementItem['category'],
          isUrgent: Boolean(raw.isUrgent),
          isPinned: Boolean(raw.isPinned ?? raw.isUrgent),
          location: raw.location || prev?.location,
          organizer: raw.organizer || 'ASAKA ZIYO Maʼmuriyati',
          contactInfo: raw.contactInfo || prev?.contactInfo,
          coverImage,
          status,
          publishedAt: resolveIsoDate(raw.date || raw.publishedDate || raw.createdAt),
          updatedAt: resolveIsoDate(raw.updatedAt || raw.date || raw.createdAt),
          viewsCount: Math.max(Number(raw.viewsCount) || 0, prev?.viewsCount || 0),
          _syncedFromMainDb: true,
        };

        if (existingIdx >= 0) {
          if (
            prev?.title !== mapped.title ||
            prev?.status !== mapped.status ||
            prev?.body !== mapped.body ||
            prev?.coverImage !== mapped.coverImage
          ) {
            this.store.announcements[existingIdx] = mapped;
            changed = true;
            syncedCount += 1;
          }
        } else {
          this.store.announcements.unshift(mapped);
          changed = true;
          syncedCount += 1;
        }
      }
      for (const a of this.store.announcements as Array<EditorialAnnouncementItem & { _syncedFromMainDb?: boolean }>) {
        if (a._syncedFromMainDb && !mainAnnIds.has(a.id) && a.status !== 'archived') {
          a.status = 'archived';
          a.updatedAt = nowIso;
          changed = true;
        }
      }
    }

    // 4. Sync mainDb.mediaPosts -> store.reels / store.audio / store.galleries
    // This directly fixes the split-brain bug where Classic Admin Media uploads never showed in /media!
    const activeMediaReelIds = new Set<string>();
    const activeMediaAudioIds = new Set<string>();
    const activeMediaGalleryIds = new Set<string>();

    if (Array.isArray(mainDb.mediaPosts)) {
      for (const raw of mainDb.mediaPosts) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || '').trim();
        if (
          !id ||
          !title ||
          isProvenTestId(id) ||
          PROVEN_SEED_LEGACY_MEDIA_IDS.has(id) ||
          PROVEN_SEED_REEL_IDS.has(id) ||
          PROVEN_SEED_AUDIO_IDS.has(id) ||
          PROVEN_SEED_GALLERY_IDS.has(id)
        ) {
          continue;
        }

        const isArchived = Boolean(raw.isArchived) || raw.status === 'archived' || raw.isPublished === false;
        const status: EditorialWorkflowStatus = isArchived ? 'archived' : 'published';
        const mediaType = String(raw.type || 'photo').toLowerCase();
        const mediaUrl = String(raw.mediaUrl || raw.url || '').trim();
        const thumbUrl = String(raw.thumbnail || raw.coverImage || '').trim();
        const caption = String(raw.caption || raw.description || '').trim();
        const authorName = String(raw.author || 'ASAKA ZIYO Media').trim();
        const publishedAt = resolveIsoDate(raw.publishedDate || raw.createdAt || raw.updatedAt);
        const updatedAt = resolveIsoDate(raw.updatedAt || raw.publishedDate || raw.createdAt);

        if (mediaType === 'audio') {
          activeMediaAudioIds.add(id);
          const idx = this.store.audio.findIndex((a) => a.id === id);
          const prev = idx >= 0 ? this.store.audio[idx] : null;
          const mapped: EditorialAudioItem & { _syncedFromMainDb?: boolean } = {
            id,
            slug: uniqueSlugFor(this.store.audio, title, id, 'audio'),
            title,
            description: caption || title,
            category: 'maruza',
            speakerName: authorName,
            coverImage: thumbUrl || prev?.coverImage || '/images/editorial_audio_studio.jpg',
            audioUrl: mediaUrl,
            durationSec: Number(raw.durationSec) || prev?.durationSec || 120,
            tags: [String(raw.category || 'Audio')],
            status,
            publishedAt,
            updatedAt,
            playsCount: Math.max(Number(raw.viewsCount) || 0, prev?.playsCount || 0),
            likesCount: Math.max(Number(raw.likesCount) || 0, prev?.likesCount || 0),
            _syncedFromMainDb: true,
          };
          if (idx >= 0) {
            if (prev?.title !== mapped.title || prev?.status !== mapped.status || prev?.audioUrl !== mapped.audioUrl) {
              this.store.audio[idx] = mapped;
              changed = true;
              syncedCount += 1;
            }
          } else {
            this.store.audio.unshift(mapped);
            changed = true;
            syncedCount += 1;
          }
        } else if (mediaType === 'video' || mediaType === 'reel') {
          activeMediaReelIds.add(id);
          const idx = this.store.reels.findIndex((r) => r.id === id);
          const prev = idx >= 0 ? this.store.reels[idx] : null;
          const mapped: EditorialReelItem & { _syncedFromMainDb?: boolean } = {
            id,
            slug: uniqueSlugFor(this.store.reels, title, id, 'reel'),
            title,
            caption: caption || title,
            category: String(raw.category || 'Media'),
            authorName,
            coverImage: thumbUrl || prev?.coverImage || '/images/editorial_reels_vertical.jpg',
            videoUrl: mediaUrl,
            durationSec: Number(raw.durationSec) || prev?.durationSec || 60,
            tags: [String(raw.category || 'Video')],
            status,
            publishedAt,
            updatedAt,
            playsCount: Math.max(Number(raw.viewsCount) || 0, prev?.playsCount || 0),
            likesCount: Math.max(Number(raw.likesCount) || 0, prev?.likesCount || 0),
            savesCount: prev?.savesCount || 0,
            _syncedFromMainDb: true,
          };
          if (idx >= 0) {
            if (prev?.title !== mapped.title || prev?.status !== mapped.status || prev?.videoUrl !== mapped.videoUrl) {
              this.store.reels[idx] = mapped;
              changed = true;
              syncedCount += 1;
            }
          } else {
            this.store.reels.unshift(mapped);
            changed = true;
            syncedCount += 1;
          }
        } else {
          // photo / image -> gallery
          activeMediaGalleryIds.add(id);
          const idx = this.store.galleries.findIndex((g) => g.id === id);
          const prev = idx >= 0 ? this.store.galleries[idx] : null;
          const imageUrl = mediaUrl || thumbUrl || '/images/editorial_mosque_courtyard.jpg';
          const mapped: EditorialGalleryItem & { _syncedFromMainDb?: boolean } = {
            id,
            slug: uniqueSlugFor(this.store.galleries, title, id, 'gallery'),
            title,
            subtitle: caption || title,
            kind: 'gallery',
            categorySlug: mapLegacyCategoryToSlug(raw.category),
            authorId: 'author-tahririyat',
            coverImage: thumbUrl || imageUrl,
            photos: [
              {
                id: `${id}-img-1`,
                imageUrl,
                caption: caption || title,
                altText: title,
                credit: authorName,
              },
            ],
            tags: [String(raw.category || 'Foto')],
            status,
            publishedAt,
            updatedAt,
            viewsCount: Math.max(Number(raw.viewsCount) || 0, prev?.viewsCount || 0),
            likesCount: Math.max(Number(raw.likesCount) || 0, prev?.likesCount || 0),
            _syncedFromMainDb: true,
          };
          if (idx >= 0) {
            if (prev?.title !== mapped.title || prev?.status !== mapped.status || prev?.coverImage !== mapped.coverImage) {
              this.store.galleries[idx] = mapped;
              changed = true;
              syncedCount += 1;
            }
          } else {
            this.store.galleries.unshift(mapped);
            changed = true;
            syncedCount += 1;
          }
        }
      }

      // Archive previously synced mediaPosts that were removed from mainDb
      for (const r of this.store.reels as Array<EditorialReelItem & { _syncedFromMainDb?: boolean }>) {
        if (r._syncedFromMainDb && !activeMediaReelIds.has(r.id) && r.status !== 'archived') {
          r.status = 'archived';
          r.updatedAt = nowIso;
          changed = true;
        }
      }
      for (const a of this.store.audio as Array<EditorialAudioItem & { _syncedFromMainDb?: boolean }>) {
        if (a._syncedFromMainDb && !activeMediaAudioIds.has(a.id) && a.status !== 'archived') {
          a.status = 'archived';
          a.updatedAt = nowIso;
          changed = true;
        }
      }
      for (const g of this.store.galleries as Array<EditorialGalleryItem & { _syncedFromMainDb?: boolean }>) {
        if (g._syncedFromMainDb && !activeMediaGalleryIds.has(g.id) && g.status !== 'archived') {
          g.status = 'archived';
          g.updatedAt = nowIso;
          changed = true;
        }
      }
    }

    // 5. Sync mainDb.ownAudioLibrary -> store.audio
    if (Array.isArray(mainDb.ownAudioLibrary)) {
      for (const raw of mainDb.ownAudioLibrary) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || '').trim();
        const audioUrl = String(raw?.audioUrl || raw?.url || '').trim();
        if (!id || !title || !audioUrl || isProvenTestId(id)) continue;
        const idx = this.store.audio.findIndex((a) => a.id === id);
        if (idx === -1) {
          this.store.audio.unshift({
            id,
            slug: uniqueSlugFor(this.store.audio, title, id, 'audio'),
            title,
            description: String(raw.description || title),
            category: 'maruza',
            speakerName: String(raw.speaker || raw.reciter || 'ASAKA ZIYO'),
            coverImage: String(raw.coverImage || '/images/editorial_audio_studio.jpg'),
            audioUrl,
            durationSec: Number(raw.durationSec) || 120,
            tags: ['Audio'],
            status: raw.isArchived ? 'archived' : 'published',
            publishedAt: resolveIsoDate(raw.createdAt || raw.updatedAt),
            updatedAt: resolveIsoDate(raw.updatedAt || raw.createdAt),
            playsCount: Number(raw.playsCount) || 0,
            likesCount: Number(raw.likesCount) || 0,
          });
          changed = true;
          syncedCount += 1;
        }
      }
    }

    // 6. Sync mainDb.mosqueEvents -> store.events
    if (Array.isArray(mainDb.mosqueEvents)) {
      for (const raw of mainDb.mosqueEvents) {
        const id = String(raw?.id || '').trim();
        const title = String(raw?.title || '').trim();
        if (!id || !title || isProvenTestId(id) || PROVEN_SEED_EVENT_IDS.has(id)) continue;
        const idx = this.store.events.findIndex((e) => e.id === id);
        if (idx === -1) {
          this.store.events.unshift({
            id,
            slug: uniqueSlugFor(this.store.events, title, id, 'tadbir'),
            title,
            summary: String(raw.summary || raw.description || title).slice(0, 260),
            description: String(raw.description || raw.summary || title),
            category: 'community',
            eventDate: String(raw.date || raw.eventDate || nowIso.slice(0, 10)),
            eventTime: String(raw.time || raw.eventTime || '14:00'),
            location: String(raw.location || 'Asaka Markaziy Jome Masjidi'),
            speaker: raw.speaker,
            coverImage: String(raw.coverImage || raw.imageUrl || '/images/editorial_mosque_courtyard.jpg'),
            registrationEnabled: Boolean(raw.registrationEnabled ?? true),
            capacity: raw.capacity,
            registeredCount: Array.isArray(raw.registeredUserIds) ? raw.registeredUserIds.length : 0,
            registeredIds: Array.isArray(raw.registeredUserIds) ? raw.registeredUserIds : [],
            status: raw.isArchived ? 'archived' : 'published',
            publishedAt: resolveIsoDate(raw.createdAt || raw.date),
            updatedAt: resolveIsoDate(raw.updatedAt || raw.createdAt),
            viewsCount: 0,
          });
          changed = true;
          syncedCount += 1;
        }
      }
    }

    if (changed) {
      this.persistStore();
    }
    return { syncedCount };
  }

  /** Auto-promote scheduled items whose scheduledAt <= now */
  private promoteDueScheduledItems(): void {
    const nowMs = Date.now();
    let changed = false;
    for (const art of this.store.articles) {
      if (art.status === 'scheduled' && art.scheduledAt && Date.parse(art.scheduledAt) <= nowMs) {
        art.status = 'published';
        art.publishedAt = art.scheduledAt;
        art.updatedAt = new Date().toISOString();
        this.mirrorToFirestore('editorial_articles', art.id, art);
        changed = true;
      }
    }
    for (const n of this.store.news) {
      if (n.status === 'scheduled' && n.scheduledAt && Date.parse(n.scheduledAt) <= nowMs) {
        n.status = 'published';
        n.publishedAt = n.scheduledAt;
        n.updatedAt = new Date().toISOString();
        this.mirrorToFirestore('editorial_news', n.id, n);
        changed = true;
      }
    }
    if (changed) {
      this.persistStore();
    }
  }

  public getCategories(includeInactive = false): EditorialCategory[] {
    return this.store.categories
      .filter((c) => includeInactive || c.isActive)
      .sort((a, b) => a.order - b.order);
  }

  public getAuthors(): EditorialAuthor[] {
    return [...this.store.authors];
  }

  public getAuthorById(id?: string): EditorialAuthor | undefined {
    return this.store.authors.find((a) => a.id === id);
  }

  public getCategoryBySlug(slug?: string): EditorialCategory | undefined {
    return this.store.categories.find((c) => c.slug === slug);
  }

  public getPublicOverview() {
    this.promoteDueScheduledItems();
    const publishedArticles = this.store.articles
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedNews = this.store.news
      .filter((n) => n.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedAudio = this.store.audio
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedReels = this.store.reels
      .filter((r) => r.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedGalleries = this.store.galleries
      .filter((g) => g.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedAnnouncements = this.store.announcements
      .filter((a) => a.status === 'published')
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedEvents = this.store.events
      .filter((e) => e.status === 'published')
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

    const heroArticle = publishedArticles.find((a) => a.isFeatured) || publishedArticles[0] || null;
    const mostRead = [...publishedArticles].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0)).slice(0, 6);

    return {
      heroArticle,
      featuredArticles: publishedArticles.filter((a) => a.isFeatured || a.isEditorsPick).slice(0, 6),
      recommendedArticles: publishedArticles.filter((a) => a.isRecommended).slice(0, 6),
      latestArticles: publishedArticles.slice(0, 12),
      mostReadArticles: mostRead,
      latestNews: publishedNews.slice(0, 6),
      importantNews: publishedNews.filter((n) => n.isImportant || n.isBreaking).slice(0, 4),
      latestAudio: publishedAudio.slice(0, 6),
      latestReels: publishedReels.slice(0, 6),
      latestGalleries: publishedGalleries.slice(0, 6),
      latestAnnouncements: publishedAnnouncements.slice(0, 5),
      upcomingEvents: publishedEvents.slice(0, 5),
      categories: this.getCategories(false),
      authors: this.getAuthors(),
      counts: {
        articles: publishedArticles.length,
        news: publishedNews.length,
        audio: publishedAudio.length,
        reels: publishedReels.length,
        galleries: publishedGalleries.length,
        announcements: publishedAnnouncements.length,
        events: publishedEvents.length,
      },
    };
  }

  public listArticles(opts: {
    includeAll?: boolean;
    category?: string;
    authorId?: string;
    tag?: string;
    sectionTag?: string;
    status?: EditorialWorkflowStatus;
    q?: string;
    sort?: 'latest' | 'popular' | 'oldest' | 'recommended' | 'editors_pick';
    page?: number;
    limit?: number;
  } = {}) {
    this.promoteDueScheduledItems();
    const page = Math.max(1, Number(opts.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(opts.limit) || 12));
    const q = (opts.q || '').trim().toLowerCase();

    let list = this.store.articles.filter((a) => {
      if (!opts.includeAll && a.status !== 'published') return false;
      if (opts.status && a.status !== opts.status) return false;
      if (opts.category && opts.category !== 'all' && a.categorySlug !== opts.category) return false;
      if (opts.authorId && a.authorId !== opts.authorId) return false;
      if (opts.sectionTag && a.sectionTag !== opts.sectionTag) return false;
      if (opts.tag && !a.tags.some((t) => t.toLowerCase() === opts.tag!.toLowerCase())) return false;
      if (opts.sort === 'recommended' && !a.isRecommended) return false;
      if (opts.sort === 'editors_pick' && !a.isEditorsPick) return false;
      if (q) {
        const hay = `${a.title} ${a.subtitle} ${a.excerpt} ${a.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (opts.sort === 'popular') {
      list = [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));
    } else if (opts.sort === 'oldest') {
      list = [...list].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
    } else {
      list = [...list].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const total = list.length;
    const start = (page - 1) * limit;
    const items = list.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      hasMore: start + limit < total,
      categories: this.getCategories(false),
      authors: this.getAuthors(),
    };
  }

  public getArticleBySlug(slug: string, allowUnpublished = false) {
    this.promoteDueScheduledItems();
    const article = this.store.articles.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!article) return null;

    const author = this.getAuthorById(article.authorId) || this.store.authors[0];
    const category = this.getCategoryBySlug(article.categorySlug) || this.store.categories[0];
    const relatedArticles = this.store.articles
      .filter((a) => a.status === 'published' && a.id !== article.id && a.categorySlug === article.categorySlug)
      .slice(0, 4);
    const fallbackRelated =
      relatedArticles.length >= 3
        ? relatedArticles
        : [
            ...relatedArticles,
            ...this.store.articles.filter(
              (a) =>
                a.status === 'published' &&
                a.id !== article.id &&
                !relatedArticles.some((r) => r.id === a.id)
            ),
          ].slice(0, 4);

    const authorArticles = this.store.articles
      .filter((a) => a.status === 'published' && a.id !== article.id && a.authorId === article.authorId)
      .slice(0, 4);

    return {
      article,
      author,
      category,
      relatedArticles: fallbackRelated,
      authorArticles,
    };
  }

  public listNews(opts: {
    includeAll?: boolean;
    category?: string;
    newsType?: string;
    q?: string;
    sort?: 'latest' | 'oldest' | 'popular';
    page?: number;
    limit?: number;
  } = {}) {
    this.promoteDueScheduledItems();
    const page = Math.max(1, Number(opts.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(opts.limit) || 12));
    const q = (opts.q || '').trim().toLowerCase();

    let list = this.store.news.filter((n) => {
      if (!opts.includeAll && n.status !== 'published') return false;
      if (opts.category && opts.category !== 'all' && n.categorySlug !== opts.category) return false;
      if (opts.newsType && opts.newsType !== 'all' && n.newsType !== opts.newsType) return false;
      if (q) {
        const hay = `${n.title} ${n.summary} ${n.bodyParagraphs.join(' ')} ${n.sourceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (opts.sort === 'popular') {
      list = [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));
    } else if (opts.sort === 'oldest') {
      list = [...list].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
    } else {
      list = [...list].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const total = list.length;
    const start = (page - 1) * limit;
    return {
      items: list.slice(start, start + limit),
      total,
      page,
      limit,
      hasMore: start + limit < total,
      categories: this.getCategories(false),
    };
  }

  public getNewsBySlug(slug: string, allowUnpublished = false) {
    this.promoteDueScheduledItems();
    const item = this.store.news.find(
      (n) => (n.slug === slug || n.id === slug) && (allowUnpublished || n.status === 'published')
    );
    if (!item) return null;
    const relatedNews = this.store.news
      .filter((n) => n.status === 'published' && n.id !== item.id)
      .slice(0, 4);
    return { news: item, relatedNews };
  }

  public listAudio(opts: { includeAll?: boolean; category?: string; q?: string } = {}) {
    const q = (opts.q || '').trim().toLowerCase();
    const items = this.store.audio
      .filter((a) => {
        if (!opts.includeAll && a.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && a.category !== opts.category) return false;
        if (q) {
          const hay = `${a.title} ${a.description} ${a.speakerName} ${a.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getAudioBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.audio.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!item) return null;
    const related = this.store.audio.filter((a) => a.status === 'published' && a.id !== item.id).slice(0, 5);
    return { audio: item, related };
  }

  public listReels(opts: { includeAll?: boolean; category?: string } = {}) {
    const items = this.store.reels
      .filter((r) => {
        if (!opts.includeAll && r.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && r.category.toLowerCase() !== opts.category.toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getReelBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.reels.find(
      (r) => (r.slug === slug || r.id === slug) && (allowUnpublished || r.status === 'published')
    );
    if (!item) return null;
    const related = this.store.reels.filter((r) => r.status === 'published' && r.id !== item.id);
    return { reel: item, related };
  }

  public listGalleries(opts: { includeAll?: boolean; kind?: 'photo_story' | 'gallery' } = {}) {
    const items = this.store.galleries
      .filter((g) => {
        if (!opts.includeAll && g.status !== 'published') return false;
        if (opts.kind && g.kind !== opts.kind) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getGalleryBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.galleries.find(
      (g) => (g.slug === slug || g.id === slug) && (allowUnpublished || g.status === 'published')
    );
    if (!item) return null;
    const related = this.store.galleries.filter((g) => g.status === 'published' && g.id !== item.id).slice(0, 3);
    return { gallery: item, related };
  }

  public listAnnouncements(opts: { includeAll?: boolean; category?: string } = {}) {
    const items = this.store.announcements
      .filter((a) => {
        if (!opts.includeAll && a.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && a.category !== opts.category) return false;
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getAnnouncementBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.announcements.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!item) return null;
    const related = this.store.announcements.filter((a) => a.status === 'published' && a.id !== item.id).slice(0, 4);
    return { announcement: item, related };
  }

  public listEvents(opts: { includeAll?: boolean; scope?: 'all' | 'upcoming' | 'past' } = {}) {
    const today = new Date().toISOString().slice(0, 10);
    const items = this.store.events
      .filter((e) => {
        if (!opts.includeAll && e.status !== 'published') return false;
        if (opts.scope === 'upcoming' && e.eventDate < today) return false;
        if (opts.scope === 'past' && e.eventDate >= today) return false;
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
    return { items, total: items.length };
  }

  public getEventBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.events.find(
      (e) => (e.slug === slug || e.id === slug) && (allowUnpublished || e.status === 'published')
    );
    if (!item) return null;
    const related = this.store.events.filter((e) => e.status === 'published' && e.id !== item.id).slice(0, 4);
    return { event: item, related };
  }

  public registerForEvent(slug: string, attendeeKey: string): { ok: boolean; event?: EditorialEventItem; error?: string } {
    const ev = this.store.events.find((e) => (e.slug === slug || e.id === slug) && e.status === 'published');
    if (!ev) return { ok: false, error: 'Tadbir topilmadi.' };
    if (!ev.registrationEnabled) return { ok: false, error: 'Bu tadbir uchun roʻyxatdan oʻtish yopiq.' };
    const cleanKey = String(attendeeKey || '').trim().slice(0, 120);
    if (!cleanKey) return { ok: false, error: 'Foydalanuvchi identifikatori zarur.' };
    if (!Array.isArray(ev.registeredIds)) ev.registeredIds = [];
    if (!ev.registeredIds.includes(cleanKey)) {
      if (ev.capacity && ev.registeredCount >= ev.capacity) {
        return { ok: false, error: 'Joylar toʻlib boʻlgan.' };
      }
      ev.registeredIds.push(cleanKey);
      ev.registeredCount += 1;
      ev.updatedAt = new Date().toISOString();
      this.persistStore();
      this.mirrorToFirestore('editorial_events', ev.id, ev);
    }
    return { ok: true, event: ev };
  }

  public searchAll(rawQuery: string) {
    this.promoteDueScheduledItems();
    const q = String(rawQuery || '').trim();
    const lower = q.toLowerCase();
    if (q.length >= 2) {
      const existing = this.store.analytics.searchQueries.find((s) => s.query.toLowerCase() === lower);
      if (existing) {
        existing.count += 1;
        existing.lastSearchedAt = new Date().toISOString();
      } else {
        this.store.analytics.searchQueries.unshift({
          query: q.slice(0, 80),
          count: 1,
          lastSearchedAt: new Date().toISOString(),
        });
        this.store.analytics.searchQueries = this.store.analytics.searchQueries.slice(0, 50);
      }
      this.persistStore();
    }

    const match = (...fields: Array<string | undefined>) =>
      !lower || fields.some((f) => (f || '').toLowerCase().includes(lower));

    return {
      query: q,
      articles: this.store.articles
        .filter((a) => a.status === 'published' && match(a.title, a.subtitle, a.excerpt, a.tags.join(' '), a.categorySlug))
        .slice(0, 12),
      news: this.store.news
        .filter((n) => n.status === 'published' && match(n.title, n.summary, n.sourceName, n.tags.join(' ')))
        .slice(0, 10),
      audio: this.store.audio
        .filter((a) => a.status === 'published' && match(a.title, a.description, a.speakerName, a.tags.join(' ')))
        .slice(0, 10),
      reels: this.store.reels
        .filter((r) => r.status === 'published' && match(r.title, r.caption, r.category, r.tags.join(' ')))
        .slice(0, 8),
      galleries: this.store.galleries
        .filter((g) => g.status === 'published' && match(g.title, g.subtitle, g.tags.join(' ')))
        .slice(0, 8),
      announcements: this.store.announcements
        .filter((a) => a.status === 'published' && match(a.title, a.summary, a.body))
        .slice(0, 8),
      events: this.store.events
        .filter((e) => e.status === 'published' && match(e.title, e.summary, e.location))
        .slice(0, 8),
      categories: this.store.categories.filter((c) => c.isActive && match(c.name, c.slug, c.description)),
    };
  }

  public recordEngagement(params: {
    kind: 'page' | 'article' | 'news' | 'audio' | 'reel' | 'gallery' | 'announcement' | 'event';
    action: 'view' | 'like' | 'bookmark' | 'play';
    idOrSlug?: string;
    source?: string;
  }) {
    if (params.source && ['web', 'pwa', 'telegram_miniapp', 'telegram_bot'].includes(params.source)) {
      this.store.analytics.trafficSources[params.source] =
        (this.store.analytics.trafficSources[params.source] || 0) + 1;
    }
    if (params.kind === 'page') {
      this.store.analytics.pageViews += 1;
      this.persistStore();
      return { ok: true };
    }
    const key = String(params.idOrSlug || '');
    if (params.kind === 'article') {
      const a = this.store.articles.find((x) => x.id === key || x.slug === key);
      if (a) {
        if (params.action === 'view') a.viewsCount = (a.viewsCount || 0) + 1;
        if (params.action === 'like') a.likesCount = (a.likesCount || 0) + 1;
        if (params.action === 'bookmark') a.bookmarksCount = (a.bookmarksCount || 0) + 1;
      }
    } else if (params.kind === 'news') {
      const n = this.store.news.find((x) => x.id === key || x.slug === key);
      if (n) {
        if (params.action === 'view') n.viewsCount = (n.viewsCount || 0) + 1;
        if (params.action === 'like') n.likesCount = (n.likesCount || 0) + 1;
      }
    } else if (params.kind === 'audio') {
      const a = this.store.audio.find((x) => x.id === key || x.slug === key);
      if (a) {
        if (params.action === 'play' || params.action === 'view') a.playsCount = (a.playsCount || 0) + 1;
        if (params.action === 'like') a.likesCount = (a.likesCount || 0) + 1;
      }
    } else if (params.kind === 'reel') {
      const r = this.store.reels.find((x) => x.id === key || x.slug === key);
      if (r) {
        if (params.action === 'play' || params.action === 'view') r.playsCount = (r.playsCount || 0) + 1;
        if (params.action === 'like') r.likesCount = (r.likesCount || 0) + 1;
        if (params.action === 'bookmark') r.savesCount = (r.savesCount || 0) + 1;
      }
    } else if (params.kind === 'gallery') {
      const g = this.store.galleries.find((x) => x.id === key || x.slug === key);
      if (g) {
        if (params.action === 'view') g.viewsCount = (g.viewsCount || 0) + 1;
        if (params.action === 'like') g.likesCount = (g.likesCount || 0) + 1;
      }
    } else if (params.kind === 'announcement') {
      const an = this.store.announcements.find((x) => x.id === key || x.slug === key);
      if (an && params.action === 'view') an.viewsCount = (an.viewsCount || 0) + 1;
    } else if (params.kind === 'event') {
      const ev = this.store.events.find((x) => x.id === key || x.slug === key);
      if (ev && params.action === 'view') ev.viewsCount = (ev.viewsCount || 0) + 1;
    }
    this.persistStore();
    return { ok: true };
  }

  public getAnalyticsSummary(): EditorialAnalyticsSummary {
    const totalArticleViews = this.store.articles.reduce((s, a) => s + (a.viewsCount || 0), 0);
    const totalNewsViews = this.store.news.reduce((s, n) => s + (n.viewsCount || 0), 0);
    const totalAudioPlays = this.store.audio.reduce((s, a) => s + (a.playsCount || 0), 0);
    const totalReelPlays = this.store.reels.reduce((s, r) => s + (r.playsCount || 0), 0);
    const totalLikes =
      this.store.articles.reduce((s, a) => s + (a.likesCount || 0), 0) +
      this.store.news.reduce((s, n) => s + (n.likesCount || 0), 0) +
      this.store.audio.reduce((s, a) => s + (a.likesCount || 0), 0) +
      this.store.reels.reduce((s, r) => s + (r.likesCount || 0), 0);
    const totalBookmarks =
      this.store.articles.reduce((s, a) => s + (a.bookmarksCount || 0), 0) +
      this.store.reels.reduce((s, r) => s + (r.savesCount || 0), 0);

    const mostReadArticles = [...this.store.articles]
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 8)
      .map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        viewsCount: a.viewsCount || 0,
        categorySlug: a.categorySlug,
      }));

    const popularCategories = this.store.categories
      .map((cat) => {
        const arts = this.store.articles.filter((a) => a.categorySlug === cat.slug);
        return {
          slug: cat.slug,
          name: cat.name,
          count: arts.length,
          totalViews: arts.reduce((s, a) => s + (a.viewsCount || 0), 0),
        };
      })
      .sort((a, b) => b.totalViews - a.totalViews);

    return {
      totalPageViews: this.store.analytics.pageViews,
      totalArticleViews,
      totalNewsViews,
      totalAudioPlays,
      totalReelPlays,
      totalLikes,
      totalBookmarks,
      mostReadArticles,
      popularCategories,
      topSearchQueries: [...this.store.analytics.searchQueries].sort((a, b) => b.count - a.count).slice(0, 12),
      trafficSources: { ...this.store.analytics.trafficSources },
    };
  }

  // =========================================================================
  // ADMIN CMS MUTATIONS (Validated, Audited, Revisioned, Firestore-Mirrored)
  // =========================================================================

  public getAdminOverview() {
    this.promoteDueScheduledItems();
    return {
      articles: [...this.store.articles].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      news: [...this.store.news].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      audio: [...this.store.audio].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      reels: [...this.store.reels].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      galleries: [...this.store.galleries].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      announcements: [...this.store.announcements].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      events: [...this.store.events].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      categories: this.getCategories(true),
      authors: this.getAuthors(),
      mediaLibrary: [...this.store.mediaLibrary].sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)),
      analytics: this.getAnalyticsSummary(),
    };
  }

  public async upsertArticle(
    input: Partial<EditorialArticle>,
    actor: string,
    opts: { publishToTelegram?: boolean } = {}
  ): Promise<EditorialArticle> {
    const nowIso = new Date().toISOString();
    const existingIdx = input.id ? this.store.articles.findIndex((a) => a.id === input.id) : -1;
    const prev = existingIdx >= 0 ? this.store.articles[existingIdx] : null;

    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Maqola sarlavhasi boʻsh boʻlishi mumkin emas.');

    const rawSlug = slugifyEditorialText(input.slug || title, 'maqola');
    let uniqueSlug = rawSlug;
    let suffix = 2;
    while (this.store.articles.some((a) => a.slug === uniqueSlug && a.id !== prev?.id)) {
      uniqueSlug = `${rawSlug}-${suffix++}`;
    }

    const status: EditorialWorkflowStatus =
      input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'draft';

    const blocks = Array.isArray(input.blocks) ? input.blocks : prev?.blocks || [];
    const wordCount = blocks
      .map((b) => `${b.text || ''} ${(b.items || []).join(' ')}`)
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    const estimatedReadTime = Math.max(2, Math.ceil(wordCount / 180));

    const revision: EditorialRevision = {
      id: `rev-${Date.now().toString(36)}`,
      timestamp: nowIso,
      actor,
      status,
      summary: prev ? `Yangilandi (${status})` : `Yaratildi (${status})`,
      titleSnapshot: title,
      blocksCount: blocks.length,
    };

    const next: EditorialArticle = {
      id: prev?.id || `ed-art-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      slug: uniqueSlug,
      originalLocale: input.originalLocale || prev?.originalLocale || 'uz-Latn',
      title,
      subtitle: String(input.subtitle ?? prev?.subtitle ?? '').trim(),
      excerpt: String(input.excerpt ?? prev?.excerpt ?? '').trim() || title,
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'islom-va-marifat'),
      sectionTag: input.sectionTag || prev?.sectionTag || 'article',
      authorId: String(input.authorId || prev?.authorId || this.store.authors[0]?.id || 'author-tahririyat'),
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_manuscript_study.jpg'),
      coverCaption: input.coverCaption ?? prev?.coverCaption,
      coverCredit: input.coverCredit ?? prev?.coverCredit,
      blocks,
      sources: Array.isArray(input.sources) ? input.sources : prev?.sources || [],
      tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : prev?.tags || [],
      readTimeMinutes: Number(input.readTimeMinutes) || estimatedReadTime,
      status,
      isFeatured: input.isFeatured ?? prev?.isFeatured ?? false,
      isEditorsPick: input.isEditorsPick ?? prev?.isEditorsPick ?? false,
      isRecommended: input.isRecommended ?? prev?.isRecommended ?? false,
      publishedAt:
        status === 'published'
          ? prev?.status === 'published'
            ? prev.publishedAt
            : input.publishedAt || nowIso
          : prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      scheduledAt: status === 'scheduled' ? input.scheduledAt || prev?.scheduledAt : undefined,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
      bookmarksCount: prev?.bookmarksCount || 0,
      seo: input.seo ?? prev?.seo,
      translations: input.translations ?? prev?.translations,
      revisions: [revision, ...(prev?.revisions || [])].slice(0, 20),
      publishedToTelegramAt: prev?.publishedToTelegramAt,
    };

    if (existingIdx >= 0) {
      this.store.articles[existingIdx] = next;
    } else {
      this.store.articles.unshift(next);
    }

    if (status === 'published' && opts.publishToTelegram && this.deps.onPublishToTelegram) {
      await this.deps.onPublishToTelegram({
        kind: 'article',
        id: next.id,
        slug: next.slug,
        title: next.title,
        summary: next.excerpt,
        category: next.categorySlug,
        actor,
      });
      next.publishedToTelegramAt = nowIso;
    }

    this.persistStore();
    await this.writeFirestoreVerified('editorial_articles', next.id, next, 'upsert_article');
    return next;
  }

  public async transitionArticleStatus(
    id: string,
    status: EditorialWorkflowStatus,
    actor: string,
    opts: { scheduledAt?: string; publishToTelegram?: boolean } = {}
  ): Promise<EditorialArticle | null> {
    if (!VALID_STATUSES.has(status)) throw new Error('Notoʻgʻri editorial status.');
    const article = this.store.articles.find((a) => a.id === id || a.slug === id);
    if (!article) return null;
    return this.upsertArticle(
      {
        ...article,
        status,
        scheduledAt: opts.scheduledAt,
      },
      actor,
      { publishToTelegram: opts.publishToTelegram }
    );
  }

  public async upsertNews(
    input: Partial<EditorialNewsItem>,
    actor: string,
    opts: { publishToTelegram?: boolean } = {}
  ): Promise<EditorialNewsItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.news.findIndex((n) => n.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.news[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Yangilik sarlavhasi majburiy.');

    const sourceName = String(input.sourceName ?? prev?.sourceName ?? '').trim();
    const status: EditorialWorkflowStatus =
      input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'draft';

    if (status === 'published' && !sourceName) {
      throw new Error('Manbasiz yoki tasdiqlanmagan xabarni eʼlon qilib boʻlmaydi. Rasmiy manbani kiriting.');
    }

    const rawSlug = slugifyEditorialText(input.slug || title, 'yangilik');
    let uniqueSlug = rawSlug;
    let i = 2;
    while (this.store.news.some((n) => n.slug === uniqueSlug && n.id !== prev?.id)) {
      uniqueSlug = `${rawSlug}-${i++}`;
    }

    const next: EditorialNewsItem = {
      id: prev?.id || `ed-news-${Date.now().toString(36)}`,
      slug: uniqueSlug,
      originalLocale: input.originalLocale || prev?.originalLocale || 'uz-Latn',
      title,
      summary: String(input.summary ?? prev?.summary ?? '').trim() || title,
      bodyParagraphs: Array.isArray(input.bodyParagraphs) ? input.bodyParagraphs : prev?.bodyParagraphs || [],
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'asaka-va-hududiy-xabarlar'),
      newsType: input.newsType || prev?.newsType || 'regional',
      sourceName,
      sourceUrl: input.sourceUrl ?? prev?.sourceUrl,
      isVerifiedFact: input.isVerifiedFact ?? prev?.isVerifiedFact ?? Boolean(sourceName),
      authorId: input.authorId || prev?.authorId || 'author-tahririyat',
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      coverCaption: input.coverCaption ?? prev?.coverCaption,
      coverCredit: input.coverCredit ?? prev?.coverCredit,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status,
      isImportant: input.isImportant ?? prev?.isImportant ?? false,
      isBreaking: input.isBreaking ?? prev?.isBreaking ?? false,
      publishedAt: status === 'published' ? prev?.publishedAt || nowIso : prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
      seo: input.seo ?? prev?.seo,
      translations: input.translations ?? prev?.translations,
      publishedToTelegramAt: prev?.publishedToTelegramAt,
    };

    if (idx >= 0) this.store.news[idx] = next;
    else this.store.news.unshift(next);

    if (status === 'published' && opts.publishToTelegram && this.deps.onPublishToTelegram) {
      await this.deps.onPublishToTelegram({
        kind: 'news',
        id: next.id,
        slug: next.slug,
        title: next.title,
        summary: next.summary,
        category: next.categorySlug,
        actor,
      });
      next.publishedToTelegramAt = nowIso;
    }

    this.persistStore();
    await this.writeFirestoreVerified('editorial_news', next.id, next, 'upsert_news');
    return next;
  }

  public async upsertAudio(input: Partial<EditorialAudioItem>): Promise<EditorialAudioItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.audio.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.audio[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Audio sarlavhasi majburiy.');

    const next: EditorialAudioItem = {
      id: prev?.id || `ed-aud-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'audio'),
      title,
      description: String(input.description ?? prev?.description ?? ''),
      category: input.category || prev?.category || 'maruza',
      speakerName: String(input.speakerName || prev?.speakerName || 'ASAKA ZIYO'),
      speakerRole: input.speakerRole ?? prev?.speakerRole,
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_audio_studio.jpg'),
      audioUrl: String(input.audioUrl || prev?.audioUrl || ''),
      durationSec: Number(input.durationSec) || prev?.durationSec || 120,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      playsCount: prev?.playsCount || 0,
      likesCount: prev?.likesCount || 0,
      linkedQuranReciterId: input.linkedQuranReciterId ?? prev?.linkedQuranReciterId,
      linkedSurahNumber: input.linkedSurahNumber ?? prev?.linkedSurahNumber,
    };

    if (idx >= 0) this.store.audio[idx] = next;
    else this.store.audio.unshift(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_audio', next.id, next, 'upsert_audio');
    return next;
  }

  public async upsertReel(input: Partial<EditorialReelItem>): Promise<EditorialReelItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.reels.findIndex((r) => r.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.reels[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Reel sarlavhasi majburiy.');

    const next: EditorialReelItem = {
      id: prev?.id || `ed-reel-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'reel'),
      title,
      caption: String(input.caption ?? prev?.caption ?? ''),
      category: String(input.category || prev?.category || 'Maʼnaviyat'),
      authorName: String(input.authorName || prev?.authorName || 'ASAKA ZIYO Studio'),
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_reels_vertical.jpg'),
      videoUrl: String(input.videoUrl ?? prev?.videoUrl ?? ''),
      audioPreviewUrl: input.audioPreviewUrl ?? prev?.audioPreviewUrl,
      durationSec: Number(input.durationSec) || prev?.durationSec || 45,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      playsCount: prev?.playsCount || 0,
      likesCount: prev?.likesCount || 0,
      savesCount: prev?.savesCount || 0,
      captionsText: input.captionsText ?? prev?.captionsText,
    };

    if (idx >= 0) this.store.reels[idx] = next;
    else this.store.reels.unshift(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_reels', next.id, next, 'upsert_reel');
    return next;
  }

  public async upsertGallery(input: Partial<EditorialGalleryItem>): Promise<EditorialGalleryItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.galleries.findIndex((g) => g.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.galleries[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Galereya sarlavhasi majburiy.');

    const next: EditorialGalleryItem = {
      id: prev?.id || `ed-gal-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'gallery'),
      title,
      subtitle: String(input.subtitle ?? prev?.subtitle ?? ''),
      kind: input.kind || prev?.kind || 'gallery',
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'tarix-va-meros'),
      authorId: input.authorId || prev?.authorId || 'author-tahririyat',
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      photos: Array.isArray(input.photos) ? input.photos : prev?.photos || [],
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
    };

    if (idx >= 0) this.store.galleries[idx] = next;
    else this.store.galleries.unshift(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_galleries', next.id, next, 'upsert_gallery');
    return next;
  }

  public async upsertAnnouncement(input: Partial<EditorialAnnouncementItem>): Promise<EditorialAnnouncementItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.announcements.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.announcements[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Eʼlon sarlavhasi majburiy.');

    const next: EditorialAnnouncementItem = {
      id: prev?.id || `ed-ann-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'elon'),
      title,
      summary: String(input.summary ?? prev?.summary ?? ''),
      body: String(input.body ?? prev?.body ?? ''),
      category: input.category || prev?.category || 'general',
      isUrgent: input.isUrgent ?? prev?.isUrgent ?? false,
      isPinned: input.isPinned ?? prev?.isPinned ?? false,
      location: input.location ?? prev?.location,
      organizer: input.organizer ?? prev?.organizer,
      contactInfo: input.contactInfo ?? prev?.contactInfo,
      coverImage: input.coverImage ?? prev?.coverImage,
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
    };

    if (idx >= 0) this.store.announcements[idx] = next;
    else this.store.announcements.unshift(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_announcements', next.id, next, 'upsert_announcement');
    return next;
  }

  public async upsertEvent(input: Partial<EditorialEventItem>): Promise<EditorialEventItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.events.findIndex((e) => e.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.events[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Tadbir nomi majburiy.');

    const next: EditorialEventItem = {
      id: prev?.id || `ed-evt-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'tadbir'),
      title,
      summary: String(input.summary ?? prev?.summary ?? ''),
      description: String(input.description ?? prev?.description ?? ''),
      category: input.category || prev?.category || 'community',
      eventDate: String(input.eventDate || prev?.eventDate || nowIso.slice(0, 10)),
      eventTime: String(input.eventTime || prev?.eventTime || '14:00'),
      endTime: input.endTime ?? prev?.endTime,
      location: String(input.location || prev?.location || 'Asaka Markaziy Jome Masjidi'),
      address: input.address ?? prev?.address,
      speaker: input.speaker ?? prev?.speaker,
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      registrationEnabled: input.registrationEnabled ?? prev?.registrationEnabled ?? true,
      capacity: input.capacity ?? prev?.capacity,
      registeredCount: prev?.registeredCount || 0,
      registeredIds: prev?.registeredIds || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
    };

    if (idx >= 0) this.store.events[idx] = next;
    else this.store.events.unshift(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_events', next.id, next, 'upsert_event');
    return next;
  }

  public async upsertCategory(input: Partial<EditorialCategory>): Promise<EditorialCategory> {
    const idx = input.id ? this.store.categories.findIndex((c) => c.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.categories[idx] : null;
    const name = String(input.name || prev?.name || '').trim();
    if (!name) throw new Error('Kategoriya nomi majburiy.');
    const slug = slugifyEditorialText(input.slug || prev?.slug || name, 'cat');
    const next: EditorialCategory = {
      id: prev?.id || `cat-${slug}`,
      slug,
      name,
      description: String(input.description ?? prev?.description ?? ''),
      order: Number(input.order) || prev?.order || this.store.categories.length + 1,
      isActive: input.isActive ?? prev?.isActive ?? true,
      translations: input.translations ?? prev?.translations,
    };
    if (idx >= 0) this.store.categories[idx] = next;
    else this.store.categories.push(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_categories', next.id, next, 'upsert_category');
    return next;
  }

  public async upsertAuthor(input: Partial<EditorialAuthor>): Promise<EditorialAuthor> {
    const idx = input.id ? this.store.authors.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.authors[idx] : null;
    const name = String(input.name || prev?.name || '').trim();
    if (!name) throw new Error('Muallif ismi majburiy.');
    const next: EditorialAuthor = {
      id: prev?.id || `author-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || name, 'author'),
      name,
      role: String(input.role || prev?.role || 'Muallif'),
      bio: String(input.bio || prev?.bio || ''),
      avatarUrl: String(input.avatarUrl || prev?.avatarUrl || '/images/asaka-ziyo-logo-seal.jpg'),
      verified: input.verified ?? prev?.verified ?? true,
    };
    if (idx >= 0) this.store.authors[idx] = next;
    else this.store.authors.push(next);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_authors', next.id, next, 'upsert_author');
    return next;
  }

  public async uploadMediaAsset(params: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    altText?: string;
    caption?: string;
    credit?: string;
    uploadedBy: string;
    autoPublish?: boolean;
    publishTitle?: string;
    publishCategory?: string;
    firebaseIdToken?: string;
  }): Promise<{
    asset: MediaLibraryAsset;
    publishedItem?: { kind: 'gallery' | 'audio' | 'reel'; id: string; slug: string };
    firestoreSynced: boolean;
    firestoreError?: string;
  }> {
    const allowedMime = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'audio/mpeg',
      'audio/mp3',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/ogg',
      'audio/wav',
      'video/mp4',
      'video/webm',
    ]);
    const mime = String(params.mimeType || '').toLowerCase();
    if (!allowedMime.has(mime)) {
      throw new Error('Qoʻllab-quvvatlanmaydigan fayl formati. Faqat JPG, PNG, WEBP, MP3, M4A, OGG, WAV, MP4, WEBM ruxsat etiladi.');
    }

    const cleanBase64 = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
      throw new Error('Fayl hajmi 0 baytdan katta va 25 MB dan kichik boʻlishi kerak.');
    }

    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'audio/mpeg': '.mp3',
      'audio/mp3': '.mp3',
      'audio/mp4': '.m4a',
      'audio/m4a': '.m4a',
      'audio/x-m4a': '.m4a',
      'audio/ogg': '.ogg',
      'audio/wav': '.wav',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
    };
    const ext = extMap[mime] || '.bin';
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const baseSafe = slugifyEditorialText(path.basename(params.fileName || 'media', path.extname(params.fileName || '')), 'media');
    const assetId = `asset-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const finalName = `${Date.now()}_${baseSafe}${ext}`;

    const fileType: MediaLibraryAsset['fileType'] = mime.startsWith('image/')
      ? 'image'
      : mime.startsWith('audio/')
      ? 'audio'
      : mime.startsWith('video/')
      ? 'video'
      : 'document';

    let assetUrl = `/uploads/editorial/${finalName}`;
    let storagePath = `data/uploads/editorial/${finalName}`;
    let storageBackend: 'firebase_storage' | 'legacy_local_disk' = 'legacy_local_disk';
    let storageBucket: string | undefined;

    if (this.deps.audioStorage) {
      // Production path: MUST persist binary in permanent Firebase Cloud Storage — ZERO silent local disk fallback!
      const cloudPath = buildImmutableEditorialMediaPath({ assetId, sha256, ext });
      try {
        const uploadedMeta = await this.deps.audioStorage.uploadObject({
          objectPath: cloudPath,
          buffer,
          contentType: mime,
          customMetadata: {
            assetId,
            fileType,
            sha256,
            originalFilename: (params.fileName || finalName).slice(0, 160),
            uploadedBy: params.uploadedBy,
          },
          firebaseIdToken: params.firebaseIdToken,
        });
        const verifiedMeta = await this.deps.audioStorage.getObjectMetadata(cloudPath, params.firebaseIdToken);
        if (!verifiedMeta || verifiedMeta.sizeBytes !== buffer.length) {
          throw new AudioStorageError(
            'STORAGE_INTEGRITY_MISMATCH',
            `Media fayl hajmi Firebase Storage tekshiruvidan oʻtmadi (kutilgan ${buffer.length}B, saqlangan ${verifiedMeta?.sizeBytes ?? 0}B).`,
            { httpStatus: 502, bucketName: uploadedMeta.bucket }
          );
        }
        storageBackend = 'firebase_storage';
        storageBucket = uploadedMeta.bucket;
        storagePath = cloudPath;
        assetUrl = `/api/editorial/media-stream/${encodeURIComponent(assetId)}`;
      } catch (err: any) {
        const code = err instanceof AudioStorageError ? err.code : 'STORAGE_UNAVAILABLE';
        this.recordError('upload_editorial_media', assetId, code, err?.message || String(err));
        throw err;
      }
    } else {
      // Isolated unit test mode (no Cloud Storage driver injected)
      const resolvedRoot = path.resolve(this.uploadsRoot);
      fs.mkdirSync(resolvedRoot, { recursive: true });
      const targetPath = path.resolve(resolvedRoot, finalName);
      if (!targetPath.startsWith(resolvedRoot + path.sep)) {
        throw new Error('Xavfsizlik: yaroqsiz fayl manzili.');
      }
      fs.writeFileSync(targetPath, buffer);
    }

    const asset: MediaLibraryAsset = {
      id: assetId,
      fileName: finalName,
      url: assetUrl,
      storagePath,
      storageBackend,
      storageBucket,
      sha256,
      integrityStatus: 'ok',
      reconciliationStatus: 'synced',
      mimeType: mime,
      fileType,
      sizeBytes: buffer.length,
      altText: String(params.altText || baseSafe),
      caption: String(params.caption || ''),
      credit: String(params.credit || 'ASAKA ZIYO Media'),
      uploadedBy: params.uploadedBy,
      uploadedAt: new Date().toISOString(),
    };

    this.store.mediaLibrary.unshift(asset);
    const fsRes = await this.writeFirestoreVerified('editorial_media_library', asset.id, asset, 'upload_editorial_media');
    if (!fsRes.ok) {
      asset.reconciliationStatus = 'pending_firestore_retry';
    }
    this.persistStore();

    let publishedItem: { kind: 'gallery' | 'audio' | 'reel'; id: string; slug: string } | undefined;
    if (params.autoPublish) {
      const pubTitle = String(params.publishTitle || params.altText || baseSafe).trim();
      if (fileType === 'image') {
        const g = await this.upsertGallery({
          title: pubTitle,
          subtitle: params.caption || pubTitle,
          coverImage: asset.url,
          photos: [
            {
              id: `${asset.id}-p1`,
              imageUrl: asset.url,
              caption: params.caption || pubTitle,
              altText: params.altText || pubTitle,
              credit: asset.credit,
            },
          ],
          categorySlug: mapLegacyCategoryToSlug(params.publishCategory),
          status: 'published',
        });
        publishedItem = { kind: 'gallery', id: g.id, slug: g.slug };
      } else if (fileType === 'audio') {
        const a = await this.upsertAudio({
          title: pubTitle,
          description: params.caption || pubTitle,
          audioUrl: asset.url,
          speakerName: asset.credit || 'ASAKA ZIYO Media',
          status: 'published',
        });
        publishedItem = { kind: 'audio', id: a.id, slug: a.slug };
      } else if (fileType === 'video') {
        const r = await this.upsertReel({
          title: pubTitle,
          caption: params.caption || pubTitle,
          videoUrl: asset.url,
          category: params.publishCategory || 'Media',
          authorName: asset.credit || 'ASAKA ZIYO Studio',
          status: 'published',
        });
        publishedItem = { kind: 'reel', id: r.id, slug: r.slug };
      }
    }

    return {
      asset,
      publishedItem,
      firestoreSynced: fsRes.ok,
      firestoreError: fsRes.ok ? undefined : fsRes.error,
    };
  }

  public async readMediaAssetForStream(
    assetId: string,
    options: { start?: number; end?: number; firebaseIdToken?: string } = {}
  ): Promise<
    | {
        ok: true;
        asset: MediaLibraryAsset;
        chunk: Buffer;
        totalSize: number;
        start: number;
        end: number;
        isPartial: boolean;
      }
    | { ok: false; httpStatus: number; errorCode: string; error: string }
  > {
    const asset = this.store.mediaLibrary.find((m) => m.id === assetId);
    if (!asset) {
      return { ok: false, httpStatus: 404, errorCode: 'ASSET_NOT_FOUND', error: 'Media fayl topilmadi.' };
    }

    if (asset.storageBackend === 'firebase_storage' && this.deps.audioStorage) {
      try {
        const isPartial = options.start !== undefined || options.end !== undefined;
        if (isPartial) {
          const totalExpected = asset.sizeBytes > 0 ? asset.sizeBytes : (await this.deps.audioStorage.getObjectMetadata(asset.storagePath, options.firebaseIdToken))?.sizeBytes || 0;
          const start = options.start !== undefined ? Math.max(0, options.start) : 0;
          const end = options.end !== undefined ? options.end : Math.max(start, totalExpected - 1);
          const rangeRes = await this.deps.audioStorage.downloadObjectRange(asset.storagePath, start, end, options.firebaseIdToken);
          return {
            ok: true,
            asset,
            chunk: rangeRes.buffer,
            totalSize: rangeRes.totalSize,
            start: rangeRes.start,
            end: rangeRes.end,
            isPartial: true,
          };
        }
        const buf = await this.deps.audioStorage.downloadObjectBuffer(asset.storagePath, options.firebaseIdToken);
        return {
          ok: true,
          asset,
          chunk: buf,
          totalSize: buf.length,
          start: 0,
          end: Math.max(0, buf.length - 1),
          isPartial: false,
        };
      } catch (err: any) {
        return {
          ok: false,
          httpStatus: err instanceof AudioStorageError ? err.httpStatus : 503,
          errorCode: err instanceof AudioStorageError ? err.code : 'STORAGE_STREAM_ERROR',
          error: err?.message || 'Media faylni Firebase Storageʼdan oʻqib boʻlmadi.',
        };
      }
    }

    // Legacy read-only local disk fallback
    const resolvedRoot = path.resolve(this.uploadsRoot);
    const absPath = path.resolve(resolvedRoot, path.basename(asset.fileName));
    if (!absPath.startsWith(resolvedRoot + path.sep) || !fs.existsSync(absPath)) {
      return {
        ok: false,
        httpStatus: 404,
        errorCode: 'LEGACY_MEDIA_MISSING',
        error: 'Eski lokal diskdagi media fayl Cloud Run qayta ishga tushganda yoʻqolgan.',
      };
    }
    const stat = fs.statSync(absPath);
    const totalSize = stat.size;
    const isPartial = options.start !== undefined || options.end !== undefined;
    const start = options.start !== undefined ? Math.max(0, options.start) : 0;
    const end = options.end !== undefined ? Math.min(totalSize - 1, options.end) : Math.max(0, totalSize - 1);
    if (start >= totalSize || start > end) {
      return { ok: false, httpStatus: 416, errorCode: 'RANGE_NOT_SATISFIABLE', error: 'Range xato.' };
    }
    const len = end - start + 1;
    const chunk = Buffer.alloc(len);
    const fd = fs.openSync(absPath, 'r');
    try {
      fs.readSync(fd, chunk, 0, len, start);
    } finally {
      fs.closeSync(fd);
    }
    return { ok: true, asset, chunk, totalSize, start, end, isPartial };
  }

  public async updateMediaAssetMeta(
    id: string,
    meta: Partial<Pick<MediaLibraryAsset, 'altText' | 'caption' | 'credit'>>
  ): Promise<MediaLibraryAsset | null> {
    const asset = this.store.mediaLibrary.find((a) => a.id === id);
    if (!asset) return null;
    if (meta.altText !== undefined) asset.altText = String(meta.altText);
    if (meta.caption !== undefined) asset.caption = String(meta.caption);
    if (meta.credit !== undefined) asset.credit = String(meta.credit);
    this.persistStore();
    await this.writeFirestoreVerified('editorial_media_library', asset.id, asset, 'update_media_meta');
    return asset;
  }

  public async softDeleteMediaAsset(id: string, actor: string): Promise<MediaLibraryAsset | null> {
    const asset = this.store.mediaLibrary.find((a) => a.id === id);
    if (!asset) return null;
    asset.isDeleted = true;
    asset.deletedAt = new Date().toISOString();
    asset.deletedBy = actor;
    this.persistStore();
    await this.writeFirestoreVerified('editorial_media_library', asset.id, asset, 'soft_delete_media');
    return asset;
  }

  public async restoreMediaAsset(id: string): Promise<MediaLibraryAsset | null> {
    const asset = this.store.mediaLibrary.find((a) => a.id === id);
    if (!asset) return null;
    asset.isDeleted = false;
    delete asset.deletedAt;
    delete asset.deletedBy;
    this.persistStore();
    await this.writeFirestoreVerified('editorial_media_library', asset.id, asset, 'restore_media');
    return asset;
  }

  public async permanentlyDeleteMediaAsset(id: string, confirmToken: string): Promise<{ ok: boolean; error?: string }> {
    if (String(confirmToken || '').trim().toUpperCase() !== 'CONFIRM_DELETE') {
      return { ok: false, error: 'Butunlay oʻchirishni tasdiqlash uchun CONFIRM_DELETE yuboring.' };
    }
    const idx = this.store.mediaLibrary.findIndex((a) => a.id === id);
    if (idx < 0) return { ok: false, error: 'Media fayl topilmadi.' };
    this.store.mediaLibrary.splice(idx, 1);
    this.persistStore();
    await this.deleteFromFirestoreVerified('editorial_media_library', id);
    return { ok: true };
  }

  public async getStorageManagerReport(firebaseIdToken?: string): Promise<{
    totalAssets: number;
    activeAssets: number;
    softDeletedAssets: number;
    totalSizeBytes: number;
    firebaseStorageCount: number;
    legacyLocalCount: number;
    orphanUrlsCount: number;
    storageHealth: any;
    assets: MediaLibraryAsset[];
  }> {
    const allAssets = Array.isArray(this.store.mediaLibrary) ? this.store.mediaLibrary : [];
    const referencedUrls = new Set<string>();
    for (const a of this.store.articles) if (a.coverImage) referencedUrls.add(a.coverImage);
    for (const n of this.store.news) if (n.coverImage) referencedUrls.add(n.coverImage);
    for (const r of this.store.reels) {
      if (r.videoUrl) referencedUrls.add(r.videoUrl);
      if (r.coverImage) referencedUrls.add(r.coverImage);
    }
    for (const au of this.store.audio) {
      if (au.audioUrl) referencedUrls.add(au.audioUrl);
      if (au.coverImage) referencedUrls.add(au.coverImage);
    }
    for (const g of this.store.galleries) {
      if (g.coverImage) referencedUrls.add(g.coverImage);
      for (const p of g.photos || []) if (p.imageUrl) referencedUrls.add(p.imageUrl);
    }
    for (const sp of this.store.socialPosts || []) {
      if (sp.mediaUrl) referencedUrls.add(sp.mediaUrl);
      if (sp.previewImage) referencedUrls.add(sp.previewImage);
    }

    let orphanUrlsCount = 0;
    for (const asset of allAssets) {
      if (!asset.isDeleted && !referencedUrls.has(asset.url)) {
        orphanUrlsCount += 1;
      }
    }

    const storageHealth = this.deps.audioStorage
      ? await this.deps.audioStorage.getHealthStatus({ firebaseIdToken }).catch(() => null)
      : null;

    return {
      totalAssets: allAssets.length,
      activeAssets: allAssets.filter((a) => !a.isDeleted).length,
      softDeletedAssets: allAssets.filter((a) => a.isDeleted).length,
      totalSizeBytes: allAssets.reduce((sum, a) => sum + (Number(a.sizeBytes) || 0), 0),
      firebaseStorageCount: allAssets.filter((a) => a.storageBackend === 'firebase_storage').length,
      legacyLocalCount: allAssets.filter((a) => a.storageBackend !== 'firebase_storage').length,
      orphanUrlsCount,
      storageHealth,
      assets: allAssets,
    };
  }

  // =========================================================================
  // SOCIAL MEDIA POSTS CENTER (Facebook / Instagram / YouTube / Direct Upload)
  // =========================================================================

  public async resolveSocialPostUrlPreview(rawUrl: string) {
    return resolveSocialPostUrl(rawUrl);
  }

  public listSocialPosts(params: {
    platform?: SocialMediaPlatform | 'all';
    contentType?: SocialMediaContentType | 'all';
    filterTab?: 'all' | 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'reels' | 'shorts' | 'photos' | 'videos';
    includeAllStatuses?: boolean;
    includeDeleted?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): { items: SocialMediaPost[]; total: number; page: number; pageSize: number } {
    if (!Array.isArray(this.store.socialPosts)) this.store.socialPosts = [];
    let list = [...this.store.socialPosts];

    if (!params.includeDeleted) {
      list = list.filter((p) => !p.isDeleted);
    }
    if (!params.includeAllStatuses) {
      const nowMs = Date.now();
      list = list.filter((p) => {
        if (p.status === 'published') return true;
        if (p.status === 'scheduled' && p.publishedAt && new Date(p.publishedAt).getTime() <= nowMs) {
          return true;
        }
        return false;
      });
    }

    if (params.platform && params.platform !== 'all') {
      list = list.filter((p) => p.platform === params.platform);
    }
    if (params.contentType && params.contentType !== 'all') {
      list = list.filter((p) => p.contentType === params.contentType);
    }
    if (params.filterTab && params.filterTab !== 'all') {
      switch (params.filterTab) {
        case 'facebook':
          list = list.filter((p) => p.platform === 'facebook');
          break;
        case 'instagram':
          list = list.filter((p) => p.platform === 'instagram');
          break;
        case 'youtube':
          list = list.filter((p) => p.platform === 'youtube');
          break;
        case 'tiktok':
          list = list.filter((p) => p.platform === 'tiktok');
          break;
        case 'reels':
          list = list.filter((p) => p.contentType === 'reel');
          break;
        case 'shorts':
          list = list.filter((p) => p.contentType === 'short');
          break;
        case 'photos':
          list = list.filter((p) => p.contentType === 'photo' || p.contentType === 'carousel');
          break;
        case 'videos':
          list = list.filter((p) => p.contentType === 'video' || p.contentType === 'playlist');
          break;
      }
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      if ((a.displayOrder || 0) !== (b.displayOrder || 0)) {
        return (a.displayOrder || 0) - (b.displayOrder || 0);
      }
      return String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt));
    });

    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(60, Math.max(1, Number(params.limit) || 24));
    const start = (page - 1) * pageSize;
    return {
      items: list.slice(start, start + pageSize),
      total: list.length,
      page,
      pageSize,
    };
  }

  public getSocialPost(idOrSlug: string, incrementViews = false): SocialMediaPost | null {
    if (!Array.isArray(this.store.socialPosts)) this.store.socialPosts = [];
    const found = this.store.socialPosts.find(
      (p) => !p.isDeleted && (p.id === idOrSlug || p.slug === idOrSlug)
    );
    if (!found) return null;
    if (incrementViews) {
      found.views = (found.views || 0) + 1;
      this.persistStore();
    }
    return found;
  }

  public async upsertSocialPost(
    input: Partial<SocialMediaPost>,
    adminId: string
  ): Promise<{ post: SocialMediaPost; firestoreSynced: boolean; firestoreError?: string }> {
    if (!Array.isArray(this.store.socialPosts)) this.store.socialPosts = [];
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.socialPosts.findIndex((p) => p.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.socialPosts[idx] : null;

    let platform: SocialMediaPlatform = (input.platform || prev?.platform || 'direct') as SocialMediaPlatform;
    let contentType: SocialMediaContentType = (input.contentType || prev?.contentType || 'post') as SocialMediaContentType;
    let originalUrl = String(input.originalUrl ?? prev?.originalUrl ?? '').trim();
    let embedUrl = input.embedUrl ?? prev?.embedUrl;
    let detectedAspectRatio = input.aspectRatio || prev?.aspectRatio || 'auto';

    if (platform !== 'direct' || (originalUrl && /^https?:\/\//i.test(originalUrl))) {
      const detected = detectSocialUrlStatic(originalUrl);
      if (!detected.valid) {
        throw new Error(detected.error || 'Yaroqsiz ijtimoiy tarmoq havolasi.');
      }
      platform = detected.platform;
      contentType = (input.contentType || detected.contentType) as SocialMediaContentType;
      originalUrl = detected.normalizedUrl;
      embedUrl = input.embedUrl || detected.embedUrl;
      if (!input.aspectRatio && detected.aspectRatio) {
        detectedAspectRatio = detected.aspectRatio;
      }
    }

    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Post sarlavhasi majburiy.');

    const mediaAssetId = input.mediaAssetId ?? prev?.mediaAssetId;
    const mediaUrl =
      input.mediaUrl ??
      prev?.mediaUrl ??
      (platform === 'direct' && originalUrl ? originalUrl : undefined);
    const linkedAsset = mediaAssetId ? this.store.mediaLibrary.find((a) => a.id === mediaAssetId) : undefined;
    const downloadAllowed = computeDownloadAllowed({ platform, mediaAssetId, mediaUrl });

    const validPostStatuses = new Set(['draft', 'scheduled', 'published', 'archived']);
    const nextStatus =
      input.status && validPostStatuses.has(input.status)
        ? input.status
        : prev?.status || 'published';

    const next: SocialMediaPost = {
      id: prev?.id || `smp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'post'),
      platform,
      originalUrl: originalUrl || mediaUrl || '',
      embedUrl: platform === 'direct' ? undefined : embedUrl,
      contentType,
      aspectRatio: detectedAspectRatio,
      title,
      description: String(input.description ?? prev?.description ?? ''),
      previewImage: String(
        input.previewImage ||
          prev?.previewImage ||
          (linkedAsset?.fileType === 'image' ? linkedAsset.url : '') ||
          '/images/asaka-ziyo-logo-seal.jpg'
      ),
      mediaAssetId: platform === 'direct' ? mediaAssetId : undefined,
      mediaUrl: platform === 'direct' ? mediaUrl || linkedAsset?.url : undefined,
      mimeType: platform === 'direct' ? input.mimeType || linkedAsset?.mimeType : undefined,
      fileSizeBytes: platform === 'direct' ? input.fileSizeBytes || linkedAsset?.sizeBytes : undefined,
      authorName: String(input.authorName || prev?.authorName || 'ASAKA ZIYO Media'),
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'jamiyat'),
      tags: Array.isArray(input.tags) ? input.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 15) : prev?.tags || [],
      publishedAt: input.publishedAt || prev?.publishedAt || nowIso,
      adminId: prev?.adminId || adminId,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso,
      status: nextStatus,
      displayOrder: Number.isFinite(Number(input.displayOrder)) ? Number(input.displayOrder) : prev?.displayOrder ?? 100,
      downloadAllowed,
      externalAvailability:
        platform === 'direct' ? 'active' : input.externalAvailability || prev?.externalAvailability || 'active',
      lastAvailabilityCheckAt: prev?.lastAvailabilityCheckAt,
      availabilityMessage: input.availabilityMessage ?? prev?.availabilityMessage,
      isDeleted: false,
      views: prev?.views || 0,
    };

    if (idx >= 0) this.store.socialPosts[idx] = next;
    else this.store.socialPosts.unshift(next);
    this.persistStore();
    const fsRes = await this.writeFirestoreVerified('editorial_social_posts', next.id, next, 'upsert_social_post');
    return { post: next, firestoreSynced: fsRes.ok, firestoreError: fsRes.error };
  }

  public async verifySocialPostAvailability(id: string): Promise<SocialMediaPost | null> {
    if (!Array.isArray(this.store.socialPosts)) return null;
    const post = this.store.socialPosts.find((p) => p.id === id);
    if (!post) return null;
    const check = await checkExternalPostAvailability(post);
    post.externalAvailability = check.status;
    post.lastAvailabilityCheckAt = check.checkedAt;
    post.availabilityMessage = check.message;
    post.updatedAt = check.checkedAt;
    this.persistStore();
    await this.writeFirestoreVerified('editorial_social_posts', post.id, post, 'check_post_availability');
    return post;
  }

  public async softDeleteSocialPost(id: string, actor: string): Promise<boolean> {
    if (!Array.isArray(this.store.socialPosts)) return false;
    const post = this.store.socialPosts.find((p) => p.id === id);
    if (!post) return false;
    post.isDeleted = true;
    post.deletedAt = new Date().toISOString();
    post.deletedBy = actor;
    this.persistStore();
    await this.writeFirestoreVerified('editorial_social_posts', post.id, post, 'soft_delete_social_post');
    return true;
  }

  public async restoreSocialPost(id: string): Promise<boolean> {
    if (!Array.isArray(this.store.socialPosts)) return false;
    const post = this.store.socialPosts.find((p) => p.id === id);
    if (!post) return false;
    post.isDeleted = false;
    delete post.deletedAt;
    delete post.deletedBy;
    this.persistStore();
    await this.writeFirestoreVerified('editorial_social_posts', post.id, post, 'restore_social_post');
    return true;
  }

  // =========================================================================
  // UNIFIED «LENTA» EDITORIAL FEED (Zero DB Duplication, Deduplicated, Paginated)
  // =========================================================================

  public getLentaFeed(params: {
    filter?: LentaFilterKey;
    search?: string;
    page?: number;
    limit?: number;
    since?: string;
  } = {}): {
    items: LentaFeedItem[];
    total: number;
    page: number;
    pageSize: number;
    hasMore: boolean;
    latestTimestamp: string | null;
    newItemsCount: number;
  } {
    const nowMs = Date.now();
    const isLiveStatus = (status: string, pubAt?: string) =>
      status === 'published' || (status === 'scheduled' && pubAt && new Date(pubAt).getTime() <= nowMs);

    const unified: LentaFeedItem[] = [];
    const seenKeys = new Set<string>();
    const pushUnique = (item: LentaFeedItem) => {
      if (seenKeys.has(item.feedKey)) return;
      seenKeys.add(item.feedKey);
      unified.push(item);
    };

    // 1. Social Media Posts (FB / IG / YT / Direct)
    for (const sp of this.store.socialPosts || []) {
      if (sp.isDeleted || !isLiveStatus(sp.status, sp.publishedAt)) continue;
      const isReelOrShort = sp.contentType === 'reel' || sp.contentType === 'short';
      const isPhoto = sp.contentType === 'photo' || sp.contentType === 'carousel';
      const filterBucket: LentaFeedItem['filterBucket'] = isReelOrShort
        ? 'reels'
        : isPhoto
        ? 'photos'
        : 'videos';
      pushUnique({
        feedKey: `social_post:${sp.id}`,
        id: sp.id,
        slug: sp.slug,
        sourceKind: 'social_post',
        filterBucket,
        platform: sp.platform,
        contentType: sp.contentType,
        title: sp.title,
        summary: sp.description,
        coverImage: sp.previewImage,
        mediaUrl: sp.mediaUrl,
        originalUrl: sp.originalUrl,
        embedUrl: sp.embedUrl,
        authorName: sp.authorName,
        categoryLabel: sp.platform === 'direct' ? 'ASAKA ZIYO Media' : sp.platform.toUpperCase(),
        publishedAt: sp.publishedAt || sp.createdAt,
        routePath: `/media/posts/${encodeURIComponent(sp.slug || sp.id)}`,
        downloadAllowed: sp.downloadAllowed,
        externalAvailability: sp.externalAvailability,
        viewsCount: sp.views || 0,
        aspectHint: isReelOrShort ? '9:16' : isPhoto ? '4:3' : '16:9',
      });
    }

    // 2. Articles
    for (const a of this.store.articles || []) {
      if (!isLiveStatus(a.status, a.publishedAt)) continue;
      const author = this.store.authors.find((au) => au.id === a.authorId);
      const cat = this.store.categories.find((c) => c.slug === a.categorySlug);
      pushUnique({
        feedKey: `article:${a.id}`,
        id: a.id,
        slug: a.slug,
        sourceKind: 'article',
        filterBucket: 'articles',
        platform: 'asaka_ziyo',
        contentType: 'article',
        title: a.title,
        summary: a.excerpt || a.subtitle || '',
        coverImage: a.coverImage,
        authorName: author?.name || 'ASAKA ZIYO Tahririyati',
        categoryLabel: cat?.name || 'Maqola',
        publishedAt: a.publishedAt || a.updatedAt,
        routePath: `/media/articles/${encodeURIComponent(a.slug)}`,
        viewsCount: a.viewsCount || 0,
        aspectHint: '16:9',
      });
    }

    // 3. News
    for (const n of this.store.news || []) {
      if (!isLiveStatus(n.status, n.publishedAt)) continue;
      pushUnique({
        feedKey: `news:${n.id}`,
        id: n.id,
        slug: n.slug,
        sourceKind: 'news',
        filterBucket: 'articles',
        platform: 'asaka_ziyo',
        contentType: 'news',
        title: n.title,
        summary: n.summary || '',
        coverImage: n.coverImage,
        authorName: 'ASAKA ZIYO Yangiliklar',
        categoryLabel: 'Yangiliklar',
        publishedAt: n.publishedAt || n.updatedAt,
        routePath: `/media/news/${encodeURIComponent(n.slug)}`,
        viewsCount: n.viewsCount || 0,
        aspectHint: '16:9',
      });
    }

    // 4. Reels
    for (const r of this.store.reels || []) {
      if (!isLiveStatus(r.status, r.publishedAt)) continue;
      pushUnique({
        feedKey: `reel:${r.id}`,
        id: r.id,
        slug: r.slug,
        sourceKind: 'reel',
        filterBucket: 'reels',
        platform: 'direct',
        contentType: 'reel',
        title: r.title,
        summary: r.caption || '',
        coverImage: r.coverImage,
        mediaUrl: r.videoUrl,
        authorName: r.authorName || 'ASAKA ZIYO Studio',
        categoryLabel: 'Reels',
        publishedAt: r.publishedAt || r.updatedAt,
        routePath: `/media/reels/${encodeURIComponent(r.slug)}`,
        downloadAllowed: Boolean(r.videoUrl && r.videoUrl.startsWith('/api/editorial/media-stream/')),
        viewsCount: r.playsCount || 0,
        aspectHint: '9:16',
      });
    }

    // 5. Audio
    for (const au of this.store.audio || []) {
      if (!isLiveStatus(au.status, au.publishedAt)) continue;
      pushUnique({
        feedKey: `audio:${au.id}`,
        id: au.id,
        slug: au.slug,
        sourceKind: 'audio',
        filterBucket: 'audio',
        platform: 'asaka_ziyo',
        contentType: 'audio',
        title: au.title,
        summary: au.description || '',
        coverImage: au.coverImage,
        mediaUrl: au.audioUrl,
        authorName: au.speakerName || 'ASAKA ZIYO Audio',
        categoryLabel: 'Audio',
        publishedAt: au.publishedAt || au.updatedAt,
        routePath: `/media/audio/${encodeURIComponent(au.slug)}`,
        downloadAllowed: Boolean(au.audioUrl && au.audioUrl.startsWith('/api/editorial/media-stream/')),
        viewsCount: au.playsCount || 0,
        aspectHint: '1:1',
      });
    }

    // 6. Photo Galleries
    for (const g of this.store.galleries || []) {
      if (!isLiveStatus(g.status, g.publishedAt)) continue;
      pushUnique({
        feedKey: `gallery:${g.id}`,
        id: g.id,
        slug: g.slug,
        sourceKind: 'gallery',
        filterBucket: 'photos',
        platform: 'asaka_ziyo',
        contentType: 'photo',
        title: g.title,
        summary: g.subtitle || '',
        coverImage: g.coverImage,
        authorName: 'ASAKA ZIYO Fotogalereya',
        categoryLabel: 'Rasmlar',
        publishedAt: g.publishedAt || g.updatedAt,
        routePath: `/media/gallery/${encodeURIComponent(g.slug)}`,
        viewsCount: g.viewsCount || 0,
        aspectHint: '4:3',
      });
    }

    // 7. Announcements
    for (const an of this.store.announcements || []) {
      if (!isLiveStatus(an.status, an.publishedAt)) continue;
      pushUnique({
        feedKey: `announcement:${an.id}`,
        id: an.id,
        slug: an.slug,
        sourceKind: 'announcement',
        filterBucket: 'announcements',
        platform: 'asaka_ziyo',
        contentType: 'announcement',
        title: an.title,
        summary: an.summary || '',
        coverImage: an.coverImage,
        authorName: an.organizer || 'ASAKA ZIYO Eʼlonlari',
        categoryLabel: an.isUrgent ? 'Shoshilinch eʼlon' : 'Eʼlonlar',
        publishedAt: an.publishedAt || an.updatedAt,
        routePath: `/media/announcements/${encodeURIComponent(an.slug)}`,
        viewsCount: an.viewsCount || 0,
        aspectHint: '16:9',
      });
    }

    // 8. Events
    for (const ev of this.store.events || []) {
      if (!isLiveStatus(ev.status, ev.publishedAt)) continue;
      pushUnique({
        feedKey: `event:${ev.id}`,
        id: ev.id,
        slug: ev.slug,
        sourceKind: 'event',
        filterBucket: 'announcements',
        platform: 'asaka_ziyo',
        contentType: 'event',
        title: ev.title,
        summary: `${ev.eventDate} · ${ev.eventTime} · ${ev.location} — ${ev.summary || ''}`,
        coverImage: ev.coverImage,
        authorName: ev.speaker || ev.location,
        categoryLabel: 'Tadbirlar',
        publishedAt: ev.publishedAt || ev.updatedAt,
        routePath: `/media/events/${encodeURIComponent(ev.slug)}`,
        viewsCount: ev.viewsCount || 0,
        aspectHint: '16:9',
      });
    }

    // Sort newest first
    unified.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));

    const latestTimestamp = unified[0]?.publishedAt || null;
    const sinceMs = params.since ? new Date(params.since).getTime() : 0;
    const newItemsCount =
      sinceMs > 0
        ? unified.filter((item) => new Date(item.publishedAt).getTime() > sinceMs).length
        : 0;

    let filtered = unified;
    if (params.filter && params.filter !== 'all' && params.filter !== 'latest') {
      filtered = filtered.filter((item) => item.filterBucket === params.filter);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q) ||
          item.categoryLabel.toLowerCase().includes(q)
      );
    }

    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.limit) || 16));
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    return {
      items,
      total: filtered.length,
      page,
      pageSize,
      hasMore: start + items.length < filtered.length,
      latestTimestamp,
      newItemsCount,
    };
  }

  public async archiveItem(kind: string, id: string): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const map: Record<string, { list: Array<{ id: string; status: any; updatedAt: string }>; col: string }> = {
      article: { list: this.store.articles, col: 'editorial_articles' },
      news: { list: this.store.news, col: 'editorial_news' },
      audio: { list: this.store.audio, col: 'editorial_audio' },
      reel: { list: this.store.reels, col: 'editorial_reels' },
      gallery: { list: this.store.galleries, col: 'editorial_galleries' },
      announcement: { list: this.store.announcements, col: 'editorial_announcements' },
      event: { list: this.store.events, col: 'editorial_events' },
      social_post: { list: this.store.socialPosts || [], col: 'editorial_social_posts' },
    };
    const target = map[kind];
    if (!target) return false;
    const found = target.list.find((x) => x.id === id);
    if (!found) return false;
    found.status = 'archived';
    found.updatedAt = nowIso;
    this.persistStore();
    await this.writeFirestoreVerified(target.col, found.id, found as any, 'editorial_archive');
    return true;
  }

  public async deleteItem(kind: string, id: string): Promise<boolean> {
    const map: Record<string, { key: keyof EditorialCmsStore; col: string }> = {
      article: { key: 'articles', col: 'editorial_articles' },
      news: { key: 'news', col: 'editorial_news' },
      audio: { key: 'audio', col: 'editorial_audio' },
      reel: { key: 'reels', col: 'editorial_reels' },
      gallery: { key: 'galleries', col: 'editorial_galleries' },
      announcement: { key: 'announcements', col: 'editorial_announcements' },
      event: { key: 'events', col: 'editorial_events' },
      social_post: { key: 'socialPosts', col: 'editorial_social_posts' },
      media: { key: 'mediaLibrary', col: 'editorial_media_library' },
    };
    const target = map[kind];
    if (!target) return false;
    const arr = (this.store[target.key] as Array<{ id: string }>) || [];
    const before = arr.length;
    (this.store as any)[target.key] = arr.filter((x) => x.id !== id);
    if ((this.store[target.key] as any[]).length === before) return false;
    this.persistStore();
    await this.deleteFromFirestoreVerified(target.col, id);
    return true;
  }
}
