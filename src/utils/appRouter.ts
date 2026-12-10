import { NavigationTab } from '../types';
import type { ZiyoPriorityModuleId, ZiyoSubRoute } from '../types/ziyoDigitalLife';

export type MediaSubRoute =
  | { view: 'hub' }
  | { view: 'lenta' }
  | { view: 'posts'; initialTab?: 'all' | 'facebook' | 'instagram' | 'youtube' | 'reels' | 'shorts' | 'photos' | 'videos' }
  | { view: 'post_detail'; slug: string }
  | { view: 'articles'; categorySlug?: string; sectionTag?: string; preset?: 'recommended' | 'most_read' | 'saved' }
  | { view: 'article_detail'; slug: string }
  | { view: 'news' }
  | { view: 'news_detail'; slug: string }
  | { view: 'audio' }
  | { view: 'audio_detail'; slug: string }
  | { view: 'reels' }
  | { view: 'reel_detail'; slug: string }
  | { view: 'gallery'; kind?: 'photo_story' | 'gallery' }
  | { view: 'gallery_detail'; slug: string }
  | { view: 'announcements' }
  | { view: 'announcement_detail'; slug: string }
  | { view: 'events' }
  | { view: 'event_detail'; slug: string };

export interface ParsedAppRoute {
  pathname: string;
  tab: NavigationTab | 'not_found';
  surahId?: number;
  quranMode?: 'read' | 'audio';
  dhikrMode?: 'dhikr' | 'dua';
  mediaRoute?: MediaSubRoute;
  ziyoRoute?: ZiyoSubRoute;
  isNotFound?: boolean;
}

const TAB_TO_CANONICAL_PATH: Record<NavigationTab, string> = {
  home: '/',
  quran: '/quran',
  hifz_istiqomat: '/hifz',
  prayer: '/prayer-times',
  hadith: '/hadith',
  dhikr: '/dhikr',
  ai_assistant: '/ai-assistant',
  media_center: '/media',
  articles: '/media/articles',
  news: '/media/news',
  announcements: '/media/announcements',
  mosque_events: '/media/events',
  search: '/search',
  favorites: '/favorites',
  profile: '/profile',
  notifications: '/notifications',
  settings: '/settings',
  admin: '/admin',
  calendar: '/calendar',
  fasting: '/fasting',
  library: '/library',
  quiz: '/quiz',
  quran_quiz: '/quran-quiz',
  khatm_planner: '/khatm-planner',
  prayer_journal: '/prayer-journal',
  ask_imam: '/ask-imam',
  scholars: '/scholars',
  mosques: '/mosques',
  academy: '/academy',
  achievements: '/achievements',
  messages: '/messages',
  premium: '/premium',
  daily_archive: '/daily-archive',
  reminder_dashboard: '/reminders',
  display: '/display',
  masjid_tv: '/masjid-tv',
  community: '/community',
  ziyo_life: '/ziyo',
  all_sections: '/all',
};

const STATIC_PATH_TO_TAB: Record<string, NavigationTab> = {
  '/': 'home',
  '/quran': 'quran',
  '/hifz': 'hifz_istiqomat',
  '/prayer-times': 'prayer',
  '/prayer': 'prayer',
  '/hadith': 'hadith',
  '/dhikr': 'dhikr',
  '/dua': 'dhikr',
  '/ai-assistant': 'ai_assistant',
  '/ai': 'ai_assistant',
  '/community': 'community',
  '/hamjamiyat': 'community',
  '/search': 'search',
  '/favorites': 'favorites',
  '/profile': 'profile',
  '/notifications': 'notifications',
  '/settings': 'settings',
  '/admin': 'admin',
  '/mamuriyat': 'admin',
  '/ma-muriyat': 'admin',
  '/calendar': 'calendar',
  '/fasting': 'fasting',
  '/library': 'library',
  '/quiz': 'quiz',
  '/quran-quiz': 'quran_quiz',
  '/khatm-planner': 'khatm_planner',
  '/prayer-journal': 'prayer_journal',
  '/ask-imam': 'ask_imam',
  '/scholars': 'scholars',
  '/mosques': 'mosques',
  '/academy': 'academy',
  '/achievements': 'achievements',
  '/messages': 'messages',
  '/premium': 'premium',
  '/daily-archive': 'daily_archive',
  '/reminders': 'reminder_dashboard',
  '/display': 'display',
  '/masjid-tv': 'masjid_tv',
  '/all': 'all_sections',
  '/ziyo': 'ziyo_life',
  '/barchasi': 'all_sections',
  '/hub': 'all_sections',
  '/menu': 'all_sections',
};

export function tabToCanonicalPath(tab: NavigationTab): string {
  return TAB_TO_CANONICAL_PATH[tab] || '/';
}

