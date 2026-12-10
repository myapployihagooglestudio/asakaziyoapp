import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { NavigationTab, PrayerSchedule } from '../../types';
import { LanguageSelector } from '../ui/LanguageSelector';
import { PREMIUM_EASE } from '../ui/MotionPrimitives';
import { isAdminAuthenticated } from '../../utils/firebaseClient';
import { getNextPrayerCalculation } from '../../utils/prayerTimeUtils';
import { toNewUzbekAlphabet } from '../../utils/newUzbekAlphabet';
import {
  Shield,
  Bookmark,
  Settings as SettingsIcon,
  Smartphone,
  MessageSquare,
  Bell,
  MessageSquareText,
  User,
  Search,
  Tv,
  Sun,
  Moon,
  Monitor,
  Sparkles,
  Grid2x2,
  X,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface HeaderProps {
  activeTab: NavigationTab | 'not_found';
  currentPath?: string;
  onSelectTab: (tab: NavigationTab) => void;
  onNavigatePath?: (path: string) => void;
  prayerSchedule?: PrayerSchedule;
  favoritesCount: number;
  unreadNotificationsCount?: number;
  unreadMessagesCount?: number;
  theme?: 'dark' | 'light' | 'system';
  onToggleTheme?: () => void;
  onOpenInstallModal?: () => void;
  onOpenChatModal?: () => void;
  onOpenSearch?: () => void;
  onOpenTvMode?: () => void;
  onOpenMoreMenu?: () => void;
}

const SECTION_META: Partial<Record<NavigationTab, { labelKey: string; fallback: string }>> = {
  home: { labelKey: 'home', fallback: 'Bosh sahifa' },
  all_sections: { labelKey: 'all_sections', fallback: 'Barchasi' },
  ziyo_life: { labelKey: 'ziyo_life', fallback: 'ZIYO Raqamli Hayot' },
  prayer: { labelKey: 'prayer', fallback: 'Namoz vaqtlari' },
  quran: { labelKey: 'quran', fallback: 'Qurʼoni Karim' },
  hadith: { labelKey: 'hadith', fallback: 'Hadislar' },
  dhikr: { labelKey: 'dhikr', fallback: 'Zikr va duolar' },
  ai_assistant: { labelKey: 'ai_assistant', fallback: 'AI Ustoz' },
  hifz_istiqomat: { labelKey: 'hifz_istiqomat', fallback: 'Hifz va Istiqomat' },
  academy: { labelKey: 'academy', fallback: 'Qurʼon Akademiyasi' },
  khatm_planner: { labelKey: 'khatm_planner', fallback: 'Xatm Rejasi' },
  articles: { labelKey: 'articles', fallback: 'Maqolalar' },
  news: { labelKey: 'news', fallback: 'Yangiliklar' },
  announcements: { labelKey: 'announcements', fallback: 'Eʼlonlar' },
  mosque_events: { labelKey: 'mosque_events', fallback: 'Tadbirlar' },
  library: { labelKey: 'library', fallback: 'Kutubxona' },
  scholars: { labelKey: 'scholars', fallback: 'Ulamolar' },
  mosques: { labelKey: 'mosques', fallback: 'Masjidlar va Qibla' },
  media_center: { labelKey: 'media_center', fallback: 'Media Markaz' },
  calendar: { labelKey: 'calendar', fallback: 'Hijriy Taqvim' },
  fasting: { labelKey: 'fasting', fallback: 'Roʻza Yordamchisi' },
  ask_imam: { labelKey: 'ask_imam', fallback: 'Imomga Savol' },
  quiz: { labelKey: 'quiz', fallback: 'Viktorina' },
  quran_quiz: { labelKey: 'quran_quiz', fallback: 'Qurʼon Viktorinasi' },
  favorites: { labelKey: 'favorites', fallback: 'Sevimlilar' },
  notifications: { labelKey: 'notifications', fallback: 'Bildirishnomalar' },
  messages: { labelKey: 'messages', fallback: 'Xabarlar' },
  admin: { labelKey: 'admin', fallback: 'Maʼmuriyat' },
  settings: { labelKey: 'settings', fallback: 'Sozlamalar' },
  profile: { labelKey: 'profile', fallback: 'Profil' },
  premium: { labelKey: 'premium', fallback: 'Premium Obuna' },
  community: { labelKey: 'community', fallback: 'Hamjamiyat' },
};

const QUICK_RIBBON_LINKS: Array<{
  id: string;
  tab: NavigationTab;
  path?: string;
  labelKey: string;
  fallback: string;
}> = [
  { id: 'home', tab: 'home', path: '/', labelKey: 'home', fallback: 'Asosiy' },
  { id: 'community', tab: 'community', path: '/community', labelKey: 'community', fallback: 'Hamjamiyat' },
  { id: 'news', tab: 'media_center', path: '/media/news', labelKey: 'news', fallback: 'Yangiliklar' },
  { id: 'articles', tab: 'media_center', path: '/media/articles', labelKey: 'articles', fallback: 'Maqolalar' },
  { id: 'quran', tab: 'quran', labelKey: 'quran', fallback: 'Qurʼon' },
  { id: 'prayer', tab: 'prayer', labelKey: 'prayer', fallback: 'Namoz vaqtlari' },
  { id: 'hadith', tab: 'hadith', labelKey: 'hadith', fallback: 'Hadislar' },
  { id: 'dhikr', tab: 'dhikr', labelKey: 'dhikr', fallback: 'Zikr va duolar' },
  { id: 'media', tab: 'media_center', path: '/media', labelKey: 'media_center', fallback: 'Medialar' },
  { id: 'hifz', tab: 'hifz_istiqomat', labelKey: 'hifz_istiqomat', fallback: 'Hifz' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  currentPath = '/',
  onSelectTab,
  onNavigatePath,
  prayerSchedule,
  favoritesCount,
  unreadNotificationsCount = 0,
  unreadMessagesCount = 0,
  theme = 'dark',
  onToggleTheme,
  onOpenInstallModal,
  onOpenChatModal,
  onOpenSearch,
  onOpenTvMode,
}) => {
  const { t, i18n } = useTranslation(['navigation', 'common', 'prayer']);
  const prefersReduced = useReducedMotion();
  const currentLang = i18n.language || 'uz-Latn';
  const localizeHeaderCopy = (uz: string, cyrl: string, ru: string, en: string) => {
    if (currentLang === 'uz-Cyrl') return cyrl;
    if (currentLang === 'ru') return ru;
    if (currentLang === 'en') return en;
    if (currentLang === 'uz-Latn-new') return toNewUzbekAlphabet(uz);
    return uz;
  };
  const [toolsOpen, setToolsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminAuthenticated());
  const [nextPrayer, setNextPrayer] = useState(() =>
    prayerSchedule?.times ? getNextPrayerCalculation(prayerSchedule.times) : null,
  );
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();

  useEffect(() => {
    if (!prayerSchedule?.times) return;
    const tick = () => setNextPrayer(getNextPrayerCalculation(prayerSchedule.times));
    tick();
    const timer = setInterval(tick, 15000);
    return () => clearInterval(timer);
  }, [prayerSchedule?.times]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAdmin = () => setIsAdmin(isAdminAuthenticated());
    window.addEventListener('storage', syncAdmin);
    window.addEventListener('asaka-admin-auth-changed', syncAdmin);
    window.addEventListener('asaka-unified-auth-changed', syncAdmin);
    return () => {
      window.removeEventListener('storage', syncAdmin);
      window.removeEventListener('asaka-admin-auth-changed', syncAdmin);
      window.removeEventListener('asaka-unified-auth-changed', syncAdmin);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const scrolled = window.scrollY > 24;
      setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (tab: NavigationTab) => {
    onSelectTab(tab);
    setToolsOpen(false);
  };

  const activeSection = activeTab !== 'not_found' ? SECTION_META[activeTab] : undefined;

  const getThemeIcon = () => {
    if (theme === 'light') return <Sun className="w-[17px] h-[17px] text-[#064E3B]" />;
    if (theme === 'system') return <Monitor className="w-[17px] h-[17px] text-[#C8A85E]" />;
    return <Moon className="w-[17px] h-[17px] text-[#C8A85E]" />;
  };

  const popoverItems: Array<{
    id: NavigationTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'messages',
      label: localizeHeaderCopy('Rasmiy Xabarlar kanali', 'Расмий Хабарлар канали', 'Официальный канал новостей', 'Official Broadcast Channel'),
      icon: <MessageSquareText className="w-4 h-4" />,
      badge: unreadMessagesCount,
    },
    {
      id: 'favorites',
      label: t('navigation:favorites', 'Sevimlilar'),
      icon: <Bookmark className="w-4 h-4" />,
      badge: favoritesCount,
    },
    {
      id: 'profile',
      label: localizeHeaderCopy('Shaxsiy profil', 'Шахсий профил', 'Личный профиль', 'Personal Profile'),
      icon: <User className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: t('navigation:settings', 'Sozlamalar'),
      icon: <SettingsIcon className="w-4 h-4" />,
    },
    ...(isAdmin
      ? [
          {
            id: 'admin' as NavigationTab,
            label: t('navigation:admin', 'Maʼmuriyat konsoli'),
            icon: <Shield className="w-4 h-4 text-[#C8A85E]" />,
          },
        ]
      : []),
  ];

  return (
    <header
      className={`sticky top-0 z-40 w-full bg-[#F7F5EE]/92 dark:bg-[#050A08]/92 backdrop-blur-xl border-b border-[#091813]/[0.08] dark:border-white/[0.08] pt-safe transition-shadow duration-200 ${
        isScrolled ? 'shadow-[0_12px_32px_-16px_rgba(6,24,18,0.16)] dark:shadow-[0_14px_36px_-14px_rgba(0,0,0,0.88)]' : ''
      }`}
    >
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2.5 sm:gap-4 h-14 sm:h-16">
          {/* Zone 1: Editorial Masthead Brand Mark + Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="group flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <div className="relative w-9 h-9 rounded-xl overflow-hidden bg-white ring-1 ring-[#064E3B]/18 dark:ring-white/15 shadow-xs transition-transform duration-150 group-hover:scale-[1.03]">
                <img
                  src="/assets/aistudio/IMG_20261114_084331_924_8f6ccba1.jpg"
                  alt="ASAKA ZIYO"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col">
                <span className="font-display text-[15px] sm:text-base font-extrabold tracking-[-0.025em] text-[#091813] dark:text-[#F5F2EA] leading-none">
                  {t('common:appName', 'ASAKA ZIYO')}
                </span>
                <span className="hidden sm:block text-[10px] font-semibold tracking-[0.06em] uppercase text-[#064E3B] dark:text-[#34D399] mt-0.5 leading-none">
                  {localizeHeaderCopy('Islomiy Media & Xizmatlar', 'Исломий Медиа & Хизматлар', 'Исламское Медиа и Сервисы', 'Islamic Media & Services')}
                </span>
              </div>
            </button>

            {activeSection && activeTab !== 'home' && (
              <nav
                aria-label="Sahifa yoʻnalishi"
                className="hidden lg:flex items-center gap-1.5 pl-3 border-l border-[#091813]/12 dark:border-white/[0.1] min-w-0"
              >
                <button
                  type="button"
                  onClick={() => handleNavClick('home')}
                  className="text-xs font-medium text-[#556C64] dark:text-[#8FA79E] hover:text-[#064E3B] dark:hover:text-[#F5F2EA] transition-colors cursor-pointer shrink-0"
                >
                  {t('navigation:home', 'Bosh sahifa')}
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-[#7C938B] dark:text-[#6B8279] shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold text-[#091813] dark:text-[#F5F2EA] truncate">
                  {t(`navigation:${activeSection.labelKey}`, activeSection.fallback)}
                </span>
              </nav>
            )}
          </div>

          {/* Zone 2: Center Editorial Search Command Bar */}
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="hidden md:flex items-center justify-between gap-3 flex-1 max-w-md h-10 px-4 rounded-xl bg-white/85 dark:bg-[#0C1713]/90 border border-[#091813]/[0.085] dark:border-white/[0.09] hover:border-[#064E3B]/32 dark:hover:border-emerald-400/32 text-left transition-colors cursor-pointer group"
              aria-label="Global Qidiruv (Ctrl+K)"
            >
              <span className="flex items-center gap-2.5 text-xs text-[#556C64] dark:text-[#8FA79E] group-hover:text-[#091813] dark:group-hover:text-[#F5F2EA] truncate">
                <Search className="w-3.5 h-3.5 shrink-0 text-[#064E3B] dark:text-emerald-400" />
                <span className="truncate">
                  {localizeHeaderCopy(
                    'Yangilik, maqola, Qurʼon, hadis qidirish...',
                    'Янгилик, мақола, Қуръон, ҳадис қидириш...',
                    'Поиск новостей, статей, Корана, хадисов...',
                    'Search news, articles, Quran, hadiths...'
                  )}
                </span>
              </span>
              <kbd className="hidden lg:inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-white dark:bg-white/[0.07] border border-[#091813]/10 dark:border-white/[0.08] text-[10px] font-mono-numbers font-semibold text-[#556C64] dark:text-[#9AB0A7] shrink-0">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Zone 3: Calm Utility Cluster (WCAG 44px touch targets) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#2A433B] dark:text-[#D4DDD8] hover:bg-[#064E3B]/7 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                aria-label="Global Qidiruv"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNavClick('ai_assistant')}
              className={`hidden md:inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'ai_assistant'
                  ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-[#064E3B]/8 text-[#064E3B] hover:bg-[#064E3B]/14 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/18'
              }`}
              title="ASAKA ZIYO AI Ustoz"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">AI Ustoz</span>
            </button>

            <LanguageSelector variant="compact" />

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#064E3B]/10 dark:border-white/[0.09] bg-[#FAF8F2]/80 dark:bg-white/[0.05] hover:border-[#064E3B]/25 dark:hover:border-white/[0.2] transition-colors cursor-pointer"
                title={
                  theme === 'dark'
                    ? 'Mavzu: Qorongʻi'
                    : theme === 'light'
                    ? 'Mavzu: Yorugʻ'
                    : 'Mavzu: Tizim'
                }
                aria-label="Mavzuni almashtirish"
              >
                {getThemeIcon()}
              </button>
            )}

            {/* Notifications */}
            <button
              type="button"
              onClick={() => handleNavClick('notifications')}
              className={`relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-[#064E3B]/10 text-[#064E3B] dark:bg-white/[0.1] dark:text-white'
                  : 'text-[#334F46] dark:text-[#C5D4CE] hover:bg-[#064E3B]/7 dark:hover:bg-white/[0.07]'
              }`}
              aria-label="Bildirishnomalar"
              title="Bildirishnomalar"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-2 right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center leading-none tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Quick Workspace Tools Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setToolsOpen((prev) => !prev)}
                className={`relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                  toolsOpen
                    ? 'bg-[#064E3B] text-white border-[#064E3B] dark:bg-white/15 dark:border-white/25'
                    : 'border-[#064E3B]/10 dark:border-white/[0.09] bg-[#FAF8F2]/80 dark:bg-white/[0.05] text-[#334F46] dark:text-[#D4DDD8] hover:border-[#064E3B]/25 dark:hover:border-white/[0.2]'
                }`}
                aria-label="Tezkor xizmatlar va vositalar"
                aria-expanded={toolsOpen}
                title="Tezkor vositalar (PWA, TV, Profil, Sozlamalar)"
              >
                {toolsOpen ? <X className="w-4 h-4" /> : <Grid2x2 className="w-4 h-4" />}
              </button>

              <AnimatePresence>
                {toolsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setToolsOpen(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: PREMIUM_EASE }}
                      className="absolute right-0 mt-2.5 w-72 rounded-[26px] az-liquid-glass-modal p-3 z-40 space-y-2"
                    >
                      <div className="px-2.5 pt-1 pb-2 border-b border-[#064E3B]/8 dark:border-white/[0.07] flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5F776F] dark:text-[#8FA69D]">
                          Platforma vositalari
                        </span>
                        <span className="text-[10px] font-mono-numbers text-emerald-700 dark:text-emerald-400 font-semibold">
                          PWA
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {onOpenInstallModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setToolsOpen(false);
                              if (isInstallable) {
                                promptInstall();
                              } else {
                                onOpenInstallModal();
                              }
                            }}
                            className="flex flex-col items-start gap-1.5 p-3 rounded-2xl bg-[#064E3B] text-[#F7F5F0] dark:bg-[#C8A85E] dark:text-[#07110D] font-bold text-xs cursor-pointer hover:brightness-105 transition-all"
                          >
                            <Smartphone className="w-4 h-4" />
                            <span>Ilova (PWA)</span>
                          </button>
                        )}
                        {onOpenTvMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setToolsOpen(false);
                              onOpenTvMode();
                            }}
                            className="flex flex-col items-start gap-1.5 p-3 rounded-2xl bg-[#EFECE3] dark:bg-white/[0.06] text-[#0B1B16] dark:text-[#F7F5F0] border border-[#064E3B]/10 dark:border-white/[0.08] font-semibold text-xs cursor-pointer hover:border-[#064E3B]/25 dark:hover:border-white/20 transition-all"
                          >
                            <Tv className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
                            <span>Masjid TV</span>
                          </button>
                        )}
                      </div>

                      {!isInstalled && (isInstallable || isIOS) && (
                        <button
                          type="button"
                          onClick={() => {
                            setToolsOpen(false);
                            if (isInstallable) {
                              promptInstall();
                            } else {
                              onOpenInstallModal?.();
                            }
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-600/18 transition-colors cursor-pointer"
                        >
                          <Smartphone className="w-4 h-4 shrink-0" />
                          <span>Ilovani ekranga oʻrnatish</span>
                        </button>
                      )}

                      <div className="space-y-0.5 pt-1">
                        {popoverItems.map((row) => (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() => handleNavClick(row.id)}
                            className="w-full min-h-[42px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#1E3A32] dark:text-[#D4DDD8] hover:bg-[#064E3B]/7 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              {row.icon}
                              <span>{row.label}</span>
                            </span>
                            {row.badge ? (
                              <span className="font-mono-numbers text-[11px] font-bold text-[#064E3B] dark:text-emerald-300">
                                {row.badge}
                              </span>
                            ) : null}
                          </button>
                        ))}
                        {onOpenChatModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setToolsOpen(false);
                              onOpenChatModal();
                            }}
                            className="w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#1E3A32] dark:text-[#D4DDD8] hover:bg-[#064E3B]/7 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Maʼmuriyatga murojaat</span>
                          </button>
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Editorial Category Ribbon + Live Asaka Next Prayer (hidden on mobile to preserve <= 15vh cap) */}
      <div className="hidden md:block border-t border-[#091813]/[0.065] dark:border-white/[0.06] bg-[#FFFFFF]/72 dark:bg-[#07100D]/90">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center justify-between gap-4">
          <nav
            aria-label="Asosiy kategoriyalar"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {QUICK_RIBBON_LINKS.map((link) => {
              const isCurrent = link.path
                ? link.path === '/'
                  ? activeTab === 'home' && currentPath === '/'
                  : link.path === '/media'
                    ? currentPath === '/media'
                    : currentPath === link.path || currentPath.startsWith(`${link.path}/`)
                : activeTab === link.tab;

              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => {
                    setToolsOpen(false);
                    if (link.path && onNavigatePath) {
                      onNavigatePath(link.path);
                    } else {
                      onSelectTab(link.tab);
                    }
                  }}
                  className={`relative px-2.5 h-10 inline-flex items-center text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'text-[#064E3B] dark:text-[#34D399]'
                      : 'text-[#3F5850] dark:text-[#9AB0A7] hover:text-[#091813] dark:hover:text-[#F5F2EA]'
                  }`}
                >
                  <span>{t(`navigation:${link.labelKey}`, link.fallback)}</span>
                  {isCurrent && (
                    <motion.span
                      layoutId="header-ribbon-active-bar"
                      transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#064E3B] dark:bg-[#C8A85E]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {nextPrayer?.nextPrayer && (
            <button
              type="button"
              onClick={() => handleNavClick('prayer')}
              className="shrink-0 inline-flex items-center gap-2 text-[11px] font-semibold text-[#3F5850] dark:text-[#A8BFB6] hover:text-[#064E3B] dark:hover:text-[#34D399] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E]" aria-hidden="true" />
              <span>Asaka · {t(`prayer:${nextPrayer.nextPrayer.key}`, nextPrayer.nextPrayer.nameUz)}</span>
              <span className="font-mono-numbers font-bold text-[#091813] dark:text-[#F5F2EA]">
                {nextPrayer.nextPrayer.time}
              </span>
              <span aria-hidden="true" className="opacity-35">·</span>
              <span className="font-mono-numbers text-[#064E3B] dark:text-[#E3CC93] font-bold">
                {nextPrayer.countdownText}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
