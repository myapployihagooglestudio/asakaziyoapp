import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Eye,
  Headphones,
  Play,
  Megaphone,
  Images,
  History,
  Search,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import {
  editorialApi,
  EditorialOverviewResponse,
  formatEditorialDate,
  getReadingHistory,
  localizeCategoryName,
  localizeEditorialField,
  subscribeEditorialUpdates,
} from '../../../utils/editorialClient';
import { subscribeToDatabase } from '../../../utils/databaseService';
import {
  EditorialImage,
  EditorialLoadingSkeleton,
  localizeUi,
  MEDIA_HUB_SECTIONS,
} from './EditorialShared';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';

interface MediaPortalHubPageProps {
  onNavigatePath: (path: string) => void;
}

export const MediaPortalHubPage: React.FC<MediaPortalHubPageProps> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = (i18n.language as SupportedLocale) || 'uz-Latn';
  const [data, setData] = useState<EditorialOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickQuery, setQuickQuery] = useState('');
  const readingHistory = getReadingHistory().slice(0, 4);

  useDocumentSeo({
    title: 'Medialar — ASAKA ZIYO Editorial Media Markazi',
    description:
      'ASAKA ZIYO rasmiy media markazi: tasdiqlangan yangiliklar, ilmiy-maʼrifiy maqolalar, audio maʼruzalar, Reels, foto galereya, eʼlonlar va tadbirlar.',
    canonicalPath: '/media',
    ogType: 'website',
  });

  useEffect(() => {
    let active = true;
    const fetchOverview = (showLoader: boolean) => {
      if (showLoader) setLoading(true);
      editorialApi
        .getOverview()
        .then((res) => {
          if (!active) return;
          setData(res);
          setError(null);
        })
        .catch((err) => {
          if (!active) return;
          setError(err?.message || 'Media maʼlumotlarini yuklashda xatolik.');
        })
        .finally(() => {
          if (active && showLoader) setLoading(false);
        });
    };

    fetchOverview(true);
    void editorialApi.engage({ kind: 'page', action: 'view', idOrSlug: '/media' });

    const unsubEditorial = subscribeEditorialUpdates(() => fetchOverview(false));
    const unsubDb = subscribeToDatabase((event) => {
      if (
        ['POSTS_UPDATED', 'ARTICLES_UPDATED', 'NEWS_UPDATED', 'ANNOUNCEMENTS_UPDATED', 'SYNC_COMPLETED'].includes(
          String(event?.type || '')
        )
      ) {
        fetchOverview(false);
      }
    });

    return () => {
      active = false;
      unsubEditorial();
      unsubDb();
    };
  }, []);

  if (loading) return <EditorialLoadingSkeleton rows={3} />;
  if (error || !data) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="text-sm text-rose-600 dark:text-rose-400">{error || 'Maʼlumot topilmadi.'}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
        >
          Qayta urinish
        </button>
      </div>
    );
  }

  const authorMap = new Map(data.authors.map((a) => [a.id, a]));
  const catMap = new Map(data.categories.map((c) => [c.slug, c]));
  const hero = data.heroArticle;

  return (
    <div className="space-y-12 pb-8">
      {/* Masthead & Quick Editorial Search */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#064E3B]/12 dark:border-white/[0.08]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#064E3B] dark:text-[#C8A85E]">
            {localizeUi('ASAKA ZIYO · Editorial Media Markazi', locale)}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-[#091813] dark:text-[#F7F4EC] leading-[1.15] [text-wrap:balance]">
            {localizeUi('Maʼrifat, tahlil, audio va rasmiy xabarlar portali', locale)}
          </h1>
          <p className="text-sm sm:text-base text-[#4A635A] dark:text-[#9AB0A7] leading-relaxed">
            {localizeUi(
              'Har bir yoʻnalish oʻz mustaqil sahifasida: tasdiqlangan yangiliklar, chuqur maqolalar, qiroat va maʼruzalar, 9:16 Reels, foto-hikoyalar hamda tadbirlar taqvimi.',
              locale
            )}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = quickQuery.trim();
            onNavigatePath(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
          }}
          className="w-full lg:w-80 relative"
        >
          <Search className="w-4 h-4 text-[#526B62] dark:text-[#8FA69D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder={localizeUi('Maqola, yangilik, audio qidirish...', locale)}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#0B1713] border border-[#064E3B]/15 dark:border-white/[0.1] text-sm text-[#091813] dark:text-[#F7F4EC] placeholder-[#526B62] dark:placeholder-[#7A9088] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#C8A85E]"
          />
        </form>
      </section>

      {/* All 14 Independent Media Sections — Visual Category Navigator */}
      <section aria-label="Medialar boʻlimlari" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Barcha media yoʻnalishlari', locale)}
          </h2>
          <span className="text-xs text-[#526B62] dark:text-[#8FA69D] tabular-nums">
            14 {localizeUi('mustaqil boʻlim', locale)}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {MEDIA_HUB_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => onNavigatePath(sec.path)}
              className="group text-left p-3.5 rounded-xl bg-white/85 dark:bg-[#0B1713] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/45 transition-colors cursor-pointer min-h-[82px] flex flex-col justify-between"
            >
              <span className="text-[#064E3B] dark:text-[#C8A85E] group-hover:translate-x-0.5 transition-transform">
                {sec.icon}
              </span>
              <div className="mt-2">
                <div className="text-xs font-bold text-[#091813] dark:text-[#F7F4EC] leading-snug">
                  {localizeUi(sec.label, locale)}
                </div>
                <div className="text-[11px] text-[#526B62] dark:text-[#8FA69D] truncate mt-0.5">
                  {localizeUi(sec.subtitle, locale)}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Editorial 3-Tier Lead Hero + Breaking / Important News Sidebar */}
      {hero && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <article
            onClick={() => onNavigatePath(`/media/articles/${hero.slug}`)}
            className="lg:col-span-8 group cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-[#0B1713] border border-[#064E3B]/12 dark:border-white/[0.08] flex flex-col"
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden">
              <EditorialImage
                src={hero.coverImage}
                alt={hero.title}
                eager
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-5 sm:p-8 text-[#F7F4EC] space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#E6D5A7]">
                  <span className="font-semibold">
                    {localizeCategoryName(catMap.get(hero.categorySlug), locale) || 'Maqola'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatEditorialDate(hero.publishedAt, locale)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{hero.readTimeMinutes} daq</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-semibold leading-tight [text-wrap:balance]">
                  {localizeEditorialField(hero.title, locale, hero.translations?.[locale]?.title).text}
                </h2>
                <p className="text-sm text-[#EAE6DB]/90 line-clamp-2 max-w-2xl">
                  {localizeEditorialField(hero.subtitle, locale, hero.translations?.[locale]?.subtitle).text}
                </p>
              </div>
            </div>
            <div className="px-5 sm:px-8 py-4 flex items-center justify-between gap-4 text-xs text-[#526B62] dark:text-[#9AB0A7]">
              <span>
                {authorMap.get(hero.authorId)?.name || 'ASAKA ZIYO Tahririyati'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                <span>{localizeUi('Maqolani oʻqish', locale)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </article>

          {/* Daryo.uz-style Chronological Tasma ("Soʻnggi va muhim yangiliklar") */}
          <div className="lg:col-span-4 flex flex-col justify-between bg-white dark:bg-[#0C1512] rounded-2xl border border-[#091813]/[0.1] dark:border-white/[0.08] p-5 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#091813]/[0.1] dark:border-white/[0.08]">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#064E3B] dark:text-[#34D399]">
                    {localizeUi('Tasma · Jonli lenta', locale)}
                  </span>
                  <h2 className="font-serif text-lg font-bold text-[#091813] dark:text-[#F5F2EA]">
                    {localizeUi('Eng muhim yangiliklar', locale)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigatePath('/media/news')}
                  className="text-xs font-bold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
                >
                  {localizeUi('Barchasi', locale)}
                </button>
              </div>
              <div className="divide-y divide-[#091813]/[0.08] dark:divide-white/[0.08]">
                {data.latestNews.slice(0, 6).map((item) => {
                  const locTitle = localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text;
                  const parsed = new Date(item.publishedAt);
                  const hhmm = !Number.isNaN(parsed.getTime())
                    ? parsed.toLocaleTimeString('uz-UZ', {
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'Asia/Tashkent',
                        hour12: false,
                      })
                    : formatEditorialDate(item.publishedAt, locale);
                  return (
                    <article
                      key={item.id}
                      onClick={() => onNavigatePath(`/media/news/${item.slug}`)}
                      className="py-3 first:pt-1 last:pb-1 group cursor-pointer flex items-start gap-3"
                    >
                      <span className="font-mono-numbers text-xs font-bold text-[#064E3B] dark:text-[#34D399] pt-0.5 w-11 shrink-0">
                        {hhmm}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-[13.5px] font-semibold text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors leading-snug line-clamp-2">
                          {item.isBreaking && (
                            <span className="text-rose-700 dark:text-rose-400 font-extrabold uppercase text-[10px] tracking-wider mr-1.5">
                              Tezkor:
                            </span>
                          )}
                          {locTitle}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#556C64] dark:text-[#8FA79E]">
                          <span className="truncate">{item.sourceName}</span>
                          <span aria-hidden="true" className="opacity-45">·</span>
                          <span className="tabular-nums shrink-0">{formatEditorialDate(item.publishedAt, locale)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigatePath('/media/news')}
              className="mt-4 w-full py-2.5 min-h-[42px] rounded-xl bg-[#F2F0EA] dark:bg-white/[0.06] hover:bg-[#E7E4DC] dark:hover:bg-white/[0.1] text-xs font-bold text-[#064E3B] dark:text-[#E3CC93] transition-colors cursor-pointer"
            >
              {localizeUi('Yangiliklar portaliga oʻtish →', locale)}
            </button>
          </div>
        </section>
      )}

      {/* Continue Reading Bar (Only shown if user has reading history) */}
      {readingHistory.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-2">
              <History className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{localizeUi('Oʻqishni davom ettirish', locale)}</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {readingHistory.map((item) => (
              <button
                key={`${item.kind}-${item.slug}`}
                type="button"
                onClick={() => onNavigatePath(item.path)}
                className="text-left p-3.5 rounded-xl bg-white/80 dark:bg-[#0B1713] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/40 transition-colors cursor-pointer space-y-2"
              >
                <div className="text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] line-clamp-2">
                  {item.title}
                </div>
                {typeof item.progressPercent === 'number' && (
                  <div className="space-y-1">
                    <div className="h-1 rounded-full bg-[#064E3B]/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#064E3B] dark:bg-[#C8A85E]"
                        style={{ width: `${item.progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-[#526B62] dark:text-[#8FA69D] tabular-nums">
                      {item.progressPercent}% oʻqilgan
                    </span>
                  </div>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recommended Articles + Most Read Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#064E3B]/10 dark:border-white/[0.08]">
            <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi('Tavsiya etilgan maqolalar', locale)}
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/articles')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <span>{localizeUi('Barcha maqolalar', locale)}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {data.recommendedArticles.slice(0, 4).map((art) => {
              const locTitle = localizeEditorialField(art.title, locale, art.translations?.[locale]?.title).text;
              const locExcerpt = localizeEditorialField(art.excerpt, locale, art.translations?.[locale]?.excerpt).text;
              return (
                <article
                  key={art.id}
                  onClick={() => onNavigatePath(`/media/articles/${art.slug}`)}
                  className="group cursor-pointer space-y-3"
                >
                  <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#064E3B]/5">
                    <EditorialImage
                      src={art.coverImage}
                      alt={locTitle}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#526B62] dark:text-[#8FA69D]">
                      <span className="font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                        {localizeCategoryName(catMap.get(art.categorySlug), locale)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatEditorialDate(art.publishedAt, locale)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{art.readTimeMinutes} daq</span>
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors leading-snug line-clamp-2">
                      {locTitle}
                    </h3>
                    <p className="text-xs text-[#4A635A] dark:text-[#9AB0A7] line-clamp-2 leading-relaxed">
                      {locExcerpt}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Most Read Editorial Numbered List */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#064E3B]/10 dark:border-white/[0.08]">
            <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi('Eng koʻp oʻqilganlar', locale)}
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/most-read')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Reyting', locale)}
            </button>
          </div>
          <ol className="divide-y divide-[#064E3B]/10 dark:divide-white/[0.08]">
            {data.mostReadArticles.slice(0, 5).map((art, index) => (
              <li
                key={art.id}
                onClick={() => onNavigatePath(`/media/articles/${art.slug}`)}
                className="py-3.5 flex items-start gap-3.5 cursor-pointer group"
              >
                <span className="font-serif text-2xl font-semibold text-[#064E3B]/35 dark:text-[#C8A85E]/40 tabular-nums leading-none pt-0.5">
                  0{index + 1}
                </span>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors leading-snug line-clamp-2">
                    {localizeEditorialField(art.title, locale, art.translations?.[locale]?.title).text}
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-[#526B62] dark:text-[#8FA69D] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      {art.viewsCount.toLocaleString()}
                    </span>
                    <span>·</span>
                    <span>{art.readTimeMinutes} daq</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      {/* Audio Center Preview + 9:16 Reels Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4 border-t border-[#064E3B]/10 dark:border-white/[0.08]">
        {/* Latest Audio */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-2">
              <Headphones className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{localizeUi('Yangi audio materiallar', locale)}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/audio')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Audio markazi', locale)}
            </button>
          </div>
          <div className="space-y-2.5">
            {data.latestAudio.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/[0.12] text-xs text-[#526B62] dark:text-[#8FA69D]">
                {localizeUi('Hozircha administrator tomonidan yuklangan audio materiallar mavjud emas.', locale)}
              </div>
            ) : (
              data.latestAudio.slice(0, 4).map((aud) => (
                <div
                  key={aud.id}
                  onClick={() => onNavigatePath(`/media/audio/${aud.slug}`)}
                  className="flex items-center gap-3.5 p-3 rounded-xl bg-white/85 dark:bg-[#0B1713] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors cursor-pointer group"
                >
                  <div className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0">
                    <EditorialImage src={aud.coverImage} alt={aud.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                      <Play className="w-4 h-4 fill-current" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] truncate">
                      {aud.title}
                    </h3>
                    <p className="text-xs text-[#526B62] dark:text-[#8FA69D] truncate mt-0.5">
                      {aud.speakerName} · {Math.floor(aud.durationSec / 60)}:{String(aud.durationSec % 60).padStart(2, '0')}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#526B62] dark:text-[#8FA69D] shrink-0" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Reels 9:16 Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi('Reels · Qisqa videolar', locale)}
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/reels')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Barchasini koʻrish', locale)}
            </button>
          </div>
          {data.latestReels.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/[0.12] text-xs text-[#526B62] dark:text-[#8FA69D]">
              {localizeUi('Hozircha administrator tomonidan yuklangan Reels videolar mavjud emas.', locale)}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {data.latestReels.slice(0, 3).map((reel) => (
                <div
                  key={reel.id}
                  onClick={() => onNavigatePath(`/media/reels/${reel.slug}`)}
                  className="group relative aspect-[9/16] rounded-xl overflow-hidden cursor-pointer bg-[#071511]"
                >
                  <EditorialImage
                    src={reel.coverImage}
                    alt={reel.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 inset-x-2.5 text-white space-y-1">
                    <p className="text-[11px] font-semibold line-clamp-2 leading-tight">{reel.title}</p>
                    <span className="text-[10px] text-[#E6D5A7] tabular-nums">{reel.durationSec}s</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Photo Stories + Announcements + Upcoming Events */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4 border-t border-[#064E3B]/10 dark:border-white/[0.08]">
        {/* Photo Stories */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-2">
              <Images className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{localizeUi('Foto-hikoyalar', locale)}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/gallery')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Galereya', locale)}
            </button>
          </div>
          <div className="space-y-4">
            {data.latestGalleries.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/[0.12] text-xs text-[#526B62] dark:text-[#8FA69D]">
                {localizeUi('Hozircha foto-galereyalar yuklanmagan.', locale)}
              </div>
            ) : (
              data.latestGalleries.slice(0, 2).map((gal) => (
                <div
                  key={gal.id}
                  onClick={() => onNavigatePath(`/media/gallery/${gal.slug}`)}
                  className="group cursor-pointer space-y-2"
                >
                  <div className="aspect-[16/10] rounded-xl overflow-hidden">
                    <EditorialImage
                      src={gal.coverImage}
                      alt={gal.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="text-xs text-[#526B62] dark:text-[#8FA69D] tabular-nums">
                    {gal.photos.length} surat · {formatEditorialDate(gal.publishedAt, locale)}
                  </div>
                  <h3 className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] line-clamp-2">
                    {gal.title}
                  </h3>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Announcements */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{localizeUi('Muhim eʼlonlar', locale)}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/announcements')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Barchasi', locale)}
            </button>
          </div>
          {data.latestAnnouncements.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/[0.12] text-xs text-[#526B62] dark:text-[#8FA69D]">
              {localizeUi('Hozircha faol eʼlonlar mavjud emas.', locale)}
            </div>
          ) : (
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/[0.08] bg-white/80 dark:bg-[#0B1713] rounded-xl border border-[#064E3B]/10 dark:border-white/[0.08] px-4">
              {data.latestAnnouncements.slice(0, 3).map((ann) => (
                <div
                  key={ann.id}
                  onClick={() => onNavigatePath(`/media/announcements/${ann.slug}`)}
                  className="py-3.5 cursor-pointer group space-y-1"
                >
                  <div className="text-[11px] font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                    {ann.isUrgent ? 'Muhim eʼlon' : ann.organizer || 'Masjid eʼloni'} · {formatEditorialDate(ann.publishedAt, locale)}
                  </div>
                  <h3 className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] line-clamp-2">
                    {ann.title}
                  </h3>
                  <p className="text-xs text-[#526B62] dark:text-[#8FA69D] line-clamp-2">{ann.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Events */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{localizeUi('Tadbirlar taqvimi', locale)}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/events')}
              className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
            >
              {localizeUi('Barcha tadbirlar', locale)}
            </button>
          </div>
          <div className="space-y-3">
            {data.upcomingEvents.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/[0.12] text-xs text-[#526B62] dark:text-[#8FA69D]">
                {localizeUi('Hozircha rejalashtirilgan tadbirlar mavjud emas.', locale)}
              </div>
            ) : (
              data.upcomingEvents.slice(0, 3).map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onNavigatePath(`/media/events/${ev.slug}`)}
                  className="p-4 rounded-xl bg-white/80 dark:bg-[#0B1713] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs text-[#064E3B] dark:text-[#C8A85E] font-semibold tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{ev.eventDate} · {ev.eventTime}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] line-clamp-2">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-[#526B62] dark:text-[#8FA69D] truncate">{ev.location}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Editorial Categories Directory */}
      <section className="pt-4 border-t border-[#064E3B]/10 dark:border-white/[0.08] space-y-4">
        <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
          {localizeUi('Maqola kategoriyalari', locale)}
        </h2>
        <div className="flex flex-wrap gap-2">
          {data.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigatePath(`/media/categories/${cat.slug}`)}
              className="px-3.5 py-2 min-h-[40px] rounded-lg border border-[#064E3B]/15 dark:border-white/[0.1] bg-white/75 dark:bg-[#0B1713] text-xs font-medium text-[#091813] dark:text-[#EAE6DB] hover:border-[#064E3B] dark:hover:border-[#C8A85E] transition-colors cursor-pointer"
            >
              {localizeCategoryName(cat, locale)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
