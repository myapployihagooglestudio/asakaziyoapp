import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Clock,
  Eye,
  Film,
  Headphones,
  Images,
  Megaphone,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { NavigationTab, SupportedLocale } from '../../../types';
import { LentaFeedItem, LentaFilterKey } from '../../../types/editorial';
import { EditorialBreadcrumbs, EditorialImage, EditorialLoadingSkeleton, localizeUi } from './EditorialShared';

interface MediaLentaPageProps {
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
  onToggleFavorite?: (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => void;
  isFavorited?: (id: string) => boolean;
}

const FILTER_OPTIONS: Array<{ key: LentaFilterKey; label: string }> = [
  { key: 'all', label: 'Barchasi' },
  { key: 'latest', label: 'Eng yangi' },
  { key: 'videos', label: 'Videolar' },
  { key: 'photos', label: 'Rasmlar' },
  { key: 'reels', label: 'Reels' },
  { key: 'audio', label: 'Audio' },
  { key: 'articles', label: 'Maqolalar' },
  { key: 'announcements', label: 'Eʼlonlar' },
];

const SCROLL_STORAGE_KEY = 'asaka_ziyo_lenta_scroll_y';

function formatDateUz(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function getPlatformBadge(platform?: LentaFeedItem['platform']): { label: string; cls: string } {
  switch (platform) {
    case 'youtube':
      return { label: 'YouTube', cls: 'bg-red-600 text-white' };
    case 'instagram':
      return { label: 'Instagram', cls: 'bg-pink-600 text-white' };
    case 'facebook':
      return { label: 'Facebook', cls: 'bg-blue-600 text-white' };
    case 'direct':
      return { label: 'ASAKA ZIYO Media', cls: 'bg-[#064E3B] text-[#F7F4EC]' };
    default:
      return { label: 'ASAKA ZIYO', cls: 'bg-[#064E3B]/90 text-[#F7F4EC]' };
  }
}

function getKindIcon(kind: LentaFeedItem['sourceKind']): React.ReactNode {
  switch (kind) {
    case 'reel':
      return <Film className="w-3.5 h-3.5" />;
    case 'audio':
      return <Headphones className="w-3.5 h-3.5" />;
    case 'gallery':
      return <Images className="w-3.5 h-3.5" />;
    case 'announcement':
    case 'event':
      return <Megaphone className="w-3.5 h-3.5" />;
    case 'social_post':
      return <Play className="w-3.5 h-3.5" />;
    default:
      return <Newspaper className="w-3.5 h-3.5" />;
  }
}

export const MediaLentaPage: React.FC<MediaLentaPageProps> = ({
  locale,
  onNavigatePath,
  onToggleFavorite,
  isFavorited,
}) => {
  const [filter, setFilter] = useState<LentaFilterKey>('all');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [items, setItems] = useState<LentaFeedItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestTimestamp, setLatestTimestamp] = useState<string | null>(null);
  const [newItemsCount, setNewItemsCount] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const restoredScrollRef = useRef(false);

  const fetchLenta = useCallback(
    async (nextPage: number, mode: 'replace' | 'append') => {
      if (mode === 'replace') {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const params = new URLSearchParams();
        params.set('filter', filter);
        params.set('page', String(nextPage));
        params.set('limit', '18');
        if (activeQuery.trim()) params.set('q', activeQuery.trim());

        const res = await fetch(`/api/editorial/lenta?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'Lenta maʼlumotlarini yuklab boʻlmadi.');
        }

        const incoming: LentaFeedItem[] = Array.isArray(data.items) ? data.items : [];
        setTotal(Number(data.total || incoming.length));
        setHasMore(Boolean(data.hasMore));
        setPage(nextPage);

        if (mode === 'replace') {
          setItems(incoming);
          setLatestTimestamp(data.latestTimestamp || null);
          setNewItemsCount(0);
        } else {
          setItems((prev) => {
            const seen = new Set(prev.map((x) => x.feedKey));
            const merged = [...prev];
            for (const item of incoming) {
              if (!seen.has(item.feedKey)) {
                seen.add(item.feedKey);
                merged.push(item);
              }
            }
            return merged;
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Lenta yuklashda xatolik.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter, activeQuery]
  );

  useEffect(() => {
    void fetchLenta(1, 'replace');
  }, [fetchLenta]);

  // Restore scroll position once items load
  useEffect(() => {
    if (!loading && !restoredScrollRef.current && items.length > 0) {
      restoredScrollRef.current = true;
      try {
        const saved = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
        if (saved) {
          const y = Number(saved);
          if (Number.isFinite(y) && y > 0) {
            window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
          }
          window.sessionStorage.removeItem(SCROLL_STORAGE_KEY);
        }
      } catch {
        // ignore
      }
    }
  }, [loading, items.length]);

  // Live check for new posts every 60s
  useEffect(() => {
    if (!latestTimestamp) return;
    const timer = window.setInterval(async () => {
      try {
        const params = new URLSearchParams();
        params.set('filter', filter);
        params.set('page', '1');
        params.set('limit', '1');
        params.set('since', latestTimestamp);
        const res = await fetch(`/api/editorial/lenta?${params.toString()}`, { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && data?.ok && Number(data.newItemsCount || 0) > 0) {
          setNewItemsCount(Number(data.newItemsCount));
        }
      } catch {
        // silent background check
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [latestTimestamp, filter]);

  const handleOpenItem = (item: LentaFeedItem) => {
    try {
      window.sessionStorage.setItem(SCROLL_STORAGE_KEY, String(window.scrollY || 0));
    } catch {
      // ignore
    }
    onNavigatePath(item.routePath);
  };

  const handleShare = async (e: React.MouseEvent, item: LentaFeedItem) => {
    e.stopPropagation();
    const url = `${window.location.origin}${item.routePath}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: item.summary, url });
        return;
      }
    } catch {
      // fall back to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.feedKey);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.feedKey ? null : prev)), 2000);
    } catch {
      // ignore
    }
  };

