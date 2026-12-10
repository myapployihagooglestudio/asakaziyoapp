/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ASAKA ZIYO — Premium Islamic Digital Ecosystem
 * Phase 1: Product Foundation, Design System, and Application Shell
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import {
  AppSettings,
  FavoriteItem,
  NavigationTab,
  PrayerSchedule,
} from './types';
import { INITIAL_ASAKA_PRAYER_SCHEDULE } from './data/prayerTimesData';
import { DAILY_FEATURED_AYAH } from './data/quranData';
import { FEATURED_DAILY_HADITH } from './data/hadithData';
import { getNextPrayerCalculation } from './utils/prayerTimeUtils';
import {
  getPrayerAlertSettings,
  triggerBrowserNotification,
  syncPrayerScheduleAlarms,
  SchedulablePrayerKey,
} from './utils/notificationService';
import { TelegramHeadsUpBanner } from './components/ui/TelegramHeadsUpBanner';
import {
  getStoredPrayerSchedule,
  saveStoredPrayerSchedule,
  getStoredBroadcastNotifications,
  subscribeToDatabase,
} from './utils/databaseService';

// Layout components (eagerly loaded for instant Home shell paint)
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { MobileNav } from './components/layout/MobileNav';
import { DesktopSidebar } from './components/layout/DesktopSidebar';
import { Modal } from './components/ui/Modal';
import { ScrollProgressBar } from './components/ui/MotionPrimitives';
import { LiquidGlassDefs } from './components/ui/LiquidGlassDefs';
import { AppInstallBanner } from './components/features/install/AppInstallBanner';
import { PwaInstallCard } from './components/features/install/PwaInstallCard';
import { BrandVideoIntro } from './components/features/auth/BrandVideoIntro';
import { AuthGateView } from './components/features/auth/AuthGateView';
import {
  BrandIntroClientConfig,
  StoredUnifiedAuthSession,
  fetchBrandIntroConfig,
  getStoredUnifiedAuth,
  hasGuestGatePass,
  hasSeenBrandIntro,
  markBrandIntroSeen,
  subscribeToReplayBrandIntro,
  subscribeToUnifiedAuth,
  verifyOrRefreshUnifiedSession,
} from './utils/unifiedAuthClient';
import { PersistentAudioPlayer } from './components/ui/PersistentAudioPlayer';
import { GlobalQuranMiniPlayer } from './components/ui/GlobalQuranMiniPlayer';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { DeveloperAttribution } from './components/layout/DeveloperAttribution';

// Primary Home View (eagerly loaded)
import { HomeView } from './components/features/home/HomeView';

