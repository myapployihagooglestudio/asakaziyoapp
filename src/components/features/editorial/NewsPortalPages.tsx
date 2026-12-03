import React, { useEffect, useState, useMemo } from 'react';
import {
  Search,
  ExternalLink,
  Share2,
  Copy,
  Check,
  Heart,
  Clock,
  ShieldCheck,
  ArrowLeft,
  Send,
  Eye,
  Newspaper,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import { EditorialNewsItem } from '../../../types/editorial';
import {
  editorialApi,
  formatEditorialDateTime,
  formatEditorialDate,
  localizeEditorialField,
  recordReadingHistory,
  getLikedEditorialIds,
  toggleLocalEditorialLike,
} from '../../../utils/editorialClient';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';
import {
  EditorialBreadcrumbs,
  EditorialImage,
  EditorialLoadingSkeleton,
  localizeUi,
} from './EditorialShared';

const NEWS_TYPE_LABELS: Record<string, string> = {
  all: 'Barchasi',
  breaking: 'Muhim',
  regional: 'Hududiy',
  religious: 'Diniy-maʼrifiy',
  official: 'Rasmiy',
  community: 'Jamiyat',
};

export const NewsPortalPage: React.FC<{
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ locale, onNavigatePath }) => {
  const [items, setItems] = useState<EditorialNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newsType, setNewsType] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'latest' | 'popular'>('latest');

  useDocumentSeo({
    title: 'Yangiliklar — ASAKA ZIYO',
    description: 'Asaka tumani, Andijon viloyati va Oʻzbekistondagi tasdiqlangan diniy-maʼrifiy, rasmiy va jamiyat yangiliklari.',
    canonicalPath: '/media/news',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .listNews({
        newsType: newsType === 'all' ? undefined : newsType,
        q: search.trim() || undefined,
        sort,
        limit: 30,
      })
      .then((res) => {
        if (!active) return;
        setItems(res.items || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [newsType, search, sort]);

  const importantNews = useMemo(
    () => items.filter((n) => n.isBreaking || n.isImportant).slice(0, 4),
    [items]
  );

  const leadNews = items[0] || null;
  const secondaryNews = items.slice(1);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Yangiliklar', locale) },
          ]}
          onNavigatePath={onNavigatePath}
        />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
              {localizeUi('Mustaqil axborot boʻlimi · Tasdiqlangan manbalar', locale)}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC] tracking-tight">
              {localizeUi('Yangiliklar', locale)}
            </h1>
            <p className="text-sm text-[#526B62] dark:text-[#98AEA5] max-w-2xl">
              {localizeUi(
                'Barcha xabarlar manba nomi, sana va tahririyat tekshiruvi bilan alohida sahifalarda eʼlon qilinadi.',
                locale
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#526B62] dark:text-[#8FA69D] font-mono-numbers">
            <Newspaper className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
            <span>{items.length} ta tasdiqlangan xabar</span>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {Object.entries(NEWS_TYPE_LABELS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setNewsType(key)}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                newsType === key
                  ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                  : 'border border-[#064E3B]/12 dark:border-white/[0.1] text-[#334F46] dark:text-[#B5C6BF] hover:bg-[#064E3B]/5 dark:hover:bg-white/[0.05]'
              }`}
            >
              {localizeUi(label, locale)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#526B62]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={localizeUi('Yangilik qidirish...', locale)}
              className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-lg text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/15 dark:border-white/[0.12] text-[#091813] dark:text-[#F7F4EC] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#C8A85E]"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'latest' | 'popular')}
            aria-label="Saralash"
            className="px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-white dark:bg-[#0D1A16] border border-[#064E3B]/15 dark:border-white/[0.12] text-[#091813] dark:text-[#F7F4EC]"
          >
            <option value="latest">{localizeUi('Eng yangi', locale)}</option>
            <option value="popular">{localizeUi('Koʻp oʻqilgan', locale)}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-[#064E3B]/20 dark:border-white/15 rounded-2xl">
          <p className="text-sm text-[#526B62] dark:text-[#8FA69D]">
            {localizeUi('Ushbu filtr boʻyicha yangiliklar topilmadi.', locale)}
          </p>
        </div>
      ) : (
        <>
          {/* Lead + Important news split */}
          {leadNews && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
              <article
                onClick={() => onNavigatePath(`/media/news/${leadNews.slug}`)}
                className="lg:col-span-8 group cursor-pointer space-y-4"
              >
                <div className="overflow-hidden rounded-2xl aspect-[16/9] bg-[#0B2E24]">
                  <EditorialImage
                    src={leadNews.coverImage}
                    alt={leadNews.title}
                    eager
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526B62] dark:text-[#8FA69D]">
                    <span className="font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
                      {localizeUi(NEWS_TYPE_LABELS[leadNews.newsType] || 'Yangilik', locale)}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E]" />
                      {leadNews.sourceName}
                    </span>
                    <span>·</span>
                    <time className="font-mono-numbers">{formatEditorialDateTime(leadNews.publishedAt, locale)}</time>
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors leading-snug">
                    {localizeEditorialField(leadNews.title, locale, leadNews.translations?.[locale]?.title).text}
                  </h2>
                  <p className="text-sm sm:text-base text-[#3D574F] dark:text-[#A9BDB5] leading-relaxed">
                    {localizeEditorialField(leadNews.summary, locale, leadNews.translations?.[locale]?.summary).text}
                  </p>
                </div>
              </article>

              <aside className="lg:col-span-4 bg-white dark:bg-[#0C1512] rounded-2xl border border-[#091813]/[0.1] dark:border-white/[0.08] p-5 space-y-3">
                <div className="pb-2.5 border-b border-[#091813]/[0.1] dark:border-white/[0.08]">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#064E3B] dark:text-[#34D399]">
                    {localizeUi('Tasma · Jonli lenta', locale)}
                  </span>
                  <h3 className="font-serif text-lg font-bold text-[#091813] dark:text-[#F5F2EA]">
                    {localizeUi('Muhim xabarlar lentasi', locale)}
                  </h3>
                </div>
                <div className="divide-y divide-[#091813]/[0.08] dark:divide-white/[0.08]">
                  {(importantNews.length > 0 ? importantNews : items.slice(0, 6)).map((item) => {
                    const dt = new Date(item.publishedAt);
                    const hhmm = !Number.isNaN(dt.getTime())
                      ? dt.toLocaleTimeString('uz-UZ', {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'Asia/Tashkent',
                          hour12: false,
                        })
                      : formatEditorialDate(item.publishedAt, locale);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigatePath(`/media/news/${item.slug}`)}
                        className="w-full text-left py-3 first:pt-1 last:pb-1 group cursor-pointer flex items-start gap-3"
                      >
                        <span className="font-mono-numbers text-xs font-bold text-[#064E3B] dark:text-[#34D399] pt-0.5 w-11 shrink-0">
                          {hhmm}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="block font-serif text-[14.5px] font-semibold text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors leading-snug line-clamp-2">
                            {item.isBreaking && (
                              <span className="font-sans text-rose-700 dark:text-rose-400 font-extrabold uppercase text-[10px] tracking-wider mr-1.5">
                                Tezkor:
                              </span>
                            )}
                            {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
                          </span>
                          <span className="block text-[11px] text-[#556C64] dark:text-[#8FA79E] truncate">
                            {item.sourceName} · {formatEditorialDate(item.publishedAt, locale)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </aside>
            </div>
          )}

          {/* Secondary news grid */}
          {secondaryNews.length > 0 && (
            <section className="pt-6 border-t border-[#064E3B]/12 dark:border-white/[0.08]">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {secondaryNews.map((item) => (
                  <article
                    key={item.id}
                    onClick={() => onNavigatePath(`/media/news/${item.slug}`)}
                    className="group cursor-pointer flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-xl aspect-[16/10] bg-[#0B2E24]">
                        <EditorialImage
                          src={item.coverImage}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#526B62] dark:text-[#8FA69D]">
                        <span className="font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
                          {localizeUi(NEWS_TYPE_LABELS[item.newsType] || 'Yangilik', locale)}
                        </span>
                        <span>·</span>
                        <span className="font-mono-numbers">{formatEditorialDate(item.publishedAt, locale)}</span>
                      </div>
                      <h3 className="font-serif text-lg font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors leading-snug">
                        {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#49635B] dark:text-[#98AEA5] line-clamp-3 leading-relaxed">
                        {localizeEditorialField(item.summary, locale, item.translations?.[locale]?.summary).text}
                      </p>
                    </div>
                    <div className="pt-2 flex items-center justify-between text-[11px] text-[#526B62] dark:text-[#8FA69D] border-t border-[#064E3B]/8 dark:border-white/[0.06]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E] shrink-0" />
                        {item.sourceName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-numbers shrink-0">
                        <Eye className="w-3.5 h-3.5" />
                        {item.viewsCount}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export const NewsDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [news, setNews] = useState<EditorialNewsItem | null>(null);
  const [related, setRelated] = useState<EditorialNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    editorialApi
      .getNews(slug)
      .then((res) => {
        if (!active) return;
        setNews(res.news);
        setRelated(res.relatedNews || []);
        setLiked(getLikedEditorialIds().includes(`news:${res.news.slug}`));
        recordReadingHistory({
          kind: 'news',
          slug: res.news.slug,
          title: res.news.title,
          coverImage: res.news.coverImage,
          path: `/media/news/${res.news.slug}`,
        });
        editorialApi.engage({ kind: 'news', action: 'view', idOrSlug: res.news.slug });
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const titleRes = news
    ? localizeEditorialField(news.title, locale, news.translations?.[locale]?.title)
    : { text: 'Yangilik', isFallbackOriginal: false };
  const summaryRes = news
    ? localizeEditorialField(news.summary, locale, news.translations?.[locale]?.summary)
    : { text: '', isFallbackOriginal: false };

  useDocumentSeo({
    title: news ? `${titleRes.text} — Yangiliklar | ASAKA ZIYO` : 'Yangilik — ASAKA ZIYO',
    description: news ? summaryRes.text : 'ASAKA ZIYO rasmiy yangiliklar boʻlimi.',
    canonicalPath: `/media/news/${slug}`,
    ogType: 'article',
    ogImage: news?.coverImage,
    jsonLd: news
      ? {
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: news.title,
          description: news.summary,
          datePublished: news.publishedAt,
          dateModified: news.updatedAt || news.publishedAt,
          image: news.coverImage,
          publisher: { '@type': 'Organization', name: 'ASAKA ZIYO' },
        }
      : undefined,
  });

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (notFound || !news) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <p className="text-xs uppercase tracking-widest text-[#526B62]">404 · Yangilik topilmadi</p>
        <h1 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
          Ushbu yangilik mavjud emas yoki arxivlangan
        </h1>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/news')}
          className="px-4 py-2.5 rounded-xl bg-[#064E3B] text-[#F7F4EC] text-sm font-semibold cursor-pointer"
        >
          Yangiliklarga qaytish
        </button>
      </div>
    );
  }

  const canonicalUrl = `${window.location.origin}/media/news/${news.slug}`;
  const paragraphs =
    news.translations?.[locale]?.bodyParagraphs?.length
      ? news.translations[locale]!.bodyParagraphs!
      : news.bodyParagraphs;

  const handleCopy = () => {
    navigator.clipboard?.writeText(canonicalUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({ title: titleRes.text, text: summaryRes.text, url: canonicalUrl }).catch(() => undefined);
    } else {
      handleCopy();
    }
  };

  const handleLike = () => {
    const next = toggleLocalEditorialLike(`news:${news.slug}`);
    setLiked(next);
    if (next) {
      editorialApi.engage({ kind: 'news', action: 'like', idOrSlug: news.slug });
      setNews({ ...news, likesCount: (news.likesCount || 0) + 1 });
    }
  };

  return (
    <article className="max-w-3xl mx-auto space-y-7 pb-16">
      <div className="flex items-center justify-between gap-4">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Yangiliklar', locale), path: '/media/news' },
            { label: titleRes.text },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/news')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{localizeUi('Barcha yangiliklar', locale)}</span>
        </button>
      </div>

      <header className="space-y-4 border-b border-[#064E3B]/12 dark:border-white/[0.08] pb-6">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#526B62] dark:text-[#8FA69D]">
          <span className="font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
            {localizeUi(NEWS_TYPE_LABELS[news.newsType] || 'Yangilik', locale)}
          </span>
          <span>·</span>
          <time className="font-mono-numbers">{formatEditorialDateTime(news.publishedAt, locale)}</time>
          {news.updatedAt && news.updatedAt !== news.publishedAt && (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-mono-numbers">
                <Clock className="w-3.5 h-3.5" />
                Yangilangan: {formatEditorialDate(news.updatedAt, locale)}
              </span>
            </>
          )}
          <span>·</span>
          <span className="inline-flex items-center gap-1 font-mono-numbers">
            <Eye className="w-3.5 h-3.5" />
            {news.viewsCount}
          </span>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC] leading-[1.2] [text-wrap:balance]">
          {titleRes.text}
        </h1>

        <p className="text-base sm:text-lg text-[#3D574F] dark:text-[#A9BDB5] leading-relaxed">
          {summaryRes.text}
        </p>

        {titleRes.isFallbackOriginal && (
          <p className="text-xs text-[#7D6632] dark:text-[#D5BE84] italic">
            Ushbu yangilik hozircha asl tilda ({news.originalLocale}) eʼlon qilingan.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="inline-flex items-center gap-2 text-xs text-[#091813] dark:text-[#EAE6DB]">
            <ShieldCheck className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
            <span>
              Manba: <strong>{news.sourceName}</strong>
            </span>
            {news.sourceUrl && (
              <a
                href={news.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#064E3B] dark:text-[#C8A85E] hover:underline"
              >
                <span>Rasmiy havola</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLike}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                liked
                  ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-[#C8A85E] dark:text-[#C8A85E]'
                  : 'border-[#064E3B]/15 dark:border-white/12 text-[#334F46] dark:text-[#B5C6BF]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
              <span className="font-mono-numbers">{news.likesCount || 0}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border border-[#064E3B]/15 dark:border-white/12 text-[#334F46] dark:text-[#B5C6BF] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Nusxalandi' : 'Havola'}</span>
            </button>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(titleRes.text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border border-[#064E3B]/15 dark:border-white/12 text-[#334F46] dark:text-[#B5C6BF]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Telegram</span>
            </a>
            <button
              type="button"
              onClick={handleShare}
              aria-label="Ulashish"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#064E3B]/15 dark:border-white/12 text-[#334F46] dark:text-[#B5C6BF] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {news.coverImage && (
        <figure className="space-y-2">
          <div className="overflow-hidden rounded-2xl aspect-[16/9] bg-[#0B2E24]">
            <EditorialImage src={news.coverImage} alt={news.title} eager className="w-full h-full object-cover" />
          </div>
          {(news.coverCaption || news.coverCredit) && (
            <figcaption className="text-xs text-[#526B62] dark:text-[#8FA69D] flex flex-wrap justify-between gap-2">
              <span>{news.coverCaption}</span>
              {news.coverCredit && <span className="opacity-80">Foto: {news.coverCredit}</span>}
            </figcaption>
          )}
        </figure>
      )}

      <div className="space-y-5 text-[17px] leading-[1.82] text-[#172822] dark:text-[#E2E8E5]">
        {paragraphs.map((para, idx) => (
          <p key={idx}>{localizeEditorialField(para, locale).text}</p>
        ))}
      </div>

      {/* Verified source box */}
      <div className="p-5 rounded-2xl bg-[#064E3B]/[0.04] dark:bg-white/[0.03] border border-[#064E3B]/12 dark:border-white/[0.08] space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
          <ShieldCheck className="w-4 h-4" />
          <span>Tahririyat tekshiruvi va rasmiy manba</span>
        </div>
        <p className="text-sm text-[#334F46] dark:text-[#B5C6BF]">
          Ushbu xabar <strong>{news.sourceName}</strong> maʼlumotlari asosida tayyorlangan va ASAKA ZIYO tahririyati tomonidan tekshirilgan.
        </p>
        {news.sourceUrl && (
          <a
            href={news.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline"
          >
            <span>Asl manbani koʻrish</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {news.tags?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-[#526B62] dark:text-[#8FA69D]">
          {news.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onNavigatePath(`/search?q=${encodeURIComponent(tag)}`)}
              className="px-2.5 py-1 rounded-md border border-[#064E3B]/15 dark:border-white/12 hover:text-[#064E3B] dark:hover:text-[#C8A85E] cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {related.length > 0 && (
        <section className="pt-8 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Mavzuga oid yangiliklar', locale)}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigatePath(`/media/news/${item.slug}`)}
                className="text-left group cursor-pointer space-y-2 p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/40 transition-colors"
              >
                <p className="text-[11px] font-mono-numbers text-[#526B62] dark:text-[#8FA69D]">
                  {formatEditorialDate(item.publishedAt, locale)} · {item.sourceName}
                </p>
                <h3 className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors">
                  {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
                </h3>
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
