import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  MapPin,
  Moon,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import type { NavigationTab, PrayerSchedule, PrayerTimeEntry, SupportedLocale } from '../../../types';
import { ASAKA_CANONICAL_CITY_ID, findBuiltInLocationById } from '../../../data/globalLocationsData';
import type { UnifiedPrayerRecord } from '../../../services/globalPrayerEngine';
import {
  buildAsakaManualUnifiedRecord,
  computeNextPrayerInTimezone,
  getLocalDateTimeInTimezone,
} from '../../../services/globalPrayerEngine';
import {
  UserLocationPreference,
  fetchUnifiedPrayerScheduleClient,
  loadLocalLocationPreference,
  subscribeToLocationPreference,
  syncLocationPreferenceToServer,
} from '../../../utils/globalPrayerClient';
import {
  ADHAN_TRACKS,
  AdhanPlayerState,
  getPrayerAlertSettings,
  subscribeToAdhanPlayerState,
  toggleAdhanAudio,
} from '../../../utils/notificationService';
import { resolveAsakaDateContext } from '../../../../telegram/services/dateCalendarService';
import { toNewUzbekAlphabet } from '../../../utils/newUzbekAlphabet';
import { timeStringToSeconds } from '../../../utils/prayerTimeUtils';
import { triggerTactileHaptic } from '../../../utils/motionSystem';
import { GeometricPattern, IslamicMihrabArch } from '../../ui/GeometricPattern';
import {
  AnimatedProgressRing,
  AudioWaveformBars,
  MOTION_SPRINGS,
  PREMIUM_EASE,
} from '../../ui/MotionPrimitives';
import { GlobalLocationPickerModal } from '../prayer/GlobalLocationPickerModal';

export interface PremiumPrayerTimesHeroProps {
  prayerSchedule: PrayerSchedule;
  completedPrayers: Record<string, boolean>;
  onTogglePrayerCompleted: (key: string) => void;
  onNavigate: (tab: NavigationTab) => void;
  onOpenTvMode?: () => void;
}

const FIVE_OBLIGATORY_KEYS = new Set(['bomdod', 'peshin', 'asr', 'shom', 'xufton']);
const ADHAN_CAPABLE_KEYS = new Set(['bomdod', 'peshin', 'asr', 'shom', 'xufton']);

type HeroCopy = {
  mosqueLabel: string;
  currentPrayerLabel: string;
  nextPrayerLabel: string;
  remainingLabel: string;
  tomorrowLabel: string;
  hijriLabel: string;
  gregorianLabel: string;
  eightTimesTitle: string;
  allPrayerTimesCta: string;
  journalCta: string;
  remindersCta: string;
  azanLabel: string;
  jamoatLabel: string;
  stopLabel: string;
  playAzanLabel: string;
  markDoneLabel: string;
  doneLabel: string;
  statusNow: string;
  statusNext: string;
  statusPassed: string;
  statusUpcoming: string;
  verifiedManual: string;
  autoLocation: string;
  dayProgressLabel: string;
  completedSummary: (done: number) => string;
  selectCityHint: string;
};

