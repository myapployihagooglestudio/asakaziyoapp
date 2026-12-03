import React from 'react';
import { ChevronRight, Clock, Eye, Play } from 'lucide-react';
import { triggerTactileHaptic } from '../../utils/motionSystem';

/**
 * ASAKA ZIYO — Unified Editorial & Spiritual Companion Primitives
 * Synthesizes Daryo.uz editorial newsroom scannability with high-craft Islamic companion widgets.
 * Zero decorative pill clutter: inline metadata uses clean typographic dot separators (`·`).
 */

export interface EditorialStoryItem {
  id: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'emerald' | 'gold' | 'teal' | 'amber';
  active?: boolean;
  onClick: () => void;
}

export const EditorialStoryStrip: React.FC<{
  items: EditorialStoryItem[];
  ariaLabel?: string;
  className?: string;
}> = ({ items, ariaLabel = 'Kunlik muhim boʻlimlar', className = '' }) => (
  <nav
    aria-label={ariaLabel}
    className={`az-horizontal-rail gap-3 sm:gap-4 py-1 ${className}`}
  >
    {items.map((item) => {
      const innerTone =
        item.accent === 'gold'
          ? 'bg-[#FAF5E8] text-[#8C6D32] dark:bg-[#1E190E] dark:text-[#E3CC93]'
          : item.accent === 'amber'
            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            : item.accent === 'teal'
              ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300'
              : 'bg-emerald-50 text-[#064E3B] dark:bg-[#0D211A] dark:text-[#34D399]';

      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            triggerTactileHaptic(6);
            item.onClick();
          }}
          className="group shrink-0 flex flex-col items-center gap-1.5 w-[74px] sm:w-[82px] text-center cursor-pointer focus-visible:outline-none"
        >
          <span
            className={`w-[58px] h-[58px] sm:w-[62px] sm:h-[62px] rounded-full p-[2.5px] transition-transform duration-150 group-hover:scale-[1.04] group-active:scale-[0.96] ${
              item.active
                ? 'az-story-ring shadow-sm'
                : 'bg-gradient-to-tr from-[#064E3B]/45 via-[#10B981]/55 to-[#C8A85E]/70 dark:from-[#10B981]/55 dark:via-[#C8A85E]/70 dark:to-[#059669]/55'
            }`}
          >
            <span
              className={`w-full h-full rounded-full flex items-center justify-center border-2 border-white dark:border-[#060B09] ${innerTone}`}
            >
              {item.icon}
            </span>
          </span>
          <span className="text-[11px] font-semibold leading-tight text-[#091813] dark:text-[#ECE8DD] line-clamp-1 group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors">
            {item.label}
          </span>
        </button>
      );
    })}
  </nav>
);

export interface EditorialNewsRowProps {
  title: string;
  excerpt?: string;
  category?: string;
  timeLabel?: string;
  views?: number;
  imageUrl?: string;
  imageAlt?: string;
  isVideo?: boolean;
  isUrgent?: boolean;
  onClick: () => void;
  className?: string;
}

/**
 * Daryo.uz / Kun.uz signature news feed row:
 * Crisp serif/display headline on the left + 16:10 rounded thumbnail on the right,
 * unboxed inline metadata separated by `·`, generous tap area, zero pill clutter.
 */
