import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Eye, Clock, ArrowRight, Bookmark } from 'lucide-react';
import { FavoriteItem, SupportedLocale } from '../../../types';
import { EditorialArticle, EditorialAuthor, EditorialCategory } from '../../../types/editorial';
import {
  editorialApi,
  formatEditorialDate,
  localizeCategoryName,
  localizeEditorialField,
} from '../../../utils/editorialClient';
import {
  EditorialBreadcrumbs,
  EditorialImage,
  EditorialLoadingSkeleton,
  localizeUi,
} from './EditorialShared';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';

interface ArticlesPortalPageProps {
  categorySlug?: string;
  sectionTag?: string;
  preset?: 'recommended' | 'most_read' | 'saved';
  favorites: FavoriteItem[];
  onNavigatePath: (path: string) => void;
}

export const ArticlesPortalPage: React.FC<ArticlesPortalPageProps> = ({
  categorySlug,
  sectionTag,
  preset,
  favorites,
  onNavigatePath,
}) => {
  const { i18n } = useTranslation();
  const locale = (i18n.language as SupportedLocale) || 'uz-Latn';

  const [articles, setArticles] = useState<EditorialArticle[]>([]);
  const [categories, setCategories] = useState<EditorialCategory[]>([]);
  const [authors, setAuthors] = useState<EditorialAuthor[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<string>('');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [sort, setSort] = useState<'latest' | 'popular' | 'oldest' | 'recommended' | 'editors_pick'>(() =>
    preset === 'most_read' ? 'popular' : preset === 'recommended' ? 'recommended' : 'latest'
  );
  const [searchText, setSearchText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setSort(preset === 'most_read' ? 'popular' : preset === 'recommended' ? 'recommended' : 'latest');
    setPage(1);
  }, [categorySlug, sectionTag, preset]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchText.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    let active = true;
    const isFirst = page === 1;
    if (isFirst) setLoading(true);
    else setLoadingMore(true);

    editorialApi
      .listArticles({
        category: categorySlug || 'all',
        sectionTag,
        authorId: selectedAuthor || undefined,
        tag: selectedTag || undefined,
        q: debouncedQuery || undefined,
        sort,
        page,
        limit: 9,
      })
      .then((res) => {
        if (!active) return;
        setCategories(res.categories);
        setAuthors(res.authors);
        setHasMore(res.hasMore);
        setTotal(res.total);
        if (isFirst) {
          setArticles(res.items);
        } else {
          setArticles((prev) => [
            ...prev,
            ...res.items.filter((item) => !prev.some((p) => p.id === item.id)),
          ]);
        }
      })
      .catch(() => {
        if (active && isFirst) setArticles([]);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      active = false;
    };
  }, [categorySlug, sectionTag, selectedAuthor, selectedTag, debouncedQuery, sort, page]);

  const activeCategory = categories.find((c) => c.slug === categorySlug);
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  const savedSlugs = new Set(
    favorites
      .filter((f) => f.type === 'article')
      .map((f) => f.routeId)
  );

  const visibleArticles =
    preset === 'saved'
      ? articles.filter((a) => savedSlugs.has(a.slug) || savedSlugs.has(a.id))
      : articles;

  const headingTitle = activeCategory
    ? localizeCategoryName(activeCategory, locale)
    : preset === 'most_read'
    ? 'Eng koʻp oʻqilgan maqolalar'
    : preset === 'recommended'
    ? 'Tavsiya etilgan maqolalar'
    : preset === 'saved'
    ? 'Saqlangan materiallar'
    : sectionTag === 'interview'
    ? 'Intervyular'
    : sectionTag === 'lecture'
    ? 'Maʼruzalar'
    : sectionTag === 'talk'
    ? 'Suhbatlar'
    : 'Maqolalar — Editorial Portal';

  const canonicalPath = categorySlug
    ? `/media/categories/${categorySlug}`
    : preset === 'most_read'
    ? '/media/most-read'
    : preset === 'recommended'
    ? '/media/recommended'
    : preset === 'saved'
    ? '/media/saved'
    : sectionTag === 'interview'
    ? '/media/interviews'
    : sectionTag === 'lecture'
    ? '/media/lectures'
    : sectionTag === 'talk'
    ? '/media/talks'
    : '/media/articles';

  useDocumentSeo({
    title: `${headingTitle} | ASAKA ZIYO`,
    description:
      activeCategory?.description ||
      'ASAKA ZIYO editorial maqolalar portali: Qurʼon, hadis, tarix, oila, ilm-fan va zamonaviy hayot mavzularida tahliliy maqolalar.',
    canonicalPath,
  });

  const allTags = Array.from(
    new Set(articles.flatMap((a) => a.tags || []))
  ).slice(0, 10);

  const heroArticle = visibleArticles[0];
  const secondaryFeatured = visibleArticles.slice(1, 3);
  const restArticles = visibleArticles.slice(3);

  return (
    <div className="space-y-8 pb-8">
      <EditorialBreadcrumbs
        items={[
          { label: 'Bosh sahifa', path: '/' },
          { label: 'Medialar', path: '/media' },
          { label: 'Maqolalar', path: '/media/articles' },
          ...(categorySlug || preset || sectionTag ? [{ label: headingTitle }] : []),
        ]}
        onNavigatePath={onNavigatePath}
      />

      {/* Portal Header */}
      <header className="space-y-4 pb-6 border-b border-[#064E3B]/12 dark:border-white/[0.08]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC] [text-wrap:balance]">
              {localizeUi(headingTitle, locale)}
            </h1>
            <p className="text-sm text-[#4A635A] dark:text-[#9AB0A7] max-w-2xl">
              {activeCategory?.description ||
                localizeUi(
                  'Manbali, chuqur tahliliy va maʼrifiy maqolalar. Har bir maqola alohida URL va qulay oʻqish sahifasida ochiladi.',
                  locale
                )}
            </p>
          </div>
          <span className="text-xs font-mono-numbers text-[#526B62] dark:text-[#8FA69D]">
            {visibleArticles.length} / {total} maqola
          </span>
        </div>

        {/* Category Navigation Bar (Independent URLs) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => onNavigatePath('/media/articles')}
            className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              !categorySlug && !preset && !sectionTag
                ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                : 'bg-white/80 dark:bg-[#0B1713] border border-[#064E3B]/12 dark:border-white/[0.08] text-[#2D4A41] dark:text-[#C5D4CE] hover:border-[#064E3B]'
            }`}
          >
            {localizeUi('Barchasi', locale)}
          </button>
          {categories.map((cat) => {
            const isActive = categorySlug === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigatePath(`/media/categories/${cat.slug}`)}
                className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'bg-white/80 dark:bg-[#0B1713] border border-[#064E3B]/12 dark:border-white/[0.08] text-[#2D4A41] dark:text-[#C5D4CE] hover:border-[#064E3B]'
                }`}
              >
                {localizeCategoryName(cat, locale)}
              </button>
            );
          })}
        </div>

        {/* Search, Author, Sort Controls */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#526B62] dark:text-[#8FA69D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={localizeUi('Maqola sarlavhasi, mavzu yoki teg boʻyicha qidirish...', locale)}
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#0B1713] border border-[#064E3B]/15 dark:border-white/[0.1] text-sm text-[#091813] dark:text-[#F7F4EC] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#C8A85E]"
            />
          </div>
          <select
            aria-label="Muallif boʻyicha saralash"
            value={selectedAuthor}
            onChange={(e) => {
              setSelectedAuthor(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0B1713] border border-[#064E3B]/15 dark:border-white/[0.1] text-xs font-medium text-[#091813] dark:text-[#F7F4EC]"
          >
            <option value="">Barcha mualliflar</option>
            {authors.map((au) => (
              <option key={au.id} value={au.id}>
                {au.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Saralash tartibi"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0B1713] border border-[#064E3B]/15 dark:border-white/[0.1] text-xs font-medium text-[#091813] dark:text-[#F7F4EC]"
          >
            <option value="latest">Soʻnggi nashrlar</option>
            <option value="popular">Eng koʻp oʻqilganlar</option>
            <option value="editors_pick">Tahririyat tanlovi</option>
            <option value="recommended">Tavsiya etilgan</option>
            <option value="oldest">Avvalgi nashrlar</option>
          </select>
        </div>

        {/* Interactive Topic Tag Filter */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#526B62] dark:text-[#8FA69D]">Mavzular:</span>
            {selectedTag && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTag('');
                  setPage(1);
                }}
                className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
              >
                Filtrni tozalash ({selectedTag})
              </button>
            )}
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSelectedTag(tag === selectedTag ? '' : tag);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  selectedTag === tag
                    ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] font-semibold'
                    : 'text-[#334F46] dark:text-[#B5C6BF] hover:text-[#064E3B] dark:hover:text-[#C8A85E] underline-offset-4 hover:underline'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </header>

      {loading ? (
        <EditorialLoadingSkeleton rows={3} />
      ) : visibleArticles.length === 0 ? (
        <div className="py-16 text-center space-y-3 border border-dashed border-[#064E3B]/15 dark:border-white/[0.1] rounded-2xl">
          <Bookmark className="w-8 h-8 mx-auto text-[#526B62] dark:text-[#8FA69D]" />
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {preset === 'saved'
              ? 'Hozircha saqlangan maqolalar yoʻq'
              : 'Ushbu filtr boʻyicha maqolalar topilmadi'}
          </h2>
          <p className="text-xs text-[#526B62] dark:text-[#8FA69D]">
            {preset === 'saved'
              ? 'Istalgan maqolani ochib xatchoʻp tugmasini bosing — u bu yerda saqlanadi.'
              : 'Boshqa kategoriya yoki qidiruv soʻzini sinab koʻring.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchText('');
              setSelectedAuthor('');
              setSelectedTag('');
              onNavigatePath('/media/articles');
            }}
            className="px-4 py-2 rounded-lg bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
          >
            Barcha maqolalarni koʻrish
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Tier 1: Hero Lead Article */}
          {heroArticle && (
            <article
              onClick={() => onNavigatePath(`/media/articles/${heroArticle.slug}`)}
              className="grid grid-cols-1 lg:grid-cols-12 gap-0 items-stretch bg-white dark:bg-[#0C1512] rounded-2xl border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 overflow-hidden cursor-pointer group transition-colors shadow-[0_1px_2px_rgba(9,24,19,0.03)]"
            >
              <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto overflow-hidden bg-[#091511]">
                <EditorialImage
                  src={heroArticle.coverImage}
                  alt={heroArticle.title}
                  eager
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              </div>
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#556C64] dark:text-[#8FA79E]">
                    <span className="font-bold uppercase tracking-wider text-[11px] text-[#064E3B] dark:text-[#34D399]">
                      {localizeCategoryName(catMap.get(heroArticle.categorySlug), locale)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatEditorialDate(heroArticle.publishedAt, locale)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{heroArticle.readTimeMinutes} daq</span>
                  </div>
                  <h2 className="font-serif text-2xl sm:text-[1.85rem] font-bold text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors leading-[1.18] tracking-[-0.015em] [text-wrap:balance]">
                    {localizeEditorialField(heroArticle.title, locale, heroArticle.translations?.[locale]?.title).text}
                  </h2>
                  <p className="text-sm text-[#486058] dark:text-[#9AB0A7] leading-relaxed line-clamp-3">
                    {localizeEditorialField(heroArticle.excerpt, locale, heroArticle.translations?.[locale]?.excerpt).text}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#091813]/[0.08] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#556C64] dark:text-[#8FA79E]">
                  <span className="font-medium">{authorMap.get(heroArticle.authorId)?.name || 'ASAKA ZIYO Tahririyati'}</span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Eye className="w-3.5 h-3.5" />
                    {heroArticle.viewsCount.toLocaleString()}
                  </span>
                </div>
              </div>
            </article>
          )}

          {/* Tier 2: Horizontal Featured Pair */}
          {secondaryFeatured.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {secondaryFeatured.map((art) => {
                const locTitle = localizeEditorialField(art.title, locale, art.translations?.[locale]?.title).text;
                const locExcerpt = localizeEditorialField(art.excerpt, locale, art.translations?.[locale]?.excerpt).text;
                return (
                  <article
                    key={art.id}
                    onClick={() => onNavigatePath(`/media/articles/${art.slug}`)}
                    className="group cursor-pointer grid grid-cols-1 sm:grid-cols-12 gap-4 bg-white dark:bg-[#0C1512] p-4 rounded-2xl border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors"
                  >
                    <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto rounded-xl overflow-hidden bg-[#091511]">
                      <EditorialImage
                        src={art.coverImage}
                        alt={locTitle}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="sm:col-span-7 flex flex-col justify-between space-y-2">
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-[#556C64] dark:text-[#8FA79E] flex flex-wrap items-center gap-1.5">
                          <span className="font-bold uppercase tracking-wider text-[#064E3B] dark:text-[#34D399]">
                            {localizeCategoryName(catMap.get(art.categorySlug), locale)}
                          </span>
                          <span>·</span>
                          <span>{formatEditorialDate(art.publishedAt, locale)}</span>
                        </div>
                        <h3 className="font-serif text-lg font-bold text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] leading-snug line-clamp-2">
                          {locTitle}
                        </h3>
                        <p className="text-xs text-[#486058] dark:text-[#9AB0A7] line-clamp-2 leading-relaxed">
                          {locExcerpt}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#556C64] dark:text-[#8FA79E] pt-2 border-t border-[#091813]/[0.06] dark:border-white/[0.06]">
                        <span className="truncate">{authorMap.get(art.authorId)?.name}</span>
                        <span className="tabular-nums shrink-0">{art.readTimeMinutes} daq · {art.viewsCount.toLocaleString()}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Tier 3: Editorial 3-Column Broadsheet Grid (Desktop) / Daryo Horizontal Rows (Mobile) */}
          {restArticles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 pt-4 border-t border-[#091813]/[0.09] dark:border-white/[0.08]">
              {restArticles.map((art) => {
                const locTitle = localizeEditorialField(art.title, locale, art.translations?.[locale]?.title).text;
                const locExcerpt = localizeEditorialField(art.excerpt, locale, art.translations?.[locale]?.excerpt).text;
                return (
                  <article
                    key={art.id}
                    onClick={() => onNavigatePath(`/media/articles/${art.slug}`)}
                    className="group cursor-pointer bg-white dark:bg-[#0C1512] rounded-2xl border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex sm:flex-col gap-3.5 sm:gap-3">
                      <div className="order-2 sm:order-1 w-28 h-20 sm:w-full sm:h-auto sm:aspect-[16/10] rounded-xl overflow-hidden shrink-0 bg-[#091511]">
                        <EditorialImage
                          src={art.coverImage}
                          alt={locTitle}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="order-1 sm:order-2 flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#556C64] dark:text-[#8FA79E]">
                          <span className="font-bold uppercase tracking-wider text-[#064E3B] dark:text-[#34D399]">
                            {localizeCategoryName(catMap.get(art.categorySlug), locale)}
                          </span>
                          <span>·</span>
                          <span>{formatEditorialDate(art.publishedAt, locale)}</span>
                          <span className="hidden sm:inline">·</span>
                          <span className="hidden sm:inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {art.readTimeMinutes} daq
                          </span>
                        </div>
                        <h3 className="font-serif text-[16px] sm:text-lg font-bold text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] leading-snug line-clamp-2 sm:line-clamp-3">
                          {locTitle}
                        </h3>
                        <p className="hidden sm:line-clamp-2 text-xs text-[#486058] dark:text-[#9AB0A7] leading-relaxed">
                          {locExcerpt}
                        </p>
                      </div>
                    </div>
                    <div className="pt-2.5 border-t border-[#091813]/[0.07] dark:border-white/[0.06] flex items-center justify-between text-[11px] text-[#556C64] dark:text-[#8FA79E]">
                      <span className="truncate">{authorMap.get(art.authorId)?.name}</span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#064E3B] dark:text-[#34D399] shrink-0">
                        <span>Oʻqish</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination / Load More */}
          {hasMore && preset !== 'saved' && (
            <div className="text-center pt-4">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => setPage((p) => p + 1)}
                className="px-6 py-3 min-h-[44px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-sm font-semibold cursor-pointer disabled:opacity-60 hover:opacity-95 transition-opacity"
              >
                {loadingMore ? 'Yuklanmoqda...' : 'Yana maqolalar yuklash'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
