import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ExternalLink,
  Eye,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Tv,
} from 'lucide-react';
import { PrayerKey, SupportedLocale } from '../../../types';
import {
  ALL_DISPLAY_MODE_IDS,
  CanonicalDisplayProfileId,
  DEFAULT_SMART_DISPLAY_SETTINGS,
  DisplayAnnouncementItem,
  DisplayColorPaletteId,
  DisplayModeId,
  MASJID_TV2_PROFILE_IDS,
  MosqueDisplayProfile,
  ORIGINAL_DISPLAY_PROFILE_IDS,
  PHASE2_PREMIUM_PROFILE_IDS,
  ROTATABLE_DISPLAY_MODE_IDS,
  SmartDisplayMonitor,
  SmartDisplaySettings,
  SmartMosqueScheduleProfile,
  computeSmartDisplayTimeline,
  formatTimeForClockFormat,
  normalizeDisplayMode,
  normalizeDisplayTemplate,
} from '../../../utils/smartMosqueDisplayEngine';
import {
  DISPLAY_LANGUAGE_LABELS,
  DISPLAY_SUPPORTED_LOCALES,
  getDisplayLocaleBundle,
  localizeHijriDate,
  sanitizeDisplayDynamicText,
} from '../../../utils/smartMosqueDisplayI18n';
import { computeDisplayLayoutProfile } from '../../../utils/smartMosqueResponsiveEngine';
import {
  saveAdminDisplayMosque,
  updateAdminDisplayMonitor,
} from '../../../utils/smartMosqueDisplayService';
import { MasjidTv2DisplayRenderer } from '../tv/display/MasjidTv2DisplayRenderer';
import { DisplayPrayerRowItem } from '../tv/display/displayProfiles';
import { DisplayDesignThumbnail } from './DisplayDesignThumbnail';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';

export interface DisplayStudioEditorProps {
  mosques: MosqueDisplayProfile[];
  monitors: SmartDisplayMonitor[];
  schedules: SmartMosqueScheduleProfile[];
  announcements: DisplayAnnouncementItem[];
  adminLocale: SupportedLocale;
  initialTargetKey?: string;
  onSaved: () => Promise<void>;
  onStatusMessage?: (msg: string) => void;
}

type PreviewFrameId = 'fhd_16_9' | 'uhd_4k' | 'wide_16_10' | 'portrait_9_16' | 'tablet';

const PREVIEW_FRAMES: {
  id: PreviewFrameId;
  label: string;
  width: number;
  height: number;
  aspectClass: string;
  containerClass: string;
}[] = [
  {
    id: 'fhd_16_9',
    label: '16:9 FHD TV',
    width: 1920,
    height: 1080,
    aspectClass: 'aspect-video',
    containerClass: 'w-full',
  },
  {
    id: 'uhd_4k',
    label: '4K UHD',
    width: 3840,
    height: 2160,
    aspectClass: 'aspect-video',
    containerClass: 'w-full',
  },
  {
    id: 'wide_16_10',
    label: '16:10 Panel',
    width: 1920,
    height: 1200,
    aspectClass: 'aspect-[16/10]',
    containerClass: 'w-full',
  },
  {
    id: 'portrait_9_16',
    label: '9:16 Portrait',
    width: 1080,
    height: 1920,
    aspectClass: 'aspect-[9/16]',
    containerClass: 'w-full max-w-[300px] mx-auto',
  },
  {
    id: 'tablet',
    label: 'Tablet',
    width: 1024,
    height: 768,
    aspectClass: 'aspect-[4/3]',
    containerClass: 'w-full max-w-[540px] mx-auto',
  },
];

const PALETTE_OPTIONS: { id: DisplayColorPaletteId; label: string; swatch: string }[] = [
  { id: 'theme_default', label: 'Dizayn standarti', swatch: 'linear-gradient(135deg,#0B4F33,#E1BA63)' },
  { id: 'emerald_gold', label: 'Zumrad & Oltin', swatch: 'linear-gradient(135deg,#041A12,#E1BA63)' },
  { id: 'obsidian_gold', label: 'Obsidian & Oltin', swatch: 'linear-gradient(135deg,#09090B,#D9AF52)' },
  { id: 'ivory_gold', label: 'Fil suyagi & Zumrad', swatch: 'linear-gradient(135deg,#F5F1E6,#0D5A35)' },
  { id: 'navy_gold', label: 'Qirollik Moviy', swatch: 'linear-gradient(135deg,#061428,#E0BE6F)' },
  { id: 'oled_pure', label: 'OLED Sof Qora', swatch: 'linear-gradient(135deg,#000000,#EAB308)' },
  { id: 'high_contrast', label: 'Yuqori Kontrast', swatch: 'linear-gradient(135deg,#000000,#FFFFFF)' },
];

