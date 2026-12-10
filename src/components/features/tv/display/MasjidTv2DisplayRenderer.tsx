import React, { useEffect, useMemo, useState } from 'react';
import {
  CanonicalDisplayProfileId,
  DisplayAnnouncementItem,
  DisplayColorPaletteId,
  DisplayModeId,
  MosqueDisplayProfile,
  SmartDisplaySettings,
  SmartDisplayTimeline,
  SmartMosqueScheduleProfile,
  formatTimeForClockFormat,
  isSafeDisplayMediaUrl,
  normalizeDisplayMode,
} from '../../../../utils/smartMosqueDisplayEngine';
import {
  SmartDisplayLocaleBundle,
  sanitizeDisplayDynamicText,
} from '../../../../utils/smartMosqueDisplayI18n';
import { DisplayResponsiveLayout } from '../../../../utils/smartMosqueResponsiveEngine';
import { VerifiedMosqueWeather } from '../../../../utils/smartMosqueDisplayService';
import { SupportedLocale } from '../../../../types';
import {
  DISPLAY_PROFILE_THEMES,
  DisplayPrayerRowItem,
  DisplayProfileTheme,
} from './displayProfiles';

function localizeAnnouncement(
  ann: DisplayAnnouncementItem,
  locale: SupportedLocale,
  t: SmartDisplayLocaleBundle
): { title: string; body: string } {
  const translated = ann.translations?.[locale];
  return {
    title: sanitizeDisplayDynamicText(translated?.title || ann.title, locale, t.defaultAnnouncementTitle),
    body: sanitizeDisplayDynamicText(translated?.body || ann.body, locale, t.defaultAnnouncementBody),
  };
}

export interface MasjidTv2DisplayRendererProps {
  profileId: CanonicalDisplayProfileId;
  displayMode: DisplayModeId;
  locale: SupportedLocale;
  t: SmartDisplayLocaleBundle;
  mosque?: MosqueDisplayProfile | null;
  mosqueName: string;
  locationLabel: string;
  gregorianDate: string;
  hijriDate: string;
  clockText: string;
  schedule: SmartMosqueScheduleProfile;
  timeline: SmartDisplayTimeline;
  rows: DisplayPrayerRowItem[];
  announcements: DisplayAnnouncementItem[];
  activeAnnouncement: DisplayAnnouncementItem | null;
  weather?: VerifiedMosqueWeather | null;
  settings: SmartDisplaySettings;
  layout: DisplayResponsiveLayout;
  isOffline: boolean;
  isPreviewFrame?: boolean;
  onActiveModeChange?: (mode: DisplayModeId) => void;
}

function applyPaletteOverride(
  base: DisplayProfileTheme,
  palette: DisplayColorPaletteId | undefined,
  highContrast: boolean
): DisplayProfileTheme {
  let theme = base;
  if (palette && palette !== 'theme_default') {
    const map: Record<Exclude<DisplayColorPaletteId, 'theme_default'>, Partial<DisplayProfileTheme>> = {
      emerald_gold: {
        isDark: true,
        pageBg: 'bg-[#041A12]',
        surfaceBg: 'bg-[#062419]',
        secondarySurfaceBg: 'bg-[#0A3424]',
        inkPrimary: 'text-[#FAF7EE]',
        inkSecondary: 'text-[#CBE0D6]',
        inkMuted: 'text-[#89AB9C]',
        goldHex: '#E1BA63',
        goldText: 'text-[#E7C677]',
        hairline: 'border-[#E1BA63]/22',
        accentHairline: 'border-[#E1BA63]/55',
        activeRowClass: 'bg-[#0E6340] text-white ring-1 ring-[#E1BA63]/75',
        activeAccentText: 'text-[#FFE6A3]',
        nextRowClass: 'bg-[#E1BA63]/10 text-[#FAF7EE]',
        greenBandBg: 'bg-[#0B4F33] text-white',
        greenBandAccent: 'text-[#FFE6A3]',
        footerBg: 'bg-[#03100C] text-[#EAE4D2]',
      },
      obsidian_gold: {
        isDark: true,
        pageBg: 'bg-[#09090B]',
        surfaceBg: 'bg-[#121215]',
        secondarySurfaceBg: 'bg-[#1A191E]',
        inkPrimary: 'text-[#FAF6EC]',
        inkSecondary: 'text-[#D6CBB8]',
        inkMuted: 'text-[#9B907D]',
        goldHex: '#D9AF52',
        goldText: 'text-[#E3BC65]',
        hairline: 'border-[#D9AF52]/22',
        accentHairline: 'border-[#D9AF52]/60',
        activeRowClass: 'bg-[#261E0F] text-[#FFF7E2] ring-1 ring-[#D9AF52]/80',
        activeAccentText: 'text-[#F7D783]',
        nextRowClass: 'bg-[#D9AF52]/10 text-[#FAF6EC]',
        greenBandBg: 'bg-[#1D170B] text-[#FFF7E2]',
        greenBandAccent: 'text-[#F7D783]',
        footerBg: 'bg-[#060607] text-[#E6DAC2]',
      },
      ivory_gold: {
        isDark: false,
        pageBg: 'bg-[#F5F1E6]',
        surfaceBg: 'bg-[#FCFBF7]',
        secondarySurfaceBg: 'bg-[#EDE6D7]',
        inkPrimary: 'text-[#12261D]',
        inkSecondary: 'text-[#325144]',
        inkMuted: 'text-[#62756C]',
        goldHex: '#B68A38',
        goldText: 'text-[#9B7226]',
        hairline: 'border-[#B68A38]/24',
        accentHairline: 'border-[#B68A38]/55',
        activeRowClass: 'bg-[#0D5A35] text-white',
        activeAccentText: 'text-[#F5DC8E]',
        nextRowClass: 'bg-[#0D5A35]/10 text-[#12261D]',
        greenBandBg: 'bg-[#0D5A35] text-white',
        greenBandAccent: 'text-[#F5DC8E]',
        footerBg: 'bg-[#E7DFCE] text-[#12261D]',
      },
      navy_gold: {
        isDark: true,
        pageBg: 'bg-[#061229]',
        surfaceBg: 'bg-[#0B1B3B]',
        secondarySurfaceBg: 'bg-[#11264F]',
        inkPrimary: 'text-white',
        inkSecondary: 'text-[#CAD8F0]',
        inkMuted: 'text-[#89A1C9]',
        goldHex: '#E5BE67',
        goldText: 'text-[#E9C778]',
        hairline: 'border-[#E5BE67]/20',
        accentHairline: 'border-[#E5BE67]/55',
        activeRowClass: 'bg-[#17366E] text-white ring-1 ring-[#E5BE67]/75',
        activeAccentText: 'text-[#FFE49C]',
        nextRowClass: 'bg-white/[0.08] text-white',
        greenBandBg: 'bg-[#132E5E] text-white',
        greenBandAccent: 'text-[#FFE49C]',
        footerBg: 'bg-[#040C1D] text-[#D8E2F4]',
      },
      oled_pure: {
        isDark: true,
        pageBg: 'bg-[#000000]',
        surfaceBg: 'bg-[#050505]',
        secondarySurfaceBg: 'bg-[#0B0F0D]',
        inkPrimary: 'text-white',
        inkSecondary: 'text-[#D4E4DC]',
        inkMuted: 'text-[#8BA397]',
        goldHex: '#34D399',
        goldText: 'text-[#34D399]',
        hairline: 'border-white/15',
        accentHairline: 'border-[#34D399]/55',
        activeRowClass: 'bg-[#052E1E] text-white ring-1 ring-[#34D399]/80',
        activeAccentText: 'text-[#6EE7B7]',
        nextRowClass: 'bg-white/[0.07] text-white',
        greenBandBg: 'bg-[#042417] text-white',
        greenBandAccent: 'text-[#6EE7B7]',
        footerBg: 'bg-[#000000] text-[#D4E4DC]',
      },
      high_contrast: {
        isDark: true,
        pageBg: 'bg-[#000000]',
        surfaceBg: 'bg-[#0A0A0A]',
        secondarySurfaceBg: 'bg-[#141414]',
        inkPrimary: 'text-[#FFFFFF]',
        inkSecondary: 'text-[#F3F4F6]',
        inkMuted: 'text-[#D1D5DB]',
        goldHex: '#FACC15',
        goldText: 'text-[#FDE047]',
        hairline: 'border-white/30',
        accentHairline: 'border-[#FACC15]/80',
        activeRowClass: 'bg-[#065F46] text-white ring-2 ring-[#FACC15]',
        activeAccentText: 'text-[#FEF08A]',
        nextRowClass: 'bg-white/12 text-white',
        greenBandBg: 'bg-[#064E3B] text-white',
        greenBandAccent: 'text-[#FEF08A]',
        footerBg: 'bg-[#000000] text-white',
      },
    };
    theme = { ...theme, ...(map[palette] || {}) };
  }

  if (highContrast) {
    return {
      ...theme,
      inkPrimary: theme.isDark ? 'text-white' : 'text-black',
      inkSecondary: theme.isDark ? 'text-[#F1F5F9]' : 'text-[#111827]',
      hairline: theme.isDark ? 'border-white/30' : 'border-black/25',
    };
  }
  return theme;
}

