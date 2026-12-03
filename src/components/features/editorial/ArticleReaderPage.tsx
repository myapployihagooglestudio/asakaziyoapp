import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Clock,
  Copy,
  Eye,
  ExternalLink,
  Share2,
  ThumbsUp,
  BadgeCheck,
  BookOpen,
  List,
} from 'lucide-react';
import { NavigationTab, SupportedLocale } from '../../../types';
import {
  EditorialArticle,
  EditorialAuthor,
  EditorialCategory,
  EditorialContentBlock,
} from '../../../types/editorial';
import {
  editorialApi,
  formatEditorialDate,
  getLikedEditorialIds,
  localizeCategoryName,
  localizeEditorialField,
  recordReadingHistory,
  toggleLocalEditorialLike,
  updateReadingProgress,
} from '../../../utils/editorialClient';
import { shareViaTelegram } from '../../../utils/telegramMiniApp';
import {
  EditorialBreadcrumbs,
  EditorialImage,
  EditorialLoadingSkeleton,
  NotFoundPage,
} from './EditorialShared';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';
import { getYouTubeEmbedUrl, getYouTubeWatchUrl } from '../../../utils/mediaEmbedUtils';

interface ArticleReaderPageProps {
  slug: string;
  onNavigatePath: (path: string) => void;
  onToggleFavorite: (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => void;
  isFavorited: (id: string) => boolean;
}

export const ArticleReaderPage: React.FC<ArticleReaderPageProps> = ({
  slug,
  onNavigatePath,
  onToggleFavorite,
  isFavorited,
}) => {
  const { i18n } = useTranslation();
  const locale = (i18n.language as SupportedLocale) || 'uz-Latn';

  const [article, setArticle] = useState<EditorialArticle | null>(null);
  const [author, setAuthor] = useState<EditorialAuthor | undefined>();
  const [category, setCategory] = useState<EditorialCategory | undefined>();
  const [relatedArticles, setRelatedArticles] = useState<EditorialArticle[]>([]);
  const [authorArticles, setAuthorArticles] = useState<EditorialArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [readProgress, setReadProgress] = useState(0);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg' | 'xl'>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('asaka_reader_font_scale') : null;
      return saved === 'sm' || saved === 'lg' || saved === 'xl' ? saved : 'md';
    } catch {
      return 'md';
    }
  });
  const [sepiaMode, setSepiaMode] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('asaka_reader_sepia') === '1';
    } catch {
      return false;
    }
  });

  const handleSetFontScale = (next: 'sm' | 'md' | 'lg' | 'xl') => {
    setFontScale(next);
    try {
      window.localStorage.setItem('asaka_reader_font_scale', next);
    } catch {
      // ignore
    }
  };

  const handleToggleSepia = () => {
    setSepiaMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('asaka_reader_sepia', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);

    editorialApi
      .getArticle(slug)
      .then((res) => {
        if (!active) return;
        setArticle(res.article);
        setAuthor(res.author);
        setCategory(res.category);
        setRelatedArticles(res.relatedArticles);
        setAuthorArticles(res.authorArticles);
        setLikesCount(res.article.likesCount || 0);
        setLiked(getLikedEditorialIds().includes(`article:${res.article.id}`));

        recordReadingHistory({
          kind: 'article',
          slug: res.article.slug,
          title: res.article.title,
          coverImage: res.article.coverImage,
          path: `/media/articles/${res.article.slug}`,
          progressPercent: 10,
        });
        void editorialApi.engage({ kind: 'article', action: 'view', idOrSlug: res.article.slug });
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

  // Track reading depth smoothly for Progress Bar & Continue Reading
  useEffect(() => {
    if (!article) return;
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setReadProgress(100);
        return;
      }
      const rawPct = Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100));
      setReadProgress(rawPct);
      updateReadingProgress(article.slug, Math.max(10, rawPct));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [article]);

  const locTitle = article
    ? localizeEditorialField(article.title, locale, article.translations?.[locale]?.title)
    : { text: '', isFallbackOriginal: false };
  const locSubtitle = article
    ? localizeEditorialField(article.subtitle, locale, article.translations?.[locale]?.subtitle)
    : { text: '', isFallbackOriginal: false };

  useDocumentSeo(
    article
      ? {
          title: article.seo?.title || `${locTitle.text} | ASAKA ZIYO`,
          description: article.seo?.description || article.excerpt || locSubtitle.text,
          canonicalPath: `/media/articles/${article.slug}`,
          ogType: 'article',
          ogImage: article.seo?.ogImage || article.coverImage,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: locTitle.text,
            description: article.excerpt,
            datePublished: article.publishedAt,
            dateModified: article.updatedAt,
            author: { '@type': 'Person', name: author?.name || 'ASAKA ZIYO Tahririyati' },
          },
        }
      : null
  );

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (notFound || !article) {
    return <NotFoundPage pathname={`/media/articles/${slug}`} onNavigatePath={onNavigatePath} />;
  }

  const favoriteKey = `editorial_article_${article.id}`;
  const isSaved = isFavorited(favoriteKey) || isFavorited(article.id);
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/media/articles/${article.slug}`
      : `/media/articles/${article.slug}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    const sharedViaTg = shareViaTelegram(locTitle.text, shareUrl);
    if (sharedViaTg) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: locTitle.text, text: article.excerpt, url: shareUrl });
        return;
      } catch {
        // user cancelled
      }
    }
    await handleCopyLink();
  };

  const handleToggleLike = () => {
    const nowLiked = toggleLocalEditorialLike(`article:${article.id}`);
    setLiked(nowLiked);
    setLikesCount((c) => Math.max(0, c + (nowLiked ? 1 : -1)));
    if (nowLiked) {
      void editorialApi.engage({ kind: 'article', action: 'like', idOrSlug: article.slug });
    }
  };

  const handleToggleBookmark = () => {
    onToggleFavorite({
      id: favoriteKey,
      type: 'article',
      title: locTitle.text,
      subtitle: localizeCategoryName(category, locale) || 'Maqola',
      snippet: article.excerpt,
      routeTab: 'articles',
      routeId: article.slug,
    });
    if (!isSaved) {
      void editorialApi.engage({ kind: 'article', action: 'bookmark', idOrSlug: article.slug });
    }
  };

  const activeBlocks: EditorialContentBlock[] =
    article.translations?.[locale]?.blocks && article.translations[locale]!.blocks!.length > 0
      ? article.translations[locale]!.blocks!
      : article.blocks;

  const tocHeadings = activeBlocks
    .filter((b) => (b.type === 'heading2' || b.type === 'heading3') && (b.text || '').trim().length > 0)
    .map((b) => ({
      id: `sec-${b.id}`,
      level: b.type === 'heading2' ? 2 : 3,
      label: localizeEditorialField(b.text || '', locale).text,
    }));

  const bodySizeClass =
    fontScale === 'sm'
      ? 'font-serif text-[15.5px] sm:text-[16px] leading-[1.8]'
      : fontScale === 'lg'
      ? 'font-serif text-[18.5px] sm:text-[20px] leading-[1.88]'
      : fontScale === 'xl'
      ? 'font-serif text-[21px] sm:text-[22.5px] leading-[1.92]'
      : 'font-serif text-[17px] sm:text-[18px] leading-[1.84]';

  let firstParagraphRendered = false;

  return (
    <div
      className={`space-y-10 pb-12 transition-colors ${
        sepiaMode
          ? 'bg-[#F5EFE2] dark:bg-[#191611] text-[#2A2218] dark:text-[#EAE0CC] -mx-4 px-4 sm:-mx-6 sm:px-6 py-6 rounded-3xl'
          : ''
      }`}
    >
      {/* Top Fixed Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-transparent pointer-events-none"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-[#064E3B] via-[#10B981] to-[#C8A85E] transition-[width] duration-150 motion-reduce:transition-none"
          style={{ width: `${Math.round(readProgress)}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <EditorialBreadcrumbs
          items={[
            { label: 'Bosh sahifa', path: '/' },
            { label: 'Medialar', path: '/media' },
            { label: 'Maqolalar', path: '/media/articles' },
            ...(category ? [{ label: localizeCategoryName(category, locale), path: `/media/categories/${category.slug}` }] : []),
            { label: locTitle.text },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/articles')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Maqolalarga qaytish</span>
        </button>
      </div>

      {/* Article Masthead */}
      <article className="max-w-4xl mx-auto space-y-8">
        <header className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#526B62] dark:text-[#8FA69D]">
            {category && (
              <button
                type="button"
                onClick={() => onNavigatePath(`/media/categories/${category.slug}`)}
                className="font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
              >
                {localizeCategoryName(category, locale)}
              </button>
            )}
            <span aria-hidden="true">·</span>
            <span>Nashr: {formatEditorialDate(article.publishedAt, locale)}</span>
            {article.updatedAt && article.updatedAt !== article.publishedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Yangilangan: {formatEditorialDate(article.updatedAt, locale)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {article.readTimeMinutes} daqiqa oʻqish
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="w-3.5 h-3.5" />
              {article.viewsCount.toLocaleString()}
            </span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[44px] font-semibold text-[#091813] dark:text-[#F7F4EC] leading-[1.18] tracking-tight [text-wrap:balance]">
            {locTitle.text}
          </h1>

          {locSubtitle.text && (
            <p className="text-base sm:text-lg text-[#435D54] dark:text-[#A8BDB5] leading-relaxed max-w-3xl">
              {locSubtitle.text}
            </p>
          )}

          {locTitle.isFallbackOriginal && (
            <p className="text-xs text-[#526B62] dark:text-[#8FA69D] italic">
              Eslatma: Ushbu maqola asl tilida ({article.originalLocale}) taqdim etilmoqda.
            </p>
          )}

          {/* Author Byline + Action Toolbar */}
          <div className="pt-4 border-t border-b border-[#064E3B]/12 dark:border-white/[0.08] py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {author && (
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full overflow-hidden ring-1 ring-[#064E3B]/15 dark:ring-white/15 shrink-0">
                  <EditorialImage src={author.avatarUrl} alt={author.name} className="w-full h-full object-cover" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-1.5">
                    <span>{author.name}</span>
                    {author.verified && <BadgeCheck className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />}
                  </div>
                  <div className="text-xs text-[#526B62] dark:text-[#8FA69D]">{author.role}</div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLike}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors tabular-nums ${
                  liked
                    ? 'bg-[#064E3B] text-white border-[#064E3B] dark:bg-[#C8A85E] dark:text-[#071410] dark:border-[#C8A85E]'
                    : 'border-[#064E3B]/15 dark:border-white/[0.12] text-[#091813] dark:text-[#EAE6DB] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06]'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>Foydali ({likesCount})</span>
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  isSaved
                    ? 'bg-[#064E3B]/12 text-[#064E3B] border-[#064E3B]/30 dark:bg-[#C8A85E]/20 dark:text-[#C8A85E] dark:border-[#C8A85E]/40'
                    : 'border-[#064E3B]/15 dark:border-white/[0.12] text-[#091813] dark:text-[#EAE6DB] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Saqlangan' : 'Saqlash'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#064E3B]/15 dark:border-white/[0.12] text-xs font-semibold text-[#091813] dark:text-[#EAE6DB] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Nusxalandi' : 'Havola'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Ulashish</span>
              </button>
            </div>
          </div>
        </header>

        {/* Hero Cover Figure */}
        <figure className="space-y-2.5">
          <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-[#064E3B]/5">
            <EditorialImage
              src={article.coverImage}
              alt={article.coverCaption || locTitle.text}
              eager
              className="w-full h-full object-cover"
            />
          </div>
          {(article.coverCaption || article.coverCredit) && (
            <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526B62] dark:text-[#8FA69D] italic font-serif">
              <span>{article.coverCaption}</span>
              {article.coverCredit && <span className="not-italic font-sans">Foto: {article.coverCredit}</span>}
            </figcaption>
          )}
        </figure>

        {/* Reader Typography & Archival Reading Controls */}
        <div className="max-w-[70ch] mx-auto flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-xl border border-[#064E3B]/12 dark:border-white/[0.08] bg-white/60 dark:bg-[#0B1713]/60 text-xs">
          <div className="flex items-center gap-1.5 text-[#526B62] dark:text-[#8FA69D]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Oʻqish sozlamalari</span>
            <span className="tabular-nums text-[11px] opacity-80">· {Math.round(readProgress)}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleSetFontScale(sz)}
                className={`px-2.5 py-1 min-h-[34px] rounded-lg font-semibold cursor-pointer transition-colors ${
                  fontScale === sz
                    ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'border border-[#064E3B]/15 dark:border-white/15 text-[#091813] dark:text-[#EAE6DB] hover:bg-[#064E3B]/8'
                }`}
                aria-label={`Matn oʻlchami: ${sz}`}
              >
                {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : sz === 'lg' ? 'A+' : 'A++'}
              </button>
            ))}
            <button
              type="button"
              onClick={handleToggleSepia}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                sepiaMode
                  ? 'bg-[#8B6B3D] text-[#FFFDF7]'
                  : 'border border-[#064E3B]/15 dark:border-white/15 text-[#091813] dark:text-[#EAE6DB] hover:bg-[#064E3B]/8'
              }`}
              title="Koʻzga yumshoq arxiv (Sepia) oʻqish rejimi"
            >
              {sepiaMode ? 'Sepia: Yoqilgan' : 'Sepia'}
            </button>
          </div>
        </div>

        {/* Auto-Generated Table of Contents (Mundarija) */}
        {tocHeadings.length >= 2 && (
          <nav
            aria-label="Maqola mundarijasi"
            className="max-w-[70ch] mx-auto p-4 sm:p-5 rounded-2xl border border-[#064E3B]/15 dark:border-white/[0.1] bg-[#064E3B]/[0.03] dark:bg-white/[0.03] space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#064E3B] dark:text-[#C8A85E]">
              <List className="w-3.5 h-3.5" />
              <span>Mundarija</span>
            </div>
            <ol className="space-y-1.5 text-sm">
              {tocHeadings.map((h, i) => (
                <li key={h.id} className={h.level === 3 ? 'pl-4' : ''}>
                  <a
                    href={`#${h.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="text-[#172822] dark:text-[#E5E2D9] hover:text-[#064E3B] dark:hover:text-[#C8A85E] hover:underline transition-colors"
                  >
                    <span className="font-mono-numbers text-xs text-[#526B62] dark:text-[#8FA69D] mr-2">
                      {i + 1}.
                    </span>
                    {h.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {/* Main Long-Form Editorial Body (Optimal 65-75ch Measure) */}
        <div className={`max-w-[70ch] mx-auto space-y-6 ${bodySizeClass} ${sepiaMode ? 'text-[#2A2218] dark:text-[#EAE0CC]' : 'text-[#172822] dark:text-[#E5E2D9]'}`}>
          {activeBlocks.map((block) => {
            if (block.type === 'paragraph') {
              const isDropCap = !firstParagraphRendered;
              firstParagraphRendered = true;
              const textVal = localizeEditorialField(block.text || '', locale).text;
              return (
                <p
                  key={block.id}
                  className={
                    isDropCap
                      ? 'first-letter:text-5xl first-letter:font-serif first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-[#064E3B] dark:first-letter:text-[#C8A85E] first-letter:leading-none'
                      : ''
                  }
                >
                  {textVal}
                </p>
              );
            }
            if (block.type === 'heading2') {
              return (
                <h2
                  key={block.id}
                  id={`sec-${block.id}`}
                  className="scroll-mt-24 font-serif text-2xl sm:text-[28px] font-semibold text-[#091813] dark:text-[#F7F4EC] pt-4 leading-snug"
                >
                  {localizeEditorialField(block.text || '', locale).text}
                </h2>
              );
            }
            if (block.type === 'heading3') {
              return (
                <h3
                  key={block.id}
                  id={`sec-${block.id}`}
                  className="scroll-mt-24 font-serif text-xl sm:text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC] pt-2 leading-snug"
                >
                  {localizeEditorialField(block.text || '', locale).text}
                </h3>
              );
            }
            if (block.type === 'quote') {
              return (
                <blockquote
                  key={block.id}
                  className="my-8 py-6 border-t border-b border-[#064E3B]/20 dark:border-[#C8A85E]/30 space-y-3 text-center"
                >
                  <p className="font-serif italic text-xl sm:text-2xl text-[#091813] dark:text-[#F7F4EC] leading-relaxed">
                    {localizeEditorialField(block.text || '', locale).text}
                  </p>
                  {block.attribution && (
                    <footer className="text-xs font-sans uppercase tracking-widest text-[#526B62] dark:text-[#C8A85E]">
                      — {block.attribution}
                    </footer>
                  )}
                </blockquote>
              );
            }
            if (block.type === 'list' && Array.isArray(block.items)) {
              const ListTag = block.ordered ? 'ol' : 'ul';
              return (
                <ListTag
                  key={block.id}
                  className={`space-y-2.5 pl-6 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-[#064E3B] dark:marker:text-[#C8A85E]`}
                >
                  {block.items.map((item, idx) => (
                    <li key={idx}>{localizeEditorialField(item, locale).text}</li>
                  ))}
                </ListTag>
              );
            }
            if (block.type === 'table' && Array.isArray(block.headers) && Array.isArray(block.rows)) {
              return (
                <div
                  key={block.id}
                  className="my-6 overflow-x-auto rounded-xl border border-[#064E3B]/15 dark:border-white/[0.1]"
                >
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#064E3B]/7 dark:bg-white/[0.05] border-b border-[#064E3B]/15 dark:border-white/[0.1]">
                        {block.headers.map((h, i) => (
                          <th key={i} className="px-4 py-3 font-semibold text-[#091813] dark:text-[#F7F4EC]">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#064E3B]/10 dark:divide-white/[0.08] tabular-nums">
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-4 py-3 text-[#2D4A41] dark:text-[#D4DDD8]">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }
            if (block.type === 'image' && block.imageUrl) {
              return (
                <figure key={block.id} className="my-8 space-y-2">
                  <div className="rounded-xl overflow-hidden bg-[#064E3B]/5">
                    <EditorialImage
                      src={block.imageUrl}
                      alt={block.altText || block.caption || locTitle.text}
                      className="w-full h-auto object-cover"
                    />
                  </div>
                  {(block.caption || block.credit) && (
                    <figcaption className="flex flex-wrap justify-between gap-2 text-xs text-[#526B62] dark:text-[#8FA69D] italic font-serif">
                      <span>{block.caption}</span>
                      {block.credit && <span className="not-italic font-sans">{block.credit}</span>}
                    </figcaption>
                  )}
                </figure>
              );
            }
            if (block.type === 'audio' && block.mediaUrl) {
              return (
                <div
                  key={block.id}
                  className="my-6 p-4 rounded-xl bg-white dark:bg-[#0B1713] border border-[#064E3B]/15 dark:border-white/[0.1] space-y-2"
                >
                  {block.title && (
                    <p className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC]">{block.title}</p>
                  )}
                  <audio controls preload="metadata" src={block.mediaUrl} className="w-full" />
                </div>
              );
            }
            if (block.type === 'video' && block.mediaUrl) {
              const ytEmbedUrl = getYouTubeEmbedUrl(block.mediaUrl);
              const ytWatchUrl = getYouTubeWatchUrl(block.mediaUrl);
              if (ytEmbedUrl) {
                return (
                  <figure key={block.id} className="my-7 space-y-2">
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-[#064E3B]/15 dark:border-white/[0.1]">
                      <iframe
                        src={ytEmbedUrl}
                        title={block.title || block.caption || locTitle.text}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    </div>
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526B62] dark:text-[#8FA69D]">
                      <span>{block.title || block.caption || 'Rasmiy YouTube video'}</span>
                      {ytWatchUrl && (
                        <a
                          href={ytWatchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline"
                        >
                          <span>YouTubeʼda ochish</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </figcaption>
                  </figure>
                );
              }
              return (
                <div key={block.id} className="my-6 rounded-xl overflow-hidden bg-black">
                  <video controls preload="metadata" src={block.mediaUrl} className="w-full max-h-[480px]" />
                </div>
              );
            }
            if (block.type === 'callout') {
              return (
                <div
                  key={block.id}
                  className="my-6 p-5 rounded-xl bg-[#064E3B]/6 dark:bg-white/[0.04] border border-[#064E3B]/15 dark:border-white/[0.1] text-sm leading-relaxed"
                >
                  {block.title && (
                    <p className="font-semibold text-[#064E3B] dark:text-[#C8A85E] mb-1">{block.title}</p>
                  )}
                  <p>{localizeEditorialField(block.text || '', locale).text}</p>
                </div>
              );
            }
            return null;
          })}
        </div>

        {/* Sources & References */}
        {article.sources && article.sources.length > 0 && (
          <section className="max-w-[70ch] mx-auto pt-6 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[#526B62] dark:text-[#8FA69D]">
              Manbalar va havolalar
            </h2>
            <ul className="space-y-2 text-sm text-[#2D4A41] dark:text-[#C5D4CE]">
              {article.sources.map((src, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono-numbers text-xs text-[#064E3B] dark:text-[#C8A85E] pt-0.5">
                    [{i + 1}]
                  </span>
                  <span>
                    {src.url && /^https?:\/\//i.test(src.url) ? (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#064E3B] dark:hover:text-[#C8A85E] inline-flex items-center gap-1"
                      >
                        <span>{src.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span>{src.label}</span>
                    )}
                    {src.reference && <span className="text-[#526B62] dark:text-[#8FA69D]"> — {src.reference}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Tags */}
        {article.tags && article.tags.length > 0 && (
          <div className="max-w-[70ch] mx-auto flex flex-wrap items-center gap-2 pt-2 text-xs text-[#526B62] dark:text-[#8FA69D]">
            <span>Teglar:</span>
            {article.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onNavigatePath(`/search?q=${encodeURIComponent(tag)}`)}
                className="text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {/* Author Bio Box */}
        {author && (
          <section className="max-w-[70ch] mx-auto p-6 rounded-2xl bg-white/85 dark:bg-[#0B1713] border border-[#064E3B]/12 dark:border-white/[0.08] flex flex-col sm:flex-row items-start gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 ring-1 ring-[#064E3B]/15 dark:ring-white/15">
              <EditorialImage src={author.avatarUrl} alt={author.name} className="w-full h-full object-cover" />
            </div>
            <div className="space-y-1.5">
              <div className="text-base font-bold text-[#091813] dark:text-[#F7F4EC]">{author.name}</div>
              <div className="text-xs font-medium text-[#064E3B] dark:text-[#C8A85E]">{author.role}</div>
              <p className="text-sm text-[#4A635A] dark:text-[#9AB0A7] leading-relaxed">{author.bio}</p>
            </div>
          </section>
        )}
      </article>

      {/* Related Articles & Author's Other Articles */}
      {relatedArticles.length > 0 && (
        <section className="pt-8 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-5">
          <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            Oʻxshash va tavsiya etilgan maqolalar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedArticles.map((rel) => (
              <article
                key={rel.id}
                onClick={() => onNavigatePath(`/media/articles/${rel.slug}`)}
                className="group cursor-pointer space-y-2.5"
              >
                <div className="aspect-[16/10] rounded-xl overflow-hidden">
                  <EditorialImage
                    src={rel.coverImage}
                    alt={rel.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="text-[11px] text-[#526B62] dark:text-[#8FA69D]">
                  {formatEditorialDate(rel.publishedAt, locale)} · {rel.readTimeMinutes} daq
                </div>
                <h3 className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] line-clamp-2 leading-snug">
                  {localizeEditorialField(rel.title, locale, rel.translations?.[locale]?.title).text}
                </h3>
              </article>
            ))}
          </div>
        </section>
      )}

      {authorArticles.length > 0 && author && (
        <section className="pt-6 border-t border-[#064E3B]/10 dark:border-white/[0.08] space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {author.name} — boshqa maqolalari
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {authorArticles.map((a) => (
              <div
                key={a.id}
                onClick={() => onNavigatePath(`/media/articles/${a.slug}`)}
                className="p-4 rounded-xl bg-white/80 dark:bg-[#0B1713] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 cursor-pointer space-y-1 transition-colors"
              >
                <div className="text-[11px] text-[#526B62] dark:text-[#8FA69D]">
                  {formatEditorialDate(a.publishedAt, locale)} · {a.readTimeMinutes} daq
                </div>
                <div className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC]">
                  {localizeEditorialField(a.title, locale, a.translations?.[locale]?.title).text}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
