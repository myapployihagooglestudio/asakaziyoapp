import { SupportedLocale } from '../types';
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
  MediaLibraryAsset,
} from '../types/editorial';
import { toNewUzbekAlphabet } from './newUzbekAlphabet';
import { isTelegramMiniApp } from './telegramMiniApp';

export interface EditorialOverviewResponse {
  heroArticle: EditorialArticle | null;
  featuredArticles: EditorialArticle[];
  recommendedArticles: EditorialArticle[];
  latestArticles: EditorialArticle[];
  mostReadArticles: EditorialArticle[];
  latestNews: EditorialNewsItem[];
  importantNews: EditorialNewsItem[];
  latestAudio: EditorialAudioItem[];
  latestReels: EditorialReelItem[];
  latestGalleries: EditorialGalleryItem[];
  latestAnnouncements: EditorialAnnouncementItem[];
  upcomingEvents: EditorialEventItem[];
  categories: EditorialCategory[];
  authors: EditorialAuthor[];
  counts: {
    articles: number;
    news: number;
    audio: number;
    reels: number;
    galleries: number;
    announcements: number;
    events: number;
  };
}

export interface EditorialReadingHistoryEntry {
  kind: 'article' | 'news' | 'audio' | 'reel' | 'gallery' | 'announcement' | 'event';
  slug: string;
  title: string;
  coverImage?: string;
  path: string;
  progressPercent?: number;
  viewedAt: number;
}

const HISTORY_STORAGE_KEY = 'asaka_ziyo_editorial_history_v1';
const LIKES_STORAGE_KEY = 'asaka_ziyo_editorial_likes_v1';

export function detectTrafficSource(): 'web' | 'pwa' | 'telegram_miniapp' {
  if (typeof window === 'undefined') return 'web';
  if (isTelegramMiniApp()) return 'telegram_miniapp';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isStandalone ? 'pwa' : 'web';
}

/**
 * 5-Language localization resolver:
 * - For `uz-Latn-new`: deterministically applies official new Uzbek Latin mapping (sh->ş, ch->ç, oʻ->ö, gʻ->ğ).
 * - For `uz-Cyrl`, `ru`, `en`: returns real human translation if present; NEVER fabricates low-quality auto-translation,
 *   returning original text + `isFallbackOriginal: true` so UI can indicate the original language honestly.
 */
export function localizeEditorialField(
  originalText: string,
  locale: SupportedLocale,
  translatedValue?: string
): { text: string; isFallbackOriginal: boolean } {
  const base = String(originalText || '');
  if (locale === 'uz-Latn') return { text: base, isFallbackOriginal: false };
  if (locale === 'uz-Latn-new') {
    return {
      text: translatedValue ? translatedValue : toNewUzbekAlphabet(base),
      isFallbackOriginal: false,
    };
  }
  if (translatedValue && translatedValue.trim()) {
    return { text: translatedValue.trim(), isFallbackOriginal: false };
  }
  return { text: base, isFallbackOriginal: true };
}

export function localizeCategoryName(cat: EditorialCategory | undefined, locale: SupportedLocale): string {
  if (!cat) return '';
  return localizeEditorialField(cat.name, locale, cat.translations?.[locale]?.name).text;
}