function getHeroCopy(locale: SupportedLocale): HeroCopy {
  if (locale === 'ru') {
    return {
      mosqueLabel: 'Соборная мечеть «МухаммадСолих Хожи»',
      currentPrayerLabel: 'Текущее время',
      nextPrayerLabel: 'Следующий намаз',
      remainingLabel: 'До следующего намаза',
      tomorrowLabel: 'Завтра',
      hijriLabel: 'Дата по Хиджре',
      gregorianLabel: 'Местное время',
      eightTimesTitle: 'Полное расписание · 8 времён дня',
      allPrayerTimesCta: 'Все времена намаза',
      journalCta: 'Дневник',
      remindersCta: 'Напоминания',
      azanLabel: 'Азан',
      jamoatLabel: 'Джамаат',
      stopLabel: 'Стоп',
      playAzanLabel: 'Слушать азан',
      markDoneLabel: 'Отметить выполненным',
      doneLabel: 'Выполнено',
      statusNow: 'Сейчас',
      statusNext: 'Следующий',
      statusPassed: 'Прошёл',
      statusUpcoming: 'Ожидается',
      verifiedManual: 'Официальный график',
      autoLocation: 'Авто-расчёт',
      dayProgressLabel: 'Ход текущего времени',
      completedSummary: (done) => `${done}/5 намазов отмечено`,
      selectCityHint: 'Выбрать город',
    };
  }
  if (locale === 'en') {
    return {
      mosqueLabel: 'MuhammadSolih Hoji Grand Mosque',
      currentPrayerLabel: 'Current period',
      nextPrayerLabel: 'Next prayer',
      remainingLabel: 'Time remaining',
      tomorrowLabel: 'Tomorrow',
      hijriLabel: 'Hijri date',
      gregorianLabel: 'Local time',
      eightTimesTitle: 'Complete daily schedule · 8 prayer times',
      allPrayerTimesCta: 'All prayer times',
      journalCta: 'Journal',
      remindersCta: 'Alerts',
      azanLabel: 'Adhan',
      jamoatLabel: 'Iqamah',
      stopLabel: 'Stop',
      playAzanLabel: 'Listen Adhan',
      markDoneLabel: 'Mark completed',
      doneLabel: 'Completed',
      statusNow: 'Current',
      statusNext: 'Next',
      statusPassed: 'Passed',
      statusUpcoming: 'Upcoming',
      verifiedManual: 'Official schedule',
      autoLocation: 'Auto-calculated',
      dayProgressLabel: 'Interval progress',
      completedSummary: (done) => `${done}/5 daily prayers logged`,
      selectCityHint: 'Change city',
    };
  }
  if (locale === 'uz-Cyrl') {
    return {
      mosqueLabel: '«МуҳаммадСолиҳ Ҳожи» Жомеʼ Масжиди',
      currentPrayerLabel: 'Жорий вақт',
      nextPrayerLabel: 'Кейинги намоз',
      remainingLabel: 'Кейинги намозгача',
      tomorrowLabel: 'Эртага',
      hijriLabel: 'Ҳижрий сана',
      gregorianLabel: 'Маҳаллий вақт',
      eightTimesTitle: 'Тўлиқ кунлик жадвал · 8 намоз вақти',
      allPrayerTimesCta: 'Барча намоз вақтлари',
      journalCta: 'Кундалик',
      remindersCta: 'Эслатмалар',
      azanLabel: 'Азон',
      jamoatLabel: 'Жамоат',
      stopLabel: 'Тўхтатиш',
      playAzanLabel: 'Азон тинглаш',
      markDoneLabel: 'Адо этилди деб белгилаш',
      doneLabel: 'Адо этилди',
      statusNow: 'Ҳозир',
      statusNext: 'Кейинги',
      statusPassed: 'Ўтган',
      statusUpcoming: 'Кутилмоқда',
      verifiedManual: 'Расмий масжид жадвали',
      autoLocation: 'Авто-ҳисоб',
      dayProgressLabel: 'Жорий вақт жараёни',
      completedSummary: (done) => `${done}/5 намоз белгиланди`,
      selectCityHint: 'Шаҳарни танлаш',
    };
  }

  const uzLatn: HeroCopy = {
    mosqueLabel: '«MuhammadSolih Hoji» Jomeʼ Masjidi',
    currentPrayerLabel: 'Hozirgi vaqt',
    nextPrayerLabel: 'Keyingi namoz',
    remainingLabel: 'Keyingi namozgacha',
    tomorrowLabel: 'Ertaga',
    hijriLabel: 'Hijriy sana',
    gregorianLabel: 'Mahalliy vaqt',
    eightTimesTitle: 'Toʻliq kunlik jadval · 8 namoz vaqti',
    allPrayerTimesCta: 'Barcha namoz vaqtlari',
    journalCta: 'Kundalik',
    remindersCta: 'Eslatmalar',
    azanLabel: 'Azon',
    jamoatLabel: 'Jamoat',
    stopLabel: 'Toʻxtatish',
    playAzanLabel: 'Azon tinglash',
    markDoneLabel: 'Ado etildi deb belgilash',
    doneLabel: 'Ado etildi',
    statusNow: 'Hozir',
    statusNext: 'Keyingi',
    statusPassed: 'Oʻtgan',
    statusUpcoming: 'Kutilmoqda',
    verifiedManual: 'Rasmiy masjid jadvali',
    autoLocation: 'Avto-hisob',
    dayProgressLabel: 'Joriy vaqt jarayoni',
    completedSummary: (done) => `${done}/5 namoz belgilandi`,
    selectCityHint: 'Shaharni tanlash',
  };

  if (locale === 'uz-Latn-new') {
    const tr = (s: string) => toNewUzbekAlphabet(s);
    return {
      mosqueLabel: tr(uzLatn.mosqueLabel),
      currentPrayerLabel: tr(uzLatn.currentPrayerLabel),
      nextPrayerLabel: tr(uzLatn.nextPrayerLabel),
      remainingLabel: tr(uzLatn.remainingLabel),
      tomorrowLabel: tr(uzLatn.tomorrowLabel),
      hijriLabel: tr(uzLatn.hijriLabel),
      gregorianLabel: tr(uzLatn.gregorianLabel),
      eightTimesTitle: tr(uzLatn.eightTimesTitle),
      allPrayerTimesCta: tr(uzLatn.allPrayerTimesCta),
      journalCta: tr(uzLatn.journalCta),
      remindersCta: tr(uzLatn.remindersCta),
      azanLabel: tr(uzLatn.azanLabel),
      jamoatLabel: tr(uzLatn.jamoatLabel),
      stopLabel: tr(uzLatn.stopLabel),
      playAzanLabel: tr(uzLatn.playAzanLabel),
      markDoneLabel: tr(uzLatn.markDoneLabel),
      doneLabel: tr(uzLatn.doneLabel),
      statusNow: tr(uzLatn.statusNow),
      statusNext: tr(uzLatn.statusNext),
      statusPassed: tr(uzLatn.statusPassed),
      statusUpcoming: tr(uzLatn.statusUpcoming),
      verifiedManual: tr(uzLatn.verifiedManual),
      autoLocation: tr(uzLatn.autoLocation),
      dayProgressLabel: tr(uzLatn.dayProgressLabel),
      completedSummary: (done) => tr(`${done}/5 namoz belgilandi`),
      selectCityHint: tr(uzLatn.selectCityHint),
    };
  }

  return uzLatn;
}