export const DisplayStudioEditor: React.FC<DisplayStudioEditorProps> = ({
  mosques,
  monitors,
  schedules,
  announcements,
  adminLocale,
  initialTargetKey,
  onSaved,
  onStatusMessage,
}) => {
  const dt = useMemo(() => getDisplayLocaleBundle(adminLocale), [adminLocale]);

  // Build selectable studio targets: either specific Monitor devices or Mosque defaults
  const defaultTargetKey = useMemo(() => {
    if (initialTargetKey) return initialTargetKey;
    if (monitors.length > 0) return `monitor:${monitors[0].id}`;
    if (mosques.length > 0) return `mosque:${mosques[0].id}`;
    return '';
  }, [initialTargetKey, monitors, mosques]);

  const [targetKey, setTargetKey] = useState<string>(defaultTargetKey);
  const [previewFrameId, setPreviewFrameId] = useState<PreviewFrameId>('fhd_16_9');
  const [inspectorSection, setInspectorSection] = useState<'design' | 'mode' | 'layout' | 'content'>('design');

  // Draft values synced from selected target
  const [draftTemplate, setDraftTemplate] = useState<CanonicalDisplayProfileId>('tv2_al_masjid_an_nabawi');
  const [draftMode, setDraftMode] = useState<DisplayModeId>('classic_prayer_board');
  const [draftLang, setDraftLang] = useState<SupportedLocale>('uz-Latn');
  const [draftSettings, setDraftSettings] = useState<SmartDisplaySettings>({
    ...DEFAULT_SMART_DISPLAY_SETTINGS,
  });
  const [draftLogoUrl, setDraftLogoUrl] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Keep targetKey valid if monitors/mosques load asynchronously
  useEffect(() => {
    if (initialTargetKey) {
      setTargetKey(initialTargetKey);
    }
  }, [initialTargetKey]);

  useEffect(() => {
    if (!targetKey && defaultTargetKey) {
      setTargetKey(defaultTargetKey);
    }
  }, [targetKey, defaultTargetKey]);

  // Single 1s ticker for live WYSIWYG countdown & clock
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const selectedMonitor = useMemo(() => {
    if (!targetKey.startsWith('monitor:')) return null;
    const id = targetKey.slice('monitor:'.length);
    return monitors.find((m) => m.id === id) || null;
  }, [targetKey, monitors]);

  const selectedMosque = useMemo(() => {
    if (targetKey.startsWith('mosque:')) {
      const id = targetKey.slice('mosque:'.length);
      return mosques.find((m) => m.id === id) || null;
    }
    if (selectedMonitor) {
      return (
        mosques.find((m) => m.id === selectedMonitor.mosqueId) ||
        mosques.find((m) => m.scheduleId === selectedMonitor.scheduleId) ||
        mosques[0] ||
        null
      );
    }
    return mosques[0] || null;
  }, [targetKey, mosques, selectedMonitor]);

  // Hydrate draft whenever the selected target changes
  useEffect(() => {
    if (selectedMonitor) {
      setDraftTemplate(normalizeDisplayTemplate(selectedMonitor.template));
      setDraftMode(
        normalizeDisplayMode(selectedMonitor.displayMode || selectedMonitor.settings?.displayMode)
      );
      setDraftLang(selectedMonitor.language || 'uz-Latn');
      setDraftSettings({
        ...DEFAULT_SMART_DISPLAY_SETTINGS,
        ...(selectedMonitor.settings || {}),
      });
      setDraftLogoUrl(selectedMonitor.settings?.logoUrl || selectedMosque?.logoUrl || '');
      setIsDirty(false);
      setSaveError(null);
      return;
    }
    if (selectedMosque) {
      setDraftTemplate(normalizeDisplayTemplate(selectedMosque.defaultTemplate));
      setDraftMode(normalizeDisplayMode(selectedMosque.defaultDisplayMode));
      setDraftLang(selectedMosque.defaultLanguage || 'uz-Latn');
      setDraftSettings({
        ...DEFAULT_SMART_DISPLAY_SETTINGS,
        ...(selectedMosque.defaultSettings || {}),
      });
      setDraftLogoUrl(selectedMosque.logoUrl || selectedMosque.defaultSettings?.logoUrl || '');
      setIsDirty(false);
      setSaveError(null);
    }
  }, [selectedMonitor, selectedMosque]);

  const previewSchedule = useMemo(() => {
    const targetSchedId =
      selectedMonitor?.scheduleId || selectedMosque?.scheduleId || 'asaka-main';
    return schedules.find((s) => s.id === targetSchedId) || schedules[0];
  }, [selectedMonitor, selectedMosque, schedules]);

  const previewAnnouncements = useMemo(() => {
    const mosqueId = selectedMosque?.id || selectedMonitor?.mosqueId || 'asaka-main';
    return announcements.filter((a) => {
      if (!a.isActive) return false;
      const itemMosque = a.mosqueId || 'asaka-main';
      if (itemMosque !== mosqueId) return false;
      if (selectedMonitor && Array.isArray(a.monitorIds) && a.monitorIds.length > 0) {
        return a.monitorIds.includes(selectedMonitor.id);
      }
      return true;
    });
  }, [announcements, selectedMosque, selectedMonitor]);

  const previewLocaleBundle = useMemo(() => getDisplayLocaleBundle(draftLang), [draftLang]);

  const previewFrame = useMemo(
    () => PREVIEW_FRAMES.find((f) => f.id === previewFrameId) || PREVIEW_FRAMES[0],
    [previewFrameId]
  );

  const previewLayout = useMemo(
    () =>
      computeDisplayLayoutProfile(
        previewFrame.width,
        previewFrame.height,
        1,
        draftSettings.orientationPreference || 'auto'
      ),
    [previewFrame, draftSettings.orientationPreference]
  );

  const previewTimeline = useMemo(() => {
    if (!previewSchedule) return null;
    return computeSmartDisplayTimeline(previewSchedule, new Date(nowMs));
  }, [previewSchedule, nowMs]);

  const previewRows: DisplayPrayerRowItem[] = useMemo(() => {
    if (!previewSchedule || !previewTimeline) return [];
    const byKey = new Map(previewSchedule.times.map((item) => [item.key, item]));
    const keys: PrayerKey[] = ['bomdod', 'peshin', 'asr', 'shom', 'xufton'];
    return keys.map((key) => {
      const entry = byKey.get(key);
      const isJumaSlot =
        key === 'peshin' && previewTimeline.clock.isFriday && Boolean(previewSchedule.jumaTime);
      const effectiveKey: PrayerKey | 'juma' = isJumaSlot ? 'juma' : key;
      const azanTime = isJumaSlot ? previewSchedule.jumaTime : entry?.time || '--:--';
      const iqamahTime = isJumaSlot
        ? previewSchedule.jumaIqamahTime || entry?.iqamahTime || ''
        : entry?.iqamahTime || '';
      return {
        key: effectiveKey,
        label: previewLocaleBundle.prayerNames[effectiveKey],
        azanTime,
        iqamahTime,
        isCurrent: previewTimeline.currentPrayerKey === effectiveKey,
        isNext: previewTimeline.nextAzanKey === effectiveKey,
      };
    });
  }, [previewSchedule, previewTimeline, previewLocaleBundle]);

  const updateSetting = <K extends keyof SmartDisplaySettings>(
    key: K,
    value: SmartDisplaySettings[K]
  ) => {
    setDraftSettings((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const toggleRotationMode = (mode: DisplayModeId) => {
    if (mode === 'rotating_multi_screen') return;
    const current = draftSettings.rotationModes || [
      'classic_prayer_board',
      'countdown_display',
      'announcements_display',
      'quran_dhikr_display',
    ];
    const exists = current.includes(mode);
    const next = exists
      ? current.length > 1
        ? current.filter((m) => m !== mode)
        : current
      : [...current, mode];
    updateSetting('rotationModes', next);
  };

  const handleDiscard = () => {
    if (selectedMonitor) {
      setDraftTemplate(normalizeDisplayTemplate(selectedMonitor.template));
      setDraftMode(
        normalizeDisplayMode(selectedMonitor.displayMode || selectedMonitor.settings?.displayMode)
      );
      setDraftLang(selectedMonitor.language || 'uz-Latn');
      setDraftSettings({
        ...DEFAULT_SMART_DISPLAY_SETTINGS,
        ...(selectedMonitor.settings || {}),
      });
      setDraftLogoUrl(selectedMonitor.settings?.logoUrl || selectedMosque?.logoUrl || '');
    } else if (selectedMosque) {
      setDraftTemplate(normalizeDisplayTemplate(selectedMosque.defaultTemplate));
      setDraftMode(normalizeDisplayMode(selectedMosque.defaultDisplayMode));
      setDraftLang(selectedMosque.defaultLanguage || 'uz-Latn');
      setDraftSettings({
        ...DEFAULT_SMART_DISPLAY_SETTINGS,
        ...(selectedMosque.defaultSettings || {}),
      });
      setDraftLogoUrl(selectedMosque.logoUrl || selectedMosque.defaultSettings?.logoUrl || '');
    }
    setIsDirty(false);
    setSaveError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    const mergedSettings: SmartDisplaySettings = {
      ...draftSettings,
      displayMode: draftMode,
      logoUrl: draftLogoUrl.trim() || undefined,
    };

    if (selectedMonitor) {
      const res = await updateAdminDisplayMonitor(selectedMonitor.id, {
        template: draftTemplate,
        displayMode: draftMode,
        language: draftLang,
        settings: mergedSettings,
      });
      setSaving(false);
      if (res.success) {
        setIsDirty(false);
        onStatusMessage?.(
          `«${selectedMonitor.name}» Display Studio sozlamalari saqlandi va TV ekraniga yuborildi.`
        );
        await onSaved();
      } else {
        setSaveError(res.error || 'Qurilma sozlamalarini saqlab boʻlmadi.');
      }
      return;
    }

    if (selectedMosque) {
      const res = await saveAdminDisplayMosque({
        ...selectedMosque,
        logoUrl: draftLogoUrl.trim() || undefined,
        defaultTemplate: draftTemplate,
        defaultDisplayMode: draftMode,
        defaultLanguage: draftLang,
        defaultSettings: mergedSettings,
      });
      setSaving(false);
      if (res.success) {
        setIsDirty(false);
        onStatusMessage?.(
          `«${selectedMosque.name}» standart Display Studio sozlamalari saqlandi.`
        );
        await onSaved();
      } else {
        setSaveError(res.error || 'Masjid standart sozlamalarini saqlab boʻlmadi.');
      }
      return;
    }

    setSaving(false);
  };

  const fullscreenPreviewHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedMonitor?.devicePublicKey && !isDirty) {
      params.set('device', selectedMonitor.devicePublicKey);
    } else if (selectedMosque?.slug) {
      params.set('mosque', selectedMosque.slug);
    }
    params.set('template', draftTemplate);
    params.set('mode', draftMode);
    params.set('lang', draftLang);
    return `/display?${params.toString()}`;
  }, [selectedMonitor, selectedMosque, isDirty, draftTemplate, draftMode, draftLang]);

  const samplePrayers: [string, string][] = useMemo(
    () => [
      [dt.prayerNames.bomdod.toUpperCase(), '05:14'],
      [dt.prayerNames.peshin.toUpperCase(), '12:06'],
      [dt.prayerNames.asr.toUpperCase(), '15:15'],
      [dt.prayerNames.shom.toUpperCase(), '17:37'],
      [dt.prayerNames.xufton.toUpperCase(), '19:07'],
    ],
    [dt]
  );

  if (!previewSchedule || !previewTimeline) {
    return (
      <Card elevated className="p-8 text-center text-xs text-secondary">
        Display Studio uchun namoz jadvali yuklanmoqda...
      </Card>
    );
  }

  const rawHHMM = `${String(previewTimeline.clock.hours).padStart(2, '0')}:${String(
    previewTimeline.clock.minutes
  ).padStart(2, '0')}`;
  const hhmmFormatted = formatTimeForClockFormat(
    rawHHMM,
    draftSettings.clockFormat || '24h'
  );
  const previewClockText =
    draftSettings.showSeconds !== false
      ? `${hhmmFormatted}:${String(previewTimeline.clock.seconds).padStart(2, '0')}`
      : hhmmFormatted;
  const previewGregorian = `${previewLocaleBundle.weekdays[previewTimeline.clock.weekdayIndex] || ''}, ${
    previewTimeline.clock.day
  } ${previewLocaleBundle.months[previewTimeline.clock.monthIndex] || ''} ${
    previewTimeline.clock.year
  }`;
  const previewHijri = localizeHijriDate(previewSchedule.hijriDate, draftLang);
  const previewMosqueName = sanitizeDisplayDynamicText(
    selectedMonitor?.mosqueName || selectedMosque?.name || previewSchedule.mosqueName,
    draftLang,
    previewLocaleBundle.mosqueSubtitleDefault
  );
  const previewLocation = sanitizeDisplayDynamicText(
    selectedMonitor?.locationLabel || selectedMosque?.city || previewSchedule.location,
    draftLang,
    previewLocaleBundle.tashkentTimeLabel
  );

  const effectiveSettingsForPreview: SmartDisplaySettings = {
    ...draftSettings,
    displayMode: draftMode,
    logoUrl: draftLogoUrl.trim() || undefined,
  };

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <Card elevated className="p-4 border-[#DFBD69]/45">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[#063D32] border border-[#DFBD69]/50 flex items-center justify-center">
                <Palette className="w-4 h-4 text-[#DFBD69]" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-primary flex items-center gap-2">
                  <span>Masjid TV 2.0 — Display Studio</span>
                  {isDirty && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                      Saqlanmagan oʻzgarishlar
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-secondary">
                  Har bir sozlama oʻngdagi jonli TV oynasida darhol koʻrinadi.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-secondary whitespace-nowrap">
                Nishon:
              </label>
              <select
                value={targetKey}
                onChange={(e) => setTargetKey(e.target.value)}
                className="px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs font-bold min-w-[230px]"
              >
                {monitors.length > 0 && (
                  <optgroup label="TV / LED Qurilmalar (Alohida Ekran)">
                    {monitors.map((m) => (
                      <option key={m.id} value={`monitor:${m.id}`}>
                        TV · {m.name} ({m.placement || m.locationLabel})
                      </option>
                    ))}
                  </optgroup>
                )}
                {mosques.length > 0 && (
                  <optgroup label="Masjid Standart Sozlamasi">
                    {mosques.map((mq) => (
                      <option key={mq.id} value={`mosque:${mq.id}`}>
                        Masjid · {mq.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={fullscreenPreviewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-canvas hover:bg-canvas/80 border border-divider text-xs font-bold text-primary inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#DFBD69]" />
              <span>Toʻliq Ekran</span>
            </a>
            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={handleDiscard}
              className="px-3 py-2 rounded-xl bg-canvas hover:bg-canvas/80 border border-divider text-xs font-bold text-secondary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Bekor qilish</span>
            </button>
            <Button
              type="button"
              size="sm"
              disabled={saving || (!selectedMonitor && !selectedMosque)}
              onClick={handleSave}
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              {saving ? 'Saqlanmoqda...' : 'Saqlash va TV ga Yuborish'}
            </Button>
          </div>
        </div>

        {saveError && (
          <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs font-semibold">
            {saveError}
          </div>
        )}
      </Card>

      {/* Main Split Workspace: Left Controls / Right Sticky Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Studio Inspector */}
        <Card elevated className="xl:col-span-5 p-4 space-y-4">
          {/* Inspector Section Switcher */}
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-canvas border border-divider">
            {(
              [
                { id: 'design', label: 'Dizayn', icon: Sparkles },
                { id: 'mode', label: 'Rejim', icon: Tv },
                { id: 'layout', label: 'Tartib', icon: Sliders },
                { id: 'content', label: 'Kontent', icon: Building2 },
              ] as const
            ).map((sec) => {
              const Icon = sec.icon;
              const active = inspectorSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setInspectorSection(sec.id)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    active
                      ? 'bg-[#063D32] text-[#FFF8E8] shadow-sm'
                      : 'text-secondary hover:text-primary'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#DFBD69]" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* SECTION 1: DESIGN & PALETTE */}
          {inspectorSection === 'design' && (
            <div className="space-y-4 max-h-[640px] overflow-y-auto pr-1">
              {/* Language Selector */}
              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1.5">
                  Ekran Tili (5 rasmiy til)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DISPLAY_SUPPORTED_LOCALES.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        setDraftLang(loc);
                        setIsDirty(true);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        draftLang === loc
                          ? 'bg-[#063D32] text-[#FFF8E8] border-[#DFBD69]'
                          : 'bg-canvas text-secondary border-divider hover:border-[#DFBD69]/50'
                      }`}
                    >
                      {DISPLAY_LANGUAGE_LABELS[loc]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Palette Override */}
              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1.5">
                  Rang Palitrasi
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {PALETTE_OPTIONS.map((pal) => {
                    const active = (draftSettings.colorPalette || 'theme_default') === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => updateSetting('colorPalette', pal.id)}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-bold flex items-center gap-2 cursor-pointer ${
                          active
                            ? 'border-[#DFBD69] bg-[#063D32]/12 text-primary ring-1 ring-[#DFBD69]/50'
                            : 'border-divider bg-canvas text-secondary hover:border-[#DFBD69]/40'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-white/30"
                          style={{ background: pal.swatch }}
                        />
                        <span className="truncate">{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 10 New Masjid TV 2.0 Premium Designs */}
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                  Masjid TV 2.0 — 10 Yangi Premium Dizayn
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {MASJID_TV2_PROFILE_IDS.map((pid) => {
                    const selected = draftTemplate === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          setDraftTemplate(pid);
                          setIsDirty(true);
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-[#1E6B38] ring-2 ring-[#1E6B38]/30 bg-emerald-500/5'
                            : 'border-divider bg-canvas hover:border-[#DFBD69]/60'
                        }`}
                      >
                        <div className="relative">
                          <DisplayDesignThumbnail profileId={pid} samplePrayers={samplePrayers} />
                          {selected && (
                            <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1E6B38] text-white flex items-center justify-center shadow">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-extrabold text-primary mt-1.5 truncate">
                          {dt.templates[pid]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Existing 11 Preserved Designs */}
              <div className="pt-2 border-t border-divider/60">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-secondary mb-2">
                  Mavjud Klassik & Phase 2 Dizaynlar (Saqlangan)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[...PHASE2_PREMIUM_PROFILE_IDS, ...ORIGINAL_DISPLAY_PROFILE_IDS, 'masjid_namoz_tablosa_uz_cyrl' as CanonicalDisplayProfileId].map((pid) => {
                    const selected = draftTemplate === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          setDraftTemplate(pid);
                          setIsDirty(true);
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer ${
                          selected
                            ? 'border-[#1E6B38] bg-emerald-500/10 text-primary'
                            : 'border-divider bg-canvas text-secondary hover:border-[#DFBD69]/50'
                        }`}
                      >
                        <span className="truncate">{dt.templates[pid]}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: 10 DISPLAY MODES & ROTATION */}
          {inspectorSection === 'mode' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-secondary mb-2">
                  Koʻrsatish Rejimi (10 ta Display Mode)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ALL_DISPLAY_MODE_IDS.map((modeId) => {
                    const active = draftMode === modeId;
                    return (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => {
                          setDraftMode(modeId);
                          setIsDirty(true);
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          active
                            ? 'bg-[#063D32] text-[#FFF8E8] border-[#DFBD69]'
                            : 'bg-canvas text-primary border-divider hover:border-[#DFBD69]/50'
                        }`}
                      >
                        <span className="truncate">{dt.displayModes[modeId]}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#DFBD69] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {draftMode === 'rotating_multi_screen' && (
                <div className="p-3.5 rounded-xl bg-canvas border border-[#DFBD69]/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-primary">
                      Aylanadigan Ekranlar Tartibi
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-secondary">Oraliq (soniya):</span>
                      <input
                        type="number"
                        min={6}
                        max={180}
                        value={draftSettings.pageRotationSec || 18}
                        onChange={(e) =>
                          updateSetting(
                            'pageRotationSec',
                            Math.max(6, Math.min(180, Number(e.target.value) || 18))
                          )
                        }
                        className="w-16 px-2 py-1 rounded-lg border border-divider bg-surface text-primary font-mono-numbers font-bold"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {ROTATABLE_DISPLAY_MODE_IDS.map((rm) => {
                      const checked = (
                        draftSettings.rotationModes || [
                          'classic_prayer_board',
                          'countdown_display',
                          'announcements_display',
                          'quran_dhikr_display',
                        ]
                      ).includes(rm);
                      return (
                        <label
                          key={rm}
                          className="flex items-center gap-2 text-[11px] font-semibold text-primary cursor-pointer p-1.5 rounded-lg hover:bg-surface"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRotationMode(rm)}
                            className="w-3.5 h-3.5 accent-[#063D32]"
                          />
                          <span className="truncate">{dt.displayModes[rm]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: LAYOUT, TYPOGRAPHY & ELEMENT TOGGLES */}
          {inspectorSection === 'layout' && (
            <div className="space-y-4 max-h-[640px] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Soat Kattaligi
                  </label>
                  <select
                    value={draftSettings.clockSize || 'large'}
                    onChange={(e) =>
                      updateSetting(
                        'clockSize',
                        e.target.value as SmartDisplaySettings['clockSize']
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                  >
                    <option value="compact">Ixcham</option>
                    <option value="standard">Standart</option>
                    <option value="large">Katta (TV)</option>
                    <option value="monumental">Monumental (Zal)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Soat Joylashuvi
                  </label>
                  <select
                    value={draftSettings.clockPosition || 'center'}
                    onChange={(e) =>
                      updateSetting(
                        'clockPosition',
                        e.target.value as SmartDisplaySettings['clockPosition']
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                  >
                    <option value="center">Markaz</option>
                    <option value="left">Chap taraf</option>
                    <option value="top">Yuqori qator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Jadval Joylashuvi
                  </label>
                  <select
                    value={draftSettings.tableLayout || 'horizontal'}
                    onChange={(e) =>
                      updateSetting(
                        'tableLayout',
                        e.target.value as SmartDisplaySettings['tableLayout']
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                  >
                    <option value="horizontal">Gorizontal (5 ustun)</option>
                    <option value="vertical">Vertikal roʻyxat</option>
                    <option value="grid">Katta kataklar (Grid)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Jadval Kattaligi
                  </label>
                  <select
                    value={draftSettings.tableSize || 'standard'}
                    onChange={(e) =>
                      updateSetting(
                        'tableSize',
                        e.target.value as SmartDisplaySettings['tableSize']
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                  >
                    <option value="compact">Ixcham</option>
                    <option value="standard">Standart</option>
                    <option value="large">Keng / Katta</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Shrift Masshtabi
                  </label>
                  <select
                    value={draftSettings.fontScale || 'standard'}
                    onChange={(e) =>
                      updateSetting(
                        'fontScale',
                        e.target.value as SmartDisplaySettings['fontScale']
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                  >
                    <option value="standard">Standart (100%)</option>
                    <option value="large">Katta (110%)</option>
                    <option value="xlarge">Juda Katta (118%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-secondary mb-1">
                    Kontrast & Format
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={draftSettings.contrastMode || 'standard'}
                      onChange={(e) =>
                        updateSetting(
                          'contrastMode',
                          e.target.value as 'standard' | 'high'
                        )
                      }
                      className="px-2 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                    >
                      <option value="standard">Normal</option>
                      <option value="high">Yuqori</option>
                    </select>
                    <select
                      value={draftSettings.clockFormat || '24h'}
                      onChange={(e) =>
                        updateSetting('clockFormat', e.target.value as '24h' | '12h')
                      }
                      className="px-2 py-2 rounded-xl border border-divider bg-canvas text-xs text-primary"
                    >
                      <option value="24h">24h</option>
                      <option value="12h">12h</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-secondary mb-1">
                  <span>Ekran Yorqinligi</span>
                  <span className="font-mono-numbers text-primary">
                    {draftSettings.brightnessPct || 100}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={115}
                  value={draftSettings.brightnessPct || 100}
                  onChange={(e) => updateSetting('brightnessPct', Number(e.target.value))}
                  className="w-full accent-[#063D32]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-secondary mb-2">
                  Elementlarni Yoqish / Oʻchirish
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      ['showSeconds', 'Soniya koʻrsatish'],
                      ['showGregorianDate', 'Milodiy sana'],
                      ['showHijriDate', 'Hijriy sana'],
                      ['showLogo', 'Masjid logosi'],
                      ['showMosqueName', 'Masjid nomi'],
                      ['showIqamahCountdown', 'Iqomat taymeri'],
                      ['showIshraq', 'Ishroq vaqti'],
                      ['showJuma', 'Juma vaqti'],
                      ['showTicker', 'Pastki eʼlon/satr'],
                      ['showWeather', 'Ob-havo (tasdiqlangan)'],
                      ['showBackgroundTexture', 'Islomiy naqsh foni'],
                      ['reducedMotion', 'Sokin rejim (animatsiyasiz)'],
                    ] as [keyof SmartDisplaySettings, string][]
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-1.5 rounded-lg bg-canvas/70 border border-divider/60 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(draftSettings[key])}
                        onChange={(e) => updateSetting(key, e.target.checked as never)}
                        className="w-3.5 h-3.5 accent-[#063D32]"
                      />
                      <span className="text-[11px] font-semibold text-primary truncate">
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: BRANDING, KHUTBAH, RAMADAN, QURAN & DHIKR */}
          {inspectorSection === 'content' && (
            <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1">
                  Masjid Logotipi URL (https://...)
                </label>
                <input
                  type="url"
                  value={draftLogoUrl}
                  onChange={(e) => {
                    setDraftLogoUrl(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="https://example.com/mosque-logo.png"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1">
                  Pastki Eslatma Satri (Ticker)
                </label>
                <input
                  type="text"
                  value={draftSettings.tickerText || ''}
                  onChange={(e) => updateSetting('tickerText', e.target.value)}
                  placeholder="Namoz vaqtida telefonlarni ovozsiz rejimga qoʻying..."
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1">
                  Juma Xutbasi Mavzusi (Juma rejimi uchun)
                </label>
                <input
                  type="text"
                  value={draftSettings.khutbahTopic || ''}
                  onChange={(e) => updateSetting('khutbahTopic', e.target.value)}
                  placeholder="Masalan: Ota-onaga yaxshilik va silai rahm"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-secondary mb-1">
                  Ramazon Eslatmasi (Ramazon rejimi uchun)
                </label>
                <input
                  type="text"
                  value={draftSettings.ramadanModeNote || ''}
                  onChange={(e) => updateSetting('ramadanModeNote', e.target.value)}
                  placeholder="Taroveh namozi Xuftondan soʻng oʻqiladi"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
              </div>

              <div className="pt-2 border-t border-divider/60 space-y-2.5">
                <div className="text-[11px] font-extrabold text-primary">
                  Qurʼon Oyati & Zikr Rejimi Kontenti
                </div>
                <textarea
                  rows={2}
                  value={draftSettings.quranVerseTranslation || ''}
                  onChange={(e) => updateSetting('quranVerseTranslation', e.target.value)}
                  placeholder="Oyat maʼnosi (masalan: Albatta, namoz moʻminlarga vaqti belgilangan farzdir.)"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
                <input
                  type="text"
                  value={draftSettings.quranVerseReference || ''}
                  onChange={(e) => updateSetting('quranVerseReference', e.target.value)}
                  placeholder="Manba (masalan: Niso surasi, 103-oyat)"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
                <input
                  type="text"
                  value={draftSettings.dhikrTitle || ''}
                  onChange={(e) => updateSetting('dhikrTitle', e.target.value)}
                  placeholder="Zikr sarlavhasi (masalan: Tasbeh va Zikr)"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
                <input
                  type="text"
                  value={draftSettings.dhikrText || ''}
                  onChange={(e) => updateSetting('dhikrText', e.target.value)}
                  placeholder="Subhanalloh · Alhamdulillah · Allohu Akbar"
                  className="w-full px-3 py-2 rounded-xl border border-divider bg-canvas text-primary text-xs"
                />
              </div>
            </div>
          )}
        </Card>

        {/* RIGHT: STICKY REAL-TIME HARDWARE FRAME PREVIEW */}
        <div className="xl:col-span-7 xl:sticky xl:top-4 space-y-3">
          <Card elevated className="p-4 border-[#DFBD69]/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-primary">
                <Eye className="w-4 h-4 text-[#DFBD69]" />
                <span>Jonli TV Koʻrinishi</span>
                <span className="text-[11px] font-normal text-secondary">
                  · {dt.templates[draftTemplate]} · {dt.displayModes[draftMode]}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {PREVIEW_FRAMES.map((frame) => {
                  const active = previewFrameId === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setPreviewFrameId(frame.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-all ${
                        active
                          ? 'bg-[#063D32] text-[#FFF8E8] border-[#DFBD69]'
                          : 'bg-canvas text-secondary border-divider hover:border-[#DFBD69]/50'
                      }`}
                    >
                      {frame.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hardware Bezel Preview Box */}
            <div className="rounded-2xl bg-stone-950 p-3 sm:p-4 border border-stone-800 shadow-inner">
              <div
                className={`${previewFrame.containerClass} ${previewFrame.aspectClass} rounded-xl overflow-hidden border border-white/15 shadow-2xl relative`}
              >
                <MasjidTv2DisplayRenderer
                  profileId={draftTemplate}
                  displayMode={draftMode}
                  locale={draftLang}
                  t={previewLocaleBundle}
                  mosque={selectedMosque}
                  mosqueName={previewMosqueName}
                  locationLabel={previewLocation}
                  gregorianDate={previewGregorian}
                  hijriDate={previewHijri}
                  clockText={previewClockText}
                  schedule={previewSchedule}
                  timeline={previewTimeline}
                  rows={previewRows}
                  announcements={previewAnnouncements}
                  activeAnnouncement={previewAnnouncements[0] || null}
                  weather={null}
                  settings={effectiveSettingsForPreview}
                  layout={previewLayout}
                  isOffline={false}
                  isPreviewFrame
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-secondary">
              <div className="flex items-center gap-2">
                <Monitor className="w-3.5 h-3.5 text-[#DFBD69]" />
                <span>
                  Namoz jadvali: <strong className="text-primary">{previewSchedule.mosqueName}</strong> (
                  {previewSchedule.timezone || 'Asia/Tashkent'})
                </span>
              </div>
              <span className="font-mono-numbers">
                {previewFrame.width}×{previewFrame.height}
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
