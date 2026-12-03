import React, { useState } from 'react';
import {
  Newspaper,
  BookOpen,
  Headphones,
  Film,
  Images,
  Camera,
  Megaphone,
  CalendarDays,
  MessageSquareText,
  GraduationCap,
  Mic,
  Star,
  TrendingUp,
  Bookmark,
  ChevronRight,
  Home,
  Search,
  AlertCircle,
  Sparkles,
  Share2,
  Video,
  Youtube,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import { toNewUzbekAlphabet } from '../../../utils/newUzbekAlphabet';

export interface MediaNavItem {
  id: string;
  path: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

export function localizeUi(text: string, locale: SupportedLocale): string {
  if (locale === 'uz-Latn-new') return toNewUzbekAlphabet(text);
  return text;
}

export const MEDIA_HUB_SECTIONS: MediaNavItem[] = [
  { id: 'lenta', path: '/media/lenta', label: 'Lenta', subtitle: 'Yagona media oqimi', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'posts', path: '/media/posts', label: 'Postlar', subtitle: 'FB, IG, YouTube va Media', icon: <Share2 className="w-4 h-4" /> },
  { id: 'news', path: '/media/news', label: 'Yangiliklar', subtitle: 'Tasdiqlangan xabarlar', icon: <Newspaper className="w-4 h-4" /> },
  { id: 'articles', path: '/media/articles', label: 'Maqolalar', subtitle: 'Tahririy maqolalar', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'videos', path: '/media/videos', label: 'Videolar', subtitle: 'Video va darslar', icon: <Video className="w-4 h-4" /> },
  { id: 'reels', path: '/media/reels', label: 'Reels', subtitle: '9:16 qisqa videolar', icon: <Film className="w-4 h-4" /> },
  { id: 'youtube', path: '/media/youtube', label: 'YouTube', subtitle: 'Rasmiy video va Shorts', icon: <Youtube className="w-4 h-4" /> },
  { id: 'audio', path: '/media/audio', label: 'Audio', subtitle: 'Tilovat va podkast', icon: <Headphones className="w-4 h-4" /> },
  { id: 'photo-stories', path: '/media/photo-stories', label: 'Rasmli maqolalar', subtitle: 'Foto-hikoyalar', icon: <Camera className="w-4 h-4" /> },
  { id: 'gallery', path: '/media/gallery', label: 'Rasmlar', subtitle: 'Foto galereya', icon: <Images className="w-4 h-4" /> },
  { id: 'announcements', path: '/media/announcements', label: 'Eʼlonlar', subtitle: 'Masjid va taʼlim', icon: <Megaphone className="w-4 h-4" /> },
  { id: 'events', path: '/media/events', label: 'Tadbirlar', subtitle: 'Taqvim va arxiv', icon: <CalendarDays className="w-4 h-4" /> },
  { id: 'talks', path: '/media/talks', label: 'Suhbatlar', subtitle: 'Maʼrifiy muloqot', icon: <MessageSquareText className="w-4 h-4" /> },
  { id: 'lectures', path: '/media/lectures', label: 'Maʼruzalar', subtitle: 'Ilmiy darslar', icon: <GraduationCap className="w-4 h-4" /> },
  { id: 'interviews', path: '/media/interviews', label: 'Intervyular', subtitle: 'Maxsus suhbatlar', icon: <Mic className="w-4 h-4" /> },
  { id: 'recommended', path: '/media/recommended', label: 'Tavsiya etilgan', subtitle: 'Tahririyat tanlovi', icon: <Star className="w-4 h-4" /> },
  { id: 'most-read', path: '/media/most-read', label: 'Eng koʻp oʻqilganlar', subtitle: 'Ommabop reyting', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'saved', path: '/media/saved', label: 'Saqlangan materiallar', subtitle: 'Shaxsiy xatchoʻplar', icon: <Bookmark className="w-4 h-4" /> },
];

export const EditorialImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
}> = ({ src, alt, className = '', eager = false }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#0B2E24] to-[#051510] text-[#E6D5A7] p-4 ${className}`}
      >
        <div className="text-center space-y-1">
          <BookOpen className="w-6 h-6 mx-auto opacity-80" />
          <p className="text-[11px] font-medium line-clamp-2 opacity-85 max-w-[180px]">{alt}</p>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const EditorialBreadcrumbs: React.FC<{
  items: Array<{ label: string; path?: string }>;
  onNavigatePath: (path: string) => void;
}> = ({ items, onNavigatePath }) => (
  <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#526B62] dark:text-[#8FA69D]">
    {items.map((item, idx) => {
      const isLast = idx === items.length - 1;
      return (
        <React.Fragment key={`${item.label}-${idx}`}>
          {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />}
          {item.path && !isLast ? (
            <button
              type="button"
              onClick={() => onNavigatePath(item.path!)}
              className="hover:text-[#064E3B] dark:hover:text-[#C8A85E] transition-colors cursor-pointer whitespace-nowrap"
            >
              {item.label}
            </button>
          ) : (
            <span className="text-[#091813] dark:text-[#EAE6DB] font-medium truncate max-w-[260px] sm:max-w-[420px]">
              {item.label}
            </span>
          )}
        </React.Fragment>
      );
    })}
  </nav>
);

export const MediaSubNavRail: React.FC<{
  currentPath: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ currentPath, locale, onNavigatePath }) => {
  const quickTabs = [
    { path: '/media', label: 'Media Markaz' },
    { path: '/media/lenta', label: 'Lenta' },
    { path: '/media/posts', label: 'Postlar' },
    { path: '/media/news', label: 'Yangiliklar' },
    { path: '/media/articles', label: 'Maqolalar' },
    { path: '/media/videos', label: 'Videolar' },
    { path: '/media/reels', label: 'Reels' },
    { path: '/media/youtube', label: 'YouTube' },
    { path: '/media/audio', label: 'Audio' },
    { path: '/media/gallery', label: 'Rasmlar' },
    { path: '/media/announcements', label: 'Eʼlonlar' },
    { path: '/media/events', label: 'Tadbirlar' },
  ];

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-2 border-b border-[#064E3B]/10 dark:border-white/[0.08] no-scrollbar">
      {quickTabs.map((item) => {
        const active =
          item.path === '/media'
            ? currentPath === '/media'
            : currentPath === item.path || currentPath.startsWith(`${item.path}/`);
        return (
          <button
            key={item.path}
            type="button"
            onClick={() => onNavigatePath(item.path)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                : 'text-[#334F46] dark:text-[#B5C6BF] hover:bg-[#064E3B]/7 dark:hover:bg-white/[0.06]'
            }`}
          >
            {localizeUi(item.label, locale)}
          </button>
        );
      })}
    </div>
  );
};

export const EditorialLoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-6 animate-pulse">
    <div className="h-64 sm:h-80 rounded-2xl bg-[#064E3B]/8 dark:bg-white/[0.06]" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="space-y-3">
          <div className="h-44 rounded-xl bg-[#064E3B]/8 dark:bg-white/[0.06]" />
          <div className="h-4 w-3/4 rounded bg-[#064E3B]/10 dark:bg-white/[0.08]" />
          <div className="h-3 w-1/2 rounded bg-[#064E3B]/8 dark:bg-white/[0.05]" />
        </div>
      ))}
    </div>
  </div>
);

export const NotFoundPage: React.FC<{
  pathname: string;
  onNavigatePath: (path: string) => void;
}> = ({ pathname, onNavigatePath }) => (
  <div className="max-w-2xl mx-auto py-16 sm:py-24 text-center space-y-6">
    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] flex items-center justify-center">
      <AlertCircle className="w-7 h-7" />
    </div>
    <div className="space-y-2">
      <p className="text-xs font-mono-numbers tracking-widest uppercase text-[#526B62] dark:text-[#8FA69D]">
        404 · Sahifa topilmadi
      </p>
      <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC] [text-wrap:balance]">
        Soʻralgan sahifa mavjud emas yoki koʻchirilgan
      </h1>
      <p className="text-sm text-[#526B62] dark:text-[#9AB0A7] max-w-md mx-auto">
        Manzil: <code className="font-mono text-xs">{pathname}</code>
      </p>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
      <button
        type="button"
        onClick={() => onNavigatePath('/')}
        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-sm font-semibold cursor-pointer hover:opacity-95 transition-opacity"
      >
        <Home className="w-4 h-4" />
        <span>Bosh sahifa</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigatePath('/media')}
        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer hover:bg-[#064E3B]/5 dark:hover:bg-white/[0.06] transition-colors"
      >
        <Newspaper className="w-4 h-4" />
        <span>Medialar portali</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigatePath('/search')}
        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer hover:bg-[#064E3B]/5 dark:hover:bg-white/[0.06] transition-colors"
      >
        <Search className="w-4 h-4" />
        <span>Qidiruv</span>
      </button>
    </div>
  </div>
);