function renderPrayerIcon(key: string, className = 'w-4 h-4') {
  switch (key) {
    case 'tahajjud':
      return <Sparkles className={className} />;
    case 'subh':
      return <Moon className={className} />;
    case 'bomdod':
      return <Sunrise className={className} />;
    case 'quyosh':
      return <Sun className={className} />;
    case 'peshin':
      return <Sun className={className} />;
    case 'asr':
      return <Sun className={className} />;
    case 'shom':
      return <Sunset className={className} />;
    case 'xufton':
      return <Moon className={className} />;
    default:
      return <Clock className={className} />;
  }
}

function getPrayerAccentClass(key: string, isNext: boolean, isCurrent: boolean): string {
  if (isNext) return 'text-[#E3CC93]';
  if (isCurrent) return 'text-[#34D399]';
  switch (key) {
    case 'tahajjud':
      return 'text-indigo-300';
    case 'subh':
      return 'text-sky-300';
    case 'bomdod':
      return 'text-amber-300';
    case 'quyosh':
      return 'text-yellow-300';
    case 'peshin':
    case 'asr':
      return 'text-[#E3CC93]';
    case 'shom':
      return 'text-orange-300';
    case 'xufton':
      return 'text-indigo-300';
    default:
      return 'text-[#C6DCD3]';
  }
}

