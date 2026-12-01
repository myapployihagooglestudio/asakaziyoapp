import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'motion/react';
import { NavigationTab } from '../../types';
import { Home, BookOpen, Newspaper, Clock, User, LayoutGrid } from 'lucide-react';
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

  const items: { id: NavigationTab; labelKey: string; fallback: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', labelKey: 'home', fallback: 'Bosh sahifa', icon: <Home className="w-[18px] h-[18px]" /> },
    { id: 'quran', labelKey: 'quran', fallback: 'Qurʼon', icon: <BookOpen className="w-[18px] h-[18px]" /> },
    { id: 'media_center', labelKey: 'media_center', fallback: 'Medialar', icon: <Newspaper className="w-[18px] h-[18px]" /> },
    { id: 'prayer', labelKey: 'prayer', fallback: 'Namoz', icon: <Clock className="w-[18px] h-[18px]" /> },
    {
      id: 'profile',
      labelKey: 'profile',
      fallback: 'Profil',
      icon: <User className="w-[18px] h-[18px]" />,
      badge: unreadNotificationsCount + unreadMessagesCount,
    },
    {
      id: 'all_sections',
      labelKey: 'all_sections',
      fallback: 'Barchasi',
      icon: <LayoutGrid className="w-[18px] h-[18px]" />,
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
    if (id === 'profile') {
      return ['profile', 'favorites', 'settings', 'notifications', 'messages', 'achievements', 'admin'].includes(activeTab);
    }
    if (id === 'all_sections') {
      return [
        'all_sections',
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
      ].includes(activeTab);
    }
    return activeTab === id;
  };

  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-2 sm:px-3 pb-safe pt-2">
      <nav
        className="pointer-events-auto max-w-lg mx-auto rounded-full az-liquid-glass-dock px-1.5 py-1.5 overflow-hidden"
        aria-label="Mobil asosiy navigatsiya"
      >
        <div className="grid grid-cols-6 items-center gap-0.5">
          {items.map((item) => {
            const isActive = isTabHighlighted(item.id);
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                onClick={() => {
                  triggerTactileHaptic(8);
                  onSelectTab(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center min-h-[48px] px-0.5 rounded-full transition-colors cursor-pointer min-w-0 ${
                  isActive
                    ? 'text-[#F7F4EC] dark:text-[#050C09] font-bold'
                    : 'text-[#526B62] dark:text-[#9AB0A7] hover:text-[#091813] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-dock-active-pill"
                    className="absolute inset-0 rounded-full bg-[#064E3B]/95 dark:bg-[#C8A85E] shadow-[0_1px_0_rgba(255,255,255,0.34)_inset,0_10px_22px_-8px_rgba(6,78,59,0.58)] dark:shadow-[0_1px_0_rgba(255,255,255,0.5)_inset,0_10px_22px_-8px_rgba(200,168,94,0.5)]"
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 32 }
                    }
                  />
                )}
                <span className="relative z-10 mb-0.5">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="relative z-10 text-[9.5px] sm:text-[10px] tracking-tight whitespace-nowrap truncate max-w-full leading-none px-0.5">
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
