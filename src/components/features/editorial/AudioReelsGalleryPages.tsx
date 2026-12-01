import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  SkipForward,
  Heart,
  Bookmark,
  Share2,
  Copy,
  Check,
  Search,
  ArrowLeft,
  Headphones,
  Film,
  Images,
  X,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Maximize2,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import {
  EditorialAudioCategory,
  EditorialAudioItem,
  EditorialGalleryItem,
  EditorialReelItem,
} from '../../../types/editorial';
import {
  editorialApi,
  formatEditorialDate,
  getLikedEditorialIds,
  localizeEditorialField,
  recordReadingHistory,
  toggleLocalEditorialLike,
} from '../../../utils/editorialClient';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';
import {
  EditorialBreadcrumbs,
  EditorialImage,
  EditorialLoadingSkeleton,
  localizeUi,
} from './EditorialShared';

const AUDIO_CATEGORY_LABELS: Record<'all' | EditorialAudioCategory, string> = {
  all: 'Barchasi',
  quran_tilovat: 'Qurʼon tilovati',
  qiroat: 'Qiroat',
  maruza: 'Maʼruzalar',
  suhbat: 'Suhbatlar',
  nasihat: 'Nasihatlar',
  dars: 'Darslar',
  podkast: 'Podkastlar',
  boshqa: 'Boshqa',
};

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '00:00';
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AudioCenterPage: React.FC<{
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ locale, onNavigatePath }) => {
  const [items, setItems] = useState<EditorialAudioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | EditorialAudioCategory>('all');
  const [search, setSearch] = useState('');

  useDocumentSeo({
    title: 'Audio Markaz — ASAKA ZIYO',
    description: 'Qurʼon tilovati, maʼruzalar, suhbatlar, nasihatlar, darslar va podkastlar kutubxonasi.',
    canonicalPath: '/media/audio',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .listAudio({ category: category === 'all' ? undefined : category, q: search.trim() || undefined })
      .then((res) => {
        if (active) setItems(res.items || []);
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
  }, [category, search]);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Audiolar', locale) },
          ]}
          onNavigatePath={onNavigatePath}
        />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
              {localizeUi('Audio markaz · Podkast va maʼruzalar', locale)}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi('Audiolar', locale)}
            </h1>
            <p className="text-sm text-[#526B62] dark:text-[#98AEA5] max-w-2xl">
              {localizeUi(
                'Maʼruzalar, ilmiy suhbatlar, nasihatlar, podkastlar va tanlangan qiroatlar. 114 suralik toʻliq Qurʼon MP3 katalogi Qurʼon boʻlimida mavjud.',
                locale
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePath('/quran/audio')}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/20 dark:border-[#C8A85E]/30 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:bg-[#064E3B]/5 cursor-pointer shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            <span>{localizeUi('114 sura Qurʼon MP3', locale)}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(Object.entries(AUDIO_CATEGORY_LABELS) as Array<['all' | EditorialAudioCategory, string]>).map(
            ([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  category === key
                    ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'border border-[#064E3B]/12 dark:border-white/[0.1] text-[#334F46] dark:text-[#B5C6BF]'
                }`}
              >
                {localizeUi(label, locale)}
              </button>
            )
          )}
        </div>
        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#526B62]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localizeUi('Audio qidirish...', locale)}
            className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-lg text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/15 dark:border-white/[0.12] text-[#091813] dark:text-[#F7F4EC]"
          />
        </div>
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-[#064E3B]/20 dark:border-white/15 rounded-2xl text-sm text-[#526B62]">
          Audio yozuvlar topilmadi.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <article
              key={item.id}
              onClick={() => onNavigatePath(`/media/audio/${item.slug}`)}
              className="group cursor-pointer rounded-2xl border border-[#064E3B]/12 dark:border-white/[0.08] bg-white/70 dark:bg-[#0D1A16]/70 overflow-hidden hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-[#0B2E24] overflow-hidden">
                <EditorialImage
                  src={item.coverImage}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Headphones className="w-3.5 h-3.5 text-[#E6D5A7]" />
                    {localizeUi(AUDIO_CATEGORY_LABELS[item.category] || 'Audio', locale)}
                  </span>
                  <span className="font-mono-numbers text-xs bg-black/55 px-2 py-0.5 rounded">
                    {formatDuration(item.durationSec)}
                  </span>
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <p className="text-xs text-[#526B62] dark:text-[#8FA69D]">{item.speakerName}</p>
                  <h2 className="font-serif text-lg font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors leading-snug">
                    {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
                  </h2>
                  <p className="text-xs text-[#49635B] dark:text-[#98AEA5] line-clamp-2">
                    {localizeEditorialField(item.description, locale, item.translations?.[locale]?.description).text}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#064E3B]/8 dark:border-white/[0.06] flex items-center justify-between text-xs text-[#526B62] dark:text-[#8FA69D]">
                  <span className="font-mono-numbers">{item.playsCount} tinglangan</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Tinglash
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const AudioDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [audio, setAudio] = useState<EditorialAudioItem | null>(null);
  const [related, setRelated] = useState<EditorialAudioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAudioError(null);
    setIsPlaying(false);
    setCurrentTime(0);
    editorialApi
      .getAudio(slug)
      .then((res) => {
        if (!active) return;
        setAudio(res.audio);
        setRelated(res.related || []);
        setDuration(res.audio.durationSec || 0);
        setLiked(getLikedEditorialIds().includes(`audio:${res.audio.slug}`));
        recordReadingHistory({
          kind: 'audio',
          slug: res.audio.slug,
          title: res.audio.title,
          coverImage: res.audio.coverImage,
          path: `/media/audio/${res.audio.slug}`,
        });
      })
      .catch(() => {
        if (active) setAudio(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useDocumentSeo({
    title: audio ? `${audio.title} — Audio | ASAKA ZIYO` : 'Audio — ASAKA ZIYO',
    description: audio?.description || 'ASAKA ZIYO Audio Markazi',
    canonicalPath: `/media/audio/${slug}`,
    ogImage: audio?.coverImage,
    jsonLd: audio
      ? {
          '@context': 'https://schema.org',
          '@type': 'AudioObject',
          name: audio.title,
          description: audio.description,
          contentUrl: audio.audioUrl,
          duration: `PT${Math.max(1, audio.durationSec || 60)}S`,
        }
      : undefined,
  });

  useEffect(() => {
    if (!audio || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: audio.title,
        artist: audio.speakerName,
        album: 'ASAKA ZIYO Audio',
        artwork: audio.coverImage ? [{ src: audio.coverImage, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {
      // ignore unsupported browsers
    }
  }, [audio]);

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (!audio) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-[#526B62]">Audio topilmadi.</p>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/audio')}
          className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
        >
          Audiolarga qaytish
        </button>
      </div>
    );
  }

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    setAudioError(null);
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.playbackRate = playbackRate;
      el.play()
        .then(() => {
          setIsPlaying(true);
          editorialApi.engage({ kind: 'audio', action: 'play', idOrSlug: audio.slug });
        })
        .catch(() => {
          setAudioError('Brauzer audio faylni ijro etishda cheklov qoʻydi yoki tarmoq uzildi.');
        });
    }
  };

  const handleSpeed = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) audioRef.current.playbackRate = rate;
  };

  const handleSeek = (val: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const canonicalUrl = `${window.location.origin}/media/audio/${audio.slug}`;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <div className="flex items-center justify-between gap-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Audiolar', locale), path: '/media/audio' },
            { label: audio.title },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/audio')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Audio katalog</span>
        </button>
      </div>

      {/* Player Card */}
      <section className="rounded-3xl bg-[#071D16] text-[#F7F4EC] p-6 sm:p-8 border border-[#C8A85E]/20 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 aspect-square rounded-2xl overflow-hidden bg-[#0B2E24]">
            <EditorialImage src={audio.coverImage} alt={audio.title} eager className="w-full h-full object-cover" />
          </div>
          <div className="md:col-span-8 space-y-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[#C8A85E] font-semibold">
              {localizeUi(AUDIO_CATEGORY_LABELS[audio.category] || 'Audio', locale)} · {formatEditorialDate(audio.publishedAt, locale)}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold leading-snug">
              {localizeEditorialField(audio.title, locale, audio.translations?.[locale]?.title).text}
            </h1>
            <p className="text-sm text-[#C7D7D1]">
              {audio.speakerName}
              {audio.speakerRole ? ` · ${audio.speakerRole}` : ''}
            </p>
            <p className="text-xs sm:text-sm text-[#9FB8AE] leading-relaxed">
              {localizeEditorialField(audio.description, locale, audio.translations?.[locale]?.description).text}
            </p>
            {audio.linkedSurahNumber && (
              <button
                type="button"
                onClick={() => onNavigatePath(`/quran/surah/${audio.linkedSurahNumber}`)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8A85E] hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Qurʼon sahifasida {audio.linkedSurahNumber}-surani ochish</span>
              </button>
            )}
          </div>
        </div>

        <audio
          ref={audioRef}
          src={audio.audioUrl}
          loop={repeat}
          preload="metadata"
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            if (!repeat && related[0]) {
              onNavigatePath(`/media/audio/${related[0].slug}`);
            }
          }}
          onError={() => setAudioError('Audio oqimini yuklab boʻlmadi. Tarmoq ulanishini tekshiring.')}
        />

        {/* Seekbar */}
        <div className="space-y-2">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            value={Math.min(currentTime, Math.max(1, duration))}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Audio vaqti"
            className="w-full accent-[#C8A85E] cursor-pointer"
          />
          <div className="flex justify-between text-xs font-mono-numbers text-[#9FB8AE]">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        {audioError && <p className="text-xs text-amber-300">{audioError}</p>}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="w-12 h-12 rounded-full bg-[#C8A85E] text-[#071410] flex items-center justify-center hover:opacity-95 transition-opacity cursor-pointer"
              aria-label={isPlaying ? 'Toʻxtatish' : 'Ijro etish'}
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => setRepeat((r) => !r)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5 ${
                repeat ? 'border-[#C8A85E] text-[#C8A85E] bg-[#C8A85E]/15' : 'border-white/15 text-[#C7D7D1]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Takror</span>
            </button>
            {related[0] && (
              <button
                type="button"
                onClick={() => onNavigatePath(`/media/audio/${related[0].slug}`)}
                className="px-3 py-2 rounded-lg text-xs font-semibold border border-white/15 text-[#C7D7D1] hover:border-[#C8A85E] cursor-pointer inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Keyingi</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => handleSpeed(rate)}
                className={`px-2.5 py-1 rounded text-xs font-mono-numbers cursor-pointer ${
                  playbackRate === rate
                    ? 'bg-[#C8A85E] text-[#071410] font-semibold'
                    : 'bg-white/10 text-[#D5E1DC] hover:bg-white/15'
                }`}
              >
                {rate}x
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const next = toggleLocalEditorialLike(`audio:${audio.slug}`);
                setLiked(next);
                if (next) editorialApi.engage({ kind: 'audio', action: 'like', idOrSlug: audio.slug });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer inline-flex items-center gap-1 ${
                liked ? 'border-[#C8A85E] text-[#C8A85E]' : 'border-white/15 text-[#D5E1DC]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
              <span>Sevimli</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(canonicalUrl).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="px-3 py-1.5 rounded-lg text-xs border border-white/15 text-[#D5E1DC] cursor-pointer inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Nusxalandi' : 'Ulashish'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Queue / Related */}
      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            Navbatdagi audiolar
          </h2>
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/[0.08] border border-[#064E3B]/12 dark:border-white/[0.08] rounded-2xl overflow-hidden">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigatePath(`/media/audio/${item.slug}`)}
                className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-[#064E3B]/5 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[#0B2E24]">
                    <EditorialImage src={item.coverImage} alt={item.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#526B62] dark:text-[#8FA69D] truncate">{item.speakerName}</p>
                  </div>
                </div>
                <span className="font-mono-numbers text-xs text-[#526B62] dark:text-[#8FA69D] shrink-0">
                  {formatDuration(item.durationSec)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export const ReelsFeedPage: React.FC<{
  slug?: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [reels, setReels] = useState<EditorialReelItem[]>([]);
  const [activeReel, setActiveReel] = useState<EditorialReelItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>(() => getLikedEditorialIds());
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  useDocumentSeo({
    title: activeReel ? `${activeReel.title} — Reels | ASAKA ZIYO` : 'Reels — Qisqa videolar | ASAKA ZIYO',
    description: activeReel?.caption || 'ASAKA ZIYO 9:16 formatdagi maʼrifiy va ruhiy qisqa videolavhalar.',
    canonicalPath: slug ? `/media/reels/${slug}` : '/media/reels',
    ogImage: activeReel?.coverImage,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (slug) {
      editorialApi
        .getReel(slug)
        .then((res) => {
          if (!active) return;
          setActiveReel(res.reel);
          setReels([res.reel, ...(res.related || [])]);
          recordReadingHistory({
            kind: 'reel',
            slug: res.reel.slug,
            title: res.reel.title,
            coverImage: res.reel.coverImage,
            path: `/media/reels/${res.reel.slug}`,
          });
        })
        .catch(() => {
          if (active) {
            setActiveReel(null);
            setReels([]);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      editorialApi
        .listReels()
        .then((res) => {
          if (!active) return;
          setActiveReel(null);
          setReels(res.items || []);
        })
        .catch(() => {
          if (active) setReels([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [slug]);

  const toggleVideoPlay = (reel: EditorialReelItem) => {
    const vid = videoRefs.current[reel.id];
    if (!vid) return;
    if (playingId === reel.id && !vid.paused) {
      vid.pause();
      setPlayingId(null);
    } else {
      Object.entries(videoRefs.current).forEach(([id, v]) => {
        if (id !== reel.id && v && !v.paused) v.pause();
      });
      vid.muted = muted;
      vid.play().then(() => {
        setPlayingId(reel.id);
        editorialApi.engage({ kind: 'reel', action: 'play', idOrSlug: reel.slug });
      }).catch(() => undefined);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Reels', locale), path: slug ? '/media/reels' : undefined },
            ...(activeReel ? [{ label: activeReel.title }] : []),
          ]}
          onNavigatePath={onNavigatePath}
        />
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
              9:16 Vertikal videolar · Ovoz sukutda boshlanadi
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {activeReel ? activeReel.title : localizeUi('Reels', locale)}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              Object.values(videoRefs.current).forEach((v) => {
                if (v) v.muted = nextMuted;
              });
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Ovoz oʻchirilgan' : 'Ovoz yoqilgan'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={3} />
      ) : reels.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#526B62]">Reels videolari topilmadi.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {reels.map((reel) => {
            const isSaved = savedIds.includes(`reel:${reel.slug}`);
            const hasPlayableVideo = Boolean(reel.videoUrl && /\.(mp4|webm|ogg)(\?|$)/i.test(reel.videoUrl));
            return (
              <article
                key={reel.id}
                className="rounded-3xl overflow-hidden bg-[#061510] text-white border border-[#064E3B]/20 dark:border-white/10 flex flex-col"
              >
                <div className="relative aspect-[9/16] bg-black overflow-hidden">
                  {hasPlayableVideo ? (
                    <video
                      ref={(el) => {
                        videoRefs.current[reel.id] = el;
                      }}
                      src={reel.videoUrl}
                      poster={reel.coverImage}
                      muted={muted}
                      playsInline
                      loop
                      preload="metadata"
                      onClick={() => toggleVideoPlay(reel)}
                      className="w-full h-full object-cover cursor-pointer"
                    />
                  ) : (
                    <EditorialImage
                      src={reel.coverImage}
                      alt={reel.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

                  {hasPlayableVideo && playingId !== reel.id && (
                    <button
                      type="button"
                      onClick={() => toggleVideoPlay(reel)}
                      aria-label="Videoni ijro etish"
                      className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center hover:bg-[#C8A85E] hover:text-[#071410] transition-colors cursor-pointer"
                    >
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </button>
                  )}

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px]">
                    <span className="px-2.5 py-1 rounded bg-black/55 backdrop-blur-sm font-semibold">
                      {reel.category}
                    </span>
                    <span className="px-2 py-1 rounded bg-black/55 font-mono-numbers">
                      {formatDuration(reel.durationSec)}
                    </span>
                  </div>

                  <div className="absolute bottom-4 left-4 right-4 space-y-2">
                    <p className="text-[11px] text-[#E6D5A7] font-semibold">{reel.authorName}</p>
                    <button
                      type="button"
                      onClick={() => onNavigatePath(`/media/reels/${reel.slug}`)}
                      className="text-left font-serif text-lg font-semibold leading-snug hover:text-[#E6D5A7] cursor-pointer block"
                    >
                      {localizeEditorialField(reel.title, locale, reel.translations?.[locale]?.title).text}
                    </button>
                    <p className="text-xs text-white/80 line-clamp-2">
                      {localizeEditorialField(reel.caption, locale, reel.translations?.[locale]?.caption).text}
                    </p>
                    {reel.captionsText && (
                      <p className="text-[11px] bg-black/55 rounded-lg px-2.5 py-1.5 text-white/90">
                        {reel.captionsText}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-3.5 flex items-center justify-between text-xs border-t border-white/10">
                  <span className="font-mono-numbers text-white/70 inline-flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-[#C8A85E]" />
                    {reel.playsCount} koʻrish
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = toggleLocalEditorialLike(`reel:${reel.slug}`);
                        setSavedIds(getLikedEditorialIds());
                        if (next) editorialApi.engage({ kind: 'reel', action: 'bookmark', idOrSlug: reel.slug });
                      }}
                      className={`p-2 rounded-lg border cursor-pointer ${
                        isSaved ? 'border-[#C8A85E] text-[#C8A85E]' : 'border-white/15 text-white/80'
                      }`}
                      aria-label="Saqlash"
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/media/reels/${reel.slug}`;
                        navigator.clipboard?.writeText(url).catch(() => undefined);
                      }}
                      className="p-2 rounded-lg border border-white/15 text-white/80 cursor-pointer"
                      aria-label="Ulashish"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const GalleryPortalPage: React.FC<{
  kind?: 'photo_story' | 'gallery';
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ kind, locale, onNavigatePath }) => {
  const [items, setItems] = useState<EditorialGalleryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isStories = kind === 'photo_story';
  useDocumentSeo({
    title: isStories ? 'Rasmli maqolalar — ASAKA ZIYO' : 'Foto Galereya — ASAKA ZIYO',
    description: 'Asaka va Andijon masjidlari, ilmiy majlislar va islomiy merosning hujjatli foto galereyasi.',
    canonicalPath: isStories ? '/media/photo-stories' : '/media/gallery',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .listGalleries(kind)
      .then((res) => {
        if (active) setItems(res.items || []);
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
  }, [kind]);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi(isStories ? 'Rasmli maqolalar' : 'Foto galereya', locale) },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
              {localizeUi('Hujjatli fotoreportajlar va galereyalar', locale)}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi(isStories ? 'Rasmli maqolalar' : 'Foto galereya', locale)}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigatePath('/media/gallery')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                !isStories ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]' : 'border border-[#064E3B]/15 dark:border-white/12'
              }`}
            >
              Barcha galereyalar
            </button>
            <button
              type="button"
              onClick={() => onNavigatePath('/media/photo-stories')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                isStories ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]' : 'border border-[#064E3B]/15 dark:border-white/12'
              }`}
            >
              Rasmli maqolalar
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#526B62]">Foto galereyalar topilmadi.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
          {items.map((gal) => (
            <article
              key={gal.id}
              onClick={() => onNavigatePath(`/media/gallery/${gal.slug}`)}
              className="group cursor-pointer space-y-3"
            >
              <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#0B2E24]">
                <EditorialImage
                  src={gal.coverImage}
                  alt={gal.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/65 text-white text-xs font-mono-numbers inline-flex items-center gap-1.5">
                  <Images className="w-3.5 h-3.5 text-[#E6D5A7]" />
                  {gal.photos?.length || 0} surat
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-[#526B62] dark:text-[#8FA69D] font-mono-numbers">
                  {formatEditorialDate(gal.publishedAt, locale)}
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors">
                  {localizeEditorialField(gal.title, locale, gal.translations?.[locale]?.title).text}
                </h2>
                <p className="text-sm text-[#49635B] dark:text-[#98AEA5]">
                  {localizeEditorialField(gal.subtitle, locale, gal.translations?.[locale]?.subtitle).text}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const GalleryDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [gallery, setGallery] = useState<EditorialGalleryItem | null>(null);
  const [related, setRelated] = useState<EditorialGalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .getGallery(slug)
      .then((res) => {
        if (!active) return;
        setGallery(res.gallery);
        setRelated(res.related || []);
        editorialApi.engage({ kind: 'gallery', action: 'view', idOrSlug: res.gallery.slug });
      })
      .catch(() => {
        if (active) setGallery(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (lightboxIdx === null || !gallery) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? null : (i + 1) % gallery.photos.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) => (i === null ? null : (i - 1 + gallery.photos.length) % gallery.photos.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, gallery]);

  useDocumentSeo({
    title: gallery ? `${gallery.title} — Foto Galereya | ASAKA ZIYO` : 'Foto Galereya — ASAKA ZIYO',
    description: gallery?.subtitle || 'ASAKA ZIYO hujjatli foto galereyasi.',
    canonicalPath: `/media/gallery/${slug}`,
    ogImage: gallery?.coverImage,
  });

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (!gallery) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-[#526B62]">Galereya topilmadi.</p>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/gallery')}
          className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
        >
          Galereyaga qaytish
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex items-center justify-between gap-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Foto galereya', locale), path: '/media/gallery' },
            { label: gallery.title },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/gallery')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Barcha galereyalar</span>
        </button>
      </div>

      <header className="space-y-3 max-w-3xl">
        <p className="text-xs font-mono-numbers text-[#526B62] dark:text-[#8FA69D]">
          {formatEditorialDate(gallery.publishedAt, locale)} · {gallery.photos.length} ta surat
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
          {localizeEditorialField(gallery.title, locale, gallery.translations?.[locale]?.title).text}
        </h1>
        <p className="text-base text-[#3D574F] dark:text-[#A9BDB5]">
          {localizeEditorialField(gallery.subtitle, locale, gallery.translations?.[locale]?.subtitle).text}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {gallery.photos.map((photo, idx) => (
          <figure key={photo.id} className="space-y-2.5 group">
            <button
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-[#0B2E24] cursor-pointer block"
            >
              <EditorialImage
                src={photo.imageUrl}
                alt={photo.altText || photo.caption}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
              />
              <span className="absolute top-3 right-3 p-2 rounded-lg bg-black/55 text-white opacity-80 group-hover:opacity-100">
                <Maximize2 className="w-4 h-4" />
              </span>
            </button>
            <figcaption className="flex flex-wrap justify-between gap-2 text-xs text-[#49635B] dark:text-[#98AEA5]">
              <span>{photo.caption}</span>
              {photo.credit && <span className="opacity-75">Foto: {photo.credit}</span>}
            </figcaption>
          </figure>
        ))}
      </div>

      {related.length > 0 && (
        <section className="pt-8 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            Boshqa fotoreportajlar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigatePath(`/media/gallery/${item.slug}`)}
                className="text-left p-4 rounded-xl border border-[#064E3B]/12 dark:border-white/[0.08] hover:border-[#064E3B]/35 cursor-pointer"
              >
                <p className="text-xs font-mono-numbers text-[#526B62]">{item.photos.length} surat</p>
                <p className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] mt-1">
                  {item.title}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxIdx !== null && gallery.photos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-black/95 text-white flex flex-col justify-between p-4 sm:p-8"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono-numbers text-white/75">
              {lightboxIdx + 1} / {gallery.photos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Yopish"
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="relative flex-1 flex items-center justify-center my-4">
            {gallery.photos.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx - 1 + gallery.photos.length) % gallery.photos.length)}
                aria-label="Oldingi"
                className="absolute left-0 sm:left-4 p-3 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}
            <img
              src={gallery.photos[lightboxIdx].imageUrl}
              alt={gallery.photos[lightboxIdx].altText}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] max-w-[88vw] object-contain rounded-xl"
            />
            {gallery.photos.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % gallery.photos.length)}
                aria-label="Keyingi"
                className="absolute right-0 sm:right-4 p-3 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>
          <div className="text-center max-w-2xl mx-auto space-y-1">
            <p className="text-sm text-white/95">{gallery.photos[lightboxIdx].caption}</p>
            {gallery.photos[lightboxIdx].credit && (
              <p className="text-xs text-white/60">Foto: {gallery.photos[lightboxIdx].credit}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