export const PremiumPrayerTimesHero: React.FC<PremiumPrayerTimesHeroProps> = ({
  prayerSchedule,
  completedPrayers,
  onTogglePrayerCompleted,
  onNavigate,
  onOpenTvMode,
}) => {
  const { t, i18n } = useTranslation(['home', 'prayer', 'common']);
  const prefersReduced = useReducedMotion();
  const currentLocale = (i18n.language as SupportedLocale) || 'uz-Latn';
  const copy = useMemo(() => getHeroCopy(currentLocale), [currentLocale]);

  const formatLocalized = useCallback(
    (text: string) => (currentLocale === 'uz-Latn-new' ? toNewUzbekAlphabet(text) : text),
    [currentLocale],
  );

  // Shared global location preference — 100% synced with PrayerTimesView
  const [locationPref, setLocationPref] = useState<UserLocationPreference>(() =>
    loadLocalLocationPreference(),
  );
  const [showLocationModal, setShowLocationModal] = useState(false);

  // Unified Prayer Record (Asaka MANUAL_ADMIN or selected AUTO city)
  const [activeRecord, setActiveRecord] = useState<UnifiedPrayerRecord>(() => {
    const asakaLoc = findBuiltInLocationById(ASAKA_CANONICAL_CITY_ID)!;
    return buildAsakaManualUnifiedRecord(prayerSchedule, asakaLoc);
  });

  // Live timezone-accurate ticker state
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [adhanState, setAdhanState] = useState<AdhanPlayerState>({
    playingTrackId: null,
    track: null,
    isPlaying: false,
    isPaused: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    progressPercent: 0,
    volume: 0.85,
    error: null,
  });

  // Subscribe to cross-view location changes & Adhan playback state
  useEffect(() => {
    const unsubLoc = subscribeToLocationPreference((pref) => {
      setLocationPref(pref);
    });
    const unsubAdhan = subscribeToAdhanPlayerState((state) => {
      setAdhanState(state);
    });
    return () => {
      unsubLoc();
      unsubAdhan();
    };
  }, []);

  // Re-fetch / rebuild activeRecord whenever admin updates prayerSchedule OR locationPref changes
  useEffect(() => {
    let cancelled = false;
    fetchUnifiedPrayerScheduleClient({
      pref: locationPref,
      asakaFallbackSchedule: prayerSchedule,
    }).then(({ record }) => {
      if (!cancelled) {
        setActiveRecord(record);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [locationPref, prayerSchedule]);

  // Live 1-second timer (updates countdown, clock, and current/next prayer automatically)
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSelectLocation = useCallback((nextPref: UserLocationPreference) => {
    setLocationPref(nextPref);
    let userId: string | null = null;
    try {
      const storedUser = window.localStorage.getItem('asaka_ziyo_device_id');
      if (storedUser) {
        userId = storedUser;
      } else {
        userId = `web-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem('asaka_ziyo_device_id', userId);
      }
    } catch {
      userId = null;
    }
    void syncLocationPreferenceToServer(userId, nextPref);
  }, []);

  // Exact 8 prayer entries in canonical order from activeRecord (or admin prayerSchedule fallback)
  const eightPrayers: PrayerTimeEntry[] = useMemo(() => {
    if (activeRecord.times && activeRecord.times.length > 0) {
      return activeRecord.times;
    }
    return prayerSchedule.times;
  }, [activeRecord.times, prayerSchedule.times]);

  // Exact same timezone-aware computation used by PrayerTimesView
  const liveTz = activeRecord.timezone || prayerSchedule.timezone || 'Asia/Tashkent';
  const liveLocal = useMemo(() => getLocalDateTimeInTimezone(liveTz, nowTick), [liveTz, nowTick]);
  const liveNext = useMemo(
    () => computeNextPrayerInTimezone(eightPrayers, liveTz, nowTick),
    [eightPrayers, liveTz, nowTick],
  );
  const liveDateContext = useMemo(
    () => resolveAsakaDateContext(nowTick, currentLocale),
    [nowTick, currentLocale],
  );

  // Resolve full Current & Next Prayer entries from the 8-prayer list
  const nextEntry = useMemo(
    () => eightPrayers.find((p) => p.key === liveNext.key) || eightPrayers[2] || eightPrayers[0],
    [eightPrayers, liveNext.key],
  );
  const currentEntry = useMemo(
    () => eightPrayers.find((p) => p.key === liveNext.currentPrayerKey) || eightPrayers[eightPrayers.length - 1],
    [eightPrayers, liveNext.currentPrayerKey],
  );

  const getLocalizedPrayerName = useCallback(
    (entry: PrayerTimeEntry) => {
      const translated = t(`prayer:${entry.key}`, { defaultValue: entry.nameUz });
      return formatLocalized(translated);
    },
    [t, formatLocalized],
  );

  // Full-day timeline progress across all 8 entries (Tahajjud -> Xufton)
  const dayTimelinePercent = useMemo(() => {
    if (eightPrayers.length < 2) return 40;
    const firstSec = timeStringToSeconds(eightPrayers[0].time);
    const lastSec = timeStringToSeconds(eightPrayers[eightPrayers.length - 1].time);
    if (lastSec <= firstSec) return 40;
    const raw = ((liveLocal.totalSeconds - firstSec) / (lastSec - firstSec)) * 100;
    return Math.min(100, Math.max(0, Math.round(raw)));
  }, [eightPrayers, liveLocal.totalSeconds]);

  const completedCount = useMemo(
    () => Array.from(FIVE_OBLIGATORY_KEYS).filter((k) => Boolean(completedPrayers[k])).length,
    [completedPrayers],
  );

  const isAsakaManual = activeRecord.sourceMode === 'MANUAL_ADMIN';
  const expandedEntry = useMemo(
    () => (expandedKey ? eightPrayers.find((p) => p.key === expandedKey) || null : null),
    [expandedKey, eightPrayers],
  );

  const handleTogglePrayerAdhan = useCallback((prayerKey?: string) => {
    triggerTactileHaptic(8);
    const settings = getPrayerAlertSettings();
    const mappedTrack =
      prayerKey && settings.perPrayerTracks?.[prayerKey as keyof typeof settings.perPrayerTracks]
        ? settings.perPrayerTracks[prayerKey as keyof typeof settings.perPrayerTracks]
        : settings.selectedAdhanTrackId || ADHAN_TRACKS[0]?.id || 'mishary-alafasy-standard';
    void toggleAdhanAudio(mappedTrack, settings.volume);
  }, []);

  const locationDisplayName = isAsakaManual
    ? copy.mosqueLabel
    : `${activeRecord.cityName}, ${activeRecord.countryName}`;

  const locationSubLabel = isAsakaManual
    ? formatLocalized(prayerSchedule.location || 'Asaka shahri, Andijon viloyati')
    : `${activeRecord.regionName} · ${activeRecord.timezone}`;

  return (
    <>
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.42, ease: PREMIUM_EASE }}
        className="relative rounded-[30px] az-iqra-hero text-[#F4F1EA] px-4 pt-5 pb-12 sm:px-7 sm:pt-7 sm:pb-14 border border-[#E3CC93]/24 overflow-hidden"
      >
        {/* Layered Spatial Depth: Mosque Silhouette + Geometric Lattice + Soft Specular Lighting */}
        <img
          src="/images/asaka_islamic_architecture_1793634657962.jpg"
          alt={copy.mosqueLabel}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.11] mix-blend-luminosity pointer-events-none select-none"
        />
        <GeometricPattern opacity={0.036} />
        <IslamicMihrabArch
          opacity={0.09}
          className="right-6 top-0 max-w-[270px] ml-auto hidden lg:block pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(227,204,147,0.22)_0%,transparent_70%)] blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.20)_0%,transparent_70%)] blur-2xl"
        />

        <div className="relative z-10 space-y-5 sm:space-y-6">
          {/* ============================================================== */}
          {/* 1. TOP IDENTITY BAR: Location Picker · Basmala · Quick Actions */}
          {/* ============================================================== */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                triggerTactileHaptic(6);
                setShowLocationModal(true);
              }}
              title={copy.selectCityHint}
              className="group inline-flex items-center gap-2.5 text-left min-h-[44px] pr-3 pl-1.5 py-1.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.11] transition-colors cursor-pointer max-w-full"
            >
              <img
                src="/assets/aistudio/IMG_20261114_084331_924_8f6ccba1.jpg"
                alt="ASAKA ZIYO"
                className="w-8 h-8 rounded-xl object-cover ring-1 ring-[#E3CC93]/45 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#F7F4EC] truncate">
                  <span className="truncate">{locationDisplayName}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#E3CC93] shrink-0 group-hover:translate-y-0.5 transition-transform" />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#A8C8BC] truncate">
                  <MapPin className="w-3 h-3 text-[#34D399] shrink-0" />
                  <span className="truncate">{locationSubLabel}</span>
                </div>
              </div>
            </button>

            <div
              dir="rtl"
              className="font-arabic text-xl sm:text-2xl text-[#E3CC93] tracking-wide drop-shadow-[0_2px_12px_rgba(227,204,147,0.3)] mx-auto xl:mx-0 order-first xl:order-none w-full xl:w-auto text-center"
            >
              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleTogglePrayerAdhan(nextEntry?.key)}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  adhanState.isPlaying
                    ? 'bg-[#E3CC93] text-[#04120D] border-[#E3CC93]'
                    : 'az-iqra-glass-tile hover:bg-white/15 text-[#F4F1EA]'
                }`}
              >
                {adhanState.isPlaying ? (
                  <>
                    <AudioWaveformBars isPlaying={true} barCount={3} barClassName="bg-[#04120D]" />
                    <span>{copy.stopLabel}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#E3CC93]" />
                    <span>{copy.azanLabel}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTactileHaptic(6);
                  onNavigate('mosques');
                }}
                className="min-h-[42px] px-3 rounded-xl az-iqra-glass-tile hover:bg-white/15 text-xs font-semibold text-[#F4F1EA] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#E3CC93]" />
                <span className="font-mono-numbers tabular-nums">
                  {Math.round(activeRecord.qiblaAngleDeg || prayerSchedule.qiblaAngleDeg || 241)}°
                </span>
              </button>

              {onOpenTvMode && (
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileHaptic(6);
                    onOpenTvMode();
                  }}
                  aria-label="Masjid TV"
                  title="Smart Mosque Display (TV)"
                  className="hidden sm:inline-flex min-h-[42px] w-[42px] rounded-xl az-iqra-glass-tile hover:bg-white/15 text-[#E3CC93] items-center justify-center transition-colors cursor-pointer"
                >
                  <Tv className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* ============================================================== */}
          {/* 2. FOCAL SPOTLIGHT: Current & Next Prayer + Countdown Ring     */}
          {/* ============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Left 7 cols: Current / Next Spotlight + Dual Frosted Date Tiles */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              {/* Spotlight Card: Strong visual hierarchy for Current vs Next Prayer */}
              <div className="rounded-[24px] bg-gradient-to-br from-white/[0.10] via-white/[0.05] to-black/20 border border-white/[0.13] p-4 sm:p-5 backdrop-blur-md space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                  <div className="inline-flex items-center gap-2 text-[#C8DFD6]">
                    <span className="w-2 h-2 rounded-full bg-[#34D399]" aria-hidden="true" />
                    <span className="uppercase tracking-[0.12em] text-[#A8C8BC]">
                      {copy.currentPrayerLabel}:
                    </span>
                    <span className="text-[#F7F4EC] font-bold">
                      {currentEntry ? getLocalizedPrayerName(currentEntry) : '—'}
                    </span>
                    {currentEntry && (
                      <span className="font-mono-numbers text-[#34D399] tabular-nums">
                        {currentEntry.time}
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-[#E3CC93]/90">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAsakaManual ? copy.verifiedManual : copy.autoLocation}</span>
                  </span>
                </div>

                {/* Next Prayer Headline + Exact Time + Iqamah */}
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#E3CC93]">
                      <span>{copy.nextPrayerLabel}</span>
                      {liveNext.isTomorrow && (
                        <>
                          <span aria-hidden="true" className="opacity-45">·</span>
                          <span>{copy.tomorrowLabel}</span>
                        </>
                      )}
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={nextEntry?.key || 'next'}
                        initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: 0.24, ease: PREMIUM_EASE }}
                        className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
                      >
                        <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[42px] leading-[1.06] tracking-[-0.025em] text-[#FFFDF7]">
                          {nextEntry ? getLocalizedPrayerName(nextEntry) : '—'}
                        </h1>
                        {nextEntry?.nameAr && (
                          <span className="font-arabic text-2xl sm:text-3xl text-[#E3CC93]/90">
                            {nextEntry.nameAr}
                          </span>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div className="flex items-end gap-3.5 shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A8C8BC]">
                        {copy.azanLabel}
                      </div>
                      <div className="font-mono-numbers text-3xl sm:text-4xl font-extrabold text-[#FFFDF7] tabular-nums leading-none mt-0.5">
                        {nextEntry?.time || liveNext.time}
                      </div>
                    </div>

                    {nextEntry?.iqamahTime && (
                      <div className="pl-3.5 border-l border-white/[0.15] text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E3CC93]">
                          {copy.jamoatLabel}
                        </div>
                        <div className="font-mono-numbers text-xl sm:text-2xl font-bold text-[#E3CC93] tabular-nums leading-none mt-1">
                          {nextEntry.iqamahTime}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Interval Progress Bar (Current -> Next) */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-[#B8D2C8]">
                    <span>{copy.dayProgressLabel}</span>
                    <span className="font-mono-numbers font-bold text-[#E3CC93] tabular-nums">
                      {liveNext.progressPercent}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-black/30 border border-white/[0.08] overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${Math.max(4, Math.min(100, liveNext.progressPercent))}%` }}
                      transition={prefersReduced ? { duration: 0 } : MOTION_SPRINGS.gentle}
                      className="h-full rounded-full bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#E3CC93]"
                    />
                  </div>
                </div>
              </div>

              {/* Dual IQRA Frosted Glass Date & Live Clock Tiles */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="rounded-2xl az-iqra-glass-tile px-3.5 py-3 text-left">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A8C8BC]">
                    <Calendar className="w-3 h-3 text-[#E3CC93]" />
                    <span>{copy.hijriLabel}</span>
                  </div>
                  <div className="mt-1 text-xs sm:text-sm font-bold text-[#E3CC93] truncate">
                    {isAsakaManual ? liveDateContext.hijri.formatted : activeRecord.hijriDate}
                  </div>
                </div>

                <div className="rounded-2xl az-iqra-glass-tile px-3.5 py-3 text-left">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A8C8BC]">
                    <Clock className="w-3 h-3 text-[#34D399]" />
                    <span>{copy.gregorianLabel}</span>
                  </div>
                  <div className="mt-1 text-xs sm:text-sm font-bold text-[#F7F4EC] font-mono-numbers tabular-nums truncate">
                    {liveLocal.localTimeNow} · {isAsakaManual ? liveDateContext.gregorian.formatted : activeRecord.formattedLocalDate}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 cols: RITUAL / GLASSIFY Circular Live Countdown Ring */}
            <div className="lg:col-span-5">
              <div className="h-full rounded-[24px] bg-gradient-to-b from-white/[0.09] via-white/[0.04] to-black/25 border border-white/[0.13] p-5 backdrop-blur-md flex flex-col items-center justify-center text-center gap-3.5">
                <AnimatedProgressRing
                  progress={liveNext.progressPercent}
                  size={176}
                  strokeWidth={8}
                  trackClassName="stroke-white/12"
                  strokeColor="#E3CC93"
                  secondaryStrokeColor="#10B981"
                >
                  <div className="space-y-1 px-3">
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A8C8BC]">
                      {copy.remainingLabel}
                    </div>
                    <div className="font-mono-numbers text-[28px] sm:text-[31px] font-extrabold tracking-tight text-[#FFFDF7] tabular-nums leading-none">
                      {liveNext.countdownText}
                    </div>
                    <div className="text-[11px] font-semibold text-[#E3CC93] truncate max-w-[130px] mx-auto">
                      {nextEntry ? getLocalizedPrayerName(nextEntry) : '—'} · {nextEntry?.time || liveNext.time}
                    </div>
                  </div>
                </AnimatedProgressRing>

                {/* 8-Point Full-Day Progress Strip */}
                <div className="w-full max-w-xs space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-numbers text-[#A8C8BC]">
                    <span>{eightPrayers[0]?.time || '03:45'}</span>
                    <span className="text-[#E3CC93] font-semibold">
                      {dayTimelinePercent}%
                    </span>
                    <span>{eightPrayers[eightPrayers.length - 1]?.time || '18:42'}</span>
                  </div>
                  <div className="relative h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${dayTimelinePercent}%` }}
                      transition={prefersReduced ? { duration: 0 } : MOTION_SPRINGS.gentle}
                      className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#E3CC93]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* 3. COMPLETE 8-PRAYER ADAPTIVE GRID (2×4 Mobile / 4×2 Tablet+)  */}
          {/* ============================================================== */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#D5E6DF] font-semibold">
                <Clock className="w-3.5 h-3.5 text-[#E3CC93]" />
                <span>{copy.eightTimesTitle}</span>
              </div>
              <span className="text-[11px] font-mono-numbers text-[#A8C8BC]">
                {copy.completedSummary(completedCount)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {eightPrayers.map((slot, index) => {
                const isNext = liveNext.key === slot.key;
                const isCurrent = liveNext.currentPrayerKey === slot.key && !isNext;
                const slotSec = timeStringToSeconds(slot.time);
                const isPassed = !isNext && !isCurrent && slotSec < liveLocal.totalSeconds;
                const isTrackable = FIVE_OBLIGATORY_KEYS.has(slot.key);
                const isDone = Boolean(completedPrayers[slot.key]);
                const isExpanded = expandedKey === slot.key;
                const localizedName = getLocalizedPrayerName(slot);

                return (
                  <motion.div
                    key={slot.key}
                    initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { duration: 0.3, delay: Math.min(index * 0.035, 0.28), ease: PREMIUM_EASE }
                    }
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    className={`relative rounded-[20px] p-3.5 sm:p-4 border transition-colors flex flex-col justify-between gap-2.5 min-h-[112px] sm:min-h-[120px] overflow-hidden ${
                      isNext
                        ? 'bg-gradient-to-br from-[#E3CC93]/24 via-[#0F4B37]/60 to-[#06281D]/85 border-[#E3CC93]/80 shadow-[0_14px_34px_-12px_rgba(227,204,147,0.48)]'
                        : isCurrent
                        ? 'bg-gradient-to-br from-[#10B981]/22 via-[#0A3A2B]/55 to-[#052118]/75 border-[#34D399]/60 shadow-[0_12px_28px_-14px_rgba(16,185,129,0.45)]'
                        : isExpanded
                        ? 'bg-white/[0.13] border-[#E3CC93]/45'
                        : isPassed
                        ? 'bg-white/[0.045] border-white/[0.08] opacity-80 hover:opacity-100 hover:bg-white/[0.08]'
                        : 'bg-white/[0.07] border-white/[0.12] hover:bg-white/[0.11] hover:border-white/[0.22]'
                    }`}
                  >
                    {/* Active/Next shared-layout luminous highlight */}
                    {isNext && !prefersReduced && (
                      <motion.div
                        layoutId="home-hero-next-prayer-aura"
                        aria-hidden="true"
                        transition={MOTION_SPRINGS.snappy}
                        className="pointer-events-none absolute inset-0 rounded-[20px] ring-1 ring-inset ring-[#E3CC93]/55"
                      />
                    )}

                    {/* Top Row: Icon + Status Label + Quick Done Checkbox */}
                    <div className="relative z-10 flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          triggerTactileHaptic(6);
                          setExpandedKey((prev) => (prev === slot.key ? null : slot.key));
                        }}
                        className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                        aria-expanded={isExpanded}
                      >
                        <span
                          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                            isNext
                              ? 'bg-[#E3CC93]/20 border border-[#E3CC93]/45'
                              : isCurrent
                              ? 'bg-[#10B981]/20 border border-[#34D399]/40'
                              : 'bg-white/[0.07] border border-white/[0.1]'
                          } ${getPrayerAccentClass(slot.key, isNext, isCurrent)}`}
                        >
                          {renderPrayerIcon(slot.key, 'w-3.5 h-3.5')}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-[0.11em] truncate ${
                            isNext
                              ? 'text-[#E3CC93]'
                              : isCurrent
                              ? 'text-[#34D399]'
                              : 'text-[#A8C8BC]'
                          }`}
                        >
                          {isNext
                            ? copy.statusNext
                            : isCurrent
                            ? copy.statusNow
                            : isPassed
                            ? copy.statusPassed
                            : copy.statusUpcoming}
                        </span>
                      </button>

                      {isTrackable && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePrayerCompleted(slot.key);
                          }}
                          aria-label={`${localizedName} — ${copy.markDoneLabel}`}
                          aria-pressed={isDone}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                            isDone
                              ? 'bg-[#10B981] text-[#04120D]'
                              : 'bg-white/[0.08] text-white/60 hover:bg-white/[0.18] hover:text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Main Interactive Area: Prayer Name, Arabic & Large Readable Time */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerTactileHaptic(6);
                        setExpandedKey((prev) => (prev === slot.key ? null : slot.key));
                      }}
                      className="relative z-10 w-full text-left space-y-1 cursor-pointer focus-visible:outline-none"
                    >
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span
                          className={`text-xs sm:text-[13px] font-bold truncate ${
                            isNext ? 'text-[#FFFDF7]' : 'text-[#E8F0EC]'
                          }`}
                        >
                          {localizedName}
                        </span>
                        {slot.nameAr && (
                          <span className="font-arabic text-sm text-[#E3CC93]/85 shrink-0">
                            {slot.nameAr}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 pt-0.5">
                        <span
                          className={`font-mono-numbers text-xl sm:text-[23px] font-extrabold tabular-nums tracking-tight leading-none ${
                            isNext
                              ? 'text-[#FFFDF7]'
                              : isCurrent
                              ? 'text-[#D6FFF0]'
                              : 'text-[#F4F1EA]'
                          }`}
                        >
                          {slot.time}
                        </span>

                        {slot.iqamahTime && (
                          <span className="font-mono-numbers text-[11px] font-semibold text-[#E3CC93] tabular-nums truncate">
                            {copy.jamoatLabel} {slot.iqamahTime}
                          </span>
                        )}
                      </div>
                    </button>
                  </motion.div>
                );
              })}
            </div>

            {/* Smooth Expandable Prayer Detail Drawer (on tap of any of the 8 cards) */}
            <AnimatePresence initial={false}>
              {expandedEntry && (
                <motion.div
                  key={expandedEntry.key}
                  initial={prefersReduced ? false : { opacity: 0, height: 0, y: -6 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0, y: -6 }}
                  transition={prefersReduced ? { duration: 0 } : { duration: 0.24, ease: PREMIUM_EASE }}
                  className="overflow-hidden"
                >
                  <div className="rounded-[22px] bg-[#04140E]/85 border border-[#E3CC93]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base sm:text-lg font-display font-bold text-[#FFFDF7]">
                          {getLocalizedPrayerName(expandedEntry)}
                        </span>
                        {expandedEntry.nameAr && (
                          <span className="font-arabic text-xl text-[#E3CC93]">
                            {expandedEntry.nameAr}
                          </span>
                        )}
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <span className="font-mono-numbers text-sm font-bold text-[#34D399] tabular-nums">
                          {copy.azanLabel}: {expandedEntry.time}
                        </span>
                        {expandedEntry.iqamahTime && (
                          <>
                            <span aria-hidden="true" className="text-white/25">·</span>
                            <span className="font-mono-numbers text-sm font-bold text-[#E3CC93] tabular-nums">
                              {copy.jamoatLabel}: {expandedEntry.iqamahTime}
                            </span>
                          </>
                        )}
                      </div>
                      {expandedEntry.descriptionUz && (
                        <p className="text-xs sm:text-sm text-[#BFD4CC] leading-relaxed max-w-2xl">
                          {formatLocalized(expandedEntry.descriptionUz)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ADHAN_CAPABLE_KEYS.has(expandedEntry.key) && (
                        <button
                          type="button"
                          onClick={() => handleTogglePrayerAdhan(expandedEntry.key)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E3CC93] text-[#04120D] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition-all cursor-pointer"
                        >
                          {adhanState.isPlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>{adhanState.isPlaying ? copy.stopLabel : copy.playAzanLabel}</span>
                        </button>
                      )}

                      {FIVE_OBLIGATORY_KEYS.has(expandedEntry.key) && (
                        <button
                          type="button"
                          onClick={() => onTogglePrayerCompleted(expandedEntry.key)}
                          className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            completedPrayers[expandedEntry.key]
                              ? 'bg-[#10B981] text-[#04120D] border-[#10B981]'
                              : 'bg-white/[0.08] text-[#F4F1EA] border-white/[0.15] hover:bg-white/[0.14]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {completedPrayers[expandedEntry.key] ? copy.doneLabel : copy.markDoneLabel}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedKey(null)}
                        aria-label="Yopish"
                        className="w-10 h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] text-[#C8DFD6] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ============================================================== */}
          {/* 4. ACTION FOOTER: Full Prayer Times CTA + Journal & Alerts     */}
          {/* ============================================================== */}
          <div className="pt-2 border-t border-white/[0.1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerTactileHaptic(6);
                  onNavigate('prayer_journal');
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-[#D5E6DF] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#34D399]" />
                <span>{copy.journalCta}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTactileHaptic(6);
                  onNavigate('reminder_dashboard');
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-[#D5E6DF] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-[#E3CC93]" />
                <span>{copy.remindersCta}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerTactileHaptic(8);
                onNavigate('prayer');
              }}
              className="group min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#E3CC93] hover:bg-[#ECD9A8] text-[#04120D] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_12px_28px_-10px_rgba(227,204,147,0.55)] transition-all cursor-pointer"
            >
              <span>{copy.allPrayerTimesCta}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </motion.div>

      {/* Shared Global Location Picker Modal (synchronized with PrayerTimesView) */}
      <GlobalLocationPickerModal
        isOpen={showLocationModal}
        onClose={() => setShowLocationModal(false)}
        currentPref={locationPref}
        onSelectLocation={handleSelectLocation}
      />
    </>
  );
};
