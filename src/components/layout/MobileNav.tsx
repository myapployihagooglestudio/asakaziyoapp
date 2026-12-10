import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'motion/react';
import { NavigationTab } from '../../types';
import { Home, BookOpen, Newspaper, Clock, LayoutGrid } from 'lucide-react';
import { triggerTactileHaptic } from '../../utils/motionSystem';

interface MobileNavProps {
  activeTab: NavigationTab | 'not_found';
  onSelectTab: (tab: NavigationTab) => void;
  onOpenMoreMenu?: () => void;
  unreadNotificationsCount?: number;
  unreadMessagesCount?: number;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeTab,
  onSelectTab,
  unreadNotificationsCount = 0,
  unreadMessagesCount = 0,
}) => {
  const { t } = useTranslation('navigation');
  const prefersReduced = useReducedMotion();

  const totalBadge = unreadNotificationsCount + unreadMessagesCount;

  const items: { id: NavigationTab; labelKey: string; fallback: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', labelKey: 'home', fallback: 'Bosh sahifa', icon: <Home className="w-[19px] h-[19px]" /> },
    { id: 'prayer', labelKey: 'prayer', fallback: 'Namoz', icon: <Clock className="w-[19px] h-[19px]" /> },
    { id: 'quran', labelKey: 'quran', fallback: 'Qurʼon', icon: <BookOpen className="w-[19px] h-[19px]" /> },
    { id: 'media_center', labelKey: 'media_center', fallback: 'Medialar', icon: <Newspaper className="w-[19px] h-[19px]" /> },
    {
      id: 'all_sections',
      labelKey: 'all_sections',
      fallback: 'Barchasi',
      icon: <LayoutGrid className="w-[19px] h-[19px]" />,
      badge: totalBadge,
    },
  ];

  const isTabHighlighted = (id: NavigationTab) => {
    if (id === 'media_center') {
      return ['media_center', 'articles', 'news', 'announcements', 'mosque_events'].includes(activeTab);
    }
    if (id === 'quran') {
      return ['quran', 'hifz_istiqomat', 'academy', 'khatm_planner', 'quran_quiz'].includes(activeTab);
    }
    if (id === 'prayer') {
      return ['prayer', 'reminder_dashboard', 'prayer_journal', 'calendar', 'fasting', 'mosques'].includes(activeTab);
    }
    if (id === 'all_sections') {
      return [
        'all_sections',
        'community',
        'hadith',
        'dhikr',
        'ai_assistant',
        'search',
        'library',
        'scholars',
        'ask_imam',
        'quiz',
        'premium',
        'daily_archive',
        'profile',
        'favorites',
        'settings',
        'notifications',
        'messages',
        'achievements',
        'admin',
      ].includes(activeTab);
    }
    return activeTab === id;
  };

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-3 pb-safe pt-1.5">
      <nav
        className="pointer-events-auto max-w-md mx-auto rounded-[28px] az-liquid-glass-dock px-2 py-1.5"
        aria-label="Mobil asosiy navigatsiya"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          {items.map((item) => {
            const isActive = isTabHighlighted(item.id);
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                onClick={() => {
                  triggerTactileHaptic(8);
                  onSelectTab(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center min-h-[48px] px-1 rounded-[22px] transition-colors cursor-pointer min-w-0 ${
                  isActive
                    ? 'text-[#F7F5EE] dark:text-[#051812] font-bold'
                    : 'text-[#4B665D] dark:text-[#98B2A8] hover:text-[#091813] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-dock-active-pill"
                    className="absolute inset-0 rounded-[22px] bg-[#064E3B] dark:bg-[#E3CC93] shadow-[0_8px_20px_-8px_rgba(6,78,59,0.65)] dark:shadow-[0_8px_20px_-8px_rgba(227,204,147,0.5)]"
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 32 }
                    }
                  />
                )}
                <span className="relative z-10 mb-0.5">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center leading-none tabular-nums ring-2 ring-white dark:ring-[#0A1713]">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="relative z-10 text-[10px] tracking-tight whitespace-nowrap truncate max-w-full leading-none px-0.5">
                  {t(item.labelKey, item.fallback)}
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