export const EditorialNewsRow: React.FC<EditorialNewsRowProps> = ({
  title,
  excerpt,
  category,
  timeLabel,
  views,
  imageUrl,
  imageAlt,
  isVideo = false,
  isUrgent = false,
  onClick,
  className = '',
}) => (
  <article
    onClick={onClick}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    }}
    className={`group flex items-start justify-between gap-3.5 sm:gap-4 py-3.5 border-b border-[#091813]/[0.08] dark:border-white/[0.08] last:border-b-0 cursor-pointer focus-visible:outline-none ${className}`}
  >
    <div className="min-w-0 flex-1 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#556C64] dark:text-[#8FA79E]">
        {isUrgent && (
          <span className="text-rose-700 dark:text-rose-400 font-bold uppercase tracking-wider">
            Muhim
          </span>
        )}
        {isUrgent && category && <span aria-hidden="true" className="opacity-40">·</span>}
        {category && (
          <span className="text-[#064E3B] dark:text-[#34D399] uppercase tracking-wide">
            {category}
          </span>
        )}
        {timeLabel && (
          <>
            {(category || isUrgent) && <span aria-hidden="true" className="opacity-40">·</span>}
            <span className="font-mono-numbers">{timeLabel}</span>
          </>
        )}
        {typeof views === 'number' && views > 0 && (
          <>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className="inline-flex items-center gap-1 font-mono-numbers">
              <Eye className="w-3 h-3 opacity-75" aria-hidden="true" />
              {views.toLocaleString()}
            </span>
          </>
        )}
      </div>

      <h3 className="font-serif font-bold text-[15px] sm:text-[17px] leading-[1.3] text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors line-clamp-3">
        {title}
      </h3>

      {excerpt && (
        <p className="hidden sm:line-clamp-2 text-xs leading-relaxed text-[#486058] dark:text-[#9AB0A7]">
          {excerpt}
        </p>
      )}
    </div>

    {imageUrl && (
      <div className="relative w-[104px] h-[72px] sm:w-[136px] sm:h-[90px] shrink-0 rounded-xl overflow-hidden bg-[#ECEAE3] dark:bg-[#111E19] border border-[#091813]/[0.07] dark:border-white/[0.08]">
        <img
          src={imageUrl}
          alt={imageAlt || title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/images/editorial_mosque_courtyard.jpg';
          }}
        />
        {isVideo && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
            <span className="w-8 h-8 rounded-full bg-white/90 text-[#064E3B] flex items-center justify-center shadow">
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </span>
          </span>
        )}
      </div>
    )}
  </article>
);

export interface EditorialTimelineItemProps {
  time: string;
  title: string;
  category?: string;
  isBreaking?: boolean;
  onClick: () => void;
}

/**
 * Daryo.uz "Tasma" (Chronological News Rail) item
 */