// Secondary Feature Views & On-Demand Modals (lazy-loaded to prevent 150+ parallel module burst on startup)
const AppInstallModal = lazy(() =>
  import('./components/features/install/AppInstallModal').then((m) => ({ default: m.AppInstallModal }))
);
const SupportChatModal = lazy(() =>
  import('./components/features/chat/SupportChatModal').then((m) => ({ default: m.SupportChatModal }))
);
const QuranEcosystemHub = lazy(() =>
  import('./components/features/quran/QuranEcosystemHub').then((m) => ({ default: m.QuranEcosystemHub }))
);
const PremiumSubscriptionView = lazy(() =>
  import('./components/features/premium/PremiumSubscriptionView').then((m) => ({ default: m.PremiumSubscriptionView }))
);
const HadithView = lazy(() =>
  import('./components/features/hadith/HadithView').then((m) => ({ default: m.HadithView }))
);
const DhikrView = lazy(() =>
  import('./components/features/dhikr/DhikrView').then((m) => ({ default: m.DhikrView }))
);
const PrayerTimesView = lazy(() =>
  import('./components/features/prayer/PrayerTimesView').then((m) => ({ default: m.PrayerTimesView }))
);
const ArticlesView = lazy(() =>
  import('./components/features/articles/ArticlesView').then((m) => ({ default: m.ArticlesView }))
);
const NewsView = lazy(() =>
  import('./components/features/news/NewsView').then((m) => ({ default: m.NewsView }))
);
const AnnouncementsView = lazy(() =>
  import('./components/features/announcements/AnnouncementsView').then((m) => ({ default: m.AnnouncementsView }))
);
const FavoritesView = lazy(() =>
  import('./components/features/favorites/FavoritesView').then((m) => ({ default: m.FavoritesView }))
);
const UserProfileView = lazy(() =>
  import('./components/features/profile/UserProfileView').then((m) => ({ default: m.UserProfileView }))
);
const SettingsView = lazy(() =>
  import('./components/features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const AdminPortal = lazy(() =>
  import('./components/features/admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const NotificationsView = lazy(() =>
  import('./components/features/notifications/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const DailyArchiveView = lazy(() =>
  import('./components/features/daily/DailyArchiveView').then((m) => ({ default: m.DailyArchiveView }))
);
const QuizView = lazy(() =>
  import('./components/features/quiz/QuizView').then((m) => ({ default: m.QuizView }))
);
const DailyQuranQuizView = lazy(() =>
  import('./components/features/quran/DailyQuranQuizView').then((m) => ({ default: m.DailyQuranQuizView }))
);
const CalendarView = lazy(() =>
  import('./components/features/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const ReminderDashboard = lazy(() =>
  import('./components/features/prayer/ReminderDashboard').then((m) => ({ default: m.ReminderDashboard }))
);
const MessagesView = lazy(() =>
  import('./components/features/messages/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const KhatmPlannerView = lazy(() =>
  import('./components/features/quran/KhatmPlannerView').then((m) => ({ default: m.KhatmPlannerView }))
);
const PrayerJournalView = lazy(() =>
  import('./components/features/prayer/PrayerJournalView').then((m) => ({ default: m.PrayerJournalView }))
);
const MosqueEventsView = lazy(() =>
  import('./components/features/calendar/MosqueEventsView').then((m) => ({ default: m.MosqueEventsView }))
);
const FastingView = lazy(() =>
  import('./components/features/fasting/FastingView').then((m) => ({ default: m.FastingView }))
);
const DigitalLibraryView = lazy(() =>
  import('./components/features/library/DigitalLibraryView').then((m) => ({ default: m.DigitalLibraryView }))
);
const AskImamView = lazy(() =>
  import('./components/features/chat/AskImamView').then((m) => ({ default: m.AskImamView }))
);
const AiAssistantView = lazy(() =>
  import('./components/features/chat/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);
const GlobalSearchView = lazy(() =>
  import('./components/features/search/GlobalSearchView').then((m) => ({ default: m.GlobalSearchView }))
);
const GlobalSearchModal = lazy(() =>
  import('./components/features/search/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const IslamicAchievementsView = lazy(() =>
  import('./components/features/profile/IslamicAchievementsView').then((m) => ({ default: m.IslamicAchievementsView }))
);
const SmartTvModal = lazy(() =>
  import('./components/features/tv/SmartTvModal').then((m) => ({ default: m.SmartTvModal }))
);
const SmartMosqueDisplayPage = lazy(() =>
  import('./components/features/tv/SmartMosqueDisplayPage').then((m) => ({ default: m.SmartMosqueDisplayPage }))
);
const MasjidTvTabloPage = lazy(() =>
  import('./components/features/tv/MasjidTvTabloPage').then((m) => ({ default: m.MasjidTvTabloPage }))
);
const HifzIstiqomatView = lazy(() =>
  import('./components/features/academy/HifzIstiqomatView').then((m) => ({ default: m.HifzIstiqomatView }))
);
const QuranAcademyView = lazy(() =>
  import('./components/features/academy/QuranAcademyView').then((m) => ({ default: m.QuranAcademyView }))
);
const ScholarsView = lazy(() =>
  import('./components/features/scholars/ScholarsView').then((m) => ({ default: m.ScholarsView }))
);
const MosquesDirectoryView = lazy(() =>
  import('./components/features/mosques/MosquesDirectoryView').then((m) => ({ default: m.MosquesDirectoryView }))
);
const MediaCenterView = lazy(() =>
  import('./components/features/media/MediaCenterView').then((m) => ({ default: m.MediaCenterView }))
);
const EditorialMediaRouter = lazy(() =>
  import('./components/features/editorial/EditorialMediaRouter').then((m) => ({
    default: m.EditorialMediaRouter,
  }))
);
const AllSectionsHubView = lazy(() =>
  import('./components/features/hub/AllSectionsHubView').then((m) => ({
    default: m.AllSectionsHubView,
  }))
);
const CommunityHubView = lazy(() =>
  import('./components/features/community/CommunityHubView').then((m) => ({
    default: m.CommunityHubView,
  }))
);
const ZiyoDigitalLifeRouter = lazy(() =>
  import('./components/features/ziyo/ZiyoDigitalLifeRouter').then((m) => ({
    default: m.ZiyoDigitalLifeRouter,
  }))
);
const OnboardingModal = lazy(() =>
  import('./components/ui/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const PrivacyPolicyModal = lazy(() =>
  import('./components/features/legal/PrivacyPolicyModal').then((m) => ({ default: m.PrivacyPolicyModal }))
);
import { NotFoundPage } from './components/features/editorial/EditorialShared';
import {
  parseAppRoute,
  tabToCanonicalPath,
  resolveTelegramStartParamPath,
} from './utils/appRouter';
import { applyDefaultSeoForRoute } from './utils/seoManager';
import { editorialApi } from './utils/editorialClient';
import { pageTransitionVariants } from './utils/motionSystem';
import i18n, { SUPPORTED_LOCALES, SupportedLocale } from './i18n';
import {
  verifyAndSyncTelegramMiniAppSession,
  pullUnifiedUserSyncState,
  pushUnifiedUserSyncState,
} from './utils/userIdentityClient';
import {
  subscribeToMessages,
  getUnreadMessagesCount,
  syncMessagesWithFirestore,
} from './utils/messagesService';
import {
  initTelegramMiniApp,
  applyTelegramThemeChrome,
  syncTelegramBackButton,
  triggerTelegramHaptic,
  resolveInitialDeepLinkTab,
} from './utils/telegramMiniApp';
import { navigateWithViewTransition } from './utils/viewTransitions';
import { Search, Smartphone, Tv, MessageCircle, ChevronRight } from 'lucide-react';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  arabicFontSize: 'standard',
  showTransliteration: true,
  activeReciterId: 'mishary',
  hapticFeedback: true,
  tasbihSound: true,
  prayerAlertsEnabled: true,
};

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      // Check Telegram WebApp start_param first
      try {
        const tgStart = (window as unknown as { Telegram?: { WebApp?: { initDataUnsafe?: { start_param?: string } } } })
          .Telegram?.WebApp?.initDataUnsafe?.start_param;
        const tgPath = resolveTelegramStartParamPath(tgStart);
        if (tgPath) return tgPath;
      } catch {
        // ignore
      }
      const parsed = parseAppRoute(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      if (parsed.pathname && parsed.pathname !== '/') {
        return parsed.pathname;
      }
      const deepLinkTab = resolveInitialDeepLinkTab();
      if (deepLinkTab) return tabToCanonicalPath(deepLinkTab);
      return parsed.pathname || '/';
    }
    return '/';
  });

  const parsedRoute = React.useMemo(() => parseAppRoute(currentPath), [currentPath]);
  const activeTab = parsedRoute.tab;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mobileMenuSearch, setMobileMenuSearch] = useState('');
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isTvModalOpen, setIsTvModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [pwaUpdateApply, setPwaUpdateApply] = useState<(() => Promise<void>) | null>(null);
  const [isUpdatingPwa, setIsUpdatingPwa] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  // Brand Video Intro + Dual Auth Gate + Permanent Session State
  const [introConfig, setIntroConfig] = useState<BrandIntroClientConfig>({
    id: 'brandIntro',
    active: true,
    videoUrl: '/assets/aistudio/gemini_generated_video_7af275c0_939dfe5e.mp4',
    fallbackLogoUrl: '/images/asaka-ziyo-logo-seal.jpg',
    showMode: 'first_visit',
    version: 1,
    titleUz: 'ASAKA ZIYO',
    subtitleUz: 'Ilmiy-maʼrifiy islomiy raqamli platforma',
    durationSec: 6,
    aspectRatio: '9:16',
    mimeType: 'video/mp4',
    updatedAt: '',
    updatedBy: 'system',
  });
  const [showBrandIntro, setShowBrandIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname.toLowerCase();
    if (p === '/display' || p === '/masjid-tv') return false;
    return !hasSeenBrandIntro(1);
  });
  const [unifiedAuth, setUnifiedAuth] = useState<StoredUnifiedAuthSession | null>(() =>
    getStoredUnifiedAuth()
  );
  const [guestGatePassed, setGuestGatePassed] = useState<boolean>(() => hasGuestGatePass());

  useEffect(() => {
    let active = true;
    void fetchBrandIntroConfig().then((cfg) => {
      if (!active) return;
      setIntroConfig(cfg);
      if (!cfg.active || cfg.showMode === 'disabled') {
        setShowBrandIntro(false);
      } else if (cfg.showMode === 'always') {
        setShowBrandIntro(true);
      } else if (!hasSeenBrandIntro(cfg.version)) {
        setShowBrandIntro(true);
      }
    });
    void verifyOrRefreshUnifiedSession().then((verified) => {
      if (active) setUnifiedAuth(verified);
    });
    const unsubAuth = subscribeToUnifiedAuth((next) => {
      setUnifiedAuth(next);
    });
    const unsubReplay = subscribeToReplayBrandIntro(() => {
      setShowBrandIntro(true);
    });
    return () => {
      active = false;
      unsubAuth();
      unsubReplay();
    };
  }, []);

  useEffect(() => {
    const existingApply = (window as unknown as { __ASAKA_APPLY_PWA_UPDATE__?: () => Promise<void> })
      .__ASAKA_APPLY_PWA_UPDATE__;
    if (typeof existingApply === 'function') {
      setPwaUpdateApply(() => existingApply);
    }
    const handlePwaUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ applyUpdate?: () => Promise<void> }>).detail;
      if (detail && typeof detail.applyUpdate === 'function') {
        setPwaUpdateApply(() => detail.applyUpdate!);
      }
    };
    window.addEventListener('asaka:pwa-update-available', handlePwaUpdate);
    return () => window.removeEventListener('asaka:pwa-update-available', handlePwaUpdate);
  }, []);

  // Prayer schedule with central database service
  const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule>(() =>
    getStoredPrayerSchedule()
  );

  // Notifications with central database service
  const [notifications, setNotifications] = useState(() =>
    getStoredBroadcastNotifications()
  );

  // Messages unread count with real-time sync
  const [unreadMessagesCount, setUnreadMessagesCount] = useState<number>(() =>
    getUnreadMessagesCount()
  );

  // Reactive cross-tab and cross-session synchronization + Admin schedule/broadcast heads-up triggers
  useEffect(() => {
    const unsubscribeDb = subscribeToDatabase((event) => {
      if (event.type === 'PRAYER_UPDATED') {
        const updatedSchedule = getStoredPrayerSchedule();
        setPrayerSchedule(updatedSchedule);
        syncPrayerScheduleAlarms(updatedSchedule, true);
      }
      if (event.type === 'NOTIFICATIONS_UPDATED') {
        const latestNotifs = getStoredBroadcastNotifications();
        setNotifications(latestNotifs);
        const newest = latestNotifs[0];
        if (newest && !newest.read) {
          const alertSettings = getPrayerAlertSettings();
          if (alertSettings.announcementsPushEnabled !== false) {
            triggerBrowserNotification(
              newest.title,
              newest.message,
              newest.category || 'announcement',
              undefined,
              false,
              `admin_broadcast_${newest.id}`,
              newest.routeTab || 'notifications'
            );
          }
        }
      }
    });

    const unsubscribeMessages = subscribeToMessages((msgs) => {
      setUnreadMessagesCount(msgs.filter((m) => !m.read).length);
    });

    // Cloud background sync
    syncMessagesWithFirestore().catch(() => {});

    return () => {
      unsubscribeDb();
      unsubscribeMessages();
    };
  }, []);

  // Favorites state with array validation
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('asaka_ziyo_favorites');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch (e) {
      // Fallback
    }
    return [];
  });

  // App settings state with object validation
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('asaka_ziyo_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object') {
            return { ...DEFAULT_SETTINGS, ...parsed };
          }
        }
      }
    } catch (e) {
      // Fallback
    }
    return DEFAULT_SETTINGS;
  });

  // Synchronize Dark / Light / System Mode with <html> element
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const isSystemDark =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark =
        settings.theme === 'dark' || (settings.theme === 'system' && isSystemDark);

      if (shouldBeDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      applyTelegramThemeChrome(shouldBeDark);
    };

    applyTheme();

    let mediaQuery: MediaQueryList | null = null;
    if (settings.theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener?.('change', applyTheme);
    }

    try {
      localStorage.setItem('asaka_ziyo_settings', JSON.stringify(settings));
    } catch (e) {
      // Storage policy
    }

    return () => {
      mediaQuery?.removeEventListener?.('change', applyTheme);
    };
  }, [settings]);

  const handleCycleTheme = () => {
    const nextTheme: AppSettings['theme'] =
      settings.theme === 'dark' ? 'light' : settings.theme === 'light' ? 'system' : 'dark';
    setSettings((prev) => ({ ...prev, theme: nextTheme }));
    void pushUnifiedUserSyncState({ theme: nextTheme });
  };

  // Synchronize favorites
  useEffect(() => {
    try {
      localStorage.setItem('asaka_ziyo_favorites', JSON.stringify(favorites));
    } catch (e) {
      // Storage policy
    }
  }, [favorites]);

  const handleUpdateSchedule = (newSchedule: PrayerSchedule) => {
    setPrayerSchedule(newSchedule);
    saveStoredPrayerSchedule(newSchedule, true);
  };

  const handleToggleFavorite = (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => {
    const exists = favorites.some((f) => f.id === item.id);
    if (exists) {
      setFavorites((prev) => prev.filter((f) => f.id !== item.id));
      void pushUnifiedUserSyncState({ removeFavoriteIds: [item.id] });
    } else {
      const newFav: FavoriteItem = {
        ...item,
        timestamp: Date.now(),
      };
      setFavorites((prev) => [newFav, ...prev]);
      void pushUnifiedUserSyncState({
        mergeMode: 'merge',
        favorites: [
          {
            id: newFav.id,
            type: newFav.type,
            title: newFav.title,
            subtitle: newFav.subtitle,
            snippet: newFav.snippet,
            routeTab: newFav.routeTab,
            routeId: newFav.routeId,
            timestamp: newFav.timestamp,
          },
        ],
      });
    }
  };

  const isFavorited = (id: string) => favorites.some((f) => f.id === id);

  const handleRemoveFavorite = (id: string) => {
    setFavorites((prev) => prev.filter((f) => f.id !== id));
    void pushUnifiedUserSyncState({ removeFavoriteIds: [id] });
  };

  const handleClearAllFavorites = () => {
    setFavorites([]);
    void pushUnifiedUserSyncState({ mergeMode: 'replace', favorites: [] });
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const handleNavigatePath = React.useCallback(
    (rawPath: string, replace = false) => {
      const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
      const [pathPart] = normalized.split('?');
      navigateWithViewTransition(() => {
        setCurrentPath(pathPart || '/');
      });
      if (settings.hapticFeedback) {
        triggerTelegramHaptic('selection');
      }
      try {
        if (typeof window !== 'undefined' && window.history?.pushState) {
          if (replace) {
            window.history.replaceState({ path: normalized }, '', normalized);
          } else {
            window.history.pushState({ path: normalized }, '', normalized);
          }
        }
      } catch {
        // ignore history error
      }
      editorialApi.engage({ kind: 'page', action: 'view', idOrSlug: pathPart || '/' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setIsMobileMenuOpen(false);
      setMobileMenuSearch('');
    },
    [settings.hapticFeedback]
  );

  const handleNavigate = React.useCallback(
    (tab: NavigationTab) => {
      if (tab === 'display' && typeof window !== 'undefined' && window.location.pathname === '/display' && window.location.search) {
        handleNavigatePath(`/display${window.location.search}`);
        return;
      }
      handleNavigatePath(tabToCanonicalPath(tab));
    },
    [handleNavigatePath]
  );

  // Initialize Telegram Mini App native bridge (ready, expand, safe-area insets, deep links, HMAC verification & cross-platform sync)
  useEffect(() => {
    const isDarkNow = document.documentElement.classList.contains('dark');
    const cleanup = initTelegramMiniApp(isDarkNow, (startTab) => {
      handleNavigate(startTab);
    });

    // Honor explicit ?lang= query param from Telegram Bot / Mini App deep links
    try {
      const langParam = new URLSearchParams(window.location.search).get('lang');
      if (langParam && SUPPORTED_LOCALES.some((l) => l.code === langParam)) {
        void i18n.changeLanguage(langParam as SupportedLocale);
      }
    } catch {
      // ignore invalid URL params
    }

    let cancelled = false;
    void (async () => {
      const tgAuth = await verifyAndSyncTelegramMiniAppSession();
      if (cancelled) return;
      const synced = await pullUnifiedUserSyncState(tgAuth.userId);
      if (cancelled || !synced) return;

      if (synced.language && SUPPORTED_LOCALES.some((l) => l.code === synced.language)) {
        const hasExplicitQueryLang = Boolean(new URLSearchParams(window.location.search).get('lang'));
        if (!hasExplicitQueryLang && synced.language !== i18n.language) {
          void i18n.changeLanguage(synced.language);
        }
      }
      if (Array.isArray(synced.favorites) && synced.favorites.length > 0) {
        setFavorites((prev) => {
          const byId = new Map(prev.map((f) => [f.id, f]));
          for (const remote of synced.favorites) {
            if (!remote?.id) continue;
            const prevItem = byId.get(remote.id);
            if (!prevItem || (remote.timestamp || 0) >= (prevItem.timestamp || 0)) {
              const safeType = (['ayah', 'hadith', 'dhikr', 'article'].includes(remote.type)
                ? remote.type
                : 'article') as FavoriteItem['type'];
              byId.set(remote.id, {
                id: remote.id,
                type: safeType,
                title: remote.title || remote.id,
                subtitle: remote.subtitle || '',
                snippet: remote.snippet || '',
                routeTab: (remote.routeTab as NavigationTab) || 'favorites',
                routeId: remote.routeId || remote.id,
                timestamp: remote.timestamp || Date.now(),
              });
            }
          }
          return Array.from(byId.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        });
      }
    })();

    const onLanguageChanged = (lng: string) => {
      if (SUPPORTED_LOCALES.some((l) => l.code === lng)) {
        void pushUnifiedUserSyncState({ language: lng });
      }
    };
    i18n.on('languageChanged', onLanguageChanged);

    const onGlobalNavigate = (e: Event) => {
      const target = (e as CustomEvent<{ tab?: NavigationTab }>)?.detail?.tab;
      if (target) {
        handleNavigate(target);
      }
    };
    window.addEventListener('asaka_navigate_tab', onGlobalNavigate);
    return () => {
      cancelled = true;
      i18n.off('languageChanged', onLanguageChanged);
      window.removeEventListener('asaka_navigate_tab', onGlobalNavigate);
      cleanup();
    };
  }, []);

  // Sync document SEO metadata on every route change
  useEffect(() => {
    applyDefaultSeoForRoute(parsedRoute);
  }, [parsedRoute]);

  // Sync Telegram native BackButton with active screen & multi-page history
  useEffect(() => {
    syncTelegramBackButton(currentPath !== '/', () => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
      } else {
        handleNavigatePath('/');
      }
    });
  }, [currentPath, handleNavigatePath]);

  // Preserve browser back/forward navigation history & global keyboard shortcuts (Ctrl+K, Shift+T)
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseAppRoute(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      setCurrentPath(parsed.pathname || '/');
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      } else if (!isInput && e.shiftKey && e.key.toUpperCase() === 'T') {
        e.preventDefault();
        setIsTvModalOpen((prev) => !prev);
      }
    };

    const handleOpenPrivacyModal = () => setIsPrivacyModalOpen(true);
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('asaka-open-privacy-modal', handleOpenPrivacyModal);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('asaka-open-privacy-modal', handleOpenPrivacyModal);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Background prayer time & real Adhan alert scheduler (Asia/Tashkent aware + deterministic reschedule)
  useEffect(() => {
    syncPrayerScheduleAlarms(prayerSchedule);

    const checkPrayerAlert = () => {
      try {
        const alertSettings = getPrayerAlertSettings();
        if (!alertSettings.enabled) return;

        const nextInfo = getNextPrayerCalculation(prayerSchedule.times);
        if (!nextInfo.nextPrayer) return;

        const prayerKey = nextInfo.nextPrayer.key as SchedulablePrayerKey;
        const isSchedulable = [
          'tahajjud',
          'subh',
          'bomdod',
          'peshin',
          'asr',
          'shom',
          'xufton',
        ].includes(prayerKey);
        if (!isSchedulable) return;

        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
        const minutesRemaining = Math.ceil(nextInfo.secondsRemaining / 60);
        const preMins =
          alertSettings.perPrayerPreReminderMinutes?.[prayerKey] ?? alertSettings.minutesBefore ?? 10;

        // 1. Exact prayer time arrival (plays selected full Adhan or Chime based on per-prayer mode)
        if (
          nextInfo.secondsRemaining <= 45 &&
          alertSettings.notifyOnExactTime !== false &&
          alertSettings.individualPrayerAlerts?.[prayerKey] !== false &&
          alertSettings.individualPrayerModes?.[prayerKey] !== 'off'
        ) {
          const exactKey = `asaka_prayer_${today}_${prayerKey}_exact_${nextInfo.nextPrayer.time}`;
          const mode = alertSettings.individualPrayerModes?.[prayerKey] || 'sound';
          const newNotif = triggerBrowserNotification(
            `🕌 ${nextInfo.nextPrayer.nameUz} namozi vaqti kirdi (${nextInfo.nextPrayer.time})`,
            `Asaka shahri («MuhammadSolih Hoji» jomeʼ masjidi) jadvali boʻyicha ${nextInfo.nextPrayer.nameUz} vaqti kirdi.`,
            'prayer',
            prayerKey,
            mode === 'sound',
            exactKey,
            'prayer'
          );
          setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
          return;
        }

        // 2. Pre-prayer advance reminder (5, 10, 15, or 30 minutes before — separate event!)
        if (preMins > 0 && minutesRemaining > 0 && minutesRemaining <= preMins) {
          const preKey = `asaka_prayer_${today}_${prayerKey}_pre_${preMins}m_${nextInfo.nextPrayer.time}`;
          const newNotif = triggerBrowserNotification(
            `⏳ ${nextInfo.nextPrayer.nameUz} namoziga ${minutesRemaining} daqiqa qoldi`,
            `Asaka shahrida soat ${nextInfo.nextPrayer.time} da ${nextInfo.nextPrayer.nameUz} vaqti kiradi.`,
            'prayer',
            prayerKey,
            false,
            preKey,
            'prayer'
          );
          setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
        }
      } catch {
        // ignore
      }
    };

    checkPrayerAlert();
    const interval = setInterval(checkPrayerAlert, 15000);
    return () => clearInterval(interval);
  }, [prayerSchedule]);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const lazyViewFallback = (
    <div className="min-h-[45vh] flex items-center justify-center py-16">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#10B981]/30 border-t-[#10B981] animate-spin" />
        <span className="text-xs text-[#5F736C] dark:text-[#9CAFA7] font-medium">Boʻlim yuklanmoqda...</span>
      </div>
    </div>
  );

  // Standalone Uzbek Cyrillic Masjid Namoz Vaqtlari Tablosi (/masjid-tv)
  if (activeTab === 'masjid_tv') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={lazyViewFallback}>
          <MasjidTvTabloPage onExitToApp={() => handleNavigatePath('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  // Standalone full-bleed 24/7 Smart Mosque Display screen (/display)
  if (activeTab === 'display') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={lazyViewFallback}>
          <SmartMosqueDisplayPage onExitToApp={() => handleNavigatePath('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  // 1. ASAKA ZIYO Brand Logo Video Intro (First visit or admin/user replay)
  if (showBrandIntro && introConfig.active && introConfig.showMode !== 'disabled') {
    return (
      <BrandVideoIntro
        config={introConfig}
        onComplete={() => {
          markBrandIntroSeen(introConfig.version);
          setShowBrandIntro(false);
        }}
      />
    );
  }

  // 2. Post-Intro Dual Authentication Gate (Employee RBAC Login + Telegram One-Time / Mini App Login)
  if (!unifiedAuth && !guestGatePassed) {
    return (
      <AuthGateView
        onAuthenticated={(session) => {
          setUnifiedAuth(session);
        }}
        onContinueAsGuest={() => {
          setGuestGatePassed(true);
        }}
        onReplayIntro={() => setShowBrandIntro(true)}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen flex flex-col bg-[#F7F5EE] text-[#0D1A15] dark:bg-[#050A08] dark:text-[#F4F1EA] transition-colors duration-200 overflow-x-hidden max-w-full">
        {/* WCAG 2.2 AA Keyboard Skip-to-Content Link */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#064E3B] focus:text-[#F7F4EC] focus:text-xs focus:font-bold focus:shadow-lg"
        >
          Asosiy kontentga oʻtish
        </a>

        {/* Global SVG Liquid Refraction Filters */}
        <LiquidGlassDefs />
        {/* Scroll-Linked Reading Progress Hairline */}
        <ScrollProgressBar />
        {/* Post-Home-Entry Branded PWA Install Experience Card */}
        <PwaInstallCard />

        {/* Top Header conforming to Editorial Masthead + Top Bar Contract */}
        <Header
          activeTab={activeTab}
          currentPath={currentPath}
          onSelectTab={handleNavigate}
          onNavigatePath={handleNavigatePath}
          prayerSchedule={prayerSchedule}
          favoritesCount={favorites.length}
          unreadNotificationsCount={unreadNotificationsCount}
          unreadMessagesCount={unreadMessagesCount}
          theme={settings.theme}
          onToggleTheme={handleCycleTheme}
          onOpenInstallModal={() => setIsInstallModalOpen(true)}
          onOpenChatModal={() => setIsChatModalOpen(true)}
          onOpenSearch={() => setIsSearchModalOpen(true)}
          onOpenTvMode={() => setIsTvModalOpen(true)}
        />

        {/* Telegram-Style Top Heads-Up Notification Banner */}
        <TelegramHeadsUpBanner onNavigate={handleNavigate} />

        {/* Graceful Offline Mode Indicator */}
        <OfflineIndicator isOffline={isOffline} />

        {/* Adaptive Tablet Rail / Desktop Sidebar + Main Content Area */}
        <div className="flex-1 flex w-full max-w-[1600px] mx-auto">
          <DesktopSidebar
            activeTab={activeTab}
            currentPath={currentPath}
            onSelectTab={handleNavigate}
            onNavigatePath={handleNavigatePath}
            onOpenTvMode={() => setIsTvModalOpen(true)}
            prayerSchedule={prayerSchedule}
          />
          <main
            id="main-content"
            className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 md:pb-12"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentPath}
                variants={pageTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
        {activeTab === 'home' && (
          <HomeView
            prayerSchedule={prayerSchedule}
            dailyAyah={DAILY_FEATURED_AYAH}
            dailyHadith={FEATURED_DAILY_HADITH}
            favorites={favorites}
            onNavigate={handleNavigate}
            onNavigatePath={handleNavigatePath}
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
            onOpenInstallModal={() => setIsInstallModalOpen(true)}
            onOpenTvMode={() => setIsTvModalOpen(true)}
          />
        )}

        <Suspense fallback={lazyViewFallback}>
        {activeTab === 'quran' && (
          <QuranEcosystemHub
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
            arabicFontSize={settings.arabicFontSize}
            onOpenPremium={() => handleNavigate('premium')}
          />
        )}

        {activeTab === 'premium' && <PremiumSubscriptionView />}

        {activeTab === 'hadith' && (
          <HadithView
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
          />
        )}

        {activeTab === 'dhikr' && (
          <DhikrView
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
            hapticEnabled={settings.hapticFeedback}
            soundEnabled={settings.tasbihSound}
          />
        )}

        {activeTab === 'prayer' && (
          <PrayerTimesView
            schedule={prayerSchedule}
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenReminderDashboard={() => handleNavigate('reminder_dashboard')}
            onOpenTvMode={() => setIsTvModalOpen(true)}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView onNavigate={handleNavigate} />
        )}

        {activeTab === 'articles' && (
          <ArticlesView
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationsView onNavigate={handleNavigate} />
        )}

        {activeTab === 'daily_archive' && (
          <DailyArchiveView
            onBack={() => handleNavigate('home')}
            onNavigate={handleNavigate}
            onToggleFavorite={handleToggleFavorite}
            isFavorited={isFavorited}
          />
        )}

        {activeTab === 'news' && <NewsView />}

        {activeTab === 'announcements' && <AnnouncementsView />}

        {activeTab === 'quiz' && (
          <QuizView onOpenQuranQuiz={() => handleNavigate('quran_quiz')} />
        )}

        {activeTab === 'quran_quiz' && <DailyQuranQuizView />}

        {activeTab === 'calendar' && <CalendarView />}

        {activeTab === 'reminder_dashboard' && (
          <ReminderDashboard
            schedule={prayerSchedule}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onBack={() => handleNavigate('prayer')}
          />
        )}

        {activeTab === 'favorites' && (
          <FavoritesView
            favorites={favorites}
            onRemoveFavorite={handleRemoveFavorite}
            onClearAll={handleClearAllFavorites}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'profile' && (
          <UserProfileView
            favorites={favorites}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenInstallModal={() => setIsInstallModalOpen(true)}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPortal
            currentSchedule={prayerSchedule}
            onUpdateSchedule={handleUpdateSchedule}
            onExitAdmin={() => handleNavigate('home')}
          />
        )}

        {activeTab === 'khatm_planner' && <KhatmPlannerView />}

        {activeTab === 'prayer_journal' && <PrayerJournalView />}

        {activeTab === 'mosque_events' && <MosqueEventsView />}

        {activeTab === 'fasting' && <FastingView />}

        {activeTab === 'library' && <DigitalLibraryView />}

        {activeTab === 'ask_imam' && <AskImamView />}

        {activeTab === 'community' && <CommunityHubView onNavigatePath={handleNavigatePath} />}

        {activeTab === 'ziyo_life' && (
          <ZiyoDigitalLifeRouter
            route={parsedRoute.ziyoRoute || { view: 'hub' }}
            onNavigatePath={handleNavigatePath}
          />
        )}

        {activeTab === 'ai_assistant' && (
          <AiAssistantView
            onNavigate={handleNavigate}
            onOpenSearch={() => setIsSearchModalOpen(true)}
            onOpenTvMode={() => setIsTvModalOpen(true)}
            onToggleTheme={handleCycleTheme}
          />
        )}

        {activeTab === 'search' && (
          <GlobalSearchView onNavigate={handleNavigate} onNavigatePath={handleNavigatePath} />
        )}

        {activeTab === 'achievements' && <IslamicAchievementsView />}

        {activeTab === 'hifz_istiqomat' && <HifzIstiqomatView />}

        {activeTab === 'academy' && <QuranAcademyView />}

        {activeTab === 'scholars' && <ScholarsView onNavigate={handleNavigate} />}

        {activeTab === 'mosques' && <MosquesDirectoryView />}

        {activeTab === 'media_center' &&
          (parsedRoute.mediaRoute ? (
            <EditorialMediaRouter
              currentPath={currentPath}
              mediaRoute={parsedRoute.mediaRoute}
              favorites={favorites}
              onNavigatePath={handleNavigatePath}
              onToggleFavorite={handleToggleFavorite}
              isFavorited={isFavorited}
            />
          ) : (
            <MediaCenterView />
          ))}

        {activeTab === 'all_sections' && (
          <AllSectionsHubView
            onNavigatePath={handleNavigatePath}
            onOpenInstallModal={() => setIsInstallModalOpen(true)}
            onOpenTvMode={() => setIsTvModalOpen(true)}
            unreadNotificationsCount={unreadNotificationsCount}
            unreadMessagesCount={unreadMessagesCount}
            favoritesCount={favorites.length}
          />
        )}

        {activeTab === 'not_found' && (
          <NotFoundPage pathname={currentPath} onNavigatePath={handleNavigatePath} />
        )}
        </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

      {/* Institutional Editorial Footer */}
      <Footer onSelectTab={handleNavigate} />

      {/* Mobile Bottom Navigation (12vh sticky cap) */}
      <MobileNav
        activeTab={activeTab}
        onSelectTab={handleNavigate}
        onOpenMoreMenu={() => setIsMobileMenuOpen(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* 2026 Categorized & Searchable Mobile Ecosystem Sheet */}
      <Modal
        isOpen={isMobileMenuOpen}
        onClose={() => {
          setIsMobileMenuOpen(false);
          setMobileMenuSearch('');
        }}
        title="Barcha boʻlimlar"
        subtitle="ASAKA ZIYO — Islomiy raqamli ekotizim"
        maxWidth="md"
      >
        <div className="space-y-4">
          {/* Quick Live Filter */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#5F736C] dark:text-[#8EA39B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mobileMenuSearch}
              onChange={(e) => setMobileMenuSearch(e.target.value)}
              placeholder="Boʻlim nomini qidiring (masalan: Qurʼon, Qibla, Roʻza)..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0F1A16] border border-[#064E3B]/[0.12] dark:border-white/[0.1] text-xs text-[#0B1B16] dark:text-[#F7F5F0] placeholder-[#5F736C] dark:placeholder-[#7A9088] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#10B981]"
            />
          </div>

          {/* Primary Platform Quick Actions */}
          {!mobileMenuSearch.trim() && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsInstallModalOpen(true);
                }}
                className="w-full min-h-[48px] flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] font-semibold text-xs cursor-pointer transition-opacity hover:opacity-95"
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Ilovani oʻrnatish (PWA)</span>
                </span>
                <span className="text-[11px] font-mono-numbers opacity-85">Oflayn</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsTvModalOpen(true);
                }}
                className="w-full min-h-[48px] flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0B1713] border border-white/[0.12] text-[#F7F5F0] font-semibold text-xs cursor-pointer hover:border-[#10B981]/50 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#C8A85E] shrink-0" />
                  <span>Masjid Jamoat Ekrani (TV)</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#8EA39B]" />
              </button>
            </div>
          )}

          {/* Categorized Modules */}
          <div className="space-y-4">
            {[
              {
                group: 'Ibodat va Vaqt',
                items: [
                  { id: 'home', label: 'Bosh sahifa' },
                  { id: 'prayer', label: 'Namoz vaqtlari' },
                  { id: 'mosques', label: 'Masjidlar va Qibla' },
                  { id: 'calendar', label: 'Hijriy taqvim' },
                  { id: 'dhikr', label: 'Zikr va duolar' },
                  { id: 'fasting', label: 'Roʻza yordamchisi' },
                  { id: 'prayer_journal', label: 'Namoz kundaligi' },
                  { id: 'display', label: 'Smart Mosque Display (TV)' },
                ],
              },
              {
                group: 'Qurʼon va Ilm',
                items: [
                  { id: 'quran', label: 'Qurʼoni Karim' },
                  { id: 'hifz_istiqomat', label: 'Hifz va Istiqomat' },
                  { id: 'academy', label: 'Qurʼon Akademiyasi' },
                  { id: 'khatm_planner', label: 'Qurʼon xatmi rejasi' },
                  { id: 'hadith', label: 'Hadislar toʻplami' },
                  { id: 'scholars', label: 'Ulamolar va meros' },
                  { id: 'library', label: 'Raqamli kutubxona' },
                  { id: 'articles', label: 'Ilmiy maqolalar' },
                ],
              },
              {
                group: 'AI, Media va Jamiyat',
                items: [
                  { id: 'ziyo_life', label: 'ZIYO Raqamli Hayot (7 xizmat)' },
                  { id: 'ai_assistant', label: 'Islomiy AI yordamchi' },
                  { id: 'quran_quiz', label: 'Qurʼon viktorinasi (9:16)' },
                  { id: 'quiz', label: 'Kunlik viktorina' },
                  { id: 'media_center', label: 'Media markazi' },
                  { id: 'ask_imam', label: 'Imomga savol' },
                  { id: 'mosque_events', label: 'Masjid tadbirlari' },
                  { id: 'messages', label: 'Xabarlar kanali' },
                  { id: 'news', label: 'Yangiliklar' },
                  { id: 'announcements', label: 'Eʼlonlar' },
                ],
              },
              {
                group: 'Shaxsiy va Tizim',
                items: [
                  { id: 'premium', label: 'Premium Obuna & Tanlov' },
                  { id: 'notifications', label: 'Bildirishnomalar' },
                  { id: 'achievements', label: 'Shaxsiy yutuqlar' },
                  { id: 'favorites', label: 'Sevimlilar' },
                  { id: 'profile', label: 'Shaxsiy profil' },
                  { id: 'settings', label: 'Sozlamalar' },
                ],
              },
            ].map((section) => {
              const q = mobileMenuSearch.trim().toLowerCase();
              const visible = q
                ? section.items.filter(
                    (it) =>
                      it.label.toLowerCase().includes(q) ||
                      section.group.toLowerCase().includes(q)
                  )
                : section.items;

              if (visible.length === 0) return null;

              return (
                <div key={section.group} className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#5F736C] dark:text-[#8EA39B] px-0.5">
                    {section.group}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {visible.map((item) => {
                      const isCurrent = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id as NavigationTab)}
                          className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer font-medium ${
                            isCurrent
                              ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] border-[#064E3B] dark:border-[#10B981] font-semibold'
                              : 'border-[#064E3B]/[0.08] dark:border-white/[0.08] bg-[#F7F5F0] dark:bg-[#0F1A16] text-[#0B1B16] dark:text-[#E5ECE9] hover:border-[#064E3B]/30 dark:hover:border-white/20'
                          }`}
                        >
                          <span className="line-clamp-1">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setIsChatModalOpen(true);
              }}
              className="w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-xl bg-[#F2EFE9] dark:bg-[#0F1A16] border border-[#064E3B]/[0.12] dark:border-white/[0.1] text-[#0B1B16] dark:text-[#F7F5F0] font-semibold text-xs cursor-pointer hover:border-[#064E3B]/35 dark:hover:border-[#10B981]/40 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle className="w-4 h-4 text-[#064E3B] dark:text-[#10B981] shrink-0" />
                <span>Maʼmuriyat bilan muloqot va yordam</span>
              </span>
              <span className="text-xs font-semibold text-[#064E3B] dark:text-[#10B981]">
                Yozish
              </span>
            </button>

            <DeveloperAttribution compact />
          </div>
        </div>
      </Modal>

      {/* Floating Smart App Installation Banner */}
      <AppInstallBanner onOpenInstallModal={() => setIsInstallModalOpen(true)} />

      {/* On-Demand Lazy Modals (loaded only when opened) */}
      <Suspense fallback={null}>
        {isInstallModalOpen && (
          <AppInstallModal
            isOpen={isInstallModalOpen}
            onClose={() => setIsInstallModalOpen(false)}
          />
        )}

        {isChatModalOpen && (
          <SupportChatModal
            isOpen={isChatModalOpen}
            onClose={() => setIsChatModalOpen(false)}
          />
        )}

        {isSearchModalOpen && (
          <GlobalSearchModal
            isOpen={isSearchModalOpen}
            onClose={() => setIsSearchModalOpen(false)}
            onNavigate={handleNavigate}
          />
        )}

        {isTvModalOpen && (
          <SmartTvModal
            isOpen={isTvModalOpen}
            onClose={() => setIsTvModalOpen(false)}
            schedule={prayerSchedule}
            dailyAyah={DAILY_FEATURED_AYAH}
            dailyHadith={FEATURED_DAILY_HADITH}
            onOpenSmartDisplay={(profile) => {
              setIsTvModalOpen(false);
              try {
                const targetUrl = profile ? `/display?template=${encodeURIComponent(profile)}` : '/display';
                window.history.pushState({}, '', targetUrl);
              } catch {
                // ignore history error
              }
              handleNavigate('display');
            }}
          />
        )}

        {isOnboardingOpen && (
          <OnboardingModal
            isOpen={isOnboardingOpen}
            onClose={() => setIsOnboardingOpen(false)}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {isPrivacyModalOpen && (
          <PrivacyPolicyModal
            isOpen={isPrivacyModalOpen}
            onClose={() => setIsPrivacyModalOpen(false)}
            onOpenAccountDelete={() => handleNavigate('profile')}
          />
        )}
      </Suspense>

      {/* Non-Intrusive PWA Update Available Toast */}
      {pwaUpdateApply && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-[90] max-w-xs rounded-2xl border border-[#c5a869]/50 bg-[#071614]/95 text-stone-100 shadow-2xl p-3.5 backdrop-blur-md flex items-center gap-3"
        >
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[#e5c97b]">Yangi talqin tayyor</div>
            <div className="text-[11px] text-stone-300 leading-snug">
              ASAKA ZIYO yangilandi. Oflayn audio saqlanib qoladi.
            </div>
          </div>
          <button
            type="button"
            disabled={isUpdatingPwa}
            onClick={async () => {
              setIsUpdatingPwa(true);
              try {
                await pwaUpdateApply();
              } finally {
                setIsUpdatingPwa(false);
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-[#04120d] text-xs font-bold hover:bg-emerald-400 transition-colors shrink-0 cursor-pointer"
          >
            {isUpdatingPwa ? 'Yuklanmoqda...' : 'Yangilash'}
          </button>
          <button
            type="button"
            aria-label="Yopish"
            onClick={() => setPwaUpdateApply(null)}
            className="text-stone-400 hover:text-white text-xs px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Persistent Global Audio Mini/Expanded Players */}
      <PersistentAudioPlayer />
      <GlobalQuranMiniPlayer />
      </div>
    </MotionConfig>
  );
}
