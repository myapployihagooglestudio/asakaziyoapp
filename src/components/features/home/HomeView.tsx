import React, { useEffect, useMemo, useState } from 'react';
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
  SegmentedControl,
} from '../../ui/DesignSystemPrimitives';
import {
  EditorialNewsRow,
  EditorialSectionTitle,
  EditorialStoryStrip,
  EditorialTimelineItem,
  SolarPrayerArc,
} from '../../ui/EditorialPortalPrimitives';
import { StoriesTray } from '../community/StoriesTray';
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
  editorialApi,
  EditorialOverviewResponse,
  formatEditorialDate,
  localizeCategoryName,
  localizeEditorialField,
  subscribeEditorialUpdates,
} from '../../../utils/editorialClient';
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
  Moon,
  Film,
  Eye,
} from 'lucide-react';

interface HomeViewProps {
  prayerSchedule: PrayerSchedule;
  dailyAyah: Ayah;
  dailyHadith: HadithItem;
  favorites?: FavoriteItem[];
  onNavigate: (tab: NavigationTab) => void;
  onNavigatePath?: (path: string) => void;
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
type CommunityTab = 'announcements' | 'events' | 'favorites';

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
  onNavigatePath,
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

  // Real Firestore / Editorial CMS / database-synced content
  const [editorialOverview, setEditorialOverview] = useState<EditorialOverviewResponse | null>(null);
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

