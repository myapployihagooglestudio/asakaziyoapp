import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ChevronRight,
  Home,
  BookOpen,
  Newspaper,
  Headphones,
  Film,
  Image as ImageIcon,
  Megaphone,
  Calendar,
  Compass,
  Search,
} from 'lucide-react';

export interface EditorialImageProps {
  src?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
  priority?: boolean;
}

export const EditorialImage: React.FC<EditorialImageProps> = ({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[16/10]',
  priority = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} ${className} bg-gradient-to-br from-[#064E3B] via-[#0B2E24] to-[#04110D] flex flex-col items-center justify-center p-6 text-center select-none`}
        role="img"
        aria-label={alt}
      >
        <span className="font-serif text-lg font-semibold text-[#C8A85E] tracking-wide">ASAKA ZIYO</span>
        <span className="mt-1.5 text-xs text-[#E5E0D5]/80 line-clamp-2 max-w-[260px]">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} overflow-hidden bg-[#EBE6DC] dark:bg-[#0D1A15] ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
};

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export const EditorialBreadcrumbs: React.FC<{
  items: BreadcrumbItem[];
  onNavigatePath: (path: string) => void;
}> = ({ items, onNavigatePath }) => (
  <nav aria-label="Sahifa yoʻnalishi" className="flex items-center flex-wrap gap-1.5 text-xs text-[#526B62] dark:text-[#96ACA3] mb-5">
    {items.map((item, idx) => {
      const isLast = idx === items.length - 1;
      return (
        <React.Fragment key={`${item.label}-${idx}`}>
          {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" aria-hidden="true" />}
          {item.path && !isLast ? (
            <button
              type="button"
              onClick={() => onNavigatePath(item.path!)}
              className="hover:text-[#064E3B] dark:hover:text-[#C8A85E] transition-colors cursor-pointer whitespace-nowrap py-1"
            >
              {item.label}
            </button>
          ) : (
            <span className="text-[#091813] dark:text-[#F7F4EC] font-medium truncate max-w-[280px] sm:max-w-[420px]">
              {item.label}
            </span>
          )}
        </React.Fragment>
      );
    })}
  </nav>
);

const SUB_NAV_ITEMS = [
  { path: '/media', label: 'Media Markaz', icon: Compass },
  { path: '/media/articles', label: 'Maqolalar', icon: BookOpen },
  { path: '/media/news', label: 'Yangiliklar', icon: Newspaper },
  { path: '/media/audio', label: 'Audiolar', icon: Headphones },
  { path: '/media/reels', label: 'Reels', icon: Film },
  { path: '/media/gallery', label: 'Galereya', icon: ImageIcon },
  { path: '/media/announcements', label: 'Eʼlonlar', icon: Megaphone },
  { path: '/media/events', label: 'Tadbirlar', icon: Calendar },
];

export const EditorialSubNav: React.FC<{
  currentPath: string;
  onNavigatePath: (path: string) => void;
}> = ({ currentPath, onNavigatePath }) => {
  const normalized = currentPath.toLowerCase();
  const prefersReduced = useReducedMotion();
  return (
    <div className="mb-7 p-1.5 rounded-2xl bg-[#EFECE3] dark:bg-[#0B1713] border border-[#091813]/[0.08] dark:border-white/[0.08]">
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar" role="navigation" aria-label="Medialar boʻlimlari">
        {SUB_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.path === '/media'
              ? normalized === '/media'
              : normalized === item.path || normalized.startsWith(`${item.path}/`);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => onNavigatePath(item.path)}
              className={`relative inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#F7F5EE] dark:text-[#051812]'
                  : 'text-[#354E45] dark:text-[#B4C5BE] hover:text-[#091813] dark:hover:text-white'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="editorial-subnav-active"
                  transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-[#064E3B] dark:bg-[#E3CC93] shadow-sm"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const EditorialLoadingSkeleton: React.FC<{ variant?: 'grid' | 'article' }> = ({ variant = 'grid' }) => {
  if (variant === 'article') {
    return (
      <div className="max-w-3xl mx-auto space-y-6 py-6">
        <div className="h-4 w-48 az-shimmer-loading rounded-lg" />
        <div className="h-10 w-5/6 az-shimmer-loading rounded-xl" />
        <div className="h-5 w-3/4 az-shimmer-loading rounded-lg" />
        <div className="aspect-[16/9] w-full az-shimmer-loading rounded-2xl" />
        <div className="space-y-3">
          <div className="h-4 w-full az-shimmer-loading rounded-lg" />
          <div className="h-4 w-11/12 az-shimmer-loading rounded-lg" />
          <div className="h-4 w-4/5 az-shimmer-loading rounded-lg" />
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-4">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div key={n} className="space-y-3">
          <div className="aspect-[16/10] rounded-2xl az-shimmer-loading" />
          <div className="h-3 w-24 az-shimmer-loading rounded-lg" />
          <div className="h-5 w-full az-shimmer-loading rounded-lg" />
          <div className="h-4 w-5/6 az-shimmer-loading rounded-lg" />
        </div>
      ))}
    </div>
  );
};

export const NotFoundPage: React.FC<{
  pathname: string;
  onNavigatePath: (path: string) => void;
}> = ({ pathname, onNavigatePath }) => (
  <section className="max-w-2xl mx-auto py-16 px-4 text-center space-y-6">
    <p className="text-xs font-mono-numbers tracking-[0.22em] uppercase text-[#8A7138] dark:text-[#C8A85E]">
      404 · Sahifa topilmadi
    </p>
    <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC] text-balance">
      Siz izlagan manzil topilmadi yoki koʻchirilgan
    </h1>
    <p className="text-sm sm:text-base text-[#4A6159] dark:text-[#9CB0A8] leading-relaxed">
      <code className="text-xs font-mono-numbers px-2 py-0.5 rounded bg-[#064E3B]/8 dark:bg-white/[0.06]">
        {pathname}
      </code>{' '}
      sahifasi mavjud emas. Bosh sahifaga, Medialar markaziga yoki global qidiruvga oʻtishingiz mumkin.
    </p>
    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
      <button
        type="button"
        onClick={() => onNavigatePath('/')}
        className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#04120D] text-sm font-semibold cursor-pointer hover:opacity-95 transition-opacity"
      >
        <Home className="w-4 h-4" />
        <span>Bosh sahifa</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigatePath('/media')}
        className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] transition-colors"
      >
        <BookOpen className="w-4 h-4" />
        <span>Medialar markazi</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigatePath('/search')}
        className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] transition-colors"
      >
        <Search className="w-4 h-4" />
        <span>Qidiruv</span>
      </button>
    </div>
  </section>
);
