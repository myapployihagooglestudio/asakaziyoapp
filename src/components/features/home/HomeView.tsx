import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import {
  Ayah,
  HadithItem,
  NavigationTab,
  PrayerSchedule,
  SupportedLocale,
  Article,
  AnnouncementItem,
  NewsItem,
  FavoriteItem,
  QuranReciter,
  MosqueEventItem,
} from '../../../types';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';
import { GeometricPattern } from '../../ui/GeometricPattern';
import {
  AnimatedProgressRing,
  AudioWaveformBars,
  ScrollReveal,
  PREMIUM_EASE,
} from '../../ui/MotionPrimitives';
import {
  InlineMeta,
  ProgressTrack,
  SectionHeader,
  SegmentedControl,
} from '../../ui/DesignSystemPrimitives';
import { triggerTactileHaptic } from '../../../utils/motionSystem';
import { resolveAsakaDateContext } from '../../../../telegram/services/dateCalendarService';
import { toNewUzbekAlphabet } from '../../../utils/newUzbekAlphabet';
import {
  getNextPrayerCalculation,
  timeStringToSeconds,
  getCurrentTashkentSeconds,
} from '../../../utils/prayerTimeUtils';
import {
  getActiveDailyBundle,
  getDailyBundleForDate,
  getDailyArchiveBundles,
  DailyIslamicBundle,
} from '../../../data/dailyContentData';
import {
  getStoredBroadcastNotifications,
  getStoredArticles,
  getStoredAnnouncements,
  getStoredNews,
  getStoredMosqueEvents,
  getStoredQuranProgress,
  subscribeToDatabase,
  isPubliclyPublished,
} from '../../../utils/databaseService';
import {
  toggleAdhanAudio,
  subscribeToAdhanPlayerState,
  ADHAN_TRACKS,
} from '../../../utils/notificationService';
import {
  SURAHS_LIST,
  getActiveQuranReciters,
  getReciterSurahAudioUrl,
} from '../../../data/quranData';
import {
  Clock,
  BookOpen,
  Sparkles,
  ArrowRight,
  Bookmark,
  Volume2,
  Calendar,
  Smartphone,
  Bell,
  History,
  CheckCircle2,
  Compass,
  Play,
  Pause,
  Headphones,
  Megaphone,
  Newspaper,
  Bot,
  Tv,
  MapPin,
  Flame,
  LayoutGrid,
  RotateCcw,
  CalendarDays,
  ScrollText,
} from 'lucide-react';

interface HomeViewProps {
  prayerSchedule: PrayerSchedule;
  dailyAyah: Ayah;
  dailyHadith: HadithItem;
  favorites?: FavoriteItem[];
  onNavigate: (tab: NavigationTab) => void;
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
  onOpenInstallModal?: () => void;
  onOpenTvMode?: () => void;
}

type WisdomTab = 'ayah' | 'hadith' | 'dhikr';
type CommunityTab = 'announcements' | 'news' | 'events' | 'favorites';

const FIVE_PRAYERS: Array<{ key: 'bomdod' | 'peshin' | 'asr' | 'shom' | 'xufton'; label: string }> = [
  { key: 'bomdod', label: 'Bomdod' },
  { key: 'peshin', label: 'Peshin' },
  { key: 'asr', label: 'Asr' },
  { key: 'shom', label: 'Shom' },
  { key: 'xufton', label: 'Xufton' },
];