  // Fetch real live editorial overview + subscribe to Admin CMS & DB updates
  useEffect(() => {
    let mounted = true;
    const loadEditorial = () => {
      editorialApi
        .getOverview()
        .then((res) => {
          if (mounted) setEditorialOverview(res);
        })
        .catch(() => {
          // Graceful fallback to databaseService local synced store
        });
    };

    const refreshLiveContent = () => {
      setArticles(getStoredArticles());
      setNotifications(getStoredBroadcastNotifications());
      setAnnouncements(getStoredAnnouncements().filter(isPubliclyPublished));
      setNewsList(getStoredNews().filter(isPubliclyPublished));
      setMosqueEvents(getStoredMosqueEvents().filter((e) => e.isPublished !== false));
      setAvailableReciters(getActiveQuranReciters());
      loadEditorial();
    };

    loadEditorial();
    const unsubscribeDb = subscribeToDatabase(refreshLiveContent);
    const unsubscribeEditorial = subscribeEditorialUpdates(loadEditorial);
    window.addEventListener('asaka_ziyo_db_updated', refreshLiveContent);
    const unsubAdhan = subscribeToAdhanPlayerState((state) => {
      setIsAdhanPreviewPlaying(state.isPlaying);
    });

    return () => {
      mounted = false;
      unsubscribeDb();
      unsubscribeEditorial();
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

  // Solar / Day arc percentage across Bomdod -> Xufton
  let dayArcPercent = 45;
  try {
    const { totalSeconds } = getCurrentTashkentSeconds();
    const bomdodSlot = prayerSchedule.times.find((s) => s.key === 'bomdod');
    const xuftonSlot = prayerSchedule.times.find((s) => s.key === 'xufton');
    if (bomdodSlot && xuftonSlot) {
      const startSec = timeStringToSeconds(bomdodSlot.time);
      const endSec = timeStringToSeconds(xuftonSlot.time);
      if (endSec > startSec) {
        dayArcPercent = Math.min(96, Math.max(4, ((totalSeconds - startSec) / (endSec - startSec)) * 100));
      }
    }
  } catch {
    // fallback
  }

  const formatLentaTime = (rawDate?: string) => {
    if (!rawDate) return '--:--';
    const d = new Date(rawDate);
    if (!Number.isNaN(d.getTime())) {
      try {
        return d.toLocaleTimeString('uz-UZ', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Tashkent',
          hour12: false,
        });
      } catch {
        return d.toTimeString().slice(0, 5);
      }
    }
    const match = rawDate.match(/(\d{2}:\d{2})/);
    return match ? match[1] : rawDate.slice(0, 10);
  };

  // Unified editorial feeds (real CMS API preferred, seamlessly falling back to databaseService)
  const cmsRecommended = editorialOverview?.recommendedArticles || [];
  const cmsNews = editorialOverview?.latestNews || [];
  const cmsMostRead = editorialOverview?.mostReadArticles || [];
  const cmsReels = editorialOverview?.latestReels || [];
  const cmsAudio = editorialOverview?.latestAudio || [];

  const cmsAuthorMap = useMemo(
    () => new Map((editorialOverview?.authors || []).map((a) => [a.id, a])),
    [editorialOverview?.authors],
  );
  const cmsCatMap = useMemo(
    () => new Map((editorialOverview?.categories || []).map((c) => [c.slug, c])),
    [editorialOverview?.categories],
  );

  const publishedFallbackArticles = useMemo(
    () => articles.filter((a) => isPubliclyPublished(a)),
    [articles],
  );

  const openPath = (path: string, fallbackTab: NavigationTab) => {
    if (onNavigatePath) {
      onNavigatePath(path);
      return;
    }
    onNavigate(fallbackTab);
  };

  const leadStory = useMemo(() => {
    if (editorialOverview?.heroArticle) {
      const a = editorialOverview.heroArticle;
      return {
        id: a.id,
        title: localizeEditorialField(a.title, currentLocale, a.translations?.[currentLocale]?.title).text,
        excerpt: localizeEditorialField(a.excerpt, currentLocale, a.translations?.[currentLocale]?.excerpt).text,
        category: localizeCategoryName(cmsCatMap.get(a.categorySlug), currentLocale) || 'Maqola',
        author: cmsAuthorMap.get(a.authorId)?.name || 'ASAKA ZIYO tahririyati',
        dateLabel: formatEditorialDate(a.publishedAt || a.updatedAt, currentLocale),
        readTime: a.readTimeMinutes,
        views: a.viewsCount,
        image: a.coverImage || '/images/editorial_manuscript_study.jpg',
        onClick: () => openPath(`/media/articles/${encodeURIComponent(a.slug)}`, 'articles'),
      };
    }
    const fallback =
      publishedFallbackArticles.find((a) => a.isFeatured) || publishedFallbackArticles[0];
    if (!fallback) return null;
    const slugOrId = (fallback as unknown as { slug?: string }).slug || fallback.id;
    return {
      id: fallback.id,
      title: formatLocalized(fallback.title),
      excerpt: formatLocalized(fallback.excerpt),
      category: fallback.category || 'Ilmiy maqola',
      author: fallback.author || 'ASAKA ZIYO',
      dateLabel: fallback.publishedDate ? formatLentaTime(fallback.publishedDate) : '',
      readTime: fallback.readTimeMinutes,
      views: fallback.viewsCount,
      image: fallback.featuredImage || '/images/editorial_manuscript_study.jpg',
      onClick: () => openPath(`/media/articles/${encodeURIComponent(slugOrId)}`, 'articles'),
    };
  }, [editorialOverview, cmsAuthorMap, cmsCatMap, publishedFallbackArticles, currentLocale]);

  const feedArticleRows = useMemo(() => {
    if (cmsRecommended.length > 0) {
      return cmsRecommended
        .filter((a) => a.id !== leadStory?.id)
        .slice(0, 5)
        .map((a) => ({
          id: a.id,
          title: localizeEditorialField(a.title, currentLocale, a.translations?.[currentLocale]?.title).text,
          excerpt: localizeEditorialField(a.excerpt, currentLocale, a.translations?.[currentLocale]?.excerpt).text,
          category: localizeCategoryName(cmsCatMap.get(a.categorySlug), currentLocale) || 'Maqola',
          timeLabel: formatEditorialDate(a.publishedAt || a.updatedAt, currentLocale),
          views: a.viewsCount,
          imageUrl: a.coverImage || '/images/editorial_mosque_courtyard.jpg',
          onClick: () => openPath(`/media/articles/${encodeURIComponent(a.slug)}`, 'articles'),
        }));
    }
    return publishedFallbackArticles
      .filter((a) => a.id !== leadStory?.id)
      .slice(0, 5)
      .map((a) => {
        const slugOrId = (a as unknown as { slug?: string }).slug || a.id;
        return {
          id: a.id,
          title: formatLocalized(a.title),
          excerpt: formatLocalized(a.excerpt),
          category: a.category || 'Maqola',
          timeLabel: a.readTimeMinutes ? `${a.readTimeMinutes} daq` : '',
          views: a.viewsCount,
          imageUrl: a.featuredImage || '/images/editorial_mosque_courtyard.jpg',
          onClick: () => openPath(`/media/articles/${encodeURIComponent(slugOrId)}`, 'articles'),
        };
      });
  }, [cmsRecommended, cmsCatMap, publishedFallbackArticles, leadStory, currentLocale]);

  const tasmaNewsItems = useMemo(() => {
    if (cmsNews.length > 0) {
      return cmsNews.slice(0, 7).map((n) => ({
        id: n.id,
        time: formatLentaTime(n.publishedAt || n.updatedAt),
        title: localizeEditorialField(n.title, currentLocale, n.translations?.[currentLocale]?.title).text,
        category: n.sourceName || 'Yangiliklar',
        isBreaking: Boolean(n.isBreaking || n.isImportant),
        onClick: () => openPath(`/media/news/${encodeURIComponent(n.slug)}`, 'news'),
      }));
    }
    return newsList.slice(0, 7).map((n) => {
      const slugOrId = (n as unknown as { slug?: string }).slug || n.id;
      const flags = n as unknown as { isBreaking?: boolean; isUrgent?: boolean; isFeatured?: boolean };
      return {
        id: n.id,
        time: formatLentaTime(n.publishedDate),
        title: formatLocalized(n.title),
        category: n.source || 'ASAKA ZIYO',
        isBreaking: Boolean(flags.isBreaking || flags.isUrgent || flags.isFeatured),
        onClick: () => openPath(`/media/news/${encodeURIComponent(slugOrId)}`, 'news'),
      };
    });
  }, [cmsNews, newsList, currentLocale]);

  const mostReadList = useMemo(() => {
    if (cmsMostRead.length > 0) {
      return cmsMostRead.slice(0, 5).map((a) => ({
        id: a.id,
        title: localizeEditorialField(a.title, currentLocale, a.translations?.[currentLocale]?.title).text,
        meta: `${localizeCategoryName(cmsCatMap.get(a.categorySlug), currentLocale) || 'Maqola'}${a.viewsCount ? ` · ${a.viewsCount.toLocaleString()}` : ''}`,
        onClick: () => openPath(`/media/articles/${encodeURIComponent(a.slug)}`, 'articles'),
      }));
    }
    return publishedFallbackArticles.slice(0, 5).map((a) => {
      const slugOrId = (a as unknown as { slug?: string }).slug || a.id;
      return {
        id: a.id,
        title: formatLocalized(a.title),
        meta: a.category || 'Ilmiy maqola',
        onClick: () => openPath(`/media/articles/${encodeURIComponent(slugOrId)}`, 'articles'),
      };
    });
  }, [cmsMostRead, cmsCatMap, publishedFallbackArticles, currentLocale]);

  const unreadNotifs = notifications.filter((n) => !n.read);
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
    <div className="space-y-7 sm:space-y-9 pb-8 max-w-7xl mx-auto">
      {/* 1. UNREAD BROADCAST RIBBON (Conditional) */}
      {unreadNotifs.length > 0 && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: PREMIUM_EASE }}
          onClick={() => {
            triggerTactileHaptic(6);
            onNavigate('notifications');
          }}
          className="w-full p-3.5 sm:px-5 rounded-2xl bg-white dark:bg-[#0D1915] border border-[#C8A85E]/40 text-left flex items-center justify-between gap-3 cursor-pointer hover:border-[#C8A85E] transition-colors group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#064E3B] dark:bg-[#C8A85E]/20 flex items-center justify-center text-[#F7F4EC] dark:text-[#DFC37E] shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm truncate">
              <span className="font-bold text-[#064E3B] dark:text-[#DFC37E] tabular-nums">
                {unreadNotifs.length} ta yangi xabar:{' '}
              </span>
              <span className="text-[#2A433B] dark:text-[#D4DDD8]">{unreadNotifs[0].title}</span>
            </div>
          </div>
          <span className="text-xs text-[#064E3B] dark:text-[#DFC37E] font-bold group-hover:translate-x-0.5 transition-transform shrink-0">
            Koʻrish →
          </span>
        </motion.button>
      )}

      {/* 1B. ASAKA ZIYO COMMUNITY STORIES TRAY */}
      <StoriesTray
        onNavigatePath={(path) => {
          if (onNavigatePath) onNavigatePath(path);
          else if (path === '/community') onNavigate('community');
        }}
      />

      {/* 2. DARYO.UZ-INSPIRED DAILY HIGHLIGHTS CIRCULAR STORY STRIP */}
      <EditorialStoryStrip
        ariaLabel={formatLocalized('Kunlik tezkor boʻlimlar')}
        items={[
          {
            id: 'story-prayer',
            label: formatLocalized('Namoz'),
            icon: <Clock className="w-5 h-5" />,
            accent: 'emerald',
            active: true,
            onClick: () => onNavigate('prayer'),
          },
          {
            id: 'story-news',
            label: formatLocalized('Yangiliklar'),
            icon: <Newspaper className="w-5 h-5" />,
            accent: 'gold',
            onClick: () => openPath('/media/news', 'news'),
          },
          {
            id: 'story-articles',
            label: formatLocalized('Maqolalar'),
            icon: <BookOpen className="w-5 h-5" />,
            accent: 'emerald',
            onClick: () => openPath('/media/articles', 'articles'),
          },
          {
            id: 'story-quran',
            label: formatLocalized('Qurʼon MP3'),
            icon: <Headphones className="w-5 h-5" />,
            accent: 'teal',
            onClick: () => onNavigate('quran'),
          },
          {
            id: 'story-reels',
            label: formatLocalized('Reels'),
            icon: <Film className="w-5 h-5" />,
            accent: 'amber',
            onClick: () => openPath('/media/reels', 'media_center'),
          },
          {
            id: 'story-hadith',
            label: formatLocalized('Hadislar'),
            icon: <ScrollText className="w-5 h-5" />,
            accent: 'emerald',
            onClick: () => onNavigate('hadith'),
          },
          {
            id: 'story-dhikr',
            label: formatLocalized('Zikrlar'),
            icon: <Sparkles className="w-5 h-5" />,
            accent: 'gold',
            onClick: () => onNavigate('dhikr'),
          },
          {
            id: 'story-hifz',
            label: formatLocalized('Hifz'),
            icon: <Flame className="w-5 h-5" />,
            accent: 'amber',
            onClick: () => onNavigate('hifz_istiqomat'),
          },
          {
            id: 'story-ai',
            label: formatLocalized('AI Ustoz'),
            icon: <Bot className="w-5 h-5" />,
            accent: 'teal',
            onClick: () => onNavigate('ai_assistant'),
          },
        ]}
      />

      {/* 3. FLAGSHIP 12-COLUMN EDITORIAL FRONT PAGE & SANCTUARY SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 8 Columns: Sanctuary + Solar Prayer Arc + Primary Services */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="relative rounded-[22px] overflow-hidden border border-white/[0.12] bg-[#04120D] text-[#F5F2EA] shadow-[0_24px_60px_-24px_rgba(2,10,7,0.72)] p-5 sm:p-7">
            <img
              src="/images/asaka_islamic_architecture_1793634657962.jpg"
              alt="Asaka «MuhammadSolih Hoji» Jomeʼ Masjidi"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.14] mix-blend-luminosity pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#040E0A]/96 via-[#061D15]/88 to-[#0B2D22]/78 pointer-events-none"
            />
            <GeometricPattern opacity={0.03} />

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              {/* Brand Headline & Actions */}
              <div className="md:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#A8BFB6]">
                  <span className="inline-flex items-center gap-1.5 text-[#F5F2EA] font-semibold">
                    <img
                      src="/assets/aistudio/IMG_20261114_084331_924_8f6ccba1.jpg"
                      alt="ASAKA ZIYO"
                      className="w-4 h-4 rounded-full object-cover ring-1 ring-white/25"
                    />
                    <span>«MuhammadSolih Hoji» Masjidi</span>
                  </span>
                  <span aria-hidden="true" className="opacity-35">·</span>
                  <span>{liveDateContext.gregorian.formatted}</span>
                  <span aria-hidden="true" className="opacity-35">·</span>
                  <span className="text-[#E3CC93] font-semibold">{liveDateContext.hijri.formatted}</span>
                </div>

                <div className="space-y-2">
                  <h1 className="font-serif font-bold text-2xl sm:text-3xl lg:text-[34px] leading-[1.14] tracking-[-0.02em] text-[#F5F2EA]">
                    {t('home:heroTitle', 'Ilm, Zikr va Ibodat Maskani')}
                  </h1>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#BBD0C8] max-w-lg">
                    {t(
                      'home:heroSubtitle',
                      'Asaka shahri namoz vaqtlari, Qurʼoni Karim mushafi va 114 sura qiroatlari, ilmiy maqolalar, yangiliklar va masjid hayoti bir tizimda.',
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button variant="champagne" size="sm" onClick={() => onNavigate('quran')}>
                    <BookOpen className="w-4 h-4" />
                    <span>{t('common:quran', 'Qurʼoni Karim')}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openPath('/media', 'media_center')}
                    className="!border-white/20 !text-[#F5F2EA] hover:!bg-white/10"
                  >
                    <Newspaper className="w-4 h-4 text-[#DFC37E]" />
                    <span>Media portal</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerTactileHaptic(8);
                      const defaultTrack = ADHAN_TRACKS[0];
                      if (defaultTrack) toggleAdhanAudio(defaultTrack.id);
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-[#F5F2EA] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#DFC37E]" />
                    <span>{isAdhanPreviewPlaying ? 'Azonni toʻxtatish' : 'Azon'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('mosques')}
                    className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-[#BBD0C8] hover:text-white hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#DFC37E]" />
                    <span className="font-mono-numbers">{prayerSchedule.qiblaAngleDeg || 241}°</span>
                  </button>
                </div>
              </div>

              {/* Semi-Circular Solar & Prayer Progress Arc */}
              <div className="md:col-span-5">
                <div className="rounded-2xl bg-[#040E0A]/75 border border-white/[0.1] p-4">
                  <SolarPrayerArc
                    darkSurface
                    locationLabel={prayerSchedule.location || 'Asaka · UTC+5'}
                    currentTimeLabel={clockDisplay}
                    currentPrayerLabel={
                      nextPrayerInfo.currentPrayer
                        ? t(`prayer:${nextPrayerInfo.currentPrayer.key}`, nextPrayerInfo.currentPrayer.nameUz)
                        : 'Bomdod'
                    }
                    nextPrayerLabel={
                      nextPrayerInfo.nextPrayer
                        ? t(`prayer:${nextPrayerInfo.nextPrayer.key}`, nextPrayerInfo.nextPrayer.nameUz)
                        : 'Bomdod'
                    }
                    nextPrayerTime={nextPrayerInfo.nextPrayer?.time || '--:--'}
                    countdownLabel={nextPrayerInfo.countdownText}
                    progressPercent={dayArcPercent}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 8-Service Quick Matrix */}
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {[
              { tab: 'quran' as NavigationTab, label: 'Qurʼon', icon: <BookOpen className="w-[18px] h-[18px]" /> },
              { tab: 'prayer' as NavigationTab, label: 'Namoz', icon: <Clock className="w-[18px] h-[18px]" /> },
              { tab: 'hadith' as NavigationTab, label: 'Hadislar', icon: <ScrollText className="w-[18px] h-[18px]" /> },
              { tab: 'dhikr' as NavigationTab, label: 'Zikrlar', icon: <Sparkles className="w-[18px] h-[18px]" /> },
              { tab: 'media_center' as NavigationTab, label: 'Medialar', icon: <Newspaper className="w-[18px] h-[18px]" /> },
              { tab: 'hifz_istiqomat' as NavigationTab, label: 'Hifz', icon: <Flame className="w-[18px] h-[18px]" /> },
              { tab: 'ai_assistant' as NavigationTab, label: 'AI Ustoz', icon: <Bot className="w-[18px] h-[18px]" /> },
              { tab: 'all_sections' as NavigationTab, label: 'Barchasi', icon: <LayoutGrid className="w-[18px] h-[18px]" /> },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => {
                  triggerTactileHaptic(6);
                  onNavigate(item.tab);
                }}
                className="group min-h-[76px] p-2.5 rounded-2xl bg-white dark:bg-[#0C1512] border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 dark:hover:border-emerald-400/35 transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#064E3B]/[0.08] dark:bg-emerald-500/12 text-[#064E3B] dark:text-[#34D399] group-hover:bg-[#064E3B] group-hover:text-white dark:group-hover:bg-[#C8A85E] dark:group-hover:text-[#040B08] flex items-center justify-center transition-colors">
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold text-[#091813] dark:text-[#EAE6DB] leading-tight line-clamp-1">
                  {formatLocalized(item.label)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Right 4 Columns: Daryo.uz Live Chronological News Rail ("Soʻnggi yangiliklar · Tasma") */}
        <Card className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#091813]/[0.1] dark:border-white/[0.09]">
              <div>
                <div className="az-editorial-kicker text-[#064E3B] dark:text-[#34D399]">
                  {formatLocalized('Tasma · Jonli lenta')}
                </div>
                <h2 className="font-serif font-bold text-lg text-[#091813] dark:text-[#F5F2EA]">
                  {formatLocalized('Soʻnggi yangiliklar')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => openPath('/media/news', 'news')}
                className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline cursor-pointer"
              >
                Barchasi →
              </button>
            </div>

            <div className="mt-1">
              {tasmaNewsItems.length > 0 ? (
                tasmaNewsItems.map((item) => (
                  <EditorialTimelineItem
                    key={item.id}
                    time={item.time}
                    title={item.title}
                    category={item.category}
                    isBreaking={item.isBreaking}
                    onClick={item.onClick}
                  />
                ))
              ) : (
                <p className="text-xs text-[#556C64] dark:text-[#8FA79E] py-8 text-center">
                  Hozircha yangiliklar mavjud emas.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openPath('/media/news', 'news')}
            className="mt-4 w-full min-h-[42px] rounded-xl bg-[#F2F0EA] dark:bg-white/[0.06] hover:bg-[#E7E4DC] dark:hover:bg-white/[0.1] text-xs font-bold text-[#064E3B] dark:text-[#DFC37E] transition-colors cursor-pointer"
          >
            {formatLocalized('Barcha yangiliklar lentasi →')}
          </button>
        </Card>
      </section>

      {/* 4. TODAY'S 5+1 PRAYER TIMES STRIP + DAILY COMPLETION TRACKER */}
      <ScrollReveal>
        <Card className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif font-bold text-lg text-[#091813] dark:text-[#F5F2EA]">
                {formatLocalized('Bugungi namoz vaqtlari')}
              </h2>
              <InlineMeta
                items={[
                  prayerSchedule.location || 'Asaka',
                  `${completedCount}/5 namoz belgilandi`,
                ]}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('prayer')}
                className="min-h-[38px] px-3 rounded-xl text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:bg-[#064E3B]/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                Oylik jadval →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('prayer_journal')}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-[#556C64] dark:text-[#9AB0A7] hover:text-[#091813] dark:hover:text-white transition-colors cursor-pointer"
              >
                Kundalik
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {prayerSchedule.times.slice(0, 6).map((slot) => {
              const isNext = nextPrayerInfo.nextPrayer?.key === slot.key;
              const isTrackable = FIVE_PRAYERS.some((p) => p.key === slot.key);
              const isDone = Boolean(completedPrayers[slot.key]);

              return (
                <div
                  key={slot.key}
                  className={`rounded-xl p-3.5 border transition-colors ${
                    isNext
                      ? 'bg-[#064E3B] text-[#F5F2EA] border-[#064E3B] dark:bg-[#102B22] dark:border-[#C8A85E]/55'
                      : 'bg-[#F8F7F4] dark:bg-[#101C18] border-[#091813]/[0.08] dark:border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isNext ? 'text-emerald-200' : 'text-[#486058] dark:text-[#9AB0A7]'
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
                            ? 'bg-white/15 text-white/80 hover:bg-white/25'
                            : 'bg-[#064E3B]/8 dark:bg-white/[0.06] text-[#556C64] hover:text-[#064E3B] dark:hover:text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div
                    className={`mt-1.5 font-mono-numbers text-xl font-bold tabular-nums ${
                      isNext ? 'text-[#E3CC93]' : 'text-[#091813] dark:text-[#F5F2EA]'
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

      {/* 5. DARYO.UZ 3-TIER EDITORIAL NEWSROOM & ARTICLES PORTAL */}
      <ScrollReveal>
        <section className="space-y-4">
          <EditorialSectionTitle
            kicker={formatLocalized('Tahririyat portali · Bugungi asosiy')}
            title={formatLocalized('Ilmiy-maʼrifiy maqolalar va tahlillar')}
            actionLabel={formatLocalized('Barcha maqolalar')}
            onAction={() => openPath('/media/articles', 'articles')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 8 Columns: Lead Feature Story + Daryo Horizontal Feed Rows */}
            <Card className="lg:col-span-8 p-5 sm:p-6 space-y-5">
              {leadStory ? (
                <>
                  <article
                    onClick={leadStory.onClick}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        leadStory.onClick();
                      }
                    }}
                    className="group cursor-pointer space-y-3.5"
                  >
                    <div className="relative aspect-[16/9] w-full rounded-2xl overflow-hidden bg-[#0A1914] border border-[#091813]/[0.08] dark:border-white/[0.08]">
                      <img
                        src={leadStory.image}
                        alt={leadStory.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/images/editorial_manuscript_study.jpg';
                        }}
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#556C64] dark:text-[#8FA79E]">
                        <span className="text-[#064E3B] dark:text-[#34D399] uppercase tracking-wide">
                          {leadStory.category}
                        </span>
                        {leadStory.author && (
                          <>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <span>{leadStory.author}</span>
                          </>
                        )}
                        {leadStory.dateLabel && (
                          <>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <span className="font-mono-numbers">{leadStory.dateLabel}</span>
                          </>
                        )}
                        {leadStory.readTime ? (
                          <>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <span className="font-mono-numbers">{leadStory.readTime} daq</span>
                          </>
                        ) : null}
                        {leadStory.views ? (
                          <>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <span className="inline-flex items-center gap-1 font-mono-numbers">
                              <Eye className="w-3.5 h-3.5" />
                              {leadStory.views.toLocaleString()}
                            </span>
                          </>
                        ) : null}
                      </div>

                      <h3 className="font-serif font-bold text-2xl sm:text-[28px] leading-[1.2] tracking-[-0.02em] text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors">
                        {leadStory.title}
                      </h3>

                      <p className="text-sm sm:text-[15px] leading-relaxed text-[#3F5850] dark:text-[#AFC4BC] line-clamp-3">
                        {leadStory.excerpt}
                      </p>
                    </div>
                  </article>

                  {feedArticleRows.length > 0 && (
                    <div className="pt-2 border-t border-[#091813]/[0.1] dark:border-white/[0.09]">
                      {feedArticleRows.map((row) => (
                        <EditorialNewsRow
                          key={row.id}
                          title={row.title}
                          excerpt={row.excerpt}
                          category={row.category}
                          timeLabel={row.timeLabel}
                          views={row.views}
                          imageUrl={row.imageUrl}
                          onClick={row.onClick}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#091813] dark:text-[#F5F2EA]">
                    Maqolalar boʻlimini koʻring
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openPath('/media/articles', 'articles')}
                  >
                    Maqolalarga oʻtish
                  </Button>
                </div>
              )}
            </Card>

            {/* Right 4 Columns: Numbered 01-05 Most Read + Community Switcher */}
            <div className="lg:col-span-4 space-y-5">
              {/* Eng koʻp oʻqilganlar */}
              <Card className="p-5 space-y-3">
                <div className="pb-2.5 border-b border-[#091813]/[0.1] dark:border-white/[0.09]">
                  <div className="az-editorial-kicker text-[#8C6D32] dark:text-[#E3CC93]">
                    {formatLocalized('Reyting')}
                  </div>
                  <h3 className="font-serif font-bold text-lg text-[#091813] dark:text-[#F5F2EA]">
                    {formatLocalized('Eng koʻp oʻqilganlar')}
                  </h3>
                </div>

                <div className="divide-y divide-[#091813]/[0.08] dark:divide-white/[0.08]">
                  {mostReadList.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className="group w-full text-left py-3 first:pt-1 last:pb-1 flex items-start gap-3 cursor-pointer"
                    >
                      <span className="font-mono-numbers text-lg font-extrabold text-[#C8A85E] leading-none pt-0.5 w-7 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block font-serif text-sm font-bold leading-snug text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors line-clamp-2">
                          {item.title}
                        </span>
                        <span className="block text-[11px] text-[#556C64] dark:text-[#8FA79E]">
                          {item.meta}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </Card>

              {/* Mosque Announcements, Events & Saved Switcher */}
              <Card className="p-5 space-y-4">
                <SegmentedControl<CommunityTab>
                  activeId={communityTab}
                  onChange={setCommunityTab}
                  ariaLabel="Jamoat boʻlimlari"
                  options={[
                    { id: 'announcements', label: 'Eʼlonlar', count: announcements.length },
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
                          onClick={() => openPath('/media/announcements', 'announcements')}
                          className="w-full text-left p-3 rounded-xl bg-[#F8F7F4] dark:bg-[#101C18] border border-[#091813]/[0.08] dark:border-white/[0.07] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091813] dark:text-[#F5F2EA]">
                            <Megaphone className="w-3.5 h-3.5 text-[#C8A85E] shrink-0" />
                            <span className="truncate">{formatLocalized(item.title)}</span>
                          </div>
                          <p className="text-xs text-[#486058] dark:text-[#9AB0A7] line-clamp-2">
                            {formatLocalized(item.description)}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#556C64] dark:text-[#8FA79E] py-5 text-center">
                        Hozircha faol eʼlonlar yoʻq.
                      </p>
                    ))}

                  {communityTab === 'events' &&
                    (mosqueEvents.length > 0 ? (
                      mosqueEvents.slice(0, 4).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openPath('/media/events', 'mosque_events')}
                          className="w-full text-left p-3 rounded-xl bg-[#F8F7F4] dark:bg-[#101C18] border border-[#091813]/[0.08] dark:border-white/[0.07] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#091813] dark:text-[#F5F2EA]">
                            <CalendarDays className="w-3.5 h-3.5 text-[#C8A85E] shrink-0" />
                            <span className="truncate">{formatLocalized(ev.title)}</span>
                          </div>
                          <InlineMeta items={[ev.date, ev.time, ev.location]} />
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#556C64] dark:text-[#8FA79E] py-5 text-center">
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
                          className="w-full text-left p-3 rounded-xl bg-[#F8F7F4] dark:bg-[#101C18] border border-[#091813]/[0.08] dark:border-white/[0.07] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/35 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="text-xs font-bold text-[#091813] dark:text-[#F5F2EA] truncate">
                            {fav.title}
                          </div>
                          <p className="text-xs text-[#486058] dark:text-[#9AB0A7] line-clamp-1">
                            {fav.snippet}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[#556C64] dark:text-[#8FA79E] py-5 text-center">
                        Hozircha saqlangan materiallar yoʻq.
                      </p>
                    ))}
                </div>
              </Card>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* 6. MEDIA REELS & AUDIO SPOTLIGHT (Live from Editorial CMS when present) */}
      {(cmsReels.length > 0 || cmsAudio.length > 0) && (
        <ScrollReveal>
          <section className="space-y-4">
            <EditorialSectionTitle
              kicker={formatLocalized('Video, Reels va Audio')}
              title={formatLocalized('Multimedia va maʼruzalar')}
              actionLabel={formatLocalized('Media markazi')}
              onAction={() => openPath('/media', 'media_center')}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {cmsReels.slice(0, 2).map((reel) => {
                const reelTitle = formatLocalized(reel.title);
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => openPath(`/media/reels/${reel.slug}`, 'media_center')}
                    className="group text-left rounded-2xl overflow-hidden bg-white dark:bg-[#0C1512] border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[16/10] w-full bg-[#091511] overflow-hidden">
                      <img
                        src={reel.coverImage || '/images/editorial_reels_vertical.jpg'}
                        alt={reelTitle}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <span className="w-11 h-11 rounded-full bg-white/95 text-[#064E3B] flex items-center justify-center shadow-lg">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </span>
                    </div>
                    <div className="p-4 space-y-1.5 flex-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B] dark:text-[#34D399]">
                        Video · Reels
                      </div>
                      <div className="font-serif font-bold text-sm leading-snug text-[#091813] dark:text-[#F5F2EA] line-clamp-2 group-hover:text-[#064E3B] dark:group-hover:text-[#34D399]">
                        {reelTitle}
                      </div>
                    </div>
                  </button>
                );
              })}
              {cmsAudio.slice(0, 2).map((aud) => {
                const audTitle = formatLocalized(aud.title);
                return (
                  <button
                    key={aud.id}
                    type="button"
                    onClick={() => openPath(`/media/audio/${aud.slug}`, 'media_center')}
                    className="group text-left rounded-2xl overflow-hidden bg-white dark:bg-[#0C1512] border border-[#091813]/[0.09] dark:border-white/[0.08] hover:border-[#064E3B]/35 transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[16/10] w-full bg-[#091511] overflow-hidden">
                      <img
                        src={aud.coverImage || '/images/editorial_audio_studio.jpg'}
                        alt={audTitle}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#061510]/85 text-[#E3CC93] text-[11px] font-mono-numbers font-bold inline-flex items-center gap-1">
                        <Headphones className="w-3 h-3" />
                        <span>Audio</span>
                      </span>
                    </div>
                    <div className="p-4 space-y-1.5 flex-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#E3CC93]">
                        {aud.speakerName || formatLocalized('Audio maʼruza')}
                      </div>
                      <div className="font-serif font-bold text-sm leading-snug text-[#091813] dark:text-[#F5F2EA] line-clamp-2 group-hover:text-[#064E3B] dark:group-hover:text-[#34D399]">
                        {audTitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </ScrollReveal>
      )}

      {/* 7. DAILY WISDOM (KUN OYATI / HADISI / ZIKRI) + CONTINUE READING & TASBIH */}
      <ScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Daily Wisdom */}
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
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#486058] dark:text-[#9AB0A7] hover:text-[#064E3B] dark:hover:text-[#F5F2EA] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Arxiv</span>
                </button>
              </div>

              {wisdomTab === 'ayah' && (
                <div className="space-y-4">
                  <div
                    dir="rtl"
                    className="font-arabic text-2xl sm:text-[28px] text-right text-[#091813] dark:text-[#F5F2EA] leading-[2.25] p-4 sm:p-5 rounded-2xl bg-[#F8F7F4] dark:bg-[#081511] border border-[#091813]/[0.08] dark:border-white/[0.07]"
                  >
                    {dailyBundle.ayah.textAr}
                  </div>
                  <p className="font-serif text-base sm:text-lg leading-relaxed text-[#1F3A32] dark:text-[#D9E2DE]">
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
                      className="font-arabic text-xl sm:text-2xl text-right text-[#091813] dark:text-[#F5F2EA] leading-[2.2] p-4 sm:p-5 rounded-2xl bg-[#F8F7F4] dark:bg-[#081511] border border-[#091813]/[0.08] dark:border-white/[0.07]"
                    >
                      {dailyBundle.hadith.textAr}
                    </div>
                  )}
                  <p className="font-serif text-base sm:text-lg leading-relaxed text-[#1F3A32] dark:text-[#D9E2DE]">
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
                    className="font-arabic text-2xl sm:text-[28px] text-right text-[#091813] dark:text-[#F5F2EA] leading-[2.25] p-4 sm:p-5 rounded-2xl bg-[#F8F7F4] dark:bg-[#081511] border border-[#091813]/[0.08] dark:border-white/[0.07]"
                  >
                    {dailyBundle.dhikr.textAr}
                  </div>
                  {dailyBundle.dhikr.transliterationUz && (
                    <p className="text-sm font-semibold text-[#064E3B] dark:text-[#34D399]">
                      {dailyBundle.dhikr.transliterationUz}
                    </p>
                  )}
                  <p className="az-type-body text-[#2A433B] dark:text-[#C4D6CF]">
                    {dhikrTranslation}
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#091813]/[0.09] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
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

          {/* Right 5 cols: Quran Continuation + Tactile Digital Tasbih */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="az-editorial-kicker text-[#064E3B] dark:text-[#34D399]">
                    Qurʼon mutolaasi
                  </div>
                  <h3 className="font-serif font-bold text-xl text-[#091813] dark:text-[#F5F2EA] truncate">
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
                  <span>Hifz &amp; Murojaʼa</span>
                </Button>
              </div>
            </Card>

            <Card className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="az-editorial-kicker text-[#8C6D32] dark:text-[#DFC37E]">
                    Tezkor tasbeh
                  </div>
                  <h3 className="font-serif font-bold text-base text-[#091813] dark:text-[#F5F2EA]">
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
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#556C64] hover:text-[#091813] dark:text-[#9AB0A7] dark:hover:text-white hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerTactileHaptic(12);
                  setHomeTasbihCount((c) => c + 1);
                }}
                className="w-full min-h-[68px] rounded-2xl bg-[#064E3B] hover:bg-[#053E2F] dark:bg-[#102B22] dark:hover:bg-[#15372C] border border-emerald-400/25 text-[#F5F2EA] px-5 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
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
            </Card>
          </div>
        </div>
      </ScrollReveal>

      {/* 8. QURAN AUDIO STUDIO + SERVICES */}
      <ScrollReveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card variant="emerald" className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="az-editorial-kicker text-[#E3CC93]">
                  Qurʼon Audio Studiya · 114 sura
                </div>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-[#F5F2EA]">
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
                className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-[#F5F2EA] focus:outline-none focus:border-[#DFC37E] cursor-pointer"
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
                className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-[#F5F2EA] focus:outline-none focus:border-[#DFC37E] cursor-pointer"
              >
                {SURAHS_LIST.map((surah) => (
                  <option key={surah.number} value={surah.number} className="bg-[#061510] text-white">
                    {surah.number}. {surah.nameUz}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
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
                  onClick={() => {
                    triggerTactileHaptic(8);
                    if (isRecitationPlaying && recitationAudioEl && featuredSurahNum === 67) {
                      recitationAudioEl.pause();
                      setIsRecitationPlaying(false);
                      return;
                    }
                    try {
                      recitationAudioEl?.pause();
                    } catch {
                      // ignore
                    }
                    setFeaturedSurahNum(67);
                    try {
                      const url = getReciterSurahAudioUrl(featuredReciterId, 67);
                      const audio = new Audio(url);
                      audio.onended = () => setIsRecitationPlaying(false);
                      audio.onerror = () => setIsRecitationPlaying(false);
                      audio.play().catch(() => setIsRecitationPlaying(false));
                      setRecitationAudioEl(audio);
                      setIsRecitationPlaying(true);
                    } catch {
                      setIsRecitationPlaying(false);
                    }
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-xs font-semibold text-[#EAE6DB] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Moon className="w-3.5 h-3.5 text-[#DFC37E]" />
                  <span>
                    {isRecitationPlaying && featuredSurahNum === 67
                      ? 'Mulk surasi ijroda'
                      : 'Uyqudan oldin · Mulk'}
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('quran')}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#DFC37E] hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Audio kutubxona →</span>
              </button>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="az-editorial-kicker text-[#064E3B] dark:text-[#34D399]">
                Kundalik yordamchilar
              </div>
              <h3 className="font-serif font-bold text-lg text-[#091813] dark:text-[#F5F2EA] mt-0.5">
                Platforma xizmatlari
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
                  className="group p-3.5 rounded-xl bg-[#F8F7F4] dark:bg-[#101C18] border border-[#091813]/[0.08] dark:border-white/[0.08] hover:border-[#064E3B]/30 dark:hover:border-[#C8A85E]/40 text-left transition-colors cursor-pointer space-y-2"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#064E3B]/10 dark:bg-emerald-500/12 text-[#064E3B] dark:text-[#34D399] group-hover:bg-[#064E3B] group-hover:text-white dark:group-hover:bg-[#C8A85E] dark:group-hover:text-[#040B08] flex items-center justify-center transition-colors">
                    {tile.icon}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#091813] dark:text-[#F5F2EA]">
                      {tile.title}
                    </div>
                    <div className="text-[11px] text-[#556C64] dark:text-[#8FA79E] truncate">
                      {tile.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </ScrollReveal>

      {/* 9. COMPACT PWA & MASJID TV PLATFORM BAR */}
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
                  <div className="w-11 h-11 rounded-xl bg-[#064E3B] text-[#F5F2EA] dark:bg-[#C8A85E] dark:text-[#050C09] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#091813] dark:text-[#F5F2EA] truncate">
                      ASAKA ZIYO Ilovasini Oʻrnatish (PWA)
                    </div>
                    <div className="text-xs text-[#486058] dark:text-[#9AB0A7] truncate">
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
                  <div className="w-11 h-11 rounded-xl bg-[#071913] text-[#DFC37E] border border-[#C8A85E]/30 flex items-center justify-center shrink-0">
                    <Tv className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#091813] dark:text-[#F5F2EA] truncate">
                      Masjid Jamoat Ekrani (Smart TV)
                    </div>
                    <div className="text-xs text-[#486058] dark:text-[#9AB0A7] truncate">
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
              className="p-4 rounded-xl bg-[#F8F7F4] dark:bg-[#101C18] border border-[#091813]/[0.08] dark:border-white/[0.08] space-y-2"
            >
              <div className="text-xs font-mono-numbers font-bold text-[#064E3B] dark:text-[#DFC37E]">
                {entry.dateKey}
              </div>
              <div className="text-xs font-semibold text-[#091813] dark:text-[#F5F2EA]">
                {entry.ayah.surahNameUz} ({entry.ayah.numberInSurah}-oyat): «
                {formatLocalized(entry.ayah.translationUz)}»
              </div>
              <div className="text-xs text-[#486058] dark:text-[#9AB0A7]">
                Hadis: {formatLocalized(entry.hadith.translationUz)}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