export function resolveTelegramStartParamPath(startParam?: string | null): string | null {
  if (!startParam) return null;
  const raw = String(startParam).trim();
  if (!raw) return null;
  if (raw.startsWith('article_')) return `/media/articles/${raw.slice('article_'.length)}`;
  if (raw.startsWith('news_')) return `/media/news/${raw.slice('news_'.length)}`;
  if (raw.startsWith('audio_')) return `/media/audio/${raw.slice('audio_'.length)}`;
  if (raw.startsWith('reel_')) return `/media/reels/${raw.slice('reel_'.length)}`;
  if (raw.startsWith('gallery_')) return `/media/gallery/${raw.slice('gallery_'.length)}`;
  if (raw.startsWith('announcement_')) return `/media/announcements/${raw.slice('announcement_'.length)}`;
  if (raw.startsWith('event_')) return `/media/events/${raw.slice('event_'.length)}`;
  if (raw.startsWith('post_')) return `/media/posts/${raw.slice('post_'.length)}`;
  if (raw.startsWith('surah_')) return `/quran/surah/${raw.slice('surah_'.length)}`;
  const alias: Record<string, string> = {
    media: '/media',
    lenta: '/media/lenta',
    media_lenta: '/media/lenta',
    posts: '/media/posts',
    postlar: '/media/posts',
    media_posts: '/media/posts',
    videos: '/media/videos',
    youtube: '/media/youtube',
    media_articles: '/media/articles',
    articles: '/media/articles',
    maqolalar: '/media/articles',
    media_news: '/media/news',
    news: '/media/news',
    yangiliklar: '/media/news',
    media_audio: '/media/audio',
    audio: '/media/audio',
    media_reels: '/media/reels',
    reels: '/media/reels',
    media_gallery: '/media/gallery',
    gallery: '/media/gallery',
    media_announcements: '/media/announcements',
    announcements: '/media/announcements',
    elonlar: '/media/announcements',
    media_events: '/media/events',
    events: '/media/events',
    tadbirlar: '/media/events',
    quran: '/quran',
    hifz: '/hifz',
    prayer: '/prayer-times',
    namoz: '/prayer-times',
    hadith: '/hadith',
    dhikr: '/dhikr',
    dua: '/dua',
    ai: '/ai-assistant',
    profile: '/profile',
    favorites: '/favorites',
    search: '/search',
    all: '/all',
    barchasi: '/all',
    hub: '/all',
    ziyo: '/ziyo',
    ziyo_booking: '/ziyo/booking',
    ziyo_languages: '/ziyo/languages',
    ziyo_mahalla: '/ziyo/mahalla',
    ziyo_volunteer: '/ziyo/volunteer',
    ziyo_kids: '/ziyo/kids',
    ziyo_finance: '/ziyo/finance',
    ziyo_vault: '/ziyo/vault',
  };
  return alias[raw.toLowerCase()] || null;
}