export const EditorialTimelineItem: React.FC<EditorialTimelineItemProps> = ({
  time,
  title,
  category,
  isBreaking = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group w-full text-left flex items-start gap-3 py-3 border-b border-[#091813]/[0.08] dark:border-white/[0.08] last:border-b-0 hover:bg-[#064E3B]/[0.03] dark:hover:bg-white/[0.03] px-1.5 -mx-1.5 rounded-lg transition-colors cursor-pointer"
  >
    <span className="shrink-0 font-mono-numbers text-xs font-bold text-[#064E3B] dark:text-[#34D399] pt-0.5 w-11">
      {time}
    </span>
    <span className="min-w-0 flex-1 space-y-1">
      <span className="block text-[13.5px] font-semibold leading-snug text-[#091813] dark:text-[#F5F2EA] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399] transition-colors line-clamp-2">
        {isBreaking && (
          <span className="text-rose-700 dark:text-rose-400 font-extrabold mr-1.5 uppercase text-[10px] tracking-wider">
            Tezkor:
          </span>
        )}
        {title}
      </span>
      {category && (
        <span className="block text-[11px] font-medium text-[#5D746C] dark:text-[#88A097]">
          {category}
        </span>
      )}
    </span>
  </button>
);

export interface SolarPrayerArcProps {
  currentTimeLabel: string;
  currentPrayerLabel: string;
  nextPrayerLabel: string;
  nextPrayerTime: string;
  countdownLabel: string;
  progressPercent: number;
  locationLabel: string;
  hijriDate?: string;
  gregorianDate?: string;
  darkSurface?: boolean;
  className?: string;
}

/**
 * Semi-Circular Solar & Prayer Progress Arc Gauge
 * Inspired by modern 2026 Islamic prayer companion gauges with clear Bomdod -> Xufton progression.
 */
export const SolarPrayerArc: React.FC<SolarPrayerArcProps> = ({
  currentTimeLabel,
  currentPrayerLabel,
  nextPrayerLabel,
  nextPrayerTime,
  countdownLabel,
  progressPercent,
  locationLabel,
  hijriDate,
  gregorianDate,
  darkSurface = false,
  className = '',
}) => {
  const clamped = Math.max(2, Math.min(98, Number.isFinite(progressPercent) ? progressPercent : 38));
  const radius = 104;
  const cx = 130;
  const cy = 118;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  // Angle along upper semi-circle from PI (left) to 0 (right)
  const theta = Math.PI * (1 - clamped / 100);
  const dotX = cx + radius * Math.cos(theta);
  const dotY = cy - radius * Math.sin(theta);

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      <div className="relative w-full max-w-[300px] mx-auto">
        <svg
          viewBox="0 0 260 138"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`${nextPrayerLabel} ${nextPrayerTime}, ${countdownLabel}`}
        >
          <defs>
            <linearGradient id="azSolarArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#059669" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#C8A85E" />
            </linearGradient>
          </defs>

          {/* Track arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={darkSurface ? 'rgba(255,255,255,0.12)' : 'rgba(6,78,59,0.12)'}
            strokeWidth="8"
            strokeLinecap="round"
            className={!darkSurface ? 'dark:stroke-white/12' : ''}
          />

          {/* Progress arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="url(#azSolarArcGrad)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />

          {/* Sun / crescent indicator node */}
          <circle
            cx={dotX}
            cy={dotY}
            r="7"
            fill="#C8A85E"
            stroke={darkSurface ? '#06130E' : '#FFFFFF'}
            strokeWidth="2.5"
          />
        </svg>

        {/* Center live clock & countdown readout */}
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center text-center">
          <span
            className={`text-[10px] font-bold uppercase tracking-[0.14em] ${
              darkSurface
                ? 'text-[#34D399]'
                : 'text-[#064E3B] dark:text-[#34D399]'
            }`}
          >
            {locationLabel}
          </span>
          <div
            className={`font-mono-numbers text-3xl sm:text-4xl font-extrabold tracking-tight leading-none mt-1 ${
              darkSurface
                ? 'text-[#F7F4EC]'
                : 'text-[#091813] dark:text-[#F7F4EC]'
            }`}
          >
            {currentTimeLabel}
          </div>
          <div
            className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold font-mono-numbers ${
              darkSurface
                ? 'text-[#E3CC93]'
                : 'text-[#8C6D32] dark:text-[#E3CC93]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{countdownLabel}</span>
          </div>
        </div>
      </div>

      {/* Bottom current vs next prayer split */}
      <div
        className={`w-full mt-3 pt-3 border-t grid grid-cols-2 gap-3 text-xs ${
          darkSurface
            ? 'border-white/10 text-[#CFDCD6]'
            : 'border-[#091813]/10 dark:border-white/10 text-[#3F5850] dark:text-[#AFC4BC]'
        }`}
      >
        <div className="text-left">
          <div className="text-[10px] uppercase tracking-wider opacity-70">Joriy vaqt</div>
          <div
            className={`font-bold text-sm mt-0.5 ${
              darkSurface ? 'text-white' : 'text-[#091813] dark:text-white'
            }`}
          >
            {currentPrayerLabel}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider opacity-70">Navbatdagi</div>
          <div
            className={`font-bold text-sm mt-0.5 font-mono-numbers ${
              darkSurface ? 'text-[#34D399]' : 'text-[#064E3B] dark:text-[#34D399]'
            }`}
          >
            {nextPrayerLabel} · {nextPrayerTime}
          </div>
        </div>
      </div>

      {(hijriDate || gregorianDate) && (
        <div
          className={`w-full mt-2 flex flex-wrap items-center justify-center gap-x-2 text-[11px] font-medium ${
            darkSurface
              ? 'text-[#9CB3AA]'
              : 'text-[#556C64] dark:text-[#8FA79E]'
          }`}
        >
          {hijriDate && <span>{hijriDate}</span>}
          {hijriDate && gregorianDate && <span aria-hidden="true" className="opacity-45">·</span>}
          {gregorianDate && <span>{gregorianDate}</span>}
        </div>
      )}
    </div>
  );
};

export interface EditorialSectionTitleProps {
  title: string;
  kicker?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EditorialSectionTitle: React.FC<EditorialSectionTitleProps> = ({
  title,
  kicker,
  actionLabel,
  onAction,
  className = '',
}) => (
  <div
    className={`flex items-end justify-between gap-3 pb-2.5 border-b border-[#091813]/[0.11] dark:border-white/[0.1] ${className}`}
  >
    <div>
      {kicker && (
        <div className="az-editorial-kicker text-[#064E3B] dark:text-[#34D399] mb-0.5">
          {kicker}
        </div>
      )}
      <h2 className="font-serif font-bold text-xl sm:text-2xl tracking-[-0.02em] text-[#091813] dark:text-[#F5F2EA]">
        {title}
      </h2>
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[38px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:bg-[#064E3B]/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
      >
        <span>{actionLabel}</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);