export const HomeView: React.FC<HomeViewProps> = ({
  prayerSchedule,
  favorites = [],
  onNavigate,
  onToggleFavorite,
  isFavorited,
  onOpenInstallModal,
  onOpenTvMode,
}) => {
  const { t, i18n } = useTranslation(['home', 'common', 'prayer', 'quran', 'hadith']);
  const currentLocale = (i18n.language as SupportedLocale) || 'uz-Latn';

  const formatLocalized = (text: string) =>
    currentLocale === 'uz-Latn-new' ? toNewUzbekAlphabet(text) : text;

  const [currentDateStr, setCurrentDateStr] = useState<string>('');
  const [clockDisplay, setClockDisplay] = useState<string>('--:--');
  const [wisdomTab, setWisdomTab] = useState<WisdomTab>('ayah');
  const [communityTab, setCommunityTab] = useState<CommunityTab>('announcements');
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);

  // Audio states
  const [playingAudio, setPlayingAudio] = useState(false);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);
  const [availableReciters, setAvailableReciters] = useState<QuranReciter[]>(() =>
    getActiveQuranReciters(),
  );
  const [featuredReciterId, setFeaturedReciterId] = useState<string>(
    () => getActiveQuranReciters()[0]?.id || 'mishary',
  );
  const [featuredSurahNum, setFeaturedSurahNum] = useState<number>(1);
  const [isRecitationPlaying, setIsRecitationPlaying] = useState(false);
  const [recitationAudioEl, setRecitationAudioEl] = useState<HTMLAudioElement | null>(null);
  const [isAdhanPreviewPlaying, setIsAdhanPreviewPlaying] = useState(false);

  // Live daily & prayer context
  const [dailyBundle, setDailyBundle] = useState<DailyIslamicBundle>(() => getActiveDailyBundle());
  const [liveDateContext, setLiveDateContext] = useState(() =>
    resolveAsakaDateContext(new Date(), currentLocale),
  );
  const [nextPrayerInfo, setNextPrayerInfo] = useState(() =>
    getNextPrayerCalculation(prayerSchedule.times),
  );

  // Real Firestore / database-synced content
  const [notifications, setNotifications] = useState(() => getStoredBroadcastNotifications());
  const [articles, setArticles] = useState<Article[]>(() => getStoredArticles());
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(() =>
    getStoredAnnouncements().filter(isPubliclyPublished),
  );
  const [newsList, setNewsList] = useState<NewsItem[]>(() =>
    getStoredNews().filter(isPubliclyPublished),
  );
  const [mosqueEvents, setMosqueEvents] = useState<MosqueEventItem[]>(() =>
    getStoredMosqueEvents().filter((e) => e.isPublished !== false),
  );
  const [quranProgress] = useState(() => getStoredQuranProgress());
  const [homeTasbihCount, setHomeTasbihCount] = useState<number>(0);

  // 5-Prayer daily completion tracker
  const [completedPrayers, setCompletedPrayers] = useState<Record<string, boolean>>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('asaka_ziyo_completed_prayers_date');
        if (saved) {
          const parsed = JSON.parse(saved);
          return parsed.prayers || {};
        }
      }
    } catch {
      // ignore
    }
    return { bomdod: false, peshin: false, asr: false, shom: false, xufton: false };
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(
          'asaka_ziyo_completed_prayers_date',
          JSON.stringify({ prayers: completedPrayers }),
        );
      }
    } catch {
      // ignore
    }
  }, [completedPrayers]);

  useEffect(() => {
    const refreshLiveContent = () => {
      setArticles(getStoredArticles());
      setNotifications(getStoredBroadcastNotifications());
      setAnnouncements(getStoredAnnouncements().filter(isPubliclyPublished));
      setNewsList(getStoredNews().filter(isPubliclyPublished));
      setMosqueEvents(getStoredMosqueEvents().filter((e) => e.isPublished !== false));
      setAvailableReciters(getActiveQuranReciters());
    };

    const unsubscribe = subscribeToDatabase(() => {
      refreshLiveContent();
    });

    window.addEventListener('asaka_ziyo_db_updated', refreshLiveContent);
    const unsubAdhan = subscribeToAdhanPlayerState((state) => {
      setIsAdhanPreviewPlaying(state.isPlaying);
    });

    return () => {
      unsubscribe();
      unsubAdhan();
      window.removeEventListener('asaka_ziyo_db_updated', refreshLiveContent);
    };
  }, []);

  // Cleanup inline audio elements on unmount
  useEffect(() => {
    return () => {
      try {
        audioElement?.pause();
        recitationAudioEl?.pause();
      } catch {
        // ignore
      }
    };
  }, [audioElement, recitationAudioEl]);

  // Live Tashkent clock + prayer countdown
  useEffect(() => {
    const tick = () => {
      try {
        const now = new Date();
        const tashkentDateKey = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
        if (tashkentDateKey !== currentDateStr) {
          setCurrentDateStr(tashkentDateKey);
          setDailyBundle(getDailyBundleForDate(tashkentDateKey));
        }
        setLiveDateContext(resolveAsakaDateContext(now, currentLocale));
        setClockDisplay(
          now.toLocaleTimeString('uz-UZ', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Tashkent',
            hour12: false,
          }),
        );
        setNextPrayerInfo(getNextPrayerCalculation(prayerSchedule.times));
      } catch {
        setClockDisplay(new Date().toTimeString().slice(0, 5));
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [currentDateStr, currentLocale, prayerSchedule.times]);

  // Prayer countdown ring percent
  let prayerRingPercent = 65;
  try {
    const { totalSeconds } = getCurrentTashkentSeconds();
    if (nextPrayerInfo.currentPrayer && nextPrayerInfo.nextPrayer) {
      const curSec = timeStringToSeconds(nextPrayerInfo.currentPrayer.time);
      const nxtSec = timeStringToSeconds(nextPrayerInfo.nextPrayer.time);
      if (nxtSec > curSec) {
        prayerRingPercent = Math.min(100, Math.max(8, ((totalSeconds - curSec) / (nxtSec - curSec)) * 100));
      }
    }
  } catch {
    // fallback
  }

  const unreadNotifs = notifications.filter((n) => !n.read);
  const publishedArticles = articles.filter((a) => isPubliclyPublished(a));
  const leadArticle = publishedArticles.find((a) => a.isFeatured) || publishedArticles[0];
  const secondaryArticles = publishedArticles
    .filter((a) => a.id !== leadArticle?.id)
    .slice(0, 2);

  const completedCount = FIVE_PRAYERS.filter((p) => Boolean(completedPrayers[p.key])).length;

  const togglePrayerCompleted = (key: string) => {
    triggerTactileHaptic(8);
    setCompletedPrayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePlayAyahAudio = (url?: string) => {
    if (!url) return;
    if (playingAudio && audioElement) {
      try {
        audioElement.pause();
      } catch {
        // ignore
      }
      setPlayingAudio(false);
      return;
    }
    try {
      const audio = new Audio(url);
      audio.onended = () => setPlayingAudio(false);
      audio.onerror = () => setPlayingAudio(false);
      audio.play().catch(() => setPlayingAudio(false));
      setAudioElement(audio);
      setPlayingAudio(true);
    } catch {
      setPlayingAudio(false);
    }
  };

  const handleToggleFeaturedRecitation = () => {
    triggerTactileHaptic(8);
    if (isRecitationPlaying && recitationAudioEl) {
      try {
        recitationAudioEl.pause();
      } catch {
        // ignore
      }
      setIsRecitationPlaying(false);
      return;
    }
    try {
      const url = getReciterSurahAudioUrl(featuredReciterId, featuredSurahNum);
      const audio = new Audio(url);
      audio.onended = () => setIsRecitationPlaying(false);
      audio.onerror = () => setIsRecitationPlaying(false);
      audio.play().catch(() => setIsRecitationPlaying(false));
      setRecitationAudioEl(audio);
      setIsRecitationPlaying(true);
    } catch {
      setIsRecitationPlaying(false);
    }
  };

  const ayahTranslation =
    dailyBundle.ayah.translations?.[currentLocale]?.text ||
    formatLocalized(dailyBundle.ayah.translationUz);
  const hadithTranslation = formatLocalized(dailyBundle.hadith.translationUz);
  const dhikrTranslation = formatLocalized(dailyBundle.dhikr.translationUz);

  const activeReciter =
    availableReciters.find((r) => r.id === featuredReciterId) || availableReciters[0];
  const activeSurah = SURAHS_LIST.find((s) => s.number === featuredSurahNum) || SURAHS_LIST[0];
  const lastReadSurah =
    SURAHS_LIST.find((s) => s.number === (quranProgress?.lastReadSurah || 1)) || SURAHS_LIST[0];

  const tasbihCycle = homeTasbihCount % 33;
  const tasbihRingPct = tasbihCycle === 0 && homeTasbihCount > 0 ? 100 : (tasbihCycle / 33) * 100;

  return (
    <div className="space-y-8 sm:space-y-10 pb-8 max-w-7xl mx-auto">
      {/* 1. UNREAD BROADCAST RIBBON (Conditional) */}
      {unreadNotifs.length > 0 && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: PREMIUM_EASE }}
          onClick={() => {
            triggerTactileHaptic(6);
            onNavigate('notifications');
          }}
          className="w-full p-3.5 sm:px-5 rounded-2xl az-surface-elevated border border-[#C8A85E]/38 text-left flex items-center justify-between gap-3 cursor-pointer hover:border-[#C8A85E] transition-colors group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#064E3B] dark:bg-[#C8A85E]/20 flex items-center justify-center text-[#F7F4EC] dark:text-[#DFC37E] shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm truncate">
              <span className="font-bold text-[#064E3B] dark:text-[#DFC37E] tabular-nums">
                {unreadNotifs.length} ta yangi xabar:{' '}
              </span>
              <span className="text-[#2D4A41] dark:text-[#D4DDD8]">{unreadNotifs[0].title}</span>
            </div>
          </div>
          <span className="text-xs text-[#064E3B] dark:text-[#DFC37E] font-bold group-hover:translate-x-0.5 transition-transform shrink-0">
            Koʻrish →
          </span>
        </motion.button>
      )}

      {/* 2. SPIRITUAL SANCTUARY HERO (Zero WebGL bloat — Instant LCP) */}
      <section className="relative rounded-[28px] overflow-hidden border border-white/[0.12] bg-[#04110D] text-[#F7F4EC] shadow-[0_26px_70px_-24px_rgba(2,10,7,0.75)]">
        <img
          src="/images/asaka_islamic_architecture_1793634657962.jpg"
          alt="Asaka «MuhammadSolih Hoji» Jomeʼ Masjidi"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.16] mix-blend-luminosity scale-[1.02] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#030A07]/96 via-[#061B14]/88 to-[#0B2D22]/78 pointer-events-none"
        />
        <GeometricPattern opacity={0.035} />

        <div className="relative z-10 px-5 sm:px-8 lg:px-10 py-7 sm:py-9 lg:py-11 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-center">
          {/* Left 7 Columns: Context, Headline, Primary Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[#A5BDB4]">
              <span className="inline-flex items-center gap-2 text-[#F7F4EC] font-semibold">
                <img
                  src="/assets/aistudio/IMG_20261114_084331_924_8f6ccba1.jpg"
                  alt="ASAKA ZIYO"
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-white/25"
                />
                <span>«MuhammadSolih Hoji» Jomeʼ Masjidi</span>
              </span>
              <span aria-hidden="true" className="opacity-35">·</span>
              <span>{liveDateContext.gregorian.formatted}</span>
              <span aria-hidden="true" className="opacity-35">·</span>
              <span className="text-[#DFC37E] font-medium">{liveDateContext.hijri.formatted}</span>
            </div>

            <div className="space-y-2.5">
              <h1 className="az-type-hero text-[#F7F4EC]">
                {t('home:heroTitle', 'Ilm, Zikr va Ibodat Maskani')}
              </h1>
              <p className="az-type-body text-[#BBD0C8] max-w-xl">
                {t(
                  'home:heroSubtitle',
                  'Asaka shahri namoz vaqtlari, Qurʼoni Karim mushafi va 114 sura tilovatlari, sahih hadislar hamda masjid hayoti bir ilovada.',
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                variant="champagne"
                size="md"
                onClick={() => onNavigate('quran')}
              >
                <BookOpen className="w-4 h-4" />
                <span>{t('common:quran', 'Qurʼoni Karim')}</span>
              </Button>
              <Button
                variant="outline"
                size="md"
                onClick={() => onNavigate('prayer')}
                className="!border-white/20 !text-[#F7F4EC] hover:!bg-white/10"
              >
                <Clock className="w-4 h-4 text-[#DFC37E]" />
                <span>Namoz vaqtlari</span>
              </Button>
              <button
                type="button"
                onClick={() => onNavigate('mosques')}
                className="min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold text-[#BBD0C8] hover:text-[#F7F4EC] hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#DFC37E]" />
                <span className="font-mono-numbers">
                  Qibla {prayerSchedule.qiblaAngleDeg || 241}°
                </span>
              </button>
            </div>
          </div>

          {/* Right 5 Columns: Live Next-Prayer Countdown Sanctuary Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-[24px] bg-[#040E0A]/78 backdrop-blur-xl border border-white/[0.12] p-5 sm:p-6 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] space-y-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#9AB3AA]">
                <span className="uppercase tracking-[0.12em] font-semibold text-emerald-300">
                  Asaka · Keyingi namoz
                </span>
                <span className="font-mono-numbers text-[#DFC37E] font-semibold">
                  {clockDisplay} · UTC+5
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-2xl sm:text-3xl font-display font-extrabold text-[#F7F4EC] tracking-tight truncate">
                    {nextPrayerInfo.nextPrayer
                      ? t(`prayer:${nextPrayerInfo.nextPrayer.key}`, nextPrayerInfo.nextPrayer.nameUz)
                      : 'Bomdod'}
                  </div>
                  <div className="font-mono-numbers text-2xl sm:text-3xl font-bold text-[#DFC37E] tabular-nums">
                    {nextPrayerInfo.countdownText}
                  </div>
                  <div className="text-xs text-[#9AB3AA]">
                    Azon vaqti:{' '}
                    <span className="font-mono-numbers font-bold text-[#F7F4EC]">
                      {nextPrayerInfo.nextPrayer?.time || '--:--'}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  <AnimatedProgressRing
                    progress={prayerRingPercent}
                    size={84}
                    strokeWidth={6}
                    trackClassName="stroke-white/15"
                    strokeColor="#DFC37E"
                  >
                    <span className="font-mono-numbers text-xs font-bold text-[#F7F4EC]">
                      {Math.round(prayerRingPercent)}%
                    </span>
                  </AnimatedProgressRing>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.09] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileHaptic(8);
                    const defaultTrack = ADHAN_TRACKS[0];
                    if (defaultTrack) {
                      toggleAdhanAudio(defaultTrack.id);
                    }
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#F7F4EC] inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#DFC37E]" />
                  <span>{isAdhanPreviewPlaying ? 'Azonni toʻxtatish' : 'Azon tinglash'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('prayer')}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#DFC37E] hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Toʻliq jadval</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. ULTRA-READABLE PRAYER STRIP + 5-PRAYER DAILY TRACKER */}
      <ScrollReveal>
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="az-type-h4 text-[#091813] dark:text-[#F7F4EC]">
                Bugungi namoz vaqtlari
              </h2>
              <InlineMeta
                items={[
                  prayerSchedule.location || 'Asaka',
                  `${completedCount}/5 namoz belgilandi`,
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('prayer_journal')}
              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#064E3B] dark:text-[#34D399] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              Namoz kundaligi →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {prayerSchedule.times.slice(0, 6).map((slot) => {
              const isNext = nextPrayerInfo.nextPrayer?.key === slot.key;
              const isTrackable = FIVE_PRAYERS.some((p) => p.key === slot.key);
              const isDone = Boolean(completedPrayers[slot.key]);

              return (
                <div
                  key={slot.key}
                  className={`rounded-2xl p-3.5 border transition-colors ${
                    isNext
                      ? 'bg-[#064E3B] text-[#F7F4EC] border-[#064E3B] dark:bg-[#102B22] dark:border-[#C8A85E]/55'
                      : 'bg-[#FAF8F2] dark:bg-[#0B1512] border-[#064E3B]/10 dark:border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isNext ? 'text-emerald-200' : 'text-[#4B665D] dark:text-[#9AB0A7]'
                      }`}
                    >
                      {t(`prayer:${slot.key}`, slot.nameUz)}
                    </span>
                    {isTrackable && (
                      <button
                        type="button"
                        onClick={() => togglePrayerCompleted(slot.key)}
                        aria-label={`${slot.nameUz} namozini belgilash`}
                        aria-pressed={isDone}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : isNext
                            ? 'bg-white/12 text-white/75 hover:bg-white/20'
                            : 'bg-[#064E3B]/8 dark:bg-white/[0.06] text-[#5F776F] hover:text-[#064E3B] dark:hover:text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div
                    className={`mt-1.5 font-mono-numbers text-xl font-bold tabular-nums ${
                      isNext ? 'text-[#DFC37E]' : 'text-[#091813] dark:text-[#F7F4EC]'
                    }`}
                  >
                    {slot.time}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </ScrollReveal>

      {/* 4. ADAPTIVE 12-COLUMN BENTO GRID — DAILY WISDOM, QURAN & TASBIH */}
      <ScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Progressive-Disclosure Daily Wisdom (Ayah / Hadith / Dhikr) */}
          <Card ornamental className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl<WisdomTab>
                  activeId={wisdomTab}
                  onChange={setWisdomTab}
                  ariaLabel="Kunlik ilm tanlovi"
                  options={[
                    { id: 'ayah', label: 'Kun oyati', icon: <BookOpen className="w-3.5 h-3.5" /> },
                    { id: 'hadith', label: 'Kun hadisi', icon: <ScrollText className="w-3.5 h-3.5" /> },
                    { id: 'dhikr', label: 'Kun zikri', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setIsArchiveModalOpen(true)}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#4B665D] dark:text-[#9AB0A7] hover:text-[#064E3B] dark:hover:text-[#F7F4EC] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Arxiv</span>
                </button>
              </div>

              {wisdomTab === 'ayah' && (
                <div className="space-y-4">
                  <div
                    dir="rtl"
                    className="font-arabic text-2xl sm:text-[28px] text-right text-[#091813] dark:text-[#F7F4EC] leading-[2.25] p-4 sm:p-5 rounded-2xl bg-[#FAF8F2] dark:bg-[#071410] border border-[#064E3B]/10 dark:border-white/[0.07]"
                  >
                    {dailyBundle.ayah.textAr}
                  </div>
                  <p className="az-type-body-lg text-[#1F3A32] dark:text-[#D9E2DE]">
                    «{ayahTranslation}»
                  </p>
                  <InlineMeta
                    items={[
                      `${dailyBundle.ayah.surahNameUz} surasi`,
                      `${dailyBundle.ayah.numberInSurah}-oyat`,
                    ]}
                  />
                </div>
              )}

              {wisdomTab === 'hadith' && (
                <div className="space-y-4">
                  {dailyBundle.hadith.textAr && (
                    <div
                      dir="rtl"
                      className="font-arabic text-xl sm:text-2xl text-right text-[#091813] dark:text-[#F7F4EC] leading-[2.2] p-4 sm:p-5 rounded-2xl bg-[#FAF8F2] dark:bg-[#071410] border border-[#064E3B]/10 dark:border-white/[0.07]"
                    >
                      {dailyBundle.hadith.textAr}
                    </div>
                  )}
                  <p className="az-type-body-lg text-[#1F3A32] dark:text-[#D9E2DE]">
                    «{hadithTranslation}»
                  </p>
                  <InlineMeta
                    items={[dailyBundle.hadith.narratorUz, dailyBundle.hadith.reference]}
                  />
                </div>
              )}

              {wisdomTab === 'dhikr' && (
                <div className="space-y-4">
                  <div
                    dir="rtl"
                    className="font-arabic text-2xl sm:text-[28px] text-right text-[#091813] dark:text-[#F7F4EC] leading-[2.25] p-4 sm:p-5 rounded-2xl bg-[#FAF8F2] dark:bg-[#071410] border border-[#064E3B]/10 dark:border-white/[0.07]"
                  >
                    {dailyBundle.dhikr.textAr}
                  </div>
                  {dailyBundle.dhikr.transliterationUz && (
                    <p className="text-sm font-semibold text-[#064E3B] dark:text-[#34D399]">
                      {dailyBundle.dhikr.transliterationUz}
                    </p>
                  )}
                  <p className="az-type-body text-[#2D4A41] dark:text-[#C4D6CF]">
                    {dhikrTranslation}
                  </p>
                </div>
              )}
            </div>

            {/* Action footer */}
            <div className="pt-4 border-t border-[#064E3B]/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {wisdomTab === 'ayah' && dailyBundle.ayah.audioUrl && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePlayAyahAudio(dailyBundle.ayah.audioUrl)}
                  >
                    {playingAudio ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{playingAudio ? 'Toʻxtatish' : 'Tinglash'}</span>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (wisdomTab === 'ayah') {
                      onToggleFavorite({
                        id: dailyBundle.ayah.id,
                        type: 'ayah',
                        title: `${dailyBundle.ayah.surahNameUz} (${dailyBundle.ayah.numberInSurah}-oyat)`,
                        subtitle: 'Kun oyati',
                        snippet: ayahTranslation,
                        routeTab: 'quran',
                        routeId: String(dailyBundle.ayah.surahNumber),
                      });
                    } else if (wisdomTab === 'hadith') {
                      onToggleFavorite({
                        id: dailyBundle.hadith.id,
                        type: 'hadith',
                        title: dailyBundle.hadith.reference,
                        subtitle: dailyBundle.hadith.narratorUz,
                        snippet: hadithTranslation,
                        routeTab: 'hadith',
                        routeId: dailyBundle.hadith.id,
                      });
                    } else {
                      onToggleFavorite({
                        id: dailyBundle.dhikr.id,
                        type: 'dhikr',
                        title: dailyBundle.dhikr.titleUz || 'Kun zikri',
                        subtitle: 'Zikr va duolar',
                        snippet: dhikrTranslation,
                        routeTab: 'dhikr',
                        routeId: dailyBundle.dhikr.id,
                      });
                    }
                  }}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      isFavorited(
                        wisdomTab === 'ayah'
                          ? dailyBundle.ayah.id
                          : wisdomTab === 'hadith'
                          ? dailyBundle.hadith.id
                          : dailyBundle.dhikr.id,
                      )
                        ? 'fill-[#C8A85E] text-[#C8A85E]'
                        : ''
                    }`}
                  />
                  <span>Saqlash</span>
                </Button>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    wisdomTab === 'ayah' ? 'quran' : wisdomTab === 'hadith' ? 'hadith' : 'dhikr',
                  )
                }
                className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#064E3B] dark:text-[#DFC37E] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>
                  {wisdomTab === 'ayah'
                    ? 'Mushafni ochish'
                    : wisdomTab === 'hadith'
                    ? 'Barcha hadislar'
                    : 'Zikrlar boʻlimi'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </Card>

          {/* Right 5 cols: Quran Continuation + Interactive Tactile Tasbih */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Quran Continuation */}
            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="az-type-overline text-[#064E3B] dark:text-[#34D399] uppercase">
                    Qurʼon mutolaasi
                  </div>
                  <h3 className="az-type-h3 text-[#091813] dark:text-[#F7F4EC] truncate">
                    {lastReadSurah.number}. {lastReadSurah.nameUz}
                  </h3>
                  <InlineMeta
                    items={[
                      `${lastReadSurah.numberOfAyahs} oyat`,
                      quranProgress?.lastReadAyah
                        ? `${quranProgress.lastReadAyah}-oyatda toʻxtagansiz`
                        : 'Oʻqishni boshlang',
                    ]}
                  />
                </div>
                <div className="font-arabic text-2xl text-[#C8A85E] shrink-0" dir="rtl">
                  {lastReadSurah.nameAr}
                </div>
              </div>

              <ProgressTrack
                value={quranProgress?.lastReadAyah || 1}
                max={lastReadSurah.numberOfAyahs || 7}
                label="Sura oʻqish jarayoni"
                accent="emerald"
              />

              <div className="grid grid-cols-2 gap-2">
                <Button variant="primary" size="sm" onClick={() => onNavigate('quran')}>
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Davom ettirish</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('hifz_istiqomat')}>
                  <Flame className="w-3.5 h-3.5 text-[#C8A85E]" />
                  <span>Hifz & Murojaʼa</span>
                </Button>
              </div>
            </Card>

            {/* Tactile Digital Tasbih */}
            <Card className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="az-type-overline text-[#8A6B2D] dark:text-[#DFC37E] uppercase">
                    Tezkor tasbeh
                  </div>
                  <h3 className="az-type-h4 text-[#091813] dark:text-[#F7F4EC]">
                    Subhanalloh · Alhamdulillah
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileHaptic(6);
                    setHomeTasbihCount(0);
                  }}
                  aria-label="Tasbehni nolga qaytarish"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#546D65] hover:text-[#091813] dark:text-[#9AB0A7] dark:hover:text-white hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileHaptic(12);
                    setHomeTasbihCount((c) => c + 1);
                  }}
                  className="flex-1 min-h-[68px] rounded-2xl bg-[#064E3B] hover:bg-[#053E2F] dark:bg-[#102B22] dark:hover:bg-[#15372C] border border-emerald-400/25 text-[#F7F4EC] px-5 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="text-left">
                    <div className="text-xs text-emerald-200/85">Bosing · Zikr sanash</div>
                    <div className="font-mono-numbers text-2xl font-extrabold tabular-nums">
                      {homeTasbihCount}
                    </div>
                  </div>
                  <AnimatedProgressRing
                    progress={tasbihRingPct}
                    size={50}
                    strokeWidth={4.5}
                    trackClassName="stroke-white/20"
                    strokeColor="#DFC37E"
                  >
                    <span className="font-mono-numbers text-[11px] font-bold text-[#DFC37E]">
                      {tasbihCycle}/33
                    </span>
                  </AnimatedProgressRing>
                </button>
              </div>
            </Card>
          </div>
        </div>
      </ScrollReveal>

      {/* 5. BENTO ROW 2 — QURAN AUDIO MINI-STUDIO + QUICK SERVICES */}
      <ScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Audio Studio (7 cols) */}
          <Card variant="emerald" className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="az-type-overline text-[#DFC37E] uppercase">
                  Qurʼon Audio Studiya · 114 sura
                </div>
                <h2 className="az-type-h3 text-[#F7F4EC]">
                  {activeSurah.number}. {activeSurah.nameUz}
                </h2>
                <div className="text-xs text-[#9BB4AB]">
                  {activeReciter?.name || 'Mashhur Qori'} · MP3 Tilovat
                </div>
              </div>
              <AudioWaveformBars
                isPlaying={isRecitationPlaying}
                barCount={5}
                className="h-5"
                barClassName="bg-[#DFC37E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={featuredReciterId}
                onChange={(e) => {
                  setFeaturedReciterId(e.target.value);
                  if (isRecitationPlaying && recitationAudioEl) {
                    recitationAudioEl.pause();
                    setIsRecitationPlaying(false);
                  }
                }}
                aria-label="Qori tanlash"
                className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-[#F7F4EC] focus:outline-none focus:border-[#DFC37E] cursor-pointer"
              >
                {availableReciters.map((reciter) => (
                  <option key={reciter.id} value={reciter.id} className="bg-[#061510] text-white">
                    {reciter.name}
                  </option>
                ))}
              </select>

              <select
                value={featuredSurahNum}
                onChange={(e) => {
                  setFeaturedSurahNum(Number(e.target.value));
                  if (isRecitationPlaying && recitationAudioEl) {
                    recitationAudioEl.pause();
                    setIsRecitationPlaying(false);
                  }
                }}
                aria-label="Sura tanlash"
                className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-[#F7F4EC] focus:outline-none focus:border-[#DFC37E] cursor-pointer"
              >
                {SURAHS_LIST.map((surah) => (
                  <option key={surah.number} value={surah.number} className="bg-[#061510] text-white">
                    {surah.number}. {surah.nameUz}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <Button variant="champagne" size="sm" onClick={handleToggleFeaturedRecitation}>
                {isRecitationPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>{isRecitationPlaying ? 'Toʻxtatish' : 'Tilovatni tinglash'}</span>
              </Button>
              <button
                type="button"
                onClick={() => onNavigate('quran')}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#DFC37E] hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Toʻliq audio kutubxona →</span>
              </button>
            </div>
          </Card>

          {/* Smart Services Cluster (5 cols) */}
          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="az-type-overline text-[#064E3B] dark:text-[#34D399] uppercase">
                Tezkor xizmatlar
              </div>
              <h3 className="az-type-h4 text-[#091813] dark:text-[#F7F4EC] mt-0.5">
                Kundalik yordamchilar
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  tab: 'ai_assistant' as NavigationTab,
                  title: 'AI Ustoz',
                  desc: 'Savol-javob va ilm',
                  icon: <Bot className="w-4 h-4" />,
                },
                {
                  tab: 'mosques' as NavigationTab,
                  title: 'Masjid & Qibla',
                  desc: 'Kompas va xarita',
                  icon: <MapPin className="w-4 h-4" />,
                },
                {
                  tab: 'calendar' as NavigationTab,
                  title: 'Hijriy taqvim',
                  desc: 'Muborak kunlar',
                  icon: <Calendar className="w-4 h-4" />,
                },
                {
                  tab: 'all_sections' as NavigationTab,
                  title: 'Barchasi',
                  desc: '30+ boʻlimlar',
                  icon: <LayoutGrid className="w-4 h-4" />,
                },
              ].map((tile) => (
                <button
                  key={tile.tab}
                  type="button"
                  onClick={() => {
                    triggerTactileHaptic(6);
                    onNavigate(tile.tab);
                  }}
                  className="group p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.08] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/40 text-left transition-colors cursor-pointer space-y-2"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#064E3B]/10 dark:bg-emerald-500/12 text-[#064E3B] dark:text-[#34D399] group-hover:bg-[#064E3B] group-hover:text-white dark:group-hover:bg-[#C8A85E] dark:group-hover:text-[#040B08] flex items-center justify-center transition-colors">
                    {tile.icon}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#091813] dark:text-[#F7F4EC]">
                      {tile.title}
                    </div>
                    <div className="text-[11px] text-[#546D65] dark:text-[#8FA69D] truncate">
                      {tile.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </ScrollReveal>

      {/* 6. EDITORIAL MAGAZINE & COMMUNITY STREAM (Progressive Disclosure) */}
      <ScrollReveal>
        <div className="space-y-4">
          <SectionHeader
            kicker="Medialar va jamoat"
            title="Ilmiy maqolalar va masjid hayoti"
            actionLabel="Media markaz"
            onAction={() => onNavigate('media_center')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Editorial Articles (7 cols) */}
            <Card className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              {leadArticle ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('articles')}
                    className="group w-full text-left space-y-3 cursor-pointer"
                  >
                    {leadArticle.featuredImage && (
                      <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden bg-[#071913]">
                        <img
                          src={leadArticle.featuredImage}
                          alt={leadArticle.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      </div>
                    )}
                    <InlineMeta
                      items={[
                        leadArticle.category || 'Ilmiy maqola',
                        leadArticle.author,
                        leadArticle.readTimeMinutes ? `${leadArticle.readTimeMinutes} daq` : undefined,
                      ]}
                    />
                    <h3 className="az-type-h3 text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#DFC37E] transition-colors">
                      {formatLocalized(leadArticle.title)}
                    </h3>
                    <p className="az-type-body-sm text-[#4B665D] dark:text-[#9AB0A7] line-clamp-2">
                      {formatLocalized(leadArticle.excerpt)}
                    </p>
                  </button>

                  {secondaryArticles.length > 0 && (
                    <div className="pt-4 border-t border-[#064E3B]/10 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {secondaryArticles.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => onNavigate('articles')}
                          className="text-left p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.07] hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1.5"
                        >
                          <InlineMeta items={[art.category || 'Maqola', art.author]} />
                          <div className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] line-clamp-2">
                            {formatLocalized(art.title)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC]">
                    Maqolalar boʻlimini koʻring
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('articles')}>
                    Maqolalarga oʻtish
                  </Button>
                </div>
              )}
            </Card>

            {/* Community Progressive-Disclosure Stream (5 cols) */}
            <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <SegmentedControl<CommunityTab>
                  activeId={communityTab}
                  onChange={setCommunityTab}
                  ariaLabel="Jamoat boʻlimlari"
                  options={[
                    { id: 'announcements', label: 'Eʼlonlar', count: announcements.length },
                    { id: 'news', label: 'Yangiliklar', count: newsList.length },
                    { id: 'events', label: 'Tadbirlar', count: mosqueEvents.length },
                    { id: 'favorites', label: 'Saqlangan', count: favorites.length },
                  ]}
                />

                <div className="space-y-2.5">
                  {communityTab === 'announcements' &&
                    (announcements.length > 0 ? (
                      announcements.slice(0, 4).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigate('announcements')}
                          className="w-full text-left p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.07] hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091813] dark:text-[#F7F4EC]">
                            <Megaphone className="w-3.5 h-3.5 text-[#C8A85E] shrink-0" />
                            <span className="truncate">{formatLocalized(item.title)}</span>
                          </div>
                          <p className="text-xs text-[#4B665D] dark:text-[#9AB0A7] line-clamp-2">
                            {formatLocalized(item.description)}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#546D65] dark:text-[#91A9A0] py-6 text-center">
                        Hozircha faol eʼlonlar yoʻq.
                      </p>
                    ))}

                  {communityTab === 'news' &&
                    (newsList.length > 0 ? (
                      newsList.slice(0, 4).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigate('news')}
                          className="w-full text-left p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.07] hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091813] dark:text-[#F7F4EC]">
                            <Newspaper className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="truncate">{formatLocalized(item.title)}</span>
                          </div>
                          <p className="text-xs text-[#4B665D] dark:text-[#9AB0A7] line-clamp-2">
                            {formatLocalized(item.summary)}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#546D65] dark:text-[#91A9A0] py-6 text-center">
                        Hozircha yangiliklar yoʻq.
                      </p>
                    ))}

                  {communityTab === 'events' &&
                    (mosqueEvents.length > 0 ? (
                      mosqueEvents.slice(0, 4).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onNavigate('mosque_events')}
                          className="w-full text-left p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.07] hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091813] dark:text-[#F7F4EC]">
                            <CalendarDays className="w-3.5 h-3.5 text-[#C8A85E] shrink-0" />
                            <span className="truncate">{formatLocalized(ev.title)}</span>
                          </div>
                          <InlineMeta items={[ev.date, ev.time, ev.location]} />
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#546D65] dark:text-[#91A9A0] py-6 text-center">
                        Rejalashtirilgan tadbirlar hozircha yoʻq.
                      </p>
                    ))}

                  {communityTab === 'favorites' &&
                    (favorites.length > 0 ? (
                      favorites.slice(0, 4).map((fav) => (
                        <button
                          key={fav.id}
                          type="button"
                          onClick={() => onNavigate(fav.routeTab)}
                          className="w-full text-left p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.07] hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="text-xs font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                            {fav.title}
                          </div>
                          <p className="text-xs text-[#4B665D] dark:text-[#9AB0A7] line-clamp-1">
                            {fav.snippet}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#546D65] dark:text-[#91A9A0] py-6 text-center">
                        Hozircha saqlangan materiallar yoʻq.
                      </p>
                    ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    communityTab === 'announcements'
                      ? 'announcements'
                      : communityTab === 'news'
                      ? 'news'
                      : communityTab === 'events'
                      ? 'mosque_events'
                      : 'favorites',
                  )
                }
                className="w-full min-h-[42px] rounded-xl bg-[#EFECE3] dark:bg-white/[0.06] hover:bg-[#E7E3D7] dark:hover:bg-white/[0.1] text-xs font-bold text-[#064E3B] dark:text-[#DFC37E] transition-colors cursor-pointer"
              >
                Barchasini koʻrish →
              </button>
            </Card>
          </div>
        </div>
      </ScrollReveal>

      {/* 7. COMPACT PWA & MASJID TV PLATFORM BAR */}
      {(onOpenInstallModal || onOpenTvMode) && (
        <ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {onOpenInstallModal && (
              <Card
                interactive
                onClick={onOpenInstallModal}
                className="p-4 sm:p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#050C09] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                      ASAKA ZIYO Ilovasini Oʻrnatish (PWA)
                    </div>
                    <div className="text-xs text-[#4B665D] dark:text-[#9AB0A7] truncate">
                      Oflayn namoz vaqtlari, Qurʼon matnlari va tezkor kirish
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#064E3B] dark:text-[#DFC37E] shrink-0" />
              </Card>
            )}

            {onOpenTvMode && (
              <Card
                interactive
                onClick={onOpenTvMode}
                className="p-4 sm:p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#071913] text-[#DFC37E] border border-[#C8A85E]/30 flex items-center justify-center shrink-0">
                    <Tv className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                      Masjid Jamoat Ekrani (Smart TV)
                    </div>
                    <div className="text-xs text-[#4B665D] dark:text-[#9AB0A7] truncate">
                      Katta ekranlar va masjid tablolari uchun 24/7 rejim
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#064E3B] dark:text-[#DFC37E] shrink-0" />
              </Card>
            )}
          </div>
        </ScrollReveal>
      )}

      {/* DAILY CONTENT ARCHIVE MODAL */}
      <Modal
        isOpen={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
        title="Kunlik ilm arxivi"
        subtitle="Soʻnggi kunlarning oyat, hadis va zikrlari"
        maxWidth="lg"
      >
        <div className="space-y-3">
          {getDailyArchiveBundles().slice(0, 7).map((entry) => (
            <div
              key={entry.dateKey}
              className="p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1512] border border-[#064E3B]/10 dark:border-white/[0.08] space-y-2"
            >
              <div className="text-xs font-mono-numbers font-bold text-[#064E3B] dark:text-[#DFC37E]">
                {entry.dateKey}
              </div>
              <div className="text-xs font-semibold text-[#091813] dark:text-[#F7F4EC]">
                {entry.ayah.surahNameUz} ({entry.ayah.numberInSurah}-oyat): «
                {formatLocalized(entry.ayah.translationUz)}»
              </div>
              <div className="text-xs text-[#4B665D] dark:text-[#9AB0A7]">
                Hadis: {formatLocalized(entry.hadith.translationUz)}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