const GeometricBackdropSvg: React.FC<{
  profileId: CanonicalDisplayProfileId;
  goldHex: string;
  isDark: boolean;
  reducedMotion: boolean;
}> = ({ profileId, goldHex, isDark, reducedMotion }) => {
  if (
    profileId === 'tv2_minimal_emerald' ||
    profileId === 'tv2_oled_midnight' ||
    profileId === 'tv2_modern_digital_led'
  ) {
    return null;
  }

  const opacity =
    profileId === 'tv2_islamic_geometry'
      ? 0.09
      : profileId === 'tv2_ottoman_royal'
      ? 0.07
      : profileId === 'tv2_asaka_ziyo_signature'
      ? 0.06
      : 0.045;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {profileId === 'tv2_asaka_ziyo_signature' && (
        <div
          className={`absolute -top-1/3 left-1/2 -translate-x-1/2 w-[78vw] h-[52vh] rounded-full blur-3xl ${
            reducedMotion ? '' : 'transition-opacity duration-1000'
          }`}
          style={{
            background: `radial-gradient(circle, ${goldHex}22 0%, rgba(16,185,129,0.12) 45%, transparent 72%)`,
          }}
        />
      )}
      <svg className="w-full h-full" style={{ opacity }} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id={`tv2-geo-${profileId}`}
            width="120"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M60 10 L74 46 L110 60 L74 74 L60 110 L46 74 L10 60 L46 46 Z"
              fill="none"
              stroke={isDark ? goldHex : '#0D4A2E'}
              strokeWidth="0.9"
            />
            <rect
              x="35"
              y="35"
              width="50"
              height="50"
              transform="rotate(45 60 60)"
              fill="none"
              stroke={isDark ? goldHex : '#0D4A2E'}
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#tv2-geo-${profileId})`} />
      </svg>
    </div>
  );
};