export function parseAppRoute(rawPathname: string, rawHash = '', rawSearch = ''): ParsedAppRoute {
  let pathname = (rawPathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  // Legacy hash & query deep-link migration (when landing on '/')
  if (pathname === '/') {
    try {
      const params = new URLSearchParams(rawSearch || '');
      const tgStart = params.get('tgWebAppStartParam') || params.get('startapp');
      const tgPath = resolveTelegramStartParamPath(tgStart);
      if (tgPath) {
        pathname = tgPath;
      } else {
        const legacyTab = params.get('tab') || params.get('view') || params.get('screen');
        if (legacyTab && legacyTab in TAB_TO_CANONICAL_PATH) {
          pathname = TAB_TO_CANONICAL_PATH[legacyTab as NavigationTab];
        } else if (rawHash && rawHash.length > 1) {
          const cleanHash = rawHash.replace(/^#\/?/, '').toLowerCase();
          if (cleanHash.startsWith('media')) {
            pathname = `/${cleanHash}`;
          } else if (cleanHash in TAB_TO_CANONICAL_PATH) {
            pathname = TAB_TO_CANONICAL_PATH[cleanHash as NavigationTab];
          }
        }
      }
    } catch {
      // ignore malformed query
    }
  }

  const lower = pathname.toLowerCase();

  // Admin / Ma'muriyat direct URL & nested subroutes (preserve on refresh)
  if (
    lower === '/admin' ||
    lower.startsWith('/admin/') ||
    lower === '/mamuriyat' ||
    lower.startsWith('/mamuriyat/') ||
    lower === '/ma-muriyat' ||
    lower.startsWith('/ma-muriyat/')
  ) {
    return { pathname, tab: 'admin' };
  }

  // Community / Hamjamiyat direct URL & nested subroutes
  if (
    lower === '/community' ||
    lower.startsWith('/community/') ||
    lower === '/hamjamiyat' ||
    lower.startsWith('/hamjamiyat/')
  ) {
    return { pathname, tab: 'community' };
  }

  // Phase 4 ZIYO Digital Life Super App routes (/ziyo and /ziyo/:module)
  if (lower === '/ziyo') {
    return { pathname, tab: 'ziyo_life', ziyoRoute: { view: 'hub' } };
  }
  const ziyoMatch = lower.match(/^\/ziyo\/(booking|languages|mahalla|volunteer|kids|finance|vault)$/);
  if (ziyoMatch) {
    return {
      pathname,
      tab: 'ziyo_life',
      ziyoRoute: { view: ziyoMatch[1] as ZiyoPriorityModuleId },
    };
  }

  // Quran subroutes
  if (lower === '/quran/audio') {
    return { pathname, tab: 'quran', quranMode: 'audio' };
  }
  const surahMatch = pathname.match(/^\/quran\/surah\/(\d{1,3})$/i);
  if (surahMatch) {
    const surahId = Number(surahMatch[1]);
    if (surahId >= 1 && surahId <= 114) {
      return { pathname, tab: 'quran', surahId, quranMode: 'read' };
    }
    return { pathname, tab: 'not_found', isNotFound: true };
  }

  // Media editorial portal & independent content subroutes
  if (lower === '/media') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'hub' } };
  }
  if (lower === '/media/lenta') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'lenta' } };
  }
  if (lower === '/media/posts') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'posts', initialTab: 'all' } };
  }
  if (lower === '/media/videos') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'posts', initialTab: 'videos' } };
  }
  if (lower === '/media/youtube') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'posts', initialTab: 'youtube' } };
  }
  const postSlug = pathname.match(/^\/media\/posts\/([^/]+)$/i);
  if (postSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'post_detail', slug: decodeURIComponent(postSlug[1]) } };
  }
  if (lower === '/media/articles') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles' } };
  }
  const artSlug = pathname.match(/^\/media\/articles\/([^/]+)$/i);
  if (artSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'article_detail', slug: decodeURIComponent(artSlug[1]) } };
  }
  const catSlug = pathname.match(/^\/media\/categories\/([^/]+)$/i);
  if (catSlug) {
    return {
      pathname,
      tab: 'media_center',
      mediaRoute: { view: 'articles', categorySlug: decodeURIComponent(catSlug[1]) },
    };
  }
  if (lower === '/media/talks') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', sectionTag: 'talk' } };
  }
  if (lower === '/media/lectures') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', sectionTag: 'lecture' } };
  }
  if (lower === '/media/interviews') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', sectionTag: 'interview' } };
  }
  if (lower === '/media/recommended') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', preset: 'recommended' } };
  }
  if (lower === '/media/most-read') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', preset: 'most_read' } };
  }
  if (lower === '/media/saved') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'articles', preset: 'saved' } };
  }

  if (lower === '/media/news') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'news' } };
  }
  const newsSlug = pathname.match(/^\/media\/news\/([^/]+)$/i);
  if (newsSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'news_detail', slug: decodeURIComponent(newsSlug[1]) } };
  }

  if (lower === '/media/audio') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'audio' } };
  }
  const audioSlug = pathname.match(/^\/media\/audio\/([^/]+)$/i);
  if (audioSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'audio_detail', slug: decodeURIComponent(audioSlug[1]) } };
  }

  if (lower === '/media/reels') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'reels' } };
  }
  const reelSlug = pathname.match(/^\/media\/reels\/([^/]+)$/i);
  if (reelSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'reel_detail', slug: decodeURIComponent(reelSlug[1]) } };
  }

  if (lower === '/media/gallery') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'gallery', kind: 'gallery' } };
  }
  if (lower === '/media/photo-stories') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'gallery', kind: 'photo_story' } };
  }
  const galSlug = pathname.match(/^\/media\/gallery\/([^/]+)$/i);
  if (galSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'gallery_detail', slug: decodeURIComponent(galSlug[1]) } };
  }

  if (lower === '/media/announcements') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'announcements' } };
  }
  const annSlug = pathname.match(/^\/media\/announcements\/([^/]+)$/i);
  if (annSlug) {
    return {
      pathname,
      tab: 'media_center',
      mediaRoute: { view: 'announcement_detail', slug: decodeURIComponent(annSlug[1]) },
    };
  }

  if (lower === '/media/events') {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'events' } };
  }
  const evtSlug = pathname.match(/^\/media\/events\/([^/]+)$/i);
  if (evtSlug) {
    return { pathname, tab: 'media_center', mediaRoute: { view: 'event_detail', slug: decodeURIComponent(evtSlug[1]) } };
  }

  // Static known routes
  const mappedTab = STATIC_PATH_TO_TAB[lower];
  if (mappedTab) {
    return {
      pathname,
      tab: mappedTab,
      dhikrMode: lower === '/dua' ? 'dua' : lower === '/dhikr' ? 'dhikr' : undefined,
    };
  }

  // Unknown route -> 404
  return { pathname, tab: 'not_found', isNotFound: true };
}