  const handleBookmark = (e: React.MouseEvent, item: LentaFeedItem) => {
    e.stopPropagation();
    onToggleFavorite?.({
      id: `lenta:${item.feedKey}`,
      type: 'article',
      title: item.title,
      subtitle: `${item.categoryLabel} · ${item.authorName}`,
      snippet: item.summary,
      routeTab: 'media_center',
      routeId: item.routePath,
    });
  };

  return (
    <div className="space-y-6">
      <EditorialBreadcrumbs
        items={[
          { label: localizeUi('Bosh sahifa', locale), path: '/' },
          { label: localizeUi('Media Markaz', locale), path: '/media' },
          { label: localizeUi('Umumiy Lenta', locale) },
        ]}
        onNavigatePath={onNavigatePath}
      />

      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#064E3B]/10 dark:border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{localizeUi('ASAKA ZIYO · Yagona Media Oqimi', locale)}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Umumiy Lenta', locale)}
          </h1>
          <p className="text-sm text-[#4A635A] dark:text-[#9BB2A9] max-w-2xl">
            {localizeUi(
              'Barcha yangiliklar, maqolalar, videolar, Reels, audio maʼruzalar, rasmlar va ijtimoiy tarmoq postlari bitta tartibli editorial lentada.',
              locale
            )}
          </p>
        </div>

        {/* Search form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveQuery(searchInput);
          }}
          className="flex items-center gap-2 w-full md:w-80"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#526B62] dark:text-[#8FA69D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={localizeUi('Lentadan qidirish...', locale)}
              className="w-full pl-9 pr-3 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1E18] text-sm text-[#091813] dark:text-[#F7F4EC] focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30 dark:focus:ring-[#C8A85E]/40"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer hover:opacity-95"
          >
            {localizeUi('Izlash', locale)}
          </button>
        </form>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'bg-white dark:bg-[#0E1F19] text-[#334F46] dark:text-[#B5C6BF] border border-[#064E3B]/12 dark:border-white/10 hover:border-[#064E3B]/30'
                }`}
              >
                {localizeUi(opt.label, locale)}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-mono-numbers text-[#526B62] dark:text-[#8FA69D]">
          {localizeUi(`Jami: ${total} ta material`, locale)}
        </span>
      </div>

      {/* New Posts Banner */}
      {newItemsCount > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]">
          <span className="text-xs sm:text-sm font-semibold">
            {localizeUi(`${newItemsCount} ta yangi post qoʻshildi`, locale)}
          </span>
          <button
            type="button"
            onClick={() => void fetchLenta(1, 'replace')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 dark:bg-black/15 text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{localizeUi('Yangilash', locale)}</span>
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchLenta(1, 'replace')}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
          >
            {localizeUi('Qayta urinish', locale)}
          </button>
        </div>
      )}

      {/* Content Grid */}
      {loading ? (
        <EditorialLoadingSkeleton rows={6} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-[#064E3B]/10 dark:border-white/[0.08] bg-white dark:bg-[#0C1C16] space-y-3">
          <Newspaper className="w-8 h-8 mx-auto text-[#526B62] dark:text-[#8FA69D] opacity-70" />
          <p className="font-serif text-lg font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Bu boʻlimda hozircha materiallar topilmadi', locale)}
          </p>
          <p className="text-xs text-[#526B62] dark:text-[#8FA69D] max-w-md mx-auto">
            {localizeUi('Boshqa filtrni tanlang yoki qidiruv soʻzini oʻzgartiring.', locale)}
          </p>
          {activeQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setActiveQuery('');
              }}
              className="px-4 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
            >
              {localizeUi('Qidiruvni tozalash', locale)}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => {
              const badge = getPlatformBadge(item.platform);
              const fav = isFavorited ? isFavorited(`lenta:${item.feedKey}`) : false;
              const isPortrait = item.aspectHint === '9:16';

              return (
                <article
                  key={item.feedKey}
                  onClick={() => handleOpenItem(item)}
                  className="group flex flex-col rounded-2xl overflow-hidden border border-[#064E3B]/12 dark:border-white/[0.08] bg-white dark:bg-[#0D1E18] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors cursor-pointer"
                >
                  {/* Cover */}
                  <div className={`relative w-full overflow-hidden bg-[#071813] ${isPortrait ? 'aspect-[4/5]' : 'aspect-[16/10]'}`}>
                    <EditorialImage
                      src={item.coverImage}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${badge.cls}`}>
                        {getKindIcon(item.sourceKind)}
                        <span>{badge.label}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-medium">
                        {localizeUi(item.categoryLabel, locale)}
                      </span>
                    </div>

                    {item.externalAvailability === 'unavailable_or_private' && (
                      <div className="absolute bottom-2.5 left-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-amber-950/90 text-amber-200 text-[11px] font-medium flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{localizeUi('Asl manba cheklangan yoki oʻchirilgan', locale)}</span>
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                    <div className="space-y-1.5">
                      <h2 className="font-serif text-base sm:text-[17px] font-semibold leading-snug text-[#091813] dark:text-[#F7F4EC] line-clamp-2 group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors">
                        {item.title}
                      </h2>
                      {item.summary && (
                        <p className="text-xs sm:text-sm text-[#4A635A] dark:text-[#9AB0A7] line-clamp-2 leading-relaxed">
                          {item.summary}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#064E3B]/8 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px] text-[#526B62] dark:text-[#8FA69D]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatDateUz(item.publishedAt)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0 font-mono-numbers">
                          <Eye className="w-3 h-3" />
                          <span>{item.viewsCount}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.originalUrl && item.platform !== 'direct' && item.platform !== 'asaka_ziyo' && (
                          <a
                            href={item.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={localizeUi('Asl platformada koʻrish', locale)}
                            className="p-1.5 rounded-lg hover:bg-[#064E3B]/10 dark:hover:bg-white/10 text-[#334F46] dark:text-[#B5C6BF]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {onToggleFavorite && (
                          <button
                            type="button"
                            onClick={(e) => handleBookmark(e, item)}
                            aria-label="Saqlash"
                            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                              fav
                                ? 'text-[#064E3B] dark:text-[#C8A85E] bg-[#064E3B]/10 dark:bg-[#C8A85E]/15'
                                : 'hover:bg-[#064E3B]/10 dark:hover:bg-white/10 text-[#334F46] dark:text-[#B5C6BF]'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => void handleShare(e, item)}
                          aria-label="Ulashish"
                          className="p-1.5 rounded-lg hover:bg-[#064E3B]/10 dark:hover:bg-white/10 text-[#334F46] dark:text-[#B5C6BF] cursor-pointer"
                        >
                          {copiedId === item.feedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchLenta(page + 1, 'append')}
                className="px-6 py-3 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0D1E18] text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] hover:border-[#064E3B] dark:hover:border-[#C8A85E] disabled:opacity-60 cursor-pointer transition-colors"
              >
                {loadingMore ? localizeUi('Yuklanmoqda...', locale) : localizeUi('Koʻproq yuklash', locale)}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