export function formatEditorialDate(isoDate?: string, locale: SupportedLocale = 'uz-Latn'): string {
  if (!isoDate) return '';
  try {
    const dt = new Date(isoDate);
    if (Number.isNaN(dt.getTime())) return isoDate;
    const intlLocale = locale === 'ru' ? 'ru-RU' : locale === 'en' ? 'en-US' : 'uz-UZ';
    return dt.toLocaleDateString(intlLocale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function formatEditorialDateTime(isoDate?: string, locale: SupportedLocale = 'uz-Latn'): string {
  if (!isoDate) return '';
  try {
    const dt = new Date(isoDate);
    if (Number.isNaN(dt.getTime())) return isoDate;
    const intlLocale = locale === 'ru' ? 'ru-RU' : locale === 'en' ? 'en-US' : 'uz-UZ';
    return dt.toLocaleString(intlLocale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
}

export function getReadingHistory(): EditorialReadingHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordReadingHistory(entry: Omit<EditorialReadingHistoryEntry, 'viewedAt'>): void {
  try {
    const existing = getReadingHistory();
    const filtered = existing.filter((x) => !(x.kind === entry.kind && x.slug === entry.slug));
    const next: EditorialReadingHistoryEntry[] = [
      { ...entry, viewedAt: Date.now() },
      ...filtered,
    ].slice(0, 24);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function updateReadingProgress(slug: string, progressPercent: number): void {
  try {
    const existing = getReadingHistory();
    const idx = existing.findIndex((x) => x.kind === 'article' && x.slug === slug);
    if (idx < 0) return;
    existing[idx] = {
      ...existing[idx],
      progressPercent: Math.max(existing[idx].progressPercent || 0, Math.min(100, Math.round(progressPercent))),
      viewedAt: Date.now(),
    };
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

export function getLikedEditorialIds(): string[] {
  try {
    const raw = localStorage.getItem(LIKES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleLocalEditorialLike(key: string): boolean {
  try {
    const current = getLikedEditorialIds();
    const has = current.includes(key);
    const next = has ? current.filter((x) => x !== key) : [key, ...current].slice(0, 300);
    localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(next));
    return !has;
  } catch {
    return false;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const editorialApi = {
  getOverview: () => fetchJson<EditorialOverviewResponse>('/api/editorial/overview'),

  listArticles: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return fetchJson<{
      items: EditorialArticle[];
      total: number;
      page: number;
      limit: number;
      hasMore: boolean;
      categories: EditorialCategory[];
      authors: EditorialAuthor[];
    }>(`/api/editorial/articles?${qs.toString()}`);
  },

  getArticle: (slug: string) =>
    fetchJson<{
      article: EditorialArticle;
      author?: EditorialAuthor;
      category?: EditorialCategory;
      relatedArticles: EditorialArticle[];
      authorArticles: EditorialArticle[];
    }>(`/api/editorial/articles/${encodeURIComponent(slug)}`),

  listNews: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return fetchJson<{
      items: EditorialNewsItem[];
      total: number;
      page: number;
      limit: number;
      hasMore: boolean;
      categories: EditorialCategory[];
    }>(`/api/editorial/news?${qs.toString()}`);
  },

  getNews: (slug: string) =>
    fetchJson<{ news: EditorialNewsItem; relatedNews: EditorialNewsItem[] }>(
      `/api/editorial/news/${encodeURIComponent(slug)}`
    ),

  listAudio: (params: { category?: string; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.q) qs.set('q', params.q);
    return fetchJson<{ items: EditorialAudioItem[]; total: number }>(`/api/editorial/audio?${qs.toString()}`);
  },

  getAudio: (slug: string) =>
    fetchJson<{ audio: EditorialAudioItem; related: EditorialAudioItem[] }>(
      `/api/editorial/audio/${encodeURIComponent(slug)}`
    ),

  listReels: (category?: string) => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    return fetchJson<{ items: EditorialReelItem[]; total: number }>(`/api/editorial/reels${qs}`);
  },

  getReel: (slug: string) =>
    fetchJson<{ reel: EditorialReelItem; related: EditorialReelItem[] }>(
      `/api/editorial/reels/${encodeURIComponent(slug)}`
    ),

  listGalleries: (kind?: 'photo_story' | 'gallery') => {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return fetchJson<{ items: EditorialGalleryItem[]; total: number }>(`/api/editorial/galleries${qs}`);
  },

  getGallery: (slug: string) =>
    fetchJson<{ gallery: EditorialGalleryItem; related: EditorialGalleryItem[] }>(
      `/api/editorial/galleries/${encodeURIComponent(slug)}`
    ),

  listAnnouncements: (category?: string) => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    return fetchJson<{ items: EditorialAnnouncementItem[]; total: number }>(
      `/api/editorial/announcements${qs}`
    );
  },

  getAnnouncement: (slug: string) =>
    fetchJson<{ announcement: EditorialAnnouncementItem; related: EditorialAnnouncementItem[] }>(
      `/api/editorial/announcements/${encodeURIComponent(slug)}`
    ),

  listEvents: (scope?: 'all' | 'upcoming' | 'past') => {
    const qs = scope ? `?scope=${encodeURIComponent(scope)}` : '';
    return fetchJson<{ items: EditorialEventItem[]; total: number }>(`/api/editorial/events${qs}`);
  },

  getEvent: (slug: string) =>
    fetchJson<{ event: EditorialEventItem; related: EditorialEventItem[] }>(
      `/api/editorial/events/${encodeURIComponent(slug)}`
    ),

  registerForEvent: (slug: string, attendeeKey: string) =>
    fetchJson<{ ok: boolean; event?: EditorialEventItem; error?: string }>(
      `/api/editorial/events/${encodeURIComponent(slug)}/register`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attendeeKey }),
      }
    ),

  searchAll: (q: string) =>
    fetchJson<{
      query: string;
      articles: EditorialArticle[];
      news: EditorialNewsItem[];
      audio: EditorialAudioItem[];
      reels: EditorialReelItem[];
      galleries: EditorialGalleryItem[];
      announcements: EditorialAnnouncementItem[];
      events: EditorialEventItem[];
      categories: EditorialCategory[];
    }>(`/api/editorial/search?q=${encodeURIComponent(q)}`),

  engage: (params: {
    kind: 'page' | 'article' | 'news' | 'audio' | 'reel' | 'gallery' | 'announcement' | 'event';
    action: 'view' | 'like' | 'bookmark' | 'play';
    idOrSlug?: string;
  }) =>
    fetch('/api/editorial/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, source: detectTrafficSource() }),
    }).catch(() => undefined),

  // Admin endpoints (require Bearer session token)
  adminOverview: (token: string) =>
    fetchJson<{
      articles: EditorialArticle[];
      news: EditorialNewsItem[];
      audio: EditorialAudioItem[];
      reels: EditorialReelItem[];
      galleries: EditorialGalleryItem[];
      announcements: EditorialAnnouncementItem[];
      events: EditorialEventItem[];
      categories: EditorialCategory[];
      authors: EditorialAuthor[];
      mediaLibrary: MediaLibraryAsset[];
      analytics: EditorialAnalyticsSummary;
    }>('/api/editorial/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminSaveArticle: (token: string, payload: Partial<EditorialArticle> & { publishToTelegram?: boolean }) =>
    fetchJson<{ ok: boolean; article: EditorialArticle }>('/api/editorial/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminTransitionArticle: (
    token: string,
    id: string,
    status: EditorialArticle['status'],
    opts: { scheduledAt?: string; publishToTelegram?: boolean } = {}
  ) =>
    fetchJson<{ ok: boolean; article: EditorialArticle }>(
      `/api/editorial/admin/articles/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, ...opts }),
      }
    ),

  adminSaveNews: (token: string, payload: Partial<EditorialNewsItem> & { publishToTelegram?: boolean }) =>
    fetchJson<{ ok: boolean; news: EditorialNewsItem }>('/api/editorial/admin/news', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveAudio: (token: string, payload: Partial<EditorialAudioItem>) =>
    fetchJson<{ ok: boolean; audio: EditorialAudioItem }>('/api/editorial/admin/audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveReel: (token: string, payload: Partial<EditorialReelItem>) =>
    fetchJson<{ ok: boolean; reel: EditorialReelItem }>('/api/editorial/admin/reels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveGallery: (token: string, payload: Partial<EditorialGalleryItem>) =>
    fetchJson<{ ok: boolean; gallery: EditorialGalleryItem }>('/api/editorial/admin/galleries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveAnnouncement: (token: string, payload: Partial<EditorialAnnouncementItem>) =>
    fetchJson<{ ok: boolean; announcement: EditorialAnnouncementItem }>('/api/editorial/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveEvent: (token: string, payload: Partial<EditorialEventItem>) =>
    fetchJson<{ ok: boolean; event: EditorialEventItem }>('/api/editorial/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveCategory: (token: string, payload: Partial<EditorialCategory>) =>
    fetchJson<{ ok: boolean; category: EditorialCategory }>('/api/editorial/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminSaveAuthor: (token: string, payload: Partial<EditorialAuthor>) =>
    fetchJson<{ ok: boolean; author: EditorialAuthor }>('/api/editorial/admin/authors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDiagnostics: (token: string, firebaseIdToken?: string) =>
    fetchJson<{ ok: boolean; diagnostics: EditorialPersistenceDiagnostics }>('/api/editorial/admin/diagnostics', {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(firebaseIdToken ? { 'X-Firebase-Id-Token': firebaseIdToken } : {}),
      },
    }),

  adminReconcile: (token: string) =>
    fetchJson<{
      ok: boolean;
      reconciled: number;
      remaining: number;
      failed: number;
      backfill: { total: number; synced: number; failed: number };
      diagnostics: EditorialPersistenceDiagnostics;
    }>('/api/editorial/admin/reconcile', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminUploadMedia: (
    token: string,
    payload: {
      fileName: string;
      mimeType: string;
      base64Data: string;
      altText?: string;
      caption?: string;
      credit?: string;
      autoPublish?: boolean;
      publishTitle?: string;
      publishCategory?: string;
    },
    onProgress?: (percent: number) => void,
    firebaseIdToken?: string
  ): Promise<{
    ok: boolean;
    asset: MediaLibraryAsset;
    firestoreSynced?: boolean;
    firestoreError?: string | null;
    publishedItem?: { kind: 'gallery' | 'audio' | 'reel'; id: string; slug: string } | null;
  }> => {
    if (typeof XMLHttpRequest === 'undefined' || !onProgress) {
      return fetchJson('/api/editorial/admin/media/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(firebaseIdToken ? { 'X-Firebase-Id-Token': firebaseIdToken } : {}),
        },
        body: JSON.stringify(payload),
      });
    }
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/editorial/admin/media/upload', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      if (firebaseIdToken) {
        xhr.setRequestHeader('X-Firebase-Id-Token', firebaseIdToken);
      }
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(96, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
      xhr.onload = () => {
        onProgress(100);
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            const detail = parsed?.code ? `${parsed.error} [${parsed.code}]` : parsed?.error || `HTTP ${xhr.status}`;
            reject(new Error(detail));
          }
        } catch {
          reject(new Error(`HTTP ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new Error('Tarmoq xatoligi: faylni yuklab boʻlmadi.'));
      xhr.send(JSON.stringify(payload));
    });
  },

  adminArchive: (token: string, kind: string, id: string) =>
    fetchJson<{ ok: boolean }>('/api/editorial/admin/archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind, id }),
    }),

  adminDelete: (token: string, kind: string, id: string) =>
    fetchJson<{ ok: boolean }>('/api/editorial/admin/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind, id }),
    }),
};

const EDITORIAL_SYNC_EVENT = 'asaka-editorial-updated';
const EDITORIAL_BC_NAME = 'asaka_ziyo_editorial_sync_v1';

export function notifyEditorialUpdated(detail: { kind?: string } = {}): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(EDITORIAL_SYNC_EVENT, { detail }));
  } catch {
    // ignore
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(EDITORIAL_BC_NAME);
      bc.postMessage({ type: EDITORIAL_SYNC_EVENT, ...detail, ts: Date.now() });
      bc.close();
    }
  } catch {
    // ignore
  }
}

export function subscribeEditorialUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onEvent = () => listener();
  window.addEventListener(EDITORIAL_SYNC_EVENT, onEvent);
  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(EDITORIAL_BC_NAME);
      bc.onmessage = () => listener();
    }
  } catch {
    bc = null;
  }
  return () => {
    window.removeEventListener(EDITORIAL_SYNC_EVENT, onEvent);
    if (bc) {
      try {
        bc.close();
      } catch {
        // ignore
      }
    }
  };
}