export const MasjidTv2DisplayRenderer: React.FC<MasjidTv2DisplayRendererProps> = ({
  profileId,
  displayMode,
  locale,
  t,
  mosque,
  mosqueName,
  locationLabel,
  gregorianDate,
  hijriDate,
  clockText,
  schedule,
  timeline,
  rows,
  announcements,
  activeAnnouncement,
  weather,
  settings,
  layout,
  isOffline,
  isPreviewFrame = false,
  onActiveModeChange,
}) => {
  const reducedMotion = Boolean(settings.reducedMotion);
  const resolvedMode = normalizeDisplayMode(displayMode);
  const rotationList = useMemo<DisplayModeId[]>(() => {
    const configured = (settings.rotationModes || []).filter(
      (m) => m !== 'rotating_multi_screen'
    );
    return configured.length > 0
      ? configured
      : ['classic_prayer_board', 'jamaat_iqamah_board', 'countdown_display', 'announcements_display'];
  }, [settings.rotationModes]);

  const [rotationIdx, setRotationIdx] = useState(0);

  // Single clean interval when rotating_multi_screen is active (zero leaks)
  useEffect(() => {
    if (resolvedMode !== 'rotating_multi_screen' || rotationList.length <= 1) {
      setRotationIdx(0);
      return;
    }
    const intervalMs = Math.max(6, Number(settings.pageRotationSec) || 18) * 1000;
    const id = window.setInterval(() => {
      setRotationIdx((prev) => (prev + 1) % rotationList.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [resolvedMode, rotationList.length, settings.pageRotationSec]);

  const effectiveMode: DisplayModeId =
    resolvedMode === 'rotating_multi_screen'
      ? rotationList[rotationIdx % rotationList.length] || 'classic_prayer_board'
      : resolvedMode;

  useEffect(() => {
    onActiveModeChange?.(effectiveMode);
  }, [effectiveMode, onActiveModeChange]);

  const baseTheme = DISPLAY_PROFILE_THEMES[profileId] || DISPLAY_PROFILE_THEMES.tv2_asaka_ziyo_signature;
  const theme = useMemo(
    () =>
      applyPaletteOverride(
        baseTheme,
        settings.colorPalette,
        settings.contrastMode === 'high'
      ),
    [baseTheme, settings.colorPalette, settings.contrastMode]
  );

  const isPortrait =
    settings.orientationPreference === 'portrait'
      ? true
      : settings.orientationPreference === 'landscape'
      ? false
      : layout.isPortrait;

  const clockFormat = settings.clockFormat || '24h';
  const showSeconds = settings.showSeconds !== false;
  const formattedClock = useMemo(() => {
    const raw = showSeconds ? clockText : clockText.slice(0, 5);
    return formatTimeForClockFormat(raw, clockFormat);
  }, [clockText, showSeconds, clockFormat]);

  const safeLogoUrl = useMemo(() => {
    const candidate = settings.logoUrl || mosque?.logoUrl || '';
    return isSafeDisplayMediaUrl(candidate) ? candidate : '';
  }, [settings.logoUrl, mosque?.logoUrl]);

  const scaleMultiplier =
    settings.fontScale === 'xlarge' ? 1.18 : settings.fontScale === 'large' ? 1.09 : 1;

  const clockScaleMultiplier =
    settings.clockSize === 'monumental'
      ? 1.24
      : settings.clockSize === 'large'
      ? 1.12
      : settings.clockSize === 'compact'
      ? 0.84
      : 1;

  const tableScaleMultiplier =
    settings.tableSize === 'large' ? 1.14 : settings.tableSize === 'compact' ? 0.88 : 1;

  const nextPrayerLabel = timeline.nextAzanKey
    ? t.prayerNames[timeline.nextAzanKey] || timeline.nextAzanKey
    : '--';
  const currentPrayerLabel = timeline.currentPrayerKey
    ? t.prayerNames[timeline.currentPrayerKey] || timeline.currentPrayerKey
    : '';
  const countdownDisplay = timeline.isBetweenAzanAndIqamah
    ? timeline.iqamahCountdown
    : timeline.nextAzanCountdown;
  const countdownHeading = timeline.isBetweenAzanAndIqamah
    ? t.iqamahWaitingLabel
    : timeline.isPrayerTimeNow
    ? t.currentPrayerBadge
    : `${t.nextAzanLabel}: ${nextPrayerLabel}`;

  const sunriseTime = useMemo(
    () => schedule.times.find((p) => p.key === 'quyosh')?.time || '',
    [schedule.times]
  );

  const localizedActiveAnn = useMemo(
    () => (activeAnnouncement ? localizeAnnouncement(activeAnnouncement, locale, t) : null),
    [activeAnnouncement, locale, t]
  );

  const tickerText = useMemo(() => {
    if (settings.tickerText && settings.tickerText.trim()) {
      return sanitizeDisplayDynamicText(settings.tickerText, locale, t.etiquetteTitle);
    }
    if (localizedActiveAnn) {
      return `${localizedActiveAnn.title} — ${localizedActiveAnn.body}`;
    }
    return t.etiquetteTitle;
  }, [settings.tickerText, locale, localizedActiveAnn, t.etiquetteTitle]);

  const isLedDesign = profileId === 'tv2_modern_digital_led';
  const isSplitClassic =
    profileId === 'tv2_ottoman_royal' ||
    profileId === 'tv2_asaka_ziyo_signature' ||
    settings.clockPosition === 'left';
  const isTableVertical =
    isPortrait ||
    settings.tableLayout === 'vertical' ||
    profileId === 'tv2_ottoman_royal' ||
    profileId === 'tv2_islamic_geometry';

  const outerPad = isPreviewFrame
    ? 'p-3 sm:p-4'
    : isPortrait
    ? 'px-[4vw] py-[2.8vh]'
    : 'px-[3.2vw] py-[2.8vh]';

  // Helper: Clock Typography sizing (responsive across FHD, 4K, 16:10, 9:16 Portrait & Studio Preview)
  const heroClockFontSize = isPreviewFrame
    ? `${Math.round(42 * scaleMultiplier * clockScaleMultiplier)}px`
    : `clamp(2.4rem, ${(isPortrait ? 11.5 : 7.6) * scaleMultiplier * clockScaleMultiplier}vmin, 9.5rem)`;

  const rowTimeFontSize = isPreviewFrame
    ? `${Math.round(18 * scaleMultiplier * tableScaleMultiplier)}px`
    : `clamp(1.25rem, ${(isPortrait ? 4.4 : 3.2) * scaleMultiplier * tableScaleMultiplier}vmin, 4rem)`;

  const rowLabelFontSize = isPreviewFrame
    ? `${Math.round(12 * scaleMultiplier * tableScaleMultiplier)}px`
    : `clamp(0.9rem, ${(isPortrait ? 2.6 : 1.9) * scaleMultiplier * tableScaleMultiplier}vmin, 2.3rem)`;

  const showHeader = settings.showMosqueName !== false || settings.showLogo !== false || settings.showGregorianDate !== false || settings.showHijriDate !== false;

  // =========================================================================
  // SHARED HEADER BAR
  // =========================================================================
  const renderTopHeader = () => {
    if (!showHeader) return null;
    return (
      <header
        className={`relative z-10 flex ${
          isPortrait ? 'flex-col gap-2 text-center items-center' : 'items-center justify-between gap-4'
        } pb-2.5 border-b ${theme.hairline}`}
      >
        <div className={`flex items-center gap-3 min-w-0 ${isPortrait ? 'justify-center' : ''}`}>
          {settings.showLogo !== false && (
            <div
              className={`shrink-0 flex items-center justify-center rounded-xl border ${theme.accentHairline} ${theme.secondarySurfaceBg} overflow-hidden`}
              style={{
                width: isPreviewFrame ? 34 : 'clamp(2.4rem, 4.4vmin, 4rem)',
                height: isPreviewFrame ? 34 : 'clamp(2.4rem, 4.4vmin, 4rem)',
              }}
            >
              {safeLogoUrl ? (
                <img
                  src={safeLogoUrl}
                  alt={mosqueName}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <svg viewBox="0 0 36 36" className="w-[62%] h-[62%]" fill="none">
                  <path
                    d="M18 3L21.5 11.5L30 15L21.5 18.5L18 27L14.5 18.5L6 15L14.5 11.5L18 3Z"
                    stroke={theme.goldHex}
                    strokeWidth="1.6"
                  />
                  <circle cx="18" cy="15" r="3" fill={theme.goldHex} />
                  <path d="M9 30H27" stroke={theme.goldHex} strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )}
            </div>
          )}
          {settings.showMosqueName !== false && (
            <div className="min-w-0">
              <div
                className={`font-extrabold tracking-tight leading-tight truncate ${theme.inkPrimary}`}
                style={{
                  fontSize: isPreviewFrame
                    ? `${Math.round(14 * scaleMultiplier)}px`
                    : `clamp(1rem, ${2.3 * scaleMultiplier}vmin, 2.5rem)`,
                }}
              >
                {mosqueName}
              </div>
              <div
                className={`font-medium truncate ${theme.inkMuted}`}
                style={{
                  fontSize: isPreviewFrame
                    ? `${Math.round(10 * scaleMultiplier)}px`
                    : `clamp(0.75rem, ${1.35 * scaleMultiplier}vmin, 1.4rem)`,
                }}
              >
                {locationLabel}
                {schedule.timezone && schedule.timezone !== 'Asia/Tashkent'
                  ? ` · ${schedule.timezone}`
                  : ''}
              </div>
            </div>
          )}
        </div>

        <div
          className={`flex flex-col ${
            isPortrait ? 'items-center' : 'items-end text-right'
          } shrink-0`}
        >
          {settings.showGregorianDate !== false && (
            <div
              className={`font-bold leading-snug ${theme.inkPrimary}`}
              style={{
                fontSize: isPreviewFrame
                  ? `${Math.round(11 * scaleMultiplier)}px`
                  : `clamp(0.85rem, ${1.7 * scaleMultiplier}vmin, 1.85rem)`,
              }}
            >
              {gregorianDate}
            </div>
          )}
          {settings.showHijriDate !== false && hijriDate && (
            <div
              className={`font-semibold leading-snug ${theme.goldText}`}
              style={{
                fontSize: isPreviewFrame
                  ? `${Math.round(10 * scaleMultiplier)}px`
                  : `clamp(0.8rem, ${1.55 * scaleMultiplier}vmin, 1.65rem)`,
              }}
            >
              {hijriDate}
            </div>
          )}
        </div>
      </header>
    );
  };

  // =========================================================================
  // SHARED PRAYER TIMETABLE BLOCK (HORIZONTAL / VERTICAL / GRID)
  // =========================================================================
  const renderPrayerTable = (compact = false, forceIqamahColumns = false) => {
    const showIqamah = forceIqamahColumns || settings.showIqamahCountdown !== false;

    if (isTableVertical || forceIqamahColumns) {
      return (
        <div className="flex flex-col gap-1.5 sm:gap-2 w-full">
          {forceIqamahColumns && (
            <div
              className={`grid grid-cols-12 px-3 sm:px-4 pb-1 border-b ${theme.hairline} font-bold uppercase tracking-wider ${theme.inkMuted}`}
              style={{
                fontSize: isPreviewFrame ? '10px' : 'clamp(0.7rem, 1.25vmin, 1.2rem)',
              }}
            >
              <span className="col-span-5">{t.prayerColumnLabel}</span>
              <span className="col-span-3 text-right">{t.azanColumnLabel}</span>
              <span className="col-span-4 text-right">{t.iqamahColumnLabel}</span>
            </div>
          )}
          {rows.map((row) => {
            const isHighlighted = row.isNext || (row.isCurrent && timeline.isPrayerTimeNow);
            const rowStyle = isHighlighted
              ? theme.activeRowClass
              : row.isCurrent
              ? theme.nextRowClass
              : `${theme.surfaceBg} border ${theme.hairline} ${theme.inkPrimary}`;

            return (
              <div
                key={row.key}
                className={`grid grid-cols-12 items-center rounded-xl px-3 sm:px-5 ${
                  compact ? 'py-1.5' : isPreviewFrame ? 'py-2' : 'py-[1.35vh]'
                } ${reducedMotion ? '' : 'transition-colors duration-500'} ${rowStyle}`}
              >
                <div className="col-span-5 flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isHighlighted
                        ? 'bg-current opacity-100'
                        : row.isCurrent
                        ? 'bg-emerald-500 opacity-90'
                        : 'opacity-20 bg-current'
                    }`}
                  />
                  <span
                    className="font-extrabold tracking-wide uppercase truncate"
                    style={{ fontSize: rowLabelFontSize }}
                  >
                    {row.label}
                  </span>
                </div>

                <div
                  className={`${
                    showIqamah ? 'col-span-3' : 'col-span-7'
                  } text-right font-mono-numbers tabular-nums font-black tracking-tight`}
                  style={{ fontSize: rowTimeFontSize }}
                >
                  {formatTimeForClockFormat(row.azanTime, clockFormat)}
                </div>

                {showIqamah && (
                  <div
                    className={`col-span-4 text-right font-mono-numbers tabular-nums font-extrabold ${
                      isHighlighted ? theme.activeAccentText : theme.goldText
                    }`}
                    style={{
                      fontSize: isPreviewFrame
                        ? `${Math.round(15 * scaleMultiplier * tableScaleMultiplier)}px`
                        : `clamp(1rem, ${(isPortrait ? 3.5 : 2.5) * scaleMultiplier * tableScaleMultiplier}vmin, 3.1rem)`,
                    }}
                  >
                    {row.iqamahTime ? formatTimeForClockFormat(row.iqamahTime, clockFormat) : '—'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    // Horizontal 5-card architectural matrix
    return (
      <div
        className={`grid ${
          settings.tableLayout === 'grid' ? 'grid-cols-3' : 'grid-cols-5'
        } gap-2 sm:gap-3 w-full`}
      >
        {rows.map((row) => {
          const isHighlighted = row.isNext || (row.isCurrent && timeline.isPrayerTimeNow);
          const cardClass = isHighlighted
            ? theme.activeRowClass
            : row.isCurrent
            ? `${theme.nextRowClass} border ${theme.accentHairline}`
            : `${theme.surfaceBg} border ${theme.hairline} ${theme.inkPrimary}`;

          return (
            <div
              key={row.key}
              className={`rounded-2xl flex flex-col justify-between items-center text-center ${
                compact
                  ? 'px-2 py-2'
                  : isPreviewFrame
                  ? 'px-2.5 py-3'
                  : 'px-[1.2vw] py-[2vh]'
              } ${reducedMotion ? '' : 'transition-colors duration-500'} ${cardClass}`}
            >
              <div
                className={`font-extrabold uppercase tracking-[0.12em] truncate max-w-full ${
                  isHighlighted ? 'opacity-95' : theme.inkMuted
                }`}
                style={{ fontSize: rowLabelFontSize }}
              >
                {row.label}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black tracking-tight leading-none my-1 ${
                  isLedDesign && !isHighlighted ? 'text-[#34D399]' : ''
                }`}
                style={{ fontSize: rowTimeFontSize }}
              >
                {formatTimeForClockFormat(row.azanTime, clockFormat)}
              </div>
              {showIqamah && (
                <div
                  className={`font-mono-numbers tabular-nums font-bold ${
                    isHighlighted ? theme.activeAccentText : theme.goldText
                  }`}
                  style={{
                    fontSize: isPreviewFrame
                      ? `${Math.round(11 * scaleMultiplier)}px`
                      : `clamp(0.8rem, ${1.6 * scaleMultiplier}vmin, 1.75rem)`,
                  }}
                >
                  {row.iqamahTime
                    ? `${t.iqamahColumnLabel}: ${formatTimeForClockFormat(row.iqamahTime, clockFormat)}`
                    : `${t.iqamahColumnLabel}: —`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // =========================================================================
  // SHARED COUNTDOWN RIBBON
  // =========================================================================
  const renderCountdownBanner = () => (
    <div
      className={`rounded-2xl border ${theme.accentHairline} ${theme.greenBandBg} ${
        isPreviewFrame ? 'px-3.5 py-2.5' : 'px-[2.4vw] py-[1.8vh]'
      } flex ${
        isPortrait ? 'flex-col text-center gap-1.5' : 'items-center justify-between gap-4'
      }`}
    >
      <div className="min-w-0">
        <div
          className={`font-bold uppercase tracking-[0.16em] ${theme.greenBandAccent}`}
          style={{
            fontSize: isPreviewFrame ? '10px' : `clamp(0.75rem, ${1.4 * scaleMultiplier}vmin, 1.5rem)`,
          }}
        >
          {countdownHeading}
        </div>
        <div
          className="font-extrabold leading-tight truncate"
          style={{
            fontSize: isPreviewFrame ? '13px' : `clamp(0.95rem, ${2 * scaleMultiplier}vmin, 2.2rem)`,
          }}
        >
          {timeline.isBetweenAzanAndIqamah
            ? t.iqamahPrepareNotice
            : `${nextPrayerLabel} · ${formatTimeForClockFormat(timeline.nextAzanTime, clockFormat)}`}
          {timeline.isNextAzanTomorrow ? ` (${t.tomorrowPrefix})` : ''}
        </div>
      </div>

      <div
        className={`font-mono-numbers tabular-nums font-black tracking-tight shrink-0 ${
          timeline.isPrayerTimeNow ? theme.greenBandAccent : ''
        }`}
        style={{
          fontSize: isPreviewFrame
            ? `${Math.round(28 * scaleMultiplier)}px`
            : `clamp(1.8rem, ${4.8 * scaleMultiplier}vmin, 5.2rem)`,
        }}
      >
        {countdownDisplay}
      </div>
    </div>
  );

  // =========================================================================
  // MAIN STAGE SWITCHER ACROSS ALL 10 DISPLAY MODES
  // =========================================================================
  const renderModeStage = () => {
    // MODE 2: JAMAAT / IQAMAH BOARD
    if (effectiveMode === 'jamaat_iqamah_board') {
      return (
        <div className={`flex-1 min-h-0 flex ${isPortrait ? 'flex-col' : 'flex-row'} gap-4 items-stretch justify-between py-2`}>
          <div className={`${isPortrait ? 'w-full' : 'w-[38%]'} flex flex-col justify-between gap-3 rounded-2xl border ${theme.hairline} ${theme.secondarySurfaceBg} p-4 sm:p-6`}>
            <div>
              <div className={`text-xs uppercase tracking-[0.2em] font-bold ${theme.goldText}`}>
                {t.displayModes.jamaat_iqamah_board}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black leading-none mt-2 ${theme.inkPrimary}`}
                style={{ fontSize: heroClockFontSize }}
              >
                {formattedClock}
              </div>
            </div>
            <div className={`rounded-xl border ${theme.accentHairline} ${theme.greenBandBg} p-4`}>
              <div className={`text-xs uppercase tracking-widest font-bold ${theme.greenBandAccent}`}>
                {timeline.isBetweenAzanAndIqamah ? t.iqamahWaitingLabel : `${t.nextAzanLabel} · ${nextPrayerLabel}`}
              </div>
              <div
                className="font-mono-numbers tabular-nums font-black leading-tight mt-1"
                style={{
                  fontSize: isPreviewFrame ? '28px' : 'clamp(1.8rem, 4.5vmin, 4.8rem)',
                }}
              >
                {countdownDisplay}
              </div>
              {timeline.isBetweenAzanAndIqamah && (
                <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#F5DC8E]"
                    style={{
                      width: `${Math.min(100, Math.max(5, Math.round(timeline.progressRatio * 100)))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            {renderPrayerTable(false, true)}
          </div>
        </div>
      );
    }

    // MODE 3: COUNTDOWN DISPLAY
    if (effectiveMode === 'countdown_display') {
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 py-2">
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
            <div
              className={`font-bold uppercase tracking-[0.22em] ${theme.goldText}`}
              style={{ fontSize: isPreviewFrame ? '12px' : 'clamp(0.9rem, 2vmin, 2rem)' }}
            >
              {countdownHeading}
            </div>
            <div
              className={`font-mono-numbers tabular-nums font-black tracking-tight leading-none ${
                isLedDesign ? 'text-[#34D399]' : theme.inkPrimary
              }`}
              style={{
                fontSize: isPreviewFrame
                  ? `${Math.round(60 * scaleMultiplier)}px`
                  : `clamp(3.2rem, ${13.5 * scaleMultiplier}vmin, 13rem)`,
              }}
            >
              {countdownDisplay}
            </div>
            <div
              className={`font-semibold ${theme.inkSecondary} flex items-center gap-4 flex-wrap justify-center`}
              style={{ fontSize: isPreviewFrame ? '13px' : 'clamp(1rem, 2.2vmin, 2.2rem)' }}
            >
              <span>
                {t.clockLabel}: <strong className="font-mono-numbers tabular-nums">{formattedClock}</strong>
              </span>
              {currentPrayerLabel && (
                <span>
                  {t.currentPrayerBadge}: <strong>{currentPrayerLabel}</strong>
                </span>
              )}
            </div>
          </div>
          {renderPrayerTable(true, false)}
        </div>
      );
    }

    // MODE 4: FRIDAY / JUMU'AH DISPLAY
    if (effectiveMode === 'friday_jumuah_display') {
      const fridayAnns = announcements.filter((a) => a.category === 'juma');
      const visibleFridayAnns = fridayAnns.length > 0 ? fridayAnns : announcements.slice(0, 2);
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-4 py-2">
          <div className="grid grid-cols-12 gap-4 flex-1 items-center">
            <div className={`${isPortrait ? 'col-span-12' : 'col-span-5'} flex flex-col justify-center gap-2`}>
              <div className={`text-xs uppercase tracking-[0.24em] font-bold ${theme.goldText}`}>
                {t.fridayTag} · {t.jumaLabel}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black leading-none ${theme.inkPrimary}`}
                style={{ fontSize: heroClockFontSize }}
              >
                {formattedClock}
              </div>
              {settings.khutbahTopic && (
                <div className={`mt-2 rounded-xl border ${theme.accentHairline} ${theme.secondarySurfaceBg} p-3`}>
                  <div className={`text-[11px] uppercase tracking-widest font-bold ${theme.goldText}`}>
                    Xutba mavzusi
                  </div>
                  <div className={`font-bold mt-1 ${theme.inkPrimary}`} style={{ fontSize: rowLabelFontSize }}>
                    {sanitizeDisplayDynamicText(settings.khutbahTopic, locale, '')}
                  </div>
                </div>
              )}
            </div>

            <div className={`${isPortrait ? 'col-span-12' : 'col-span-7'} grid grid-cols-3 gap-3`}>
              {[
                { label: `${t.jumaLabel} (${t.azanColumnLabel})`, val: schedule.jumaTime },
                { label: 'Xutba', val: schedule.khutbahTime || '' },
                { label: `${t.jumaLabel} (${t.iqamahColumnLabel})`, val: schedule.jumaIqamahTime },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`rounded-2xl border ${theme.accentHairline} ${theme.surfaceBg} p-4 text-center flex flex-col justify-center`}
                >
                  <div className={`text-xs uppercase tracking-wider font-bold ${theme.inkMuted}`}>
                    {card.label}
                  </div>
                  <div
                    className={`font-mono-numbers tabular-nums font-black mt-2 ${theme.inkPrimary}`}
                    style={{ fontSize: isPreviewFrame ? '24px' : 'clamp(1.6rem, 4.2vmin, 4.5rem)' }}
                  >
                    {card.val ? formatTimeForClockFormat(card.val, clockFormat) : '—'}
                  </div>
                </div>
              ))}
              {visibleFridayAnns.slice(0, 1).map((ann) => {
                const loc = localizeAnnouncement(ann, locale, t);
                return (
                  <div
                    key={ann.id}
                    className={`col-span-3 rounded-2xl border ${theme.hairline} ${theme.secondarySurfaceBg} p-4`}
                  >
                    <div className={`font-extrabold ${theme.goldText}`} style={{ fontSize: rowLabelFontSize }}>
                      {loc.title}
                    </div>
                    <div className={`mt-1 leading-relaxed ${theme.inkSecondary}`} style={{ fontSize: isPreviewFrame ? '11px' : 'clamp(0.85rem, 1.6vmin, 1.5rem)' }}>
                      {loc.body}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {renderCountdownBanner()}
        </div>
      );
    }

    // MODE 5: RAMADAN DISPLAY (strictly admin-configured Saharlik / Iftorlik / Prayer times)
    if (effectiveMode === 'ramadan_display') {
      const subhRow = schedule.times.find((p) => p.key === 'subh');
      const bomdodRow = schedule.times.find((p) => p.key === 'bomdod');
      const shomRow = schedule.times.find((p) => p.key === 'shom');
      const xuftonRow = schedule.times.find((p) => p.key === 'xufton');
      const tahajjudRow = schedule.times.find((p) => p.key === 'tahajjud');
      const saharlik = schedule.saharlikTime || subhRow?.time || '';
      const iftorlik = schedule.iftorlikTime || shomRow?.time || '';

      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-4 py-2">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className={`text-xs uppercase tracking-[0.22em] font-bold ${theme.goldText}`}>
                {t.displayModes.ramadan_display}
                {schedule.ramadanDay ? ` · ${schedule.ramadanDay}-kun` : ''}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black leading-none mt-1 ${theme.inkPrimary}`}
                style={{ fontSize: heroClockFontSize }}
              >
                {formattedClock}
              </div>
            </div>
            {settings.ramadanModeNote && (
              <div className={`max-w-md rounded-xl border ${theme.hairline} ${theme.secondarySurfaceBg} px-4 py-2.5 text-sm ${theme.inkSecondary}`}>
                {sanitizeDisplayDynamicText(settings.ramadanModeNote, locale, '')}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className={`rounded-2xl border ${theme.accentHairline} ${theme.greenBandBg} p-5 text-center`}>
              <div className={`text-xs uppercase tracking-[0.2em] font-bold ${theme.greenBandAccent}`}>
                {t.subhLabel}
              </div>
              <div
                className="font-mono-numbers tabular-nums font-black mt-1"
                style={{ fontSize: isPreviewFrame ? '34px' : 'clamp(2.2rem, 6.2vmin, 6.5rem)' }}
              >
                {saharlik ? formatTimeForClockFormat(saharlik, clockFormat) : '—'}
              </div>
            </div>
            <div className={`rounded-2xl border ${theme.accentHairline} ${theme.surfaceBg} p-5 text-center`}>
              <div className={`text-xs uppercase tracking-[0.2em] font-bold ${theme.goldText}`}>
                Iftorlik · {t.prayerNames.shom}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black mt-1 ${theme.inkPrimary}`}
                style={{ fontSize: isPreviewFrame ? '34px' : 'clamp(2.2rem, 6.2vmin, 6.5rem)' }}
              >
                {iftorlik ? formatTimeForClockFormat(iftorlik, clockFormat) : '—'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: t.tahajjudLabel, val: tahajjudRow?.time || '' },
              { label: t.prayerNames.bomdod, val: bomdodRow?.time || '' },
              { label: t.prayerNames.xufton, val: xuftonRow?.time || '' },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border ${theme.hairline} ${theme.secondarySurfaceBg} p-3 text-center`}
              >
                <div className={`text-xs uppercase font-bold ${theme.inkMuted}`}>{item.label}</div>
                <div className={`font-mono-numbers tabular-nums font-black mt-1 ${theme.inkPrimary}`} style={{ fontSize: rowTimeFontSize }}>
                  {item.val ? formatTimeForClockFormat(item.val, clockFormat) : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // MODE 6: QURAN / DHIKR DISPLAY
    if (effectiveMode === 'quran_dhikr_display') {
      const hasCustomVerse = Boolean(settings.quranVerseTranslation?.trim());
      const hasCustomDhikr = Boolean(settings.dhikrText?.trim());
      const mainTitle = hasCustomVerse
        ? settings.quranVerseReference || t.displayModes.quran_dhikr_display
        : hasCustomDhikr
        ? settings.dhikrTitle || t.displayModes.quran_dhikr_display
        : t.etiquetteTitle;
      const mainQuote = hasCustomVerse
        ? settings.quranVerseTranslation!
        : hasCustomDhikr
        ? settings.dhikrText!
        : t.defaultAnnouncementBody;

      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-4 py-2">
          <div className="flex items-center justify-between">
            <div className={`text-xs uppercase tracking-[0.22em] font-bold ${theme.goldText}`}>
              {t.displayModes.quran_dhikr_display}
            </div>
            <div
              className={`font-mono-numbers tabular-nums font-black ${theme.inkPrimary}`}
              style={{ fontSize: isPreviewFrame ? '24px' : 'clamp(1.5rem, 3.6vmin, 3.6rem)' }}
            >
              {formattedClock}
            </div>
          </div>

          <div className={`flex-1 rounded-3xl border ${theme.accentHairline} ${theme.surfaceBg} p-6 sm:p-10 flex flex-col items-center justify-center text-center`}>
            <div
              className={`font-bold leading-relaxed max-w-4xl ${theme.inkPrimary}`}
              style={{
                fontSize: isPreviewFrame
                  ? `${Math.round(16 * scaleMultiplier)}px`
                  : `clamp(1.25rem, ${3.3 * scaleMultiplier}vmin, 3.4rem)`,
              }}
            >
              “{mainQuote}”
            </div>
            <div
              className={`mt-4 font-extrabold uppercase tracking-[0.18em] ${theme.goldText}`}
              style={{ fontSize: isPreviewFrame ? '11px' : 'clamp(0.85rem, 1.6vmin, 1.6rem)' }}
            >
              — {mainTitle}
            </div>
          </div>

          {renderCountdownBanner()}
        </div>
      );
    }

    // MODE 7: ANNOUNCEMENTS DISPLAY
    if (effectiveMode === 'announcements_display') {
      const list = announcements.slice(0, 3);
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 py-2">
          <div className="flex items-center justify-between gap-3">
            <div className={`text-xs uppercase tracking-[0.2em] font-bold ${theme.goldText}`}>
              {t.announcementsHeader}
            </div>
            <div className={`font-mono-numbers tabular-nums font-black ${theme.inkPrimary}`} style={{ fontSize: isPreviewFrame ? '22px' : 'clamp(1.3rem, 3.2vmin, 3.2rem)' }}>
              {formattedClock}
            </div>
          </div>

          <div className={`flex-1 min-h-0 grid ${list.length > 1 && !isPortrait ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
            {list.length === 0 ? (
              <div className={`rounded-2xl border ${theme.hairline} ${theme.surfaceBg} p-6 flex flex-col items-center justify-center text-center`}>
                <div className={`font-extrabold ${theme.inkPrimary}`} style={{ fontSize: rowTimeFontSize }}>
                  {t.defaultAnnouncementTitle}
                </div>
                <div className={`mt-2 max-w-2xl ${theme.inkSecondary}`} style={{ fontSize: rowLabelFontSize }}>
                  {t.defaultAnnouncementBody}
                </div>
              </div>
            ) : (
              list.map((ann) => {
                const loc = localizeAnnouncement(ann, locale, t);
                return (
                  <div
                    key={ann.id}
                    className={`rounded-2xl border ${
                      ann.priority === 'urgent' ? theme.accentHairline : theme.hairline
                    } ${theme.surfaceBg} p-5 flex flex-col justify-between`}
                  >
                    <div>
                      <div className={`text-[11px] uppercase tracking-widest font-bold ${theme.goldText}`}>
                        {ann.category || 'general'}
                      </div>
                      <div className={`font-extrabold mt-1 leading-snug ${theme.inkPrimary}`} style={{ fontSize: isPreviewFrame ? '14px' : 'clamp(1.1rem, 2.3vmin, 2.4rem)' }}>
                        {loc.title}
                      </div>
                      <div className={`mt-2 leading-relaxed ${theme.inkSecondary}`} style={{ fontSize: isPreviewFrame ? '11px' : 'clamp(0.9rem, 1.7vmin, 1.65rem)' }}>
                        {loc.body}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {renderCountdownBanner()}
        </div>
      );
    }

    // MODE 8: MINIMAL CLOCK DISPLAY
    if (effectiveMode === 'minimal_clock_display') {
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between items-center text-center py-4">
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <div
              className={`font-mono-numbers tabular-nums font-black tracking-tight leading-none ${
                isLedDesign ? 'text-[#34D399]' : theme.inkPrimary
              }`}
              style={{
                fontSize: isPreviewFrame
                  ? `${Math.round(64 * scaleMultiplier * clockScaleMultiplier)}px`
                  : `clamp(3.6rem, ${15 * scaleMultiplier * clockScaleMultiplier}vmin, 15rem)`,
              }}
            >
              {formattedClock}
            </div>
            <div
              className={`font-bold ${theme.goldText}`}
              style={{ fontSize: isPreviewFrame ? '13px' : 'clamp(1rem, 2.2vmin, 2.4rem)' }}
            >
              {gregorianDate}
              {hijriDate ? ` · ${hijriDate}` : ''}
            </div>
          </div>
          <div className="w-full max-w-4xl">{renderCountdownBanner()}</div>
        </div>
      );
    }

    // MODE 9: FULL INFORMATION DISPLAY (Prayers + Dates + Verified Weather + Announcements)
    if (effectiveMode === 'full_information_display') {
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 py-2">
          <div className={`grid ${isPortrait ? 'grid-cols-1' : 'grid-cols-12'} gap-3 items-stretch`}>
            <div className={`${isPortrait ? '' : 'col-span-5'} rounded-2xl border ${theme.hairline} ${theme.secondarySurfaceBg} p-4 flex flex-col justify-between`}>
              <div className={`font-mono-numbers tabular-nums font-black leading-none ${theme.inkPrimary}`} style={{ fontSize: heroClockFontSize }}>
                {formattedClock}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                <span className={theme.inkSecondary}>
                  {t.nextAzanLabel}: <strong>{nextPrayerLabel}</strong>
                </span>
                <span className={`font-mono-numbers tabular-nums font-black ${theme.goldText}`}>
                  {countdownDisplay}
                </span>
              </div>
            </div>

            {settings.showWeather !== false && weather && (
              <div className={`${isPortrait ? '' : 'col-span-3'} rounded-2xl border ${theme.hairline} ${theme.surfaceBg} p-4 flex flex-col justify-between`}>
                <div className={`text-[11px] uppercase tracking-widest font-bold ${theme.goldText}`}>
                  {weather.locationLabel || mosque?.city || locationLabel}
                </div>
                <div className={`font-mono-numbers tabular-nums font-black leading-none my-1 ${theme.inkPrimary}`} style={{ fontSize: isPreviewFrame ? '28px' : 'clamp(1.8rem, 4.4vmin, 4.4rem)' }}>
                  {weather.temperatureC}°C
                </div>
                <div className={`text-xs ${theme.inkMuted}`}>
                  {[
                    weather.conditionLabel,
                    weather.humidityPct !== undefined ? `${weather.humidityPct}%` : null,
                    weather.windKmh !== undefined ? `${weather.windKmh} km/h` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            )}

            <div className={`${isPortrait ? '' : settings.showWeather !== false && weather ? 'col-span-4' : 'col-span-7'} rounded-2xl border ${theme.hairline} ${theme.surfaceBg} p-4 flex flex-col justify-between`}>
              <div className={`text-[11px] uppercase tracking-widest font-bold ${theme.goldText}`}>
                {t.announcementsHeader}
              </div>
              <div className={`font-bold mt-1 line-clamp-2 ${theme.inkPrimary}`} style={{ fontSize: isPreviewFrame ? '12px' : 'clamp(0.9rem, 1.8vmin, 1.7rem)' }}>
                {localizedActiveAnn ? localizedActiveAnn.title : t.defaultAnnouncementTitle}
              </div>
              <div className={`text-xs line-clamp-2 mt-1 ${theme.inkSecondary}`}>
                {localizedActiveAnn ? localizedActiveAnn.body : t.defaultAnnouncementBody}
              </div>
            </div>
          </div>

          {renderPrayerTable(false, false)}
        </div>
      );
    }

    // MODE 1: CLASSIC PRAYER BOARD — BESPOKE PER-DESIGN ARCHITECTURES
    if (isLedDesign) {
      return (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 py-2 font-mono-numbers">
          <div className={`grid ${isPortrait ? 'grid-cols-1' : 'grid-cols-12'} gap-3 items-stretch`}>
            <div className={`${isPortrait ? '' : 'col-span-6'} rounded-xl bg-[#0B1014] border-2 border-[#10B981]/50 p-4 flex flex-col justify-center items-center text-center`}>
              <div className="text-[10px] uppercase tracking-[0.26em] text-[#6EE7B7]">
                {t.clockLabel} · {schedule.timezone || 'Asia/Tashkent'}
              </div>
              <div className="tabular-nums font-black text-[#34D399] leading-none mt-1" style={{ fontSize: heroClockFontSize }}>
                {formattedClock}
              </div>
            </div>
            <div className={`${isPortrait ? '' : 'col-span-6'} grid grid-cols-2 gap-3`}>
              <div className="rounded-xl bg-[#12161B] border border-[#27303A] p-3 flex flex-col justify-center text-center">
                <div className="text-[10px] uppercase tracking-widest text-[#A8B8B0]">{t.currentPrayerBadge}</div>
                <div className="font-black text-white mt-1" style={{ fontSize: rowTimeFontSize }}>
                  {currentPrayerLabel || '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B2E22] border border-[#10B981]/75 p-3 flex flex-col justify-center text-center">
                <div className="text-[10px] uppercase tracking-widest text-[#FBBF24]">
                  {timeline.isBetweenAzanAndIqamah ? t.iqamahWaitingLabel : nextPrayerLabel}
                </div>
                <div className="tabular-nums font-black text-[#FBBF24] mt-1" style={{ fontSize: rowTimeFontSize }}>
                  {countdownDisplay}
                </div>
              </div>
            </div>
          </div>
          {renderPrayerTable(false, false)}
        </div>
      );
    }

    if (isSplitClassic && !isPortrait) {
      return (
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-5 items-stretch py-2">
          <div className={`col-span-5 rounded-3xl border ${theme.accentHairline} ${theme.secondarySurfaceBg} p-5 sm:p-7 flex flex-col justify-between`}>
            <div>
              <div className={`text-xs uppercase tracking-[0.24em] font-bold ${theme.goldText}`}>
                {currentPrayerLabel ? `${t.currentPrayerBadge}: ${currentPrayerLabel}` : t.clockLabel}
              </div>
              <div
                className={`font-mono-numbers tabular-nums font-black tracking-tight leading-none mt-3 ${theme.inkPrimary}`}
                style={{ fontSize: heroClockFontSize }}
              >
                {formattedClock}
              </div>
              {(schedule.ishraqTime || schedule.jumaTime) && (
                <div className={`mt-4 pt-3 border-t ${theme.hairline} flex items-center gap-5 text-xs ${theme.inkSecondary}`}>
                  {settings.showIshraq && schedule.ishraqTime && (
                    <span>
                      {t.ishraqLabel}: <strong className="font-mono-numbers">{schedule.ishraqTime}</strong>
                    </span>
                  )}
                  {settings.showJuma && schedule.jumaTime && (
                    <span>
                      {t.jumaLabel}: <strong className="font-mono-numbers">{schedule.jumaTime}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
            {renderCountdownBanner()}
          </div>
          <div className="col-span-7 flex flex-col justify-center">
            {renderPrayerTable(false, false)}
          </div>
        </div>
      );
    }

    // Centered Monumental Architecture (Al-Masjid an-Nabawi, Makkah Haram, Minimal Emerald, OLED Midnight, Islamic Geometry, Ivory Architecture, Royal Navy)
    return (
      <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 py-2">
        <div className="flex flex-col items-center justify-center text-center py-1">
          <div
            className={`font-mono-numbers tabular-nums font-black tracking-tight leading-none ${theme.inkPrimary}`}
            style={{ fontSize: heroClockFontSize }}
          >
            {formattedClock}
          </div>
          {(schedule.ishraqTime || schedule.jumaTime || sunriseTime) && (
            <div
              className={`mt-2 flex items-center justify-center gap-5 flex-wrap font-semibold ${theme.inkMuted}`}
              style={{ fontSize: isPreviewFrame ? '10px' : 'clamp(0.75rem, 1.45vmin, 1.45rem)' }}
            >
              {sunriseTime && (
                <span>
                  {t.sunriseLabel}: <strong className={`font-mono-numbers ${theme.inkPrimary}`}>{formatTimeForClockFormat(sunriseTime, clockFormat)}</strong>
                </span>
              )}
              {settings.showIshraq && schedule.ishraqTime && (
                <span>
                  {t.ishraqLabel}: <strong className={`font-mono-numbers ${theme.inkPrimary}`}>{formatTimeForClockFormat(schedule.ishraqTime, clockFormat)}</strong>
                </span>
              )}
              {settings.showJuma && schedule.jumaTime && (
                <span>
                  {t.jumaLabel}: <strong className={`font-mono-numbers ${theme.goldText}`}>{formatTimeForClockFormat(schedule.jumaTime, clockFormat)}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="my-auto w-full">{renderPrayerTable(false, false)}</div>

        {renderCountdownBanner()}
      </div>
    );
  };

  // =========================================================================
  // FOOTER TICKER & ROTATION INDICATOR
  // =========================================================================
  const showFooter = settings.showTicker !== false || isOffline || resolvedMode === 'rotating_multi_screen';

  const innerFrameClass =
    profileId === 'tv2_al_masjid_an_nabawi'
      ? `flex-1 min-h-0 rounded-3xl ${theme.surfaceBg} border-2 ${theme.accentHairline} ${
          isPreviewFrame ? 'p-3' : 'px-[2.6vw] py-[2.2vh]'
        } flex flex-col justify-between relative overflow-hidden`
      : 'flex-1 min-h-0 flex flex-col justify-between relative';

  return (
    <div
      className={`relative w-full h-full ${theme.pageBg} ${theme.inkPrimary} overflow-hidden select-none flex flex-col ${outerPad}`}
      style={{
        filter:
          settings.brightnessPct && settings.brightnessPct !== 100
            ? `brightness(${settings.brightnessPct}%)`
            : undefined,
      }}
      data-tv2-profile={profileId}
      data-tv2-mode={effectiveMode}
    >
      {settings.showBackgroundTexture !== false && (
        <GeometricBackdropSvg
          profileId={profileId}
          goldHex={theme.goldHex}
          isDark={theme.isDark}
          reducedMotion={reducedMotion}
        />
      )}

      <div className={innerFrameClass}>
        {renderTopHeader()}

        <main
          className={`relative z-10 flex-1 min-h-0 flex flex-col ${
            reducedMotion ? '' : 'transition-opacity duration-500'
          }`}
        >
          {renderModeStage()}
        </main>

        {showFooter && (
          <footer
            className={`relative z-10 mt-2 rounded-xl border ${theme.hairline} ${theme.footerBg} px-3.5 py-2 flex items-center justify-between gap-4`}
          >
            <div
              className="truncate font-medium"
              style={{
                fontSize: isPreviewFrame ? '10px' : 'clamp(0.75rem, 1.45vmin, 1.45rem)',
              }}
            >
              {isOffline ? t.offlineNotice : tickerText}
            </div>

            {resolvedMode === 'rotating_multi_screen' && rotationList.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0" aria-label="Active rotating screen">
                {rotationList.map((m, idx) => (
                  <span
                    key={m}
                    className={`h-1.5 rounded-full ${
                      idx === rotationIdx % rotationList.length
                        ? 'w-5 bg-emerald-400'
                        : 'w-1.5 bg-current opacity-30'
                    }`}
                  />
                ))}
              </div>
            )}
          </footer>
        )}
      </div>
    </div>
  );
};
