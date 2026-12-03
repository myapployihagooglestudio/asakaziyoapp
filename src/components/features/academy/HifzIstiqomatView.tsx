import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SURAHS_LIST, VERIFIED_AYAHS } from '../../../data/quranData';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { PageHero } from '../../ui/PageHero';
import { FeatureErrorBoundary } from '../../ui/FeatureErrorBoundary';
import {
  MorphingTabs,
  AnimatedProgressRing,
  InteractiveCounter,
} from '../../ui/MotionPrimitives';
import {
  getActiveUnifiedUserId,
  subscribeToUnifiedAuth,
} from '../../../utils/unifiedAuthClient';
import { getActiveEcosystemUserId } from '../../../utils/userIdentityClient';
import {
  BookOpen,
  CheckCircle2,
  Flame,
  RefreshCw,
  Search,
  Cloud,
  CloudOff,
  Clock,
  Award,
  Plus,
  Check,
  Calendar,
  ArrowLeft,
  Eye,
  EyeOff,
  Play,
  Pause,
  Repeat,
  RotateCcw,
  Volume2,
  Flag,
  Sparkles,
} from 'lucide-react';

interface MemorizedSurahEntry {
  surahNumber: number;
  memorizedAyahs: number;
  totalAyahs: number;
  stage: number; // Spaced repetition stage index into [1, 3, 7, 16, 35]
  lastReviewedAt: string;
  nextReviewAt: string;
  memorizedAyahNumbers?: number[];
  reviewAyahNumbers?: number[];
}

interface IstiqomatHabitState {
  date: string;
  tilovat: boolean;
  hifz: boolean;
  murojaa: boolean;
  zikr: boolean;
  bomdod: boolean;
}

interface HifzLastSession {
  surahNumber: number;
  ayahNumber: number;
  updatedAt: string;
}

interface HifzIstiqomatStore {
  memorized: Record<number, MemorizedSurahEntry>;
  dailyHabits: Record<string, IstiqomatHabitState>;
  dailyGoalAyahs: number;
  streakDays: number;
  lastSession?: HifzLastSession;
  updatedAt: string;
}

interface SurahAyahItem {
  numberInSurah: number;
  textAr: string;
  textUz: string;
}

const MUROJAA_INTERVALS_DAYS = [1, 3, 7, 16, 35];
const CACHE_PREFIX = 'asaka_ziyo_hifz_istiqomat_cache_v2_';
const OFFLINE_QUEUE_KEY = 'asaka_ziyo_hifz_offline_queue_v1';
const SURAH_TEXT_CACHE_PREFIX = 'asaka_ziyo_hifz_surah_text_v1_';

const HIFZ_RECITERS = [
  { id: 'Alafasy_128kbps', name: 'Mishary Alafasy' },
  { id: 'Husary_128kbps', name: 'Mahmoud Al-Husary' },
  { id: 'Minshawy_Murattal_128kbps', name: 'Muhammad Al-Minshawi' },
] as const;

function getTodayIso(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function resolveCurrentHifzUserId(): string {
  const unified = getActiveUnifiedUserId();
  if (unified) return unified;
  const eco = getActiveEcosystemUserId();
  if (eco && /^[a-zA-Z0-9_:-]{3,80}$/.test(eco)) return eco;
  try {
    const existing = localStorage.getItem('asaka_ziyo_device_uid');
    if (existing && /^[a-zA-Z0-9_:-]{4,64}$/.test(existing)) return existing;
    const created = `user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem('asaka_ziyo_device_uid', created);
    return created;
  } catch {
    return 'user_local_guest';
  }
}

function computeStreak(habits: Record<string, IstiqomatHabitState>): number {
  let streak = 0;
  const today = getTodayIso();
  for (let i = 0; i < 60; i++) {
    const dayKey = addDaysIso(today, -i);
    const entry = habits[dayKey];
    const completedAny =
      entry && (entry.tilovat || entry.hifz || entry.murojaa || entry.zikr || entry.bomdod);
    if (completedAny) {
      streak++;
    } else if (i > 0) {
      break;
    }
  }
  return streak;
}

function buildEveryAyahUrl(reciterFolder: string, surahNum: number, ayahNum: number): string {
  const s = String(surahNum).padStart(3, '0');
  const a = String(ayahNum).padStart(3, '0');
  return `https://everyayah.com/data/${reciterFolder}/${s}${a}.mp3`;
}

const DEFAULT_STORE: HifzIstiqomatStore = {
  memorized: {},
  dailyHabits: {},
  dailyGoalAyahs: 5,
  streakDays: 0,
  updatedAt: new Date().toISOString(),
};

function readLocalCache(uid: string): HifzIstiqomatStore {
  try {
    const cached = localStorage.getItem(`${CACHE_PREFIX}${uid}`);
    if (cached) return { ...DEFAULT_STORE, ...JSON.parse(cached) };
  } catch {
    // ignore
  }
  return DEFAULT_STORE;
}

function writeLocalCache(uid: string, data: HifzIstiqomatStore): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${uid}`, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function enqueueOfflineSync(uid: string, data: HifzIstiqomatStore): void {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, HifzIstiqomatStore>) : {};
    map[uid] = data;
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function clearOfflineSync(uid: string): void {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, HifzIstiqomatStore>;
    delete map[uid];
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

const HifzIstiqomatInner: React.FC = () => {
  const [userId, setUserId] = useState<string>(() => resolveCurrentHifzUserId());
  const [activeSubTab, setActiveSubTab] = useState<'hifz' | 'murojaa' | 'istiqomat'>('hifz');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'memorized' | 'in_progress'>('all');
  const [store, setStore] = useState<HifzIstiqomatStore>(() => readLocalCache(resolveCurrentHifzUserId()));
  const [syncStatus, setSyncStatus] = useState<'loading' | 'synced' | 'saving' | 'pending_offline'>('loading');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'Makkah' | 'Madina'>('all');
  const [visibleLimit, setVisibleLimit] = useState<number>(30);

  // Interactive Ayah Memorization Studio state
  const [studioSurahNum, setStudioSurahNum] = useState<number | null>(null);
  const [studioAyahs, setStudioAyahs] = useState<SurahAyahItem[]>([]);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [studyMode, setStudyMode] = useState<'read' | 'hide_arabic'>('read');
  const [revealedAyahs, setRevealedAyahs] = useState<Record<number, boolean>>({});
  const [reciterId, setReciterId] = useState<string>(HIFZ_RECITERS[0].id);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [repeatCount, setRepeatCount] = useState<number>(1); // 1, 3, 5, 0 = infinite
  const [playingAyahNum, setPlayingAyahNum] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const repeatRemainingRef = useRef<number>(1);
  const studioAbortRef = useRef<AbortController | null>(null);

  // Track auth identity changes dynamically
  useEffect(() => {
    return subscribeToUnifiedAuth(() => {
      const nextId = resolveCurrentHifzUserId();
      setUserId(nextId);
      setStore(readLocalCache(nextId));
    });
  }, []);

  const syncWithServer = useCallback(
    async (uid: string, payloadToPush?: HifzIstiqomatStore) => {
      try {
        if (payloadToPush) {
          setSyncStatus('saving');
          setSyncError(null);
          const res = await fetch('/api/hifz/progress', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: uid, data: payloadToPush }),
          });
          const json = await res.json();
          if (!res.ok || !json?.success) {
            throw new Error(json?.error || 'Server bilan sinxronizatsiya amalga oshmadi');
          }
          const authoritative: HifzIstiqomatStore = {
            memorized: json.data?.memorized || payloadToPush.memorized,
            dailyHabits: json.data?.dailyHabits || payloadToPush.dailyHabits,
            dailyGoalAyahs: Number(json.data?.dailyGoalAyahs) || payloadToPush.dailyGoalAyahs,
            streakDays: computeStreak(json.data?.dailyHabits || payloadToPush.dailyHabits),
            lastSession: json.data?.lastSession || payloadToPush.lastSession,
            updatedAt: json.data?.updatedAt || new Date().toISOString(),
          };
          setStore(authoritative);
          writeLocalCache(uid, authoritative);
          clearOfflineSync(uid);
          setSyncStatus(json.firestoreSynced === false ? 'pending_offline' : 'synced');
          if (json.firestoreSynced === false) {
            setSyncError('Oʻzgarish saqlandi, bulutli sinxronizatsiya qayta urinib koʻriladi.');
          }
          return;
        }

        // Initial load: check if offline queue has pending unsynced state first
        let pendingLocal: HifzIstiqomatStore | null = null;
        try {
          const rawQueue = localStorage.getItem(OFFLINE_QUEUE_KEY);
          if (rawQueue) {
            const parsed = JSON.parse(rawQueue) as Record<string, HifzIstiqomatStore>;
            if (parsed[uid]) pendingLocal = parsed[uid];
          }
        } catch {
          // ignore
        }

        if (pendingLocal) {
          await syncWithServer(uid, pendingLocal);
          return;
        }

        setSyncStatus('loading');
        setSyncError(null);
        const res = await fetch(`/api/hifz/progress?userId=${encodeURIComponent(uid)}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Server bilan aloqa uzildi');
        const json = await res.json();
        if (json?.success && json?.data) {
          const merged: HifzIstiqomatStore = {
            memorized: json.data.memorized || {},
            dailyHabits: json.data.dailyHabits || {},
            dailyGoalAyahs: Number(json.data.dailyGoalAyahs) || 5,
            streakDays: computeStreak(json.data.dailyHabits || {}),
            lastSession: json.data.lastSession,
            updatedAt: json.data.updatedAt || new Date().toISOString(),
          };
          setStore(merged);
          writeLocalCache(uid, merged);
        }
        setSyncStatus('synced');
      } catch (err: any) {
        if (payloadToPush) {
          enqueueOfflineSync(uid, payloadToPush);
        }
        setSyncStatus('pending_offline');
        setSyncError(err?.message || 'Oflayn keshda saqlandi — internet tiklanganda sinxronlanadi.');
      }
    },
    []
  );

  // Load progress whenever userId changes
  useEffect(() => {
    void syncWithServer(userId);
  }, [userId, syncWithServer]);

  // Automatically flush offline queue when internet comes back and track online/offline state
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      void syncWithServer(userId);
    };
    const handleOffline = () => {
      setIsOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [userId, syncWithServer]);

  const persistStore = useCallback(
    async (next: HifzIstiqomatStore) => {
      const normalized: HifzIstiqomatStore = {
        ...next,
        streakDays: computeStreak(next.dailyHabits),
        updatedAt: new Date().toISOString(),
      };
      setStore(normalized);
      writeLocalCache(userId, normalized);
      await syncWithServer(userId, normalized);
    },
    [userId, syncWithServer]
  );

  // Load Arabic Uthmani + Uzbek translation with cancellation, exponential backoff, and fallback sources
  const openSurahStudio = useCallback(async (surahNumber: number, focusAyah?: number) => {
    if (studioAbortRef.current) {
      studioAbortRef.current.abort();
    }
    const controller = new AbortController();
    studioAbortRef.current = controller;

    setStudioSurahNum(surahNumber);
    setStudioError(null);
    setAudioError(null);
    setRevealedAyahs({});
    setPlayingAyahNum(null);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }

    const scrollToAyah = () => {
      if (!focusAyah) return;
      setTimeout(() => {
        document.getElementById(`hifz-ayah-${focusAyah}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 160);
    };

    // 1. Load cached surah text immediately if available (offline & instant load)
    try {
      const cachedRaw = localStorage.getItem(`${SURAH_TEXT_CACHE_PREFIX}${surahNumber}`);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as SurahAyahItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setStudioAyahs(parsed);
          setStudioLoading(false);
          scrollToAyah();
          return;
        }
      }
    } catch {
      // ignore corrupted cache
    }

    setStudioLoading(true);
    setStudioAyahs([]);

    const fetchWithBackoff = async (url: string, retries = 2): Promise<Response> => {
      let lastErr: unknown;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const resp = await fetch(url, { signal: controller.signal });
          if (resp.ok) return resp;
          lastErr = new Error(`HTTP ${resp.status}`);
        } catch (err: any) {
          if (err?.name === 'AbortError') throw err;
          lastErr = err;
        }
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt)));
        }
      }
      throw lastErr || new Error('Tarmoq xatoligi');
    };

    try {
      let combined: SurahAyahItem[] = [];

      // Source A: api.alquran.cloud (Uthmani Arabic + Shayx Muhammad Sodiq Uzbek translation)
      try {
        const res = await fetchWithBackoff(
          `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,uz.sodik`
        );
        const json = await res.json();
        const editions = Array.isArray(json?.data) ? json.data : [];
        const arEdition = Array.isArray(editions[0]?.ayahs) ? editions[0].ayahs : [];
        const uzEdition = Array.isArray(editions[1]?.ayahs) ? editions[1].ayahs : [];
        combined = arEdition.map((a: any, idx: number) => ({
          numberInSurah: Number(a?.numberInSurah || idx + 1),
          textAr: String(a?.text || ''),
          textUz: String(uzEdition[idx]?.text || ''),
        }));
      } catch (primaryErr: any) {
        if (primaryErr?.name === 'AbortError') return;
        // Source B: jsDelivr static Quran CDN fallback
        try {
          const [arRes, uzRes] = await Promise.all([
            fetchWithBackoff(
              `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ara-quranuthmani/${surahNumber}.json`,
              1
            ),
            fetchWithBackoff(
              `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/uzb-muhammadsodikmu/${surahNumber}.json`,
              1
            ).catch(() => null),
          ]);
          const arJson = await arRes.json();
          const uzJson = uzRes ? await uzRes.json().catch(() => null) : null;
          const arList = Array.isArray(arJson?.chapter) ? arJson.chapter : [];
          const uzList = Array.isArray(uzJson?.chapter) ? uzJson.chapter : [];
          combined = arList.map((a: any, idx: number) => ({
            numberInSurah: Number(a?.verse || idx + 1),
            textAr: String(a?.text || ''),
            textUz: String(uzList[idx]?.text || ''),
          }));
        } catch (cdnErr: any) {
          if (cdnErr?.name === 'AbortError') return;
          // Source C: Built-in verified local ayahs fallback (works 100% offline)
          const localVerified = VERIFIED_AYAHS[surahNumber];
          if (Array.isArray(localVerified) && localVerified.length > 0) {
            combined = localVerified.map((v) => ({
              numberInSurah: v.numberInSurah,
              textAr: v.textAr,
              textUz: v.translationUz || '',
            }));
          }
        }
      }

      if (controller.signal.aborted) return;

      if (combined.length === 0) {
        throw new Error(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'Internet aloqasi yoʻq va ushbu sura hali oflayn keshga saqlanmagan.'
            : 'Sura oyatlarini yuklab boʻlmadi. Qayta urinib koʻring.'
        );
      }

      setStudioAyahs(combined);
      try {
        localStorage.setItem(`${SURAH_TEXT_CACHE_PREFIX}${surahNumber}`, JSON.stringify(combined));
      } catch {
        // ignore quota
      }
      scrollToAyah();
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setStudioError(err?.message || 'Oyat matnini yuklashda xatolik yuz berdi.');
    } finally {
      if (!controller.signal.aborted) {
        setStudioLoading(false);
      }
    }
  }, []);

  // Stop audio and cancel pending fetches on unmount
  useEffect(() => {
    return () => {
      if (studioAbortRef.current) {
        studioAbortRef.current.abort();
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Sync audio playbackRate dynamically
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const playAyahAudio = (surahNum: number, ayahNum: number) => {
    setAudioError(null);
    if (playingAyahNum === ayahNum && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    const url = buildEveryAyahUrl(reciterId, surahNum, ayahNum);
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.pause();
    audio.src = url;
    audio.playbackRate = playbackRate;
    repeatRemainingRef.current = repeatCount === 0 ? 9999 : repeatCount;

    audio.onended = () => {
      if (repeatRemainingRef.current > 1) {
        repeatRemainingRef.current -= 1;
        audio.currentTime = 0;
        void audio.play().catch(() => {
          setIsPlaying(false);
          setAudioError('Audio takrorlashda xatolik yuz berdi.');
        });
      } else {
        setIsPlaying(false);
      }
    };

    audio.onerror = () => {
      setIsPlaying(false);
      setAudioError('Audio faylni yuklab boʻlmadi. Internet aloqasini tekshiring yoki boshqa qorini tanlang.');
    };

    setPlayingAyahNum(ayahNum);
    setIsPlaying(true);
    void audio.play().catch(() => {
      setIsPlaying(false);
      setAudioError('Brauzer audio ijrosini blokladi yoki audio yuklanmadi. Qayta bosing.');
    });
  };

  const today = getTodayIso();
  const todayHabits: IstiqomatHabitState = store.dailyHabits[today] || {
    date: today,
    tilovat: false,
    hifz: false,
    murojaa: false,
    zikr: false,
    bomdod: false,
  };

  const stats = useMemo(() => {
    const entries = Object.values(store.memorized) as MemorizedSurahEntry[];
    const totalAyahsMemorized = entries.reduce((sum, e) => sum + Math.min(e.memorizedAyahs, e.totalAyahs), 0);
    const completedSurahs = entries.filter((e) => e.memorizedAyahs >= e.totalAyahs).length;
    const dueReviews = entries.filter((e) => e.memorizedAyahs > 0 && e.nextReviewAt <= today);
    const habitDoneCount = [
      todayHabits.tilovat,
      todayHabits.hifz,
      todayHabits.murojaa,
      todayHabits.zikr,
      todayHabits.bomdod,
    ].filter(Boolean).length;
    return {
      totalAyahsMemorized,
      completedSurahs,
      dueReviews,
      progressPct: Math.min(100, Math.round((totalAyahsMemorized / 6236) * 1000) / 10),
      habitDoneCount,
    };
  }, [store.memorized, today, todayHabits]);

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SURAHS_LIST.filter((s) => {
      const mem = store.memorized[s.number];
      if (filterMode === 'memorized' && !(mem && mem.memorizedAyahs >= s.numberOfAyahs)) return false;
      if (filterMode === 'in_progress' && !(mem && mem.memorizedAyahs > 0 && mem.memorizedAyahs < s.numberOfAyahs)) {
        return false;
      }
      if (revelationFilter !== 'all' && s.revelationType !== revelationFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.nameUz.toLowerCase().includes(q) ||
        s.meaningUz.toLowerCase().includes(q) ||
        s.nameAr.includes(q) ||
        String(s.number) === q
      );
    });
  }, [searchQuery, filterMode, revelationFilter, store.memorized]);

  const displayedSurahs = useMemo(() => {
    if (searchQuery.trim() || filterMode !== 'all' || revelationFilter !== 'all') {
      return filteredSurahs;
    }
    return filteredSurahs.slice(0, visibleLimit);
  }, [filteredSurahs, searchQuery, filterMode, revelationFilter, visibleLimit]);

  const handleUpdateSurahProgress = (surahNumber: number, totalAyahs: number, deltaOrFull: number | 'full' | 'reset') => {
    const existing = store.memorized[surahNumber];
    let nextAyahs = existing?.memorizedAyahs || 0;
    if (deltaOrFull === 'full') nextAyahs = totalAyahs;
    else if (deltaOrFull === 'reset') nextAyahs = 0;
    else nextAyahs = Math.max(0, Math.min(totalAyahs, nextAyahs + deltaOrFull));

    const nextMemorized = { ...store.memorized };
    if (nextAyahs === 0) {
      delete nextMemorized[surahNumber];
    } else {
      const stage = existing?.stage ?? 0;
      const ayahNums = Array.from({ length: nextAyahs }, (_, i) => i + 1);
      nextMemorized[surahNumber] = {
        surahNumber,
        memorizedAyahs: nextAyahs,
        totalAyahs,
        stage,
        lastReviewedAt: today,
        nextReviewAt: addDaysIso(today, MUROJAA_INTERVALS_DAYS[Math.min(stage, MUROJAA_INTERVALS_DAYS.length - 1)]),
        memorizedAyahNumbers: ayahNums,
        reviewAyahNumbers: existing?.reviewAyahNumbers || [],
      };
    }

    const nextHabits = {
      ...store.dailyHabits,
      [today]: { ...todayHabits, hifz: nextAyahs > 0 ? true : todayHabits.hifz },
    };
    void persistStore({
      ...store,
      memorized: nextMemorized,
      dailyHabits: nextHabits,
      lastSession: nextAyahs > 0 ? { surahNumber, ayahNumber: nextAyahs, updatedAt: new Date().toISOString() } : store.lastSession,
    });
  };

  const handleToggleSingleAyah = (surahNumber: number, totalAyahs: number, ayahNum: number) => {
    const existing = store.memorized[surahNumber];
    const currentSet = new Set<number>(
      existing?.memorizedAyahNumbers && existing.memorizedAyahNumbers.length > 0
        ? existing.memorizedAyahNumbers
        : Array.from({ length: existing?.memorizedAyahs || 0 }, (_, i) => i + 1)
    );

    if (currentSet.has(ayahNum)) {
      currentSet.delete(ayahNum);
    } else {
      currentSet.add(ayahNum);
    }

    const sorted = Array.from(currentSet).sort((a, b) => a - b);
    const nextMemorized = { ...store.memorized };

    if (sorted.length === 0) {
      delete nextMemorized[surahNumber];
    } else {
      const stage = existing?.stage ?? 0;
      nextMemorized[surahNumber] = {
        surahNumber,
        memorizedAyahs: sorted.length,
        totalAyahs,
        stage,
        lastReviewedAt: today,
        nextReviewAt: addDaysIso(today, MUROJAA_INTERVALS_DAYS[Math.min(stage, MUROJAA_INTERVALS_DAYS.length - 1)]),
        memorizedAyahNumbers: sorted,
        reviewAyahNumbers: existing?.reviewAyahNumbers || [],
      };
    }

    const nextHabits = {
      ...store.dailyHabits,
      [today]: { ...todayHabits, hifz: sorted.length > 0 ? true : todayHabits.hifz },
    };

    void persistStore({
      ...store,
      memorized: nextMemorized,
      dailyHabits: nextHabits,
      lastSession: { surahNumber, ayahNumber: ayahNum, updatedAt: new Date().toISOString() },
    });
  };

  const handleToggleReviewAyah = (surahNumber: number, totalAyahs: number, ayahNum: number) => {
    const existing = store.memorized[surahNumber];
    const reviewSet = new Set<number>(existing?.reviewAyahNumbers || []);
    if (reviewSet.has(ayahNum)) reviewSet.delete(ayahNum);
    else reviewSet.add(ayahNum);

    const nextMemorized = { ...store.memorized };
    nextMemorized[surahNumber] = {
      surahNumber,
      memorizedAyahs: existing?.memorizedAyahs || 0,
      totalAyahs,
      stage: existing?.stage ?? 0,
      lastReviewedAt: existing?.lastReviewedAt || today,
      nextReviewAt: existing?.nextReviewAt || addDaysIso(today, 1),
      memorizedAyahNumbers: existing?.memorizedAyahNumbers || [],
      reviewAyahNumbers: Array.from(reviewSet).sort((a, b) => a - b),
    };

    void persistStore({
      ...store,
      memorized: nextMemorized,
      lastSession: { surahNumber, ayahNumber: ayahNum, updatedAt: new Date().toISOString() },
    });
  };

  const handleCompleteMurojaa = (surahNumber: number) => {
    const existing = store.memorized[surahNumber];
    if (!existing) return;
    const nextStage = Math.min(existing.stage + 1, MUROJAA_INTERVALS_DAYS.length - 1);
    const nextDays = MUROJAA_INTERVALS_DAYS[nextStage];
    const nextMemorized = {
      ...store.memorized,
      [surahNumber]: {
        ...existing,
        stage: nextStage,
        lastReviewedAt: today,
        nextReviewAt: addDaysIso(today, nextDays),
      },
    };
    const nextHabits = {
      ...store.dailyHabits,
      [today]: { ...todayHabits, murojaa: true },
    };
    void persistStore({ ...store, memorized: nextMemorized, dailyHabits: nextHabits });
  };

  const handleToggleHabit = (field: keyof Omit<IstiqomatHabitState, 'date'>) => {
    const updatedDay: IstiqomatHabitState = {
      ...todayHabits,
      [field]: !todayHabits[field],
    };
    void persistStore({
      ...store,
      dailyHabits: { ...store.dailyHabits, [today]: updatedDay },
    });
  };

  const last14Days = useMemo(
    () => Array.from({ length: 14 }, (_, idx) => addDaysIso(today, -(13 - idx))),
    [today]
  );

  // ============================================================================
  // SURAH AYAH-BY-AYAH MEMORIZATION STUDIO VIEW
  // ============================================================================
  if (studioSurahNum !== null) {
    const surahMeta = SURAHS_LIST.find((s) => s.number === studioSurahNum);
    const mem = store.memorized[studioSurahNum];
    const memorizedSet = new Set<number>(
      mem?.memorizedAyahNumbers && mem.memorizedAyahNumbers.length > 0
        ? mem.memorizedAyahNumbers
        : Array.from({ length: mem?.memorizedAyahs || 0 }, (_, i) => i + 1)
    );
    const reviewSet = new Set<number>(mem?.reviewAyahNumbers || []);
    const totalAyahs = surahMeta?.numberOfAyahs || studioAyahs.length || 1;
    const pct = Math.round((memorizedSet.size / totalAyahs) * 100);

    return (
      <div className="space-y-6 pb-16">
        {/* Studio Header */}
        <div className="rounded-2xl border border-[#064E3B]/15 dark:border-white/10 bg-white dark:bg-[#0C1C16] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (audioRef.current) audioRef.current.pause();
                setIsPlaying(false);
                setStudioSurahNum(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] hover:bg-[#064E3B]/5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>114 Sura roʻyxatiga qaytish</span>
            </button>

            <div className="flex items-center gap-2 text-xs">
              {syncStatus === 'synced' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <Cloud className="w-3.5 h-3.5" /> Sinxronlangan
                </span>
              ) : syncStatus === 'saving' ? (
                <span className="inline-flex items-center gap-1 text-[#C8A85E] font-semibold">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saqlanmoqda...
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void syncWithServer(userId)}
                  className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300 font-semibold cursor-pointer underline"
                >
                  <CloudOff className="w-3.5 h-3.5" /> Oflayn kesh (Sinxronlash)
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono-numbers text-[#526B62] dark:text-[#8FA69D]">
                {studioSurahNum}-sura · {totalAyahs} oyat · {surahMeta?.revelationType}
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#091813] dark:text-[#F7F4EC] mt-0.5">
                {surahMeta?.nameUz || `Sura ${studioSurahNum}`}
              </h1>
              <p className="text-xs text-[#526B62] dark:text-[#9AB0A7]">{surahMeta?.meaningUz}</p>
            </div>
            <span className="font-arabic text-3xl sm:text-4xl text-[#064E3B] dark:text-[#C8A85E]" dir="rtl">
              {surahMeta?.nameAr}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono-numbers">
              <span className="text-[#526B62] dark:text-[#9AB0A7]">
                Yodlangan oyatlar: <strong className="text-[#091813] dark:text-[#F7F4EC]">{memorizedSet.size} / {totalAyahs}</strong>
                {reviewSet.size > 0 && ` · Takrorlashga belgilangan: ${reviewSet.size}`}
              </span>
              <span className="font-bold text-[#064E3B] dark:text-[#34D399]">{pct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C8A85E] to-[#10B981] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {audioError && (
            <div
              role="status"
              className="rounded-xl bg-amber-500/12 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2"
            >
              <span>{audioError}</span>
              <button
                type="button"
                onClick={() => setAudioError(null)}
                className="text-[11px] font-bold underline cursor-pointer shrink-0"
              >
                Yopish
              </button>
            </div>
          )}

          {/* Study Controls: Mode + Reciter + Speed + Repeat */}
          <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Reading vs Hide Arabic Memorization Mode */}
            <div className="flex rounded-xl border border-[#064E3B]/15 dark:border-white/12 p-1 bg-[#F7F4EC] dark:bg-[#071510]">
              <button
                type="button"
                onClick={() => setStudyMode('read')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  studyMode === 'read'
                    ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'text-[#334F46] dark:text-[#B5C6BF]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Oʻqish</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStudyMode('hide_arabic');
                  setRevealedAyahs({});
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  studyMode === 'hide_arabic'
                    ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'text-[#334F46] dark:text-[#B5C6BF]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Yodlash (Yashirish)</span>
              </button>
            </div>

            {/* Reciter selector */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#071510]">
              <Volume2 className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] shrink-0" />
              <select
                value={reciterId}
                onChange={(e) => setReciterId(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] focus:outline-none"
              >
                {HIFZ_RECITERS.map((r) => (
                  <option key={r.id} value={r.id} className="bg-white dark:bg-[#0C1C16]">
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Speed selector */}
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#071510]">
              <span className="text-[11px] font-semibold text-[#526B62] dark:text-[#8FA69D] pl-1">Tezlik:</span>
              {[0.75, 1, 1.25].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackRate(spd)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-numbers font-semibold cursor-pointer ${
                    playbackRate === spd
                      ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                      : 'text-[#334F46] dark:text-[#B5C6BF]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Repeat count */}
            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#071510]">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#526B62] dark:text-[#8FA69D] pl-1">
                <Repeat className="w-3 h-3" />
              </span>
              {[
                { v: 1, l: '1x' },
                { v: 3, l: '3x' },
                { v: 5, l: '5x' },
                { v: 0, l: '∞' },
              ].map((rep) => (
                <button
                  key={rep.v}
                  type="button"
                  onClick={() => setRepeatCount(rep.v)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-numbers font-semibold cursor-pointer ${
                    repeatCount === rep.v
                      ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                      : 'text-[#334F46] dark:text-[#B5C6BF]'
                  }`}
                >
                  {rep.l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Ayahs List */}
        {studioLoading ? (
          <Card className="p-10 text-center text-sm text-[#526B62] dark:text-[#9AB0A7]">
            <RefreshCw className="w-6 h-6 mx-auto mb-2 animate-spin text-[#064E3B] dark:text-[#C8A85E]" />
            Arabcha Uthmani matn va oʻzbekcha tarjima yuklanmoqda...
          </Card>
        ) : studioError ? (
          <Card className="p-8 text-center space-y-3">
            <p className="text-sm text-red-700 dark:text-red-300">{studioError}</p>
            <Button variant="emerald" onClick={() => void openSurahStudio(studioSurahNum)}>
              Qayta yuklash
            </Button>
          </Card>
        ) : (
          <div className="space-y-3.5">
            {studioAyahs.map((ayah) => {
              const isMem = memorizedSet.has(ayah.numberInSurah);
              const isRev = reviewSet.has(ayah.numberInSurah);
              const isHidden = studyMode === 'hide_arabic' && !revealedAyahs[ayah.numberInSurah];
              const isThisPlaying = playingAyahNum === ayah.numberInSurah && isPlaying;

              return (
                <div
                  key={ayah.numberInSurah}
                  id={`hifz-ayah-${ayah.numberInSurah}`}
                  className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3.5 ${
                    isMem
                      ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-[#064E3B]/12 dark:border-white/[0.08] bg-white dark:bg-[#0D1E18]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-xs font-mono-numbers font-bold text-[#064E3B] dark:text-[#C8A85E]">
                      {studioSurahNum}:{ayah.numberInSurah}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => playAyahAudio(studioSurahNum, ayah.numberInSurah)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                          isThisPlaying
                            ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                            : 'border border-[#064E3B]/20 dark:border-white/15 text-[#091813] dark:text-[#F7F4EC]'
                        }`}
                      >
                        {isThisPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isThisPlaying ? 'Toʻxtatish' : 'Tinglash'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleReviewAyah(studioSurahNum, totalAyahs, ayah.numberInSurah)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                          isRev
                            ? 'bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300'
                            : 'border border-[#064E3B]/15 dark:border-white/12 text-[#526B62] dark:text-[#9AB0A7]'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>{isRev ? 'Takrorlashda' : 'Takrorlash'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSingleAyah(studioSurahNum, totalAyahs, ayah.numberInSurah)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                          isMem
                            ? 'bg-[#064E3B] text-white dark:bg-[#10B981] dark:text-[#04120D]'
                            : 'border border-[#064E3B]/25 dark:border-white/15 text-[#064E3B] dark:text-[#C8A85E]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isMem ? 'Yodlangan' : 'Yodladim'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Arabic Uthmani Text (tap to reveal in hide mode) */}
                  <div
                    onClick={() => {
                      if (studyMode === 'hide_arabic') {
                        setRevealedAyahs((prev) => ({
                          ...prev,
                          [ayah.numberInSurah]: !prev[ayah.numberInSurah],
                        }));
                      }
                    }}
                    className={`rounded-xl p-4 text-right transition-all ${
                      studyMode === 'hide_arabic' ? 'cursor-pointer bg-[#F7F4EC] dark:bg-[#071510]' : ''
                    }`}
                  >
                    {isHidden ? (
                      <div className="py-4 text-center space-y-1">
                        <Eye className="w-5 h-5 mx-auto text-[#064E3B] dark:text-[#C8A85E]" />
                        <p className="text-xs font-semibold text-[#334F46] dark:text-[#B5C6BF]">
                          Arabcha matn yashirilgan — tekshirish uchun bosing
                        </p>
                      </div>
                    ) : (
                      <p
                        dir="rtl"
                        className="font-arabic text-2xl sm:text-3xl leading-[2.2] text-[#091813] dark:text-[#F7F4EC]"
                      >
                        {ayah.textAr}
                      </p>
                    )}
                  </div>

                  {/* Uzbek Translation */}
                  {ayah.textUz && (
                    <p className="text-sm text-[#3A534A] dark:text-[#A9BDB5] leading-relaxed">
                      {ayah.textUz}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // MAIN HIFZ, MUROJAA & ISTIQOMAT DASHBOARD
  // ============================================================================
  const resumeSurah = store.lastSession
    ? SURAHS_LIST.find((s) => s.number === store.lastSession?.surahNumber)
    : null;

  return (
    <div className="space-y-8 pb-16">
      <PageHero
        variant="mushaf"
        kicker="Qurʼon Yodlash · 1 / 3 / 7 / 16 / 35 Kunlik Murojaʼa"
        title="Hifz, Murojaʼa va Istiqomat Markazi"
        subtitle="114 sura boʻyicha oyatma-oyat yodlash, audio takrorlash, ilmiy intervalli murojaʼa jadvali va kundalik ruhiy intizom — shaxsiy profilingizda bulutli sinxronizatsiya bilan saqlanadi."
        aside={
          <div className="rounded-2xl bg-white/[0.06] border border-white/[0.12] p-4 sm:p-5 backdrop-blur-md flex items-center gap-4">
            <AnimatedProgressRing
              progress={(stats.habitDoneCount / 5) * 100}
              size={96}
              strokeWidth={7}
              trackClassName="stroke-white/12"
            >
              <span className="text-lg font-display font-extrabold font-mono-numbers text-[#F7F4EC]">
                {stats.habitDoneCount}/5
              </span>
              <span className="text-[10px] text-[#A4B9B1]">Bugun</span>
            </AnimatedProgressRing>

            <div className="space-y-1 text-xs min-w-0">
              <div className="flex items-center gap-1.5 text-[#C8A85E] font-bold">
                <Flame className="w-4 h-4 shrink-0" />
                <span className="font-mono-numbers">
                  <InteractiveCounter value={store.streakDays} /> kunlik istiqomat
                </span>
              </div>
              <div className="text-[#C2D4CD] font-mono-numbers">
                Yodlangan: <strong className="text-[#F7F4EC]">{stats.totalAyahsMemorized}</strong> / 6236 ({stats.progressPct}%)
              </div>
              <div className="text-[#C2D4CD] font-mono-numbers">
                Toʻliq suralar: <strong className="text-[#F7F4EC]">{stats.completedSurahs}</strong> / 114
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                {syncStatus === 'synced' ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Profilga sinxronlangan</span>
                  </>
                ) : syncStatus === 'saving' || syncStatus === 'loading' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-[#C8A85E] animate-spin" />
                    <span className="text-[#C8A85E]">Sinxronlanmoqda...</span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void syncWithServer(userId)}
                    className="inline-flex items-center gap-1 text-amber-300 underline cursor-pointer"
                  >
                    <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                    <span>Oflayn kesh (Qayta sinxronlash)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        }
      />

      {/* Resume Last Session Banner */}
      {resumeSurah && store.lastSession && (
        <div className="rounded-2xl border border-[#064E3B]/20 dark:border-[#C8A85E]/30 bg-white dark:bg-[#0D1E18] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                Oxirgi toʻxtagan joydan davom etish
              </p>
              <p className="font-serif text-base sm:text-lg font-bold text-[#091813] dark:text-[#F7F4EC]">
                {resumeSurah.number}. {resumeSurah.nameUz} — {store.lastSession.ayahNumber}-oyat
              </p>
            </div>
          </div>
          <Button
            variant="emerald"
            onClick={() => void openSurahStudio(resumeSurah.number, store.lastSession?.ayahNumber)}
          >
            Davom ettirish
          </Button>
        </div>
      )}

      {syncError && (
        <p className="text-xs text-amber-700 dark:text-amber-300 px-1">{syncError}</p>
      )}

      {/* Segmented Navigation Tabs */}
      <MorphingTabs
        items={[
          { id: 'hifz', label: 'Hifz — 114 Sura', icon: <BookOpen className="w-4 h-4" /> },
          {
            id: 'murojaa',
            label: 'Murojaʼa navbati',
            icon: <Clock className="w-4 h-4" />,
            count: stats.dueReviews.length,
          },
          { id: 'istiqomat', label: 'Istiqomat kundaligi', icon: <Flame className="w-4 h-4" /> },
        ]}
        activeId={activeSubTab}
        onChange={(id) => setActiveSubTab(id as 'hifz' | 'murojaa' | 'istiqomat')}
        layoutId="hifz-sub-tabs"
      />

      {isOffline && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              Oflayn rejim faol: barcha 114 sura roʻyxati va keshlangan oyatlar mavjud. Progress saqlanadi va internet qaytganda avtomatik sinxronlanadi.
            </span>
          </div>
        </div>
      )}

      {/* TAB 1: HIFZ 114 SURAHS */}
      {activeSubTab === 'hifz' && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#587068] dark:text-[#9CAFA7] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sura nomi, maʼnosi yoki raqami (1–114)..."
                className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-2xl az-liquid-glass-pill text-sm text-[#091813] dark:text-[#F7F4EC] placeholder:text-[#6B827A] dark:placeholder:text-[#7E968D] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <MorphingTabs
                items={[
                  { id: 'all', label: 'Barchasi', count: SURAHS_LIST.length },
                  { id: 'in_progress', label: 'Jarayonda' },
                  { id: 'memorized', label: 'Yodlangan' },
                ]}
                activeId={filterMode}
                onChange={(id) => setFilterMode(id as 'all' | 'memorized' | 'in_progress')}
                layoutId="hifz-filter-tabs"
              />

              <div className="inline-flex items-center rounded-xl border border-[#064E3B]/15 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] p-0.5 text-xs">
                {(['all', 'Makkah', 'Madina'] as const).map((rev) => (
                  <button
                    key={rev}
                    type="button"
                    onClick={() => setRevelationFilter(rev)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      revelationFilter === rev
                        ? 'bg-[#064E3B] dark:bg-[#C8A85E] text-[#F7F4EC] dark:text-[#04120D]'
                        : 'text-[#526B62] dark:text-[#9AB0A7] hover:text-[#091813] dark:hover:text-white'
                    }`}
                  >
                    {rev === 'all' ? 'Barcha nozil' : rev === 'Makkah' ? 'Makkiy' : 'Madaniy'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#587068] dark:text-[#9CAFA7] px-1">
            <span>
              Jami Qurʼoni Karim suralari: <strong className="text-[#091813] dark:text-[#F7F4EC]">{SURAHS_LIST.length} ta</strong>
              {filteredSurahs.length !== SURAHS_LIST.length && (
                <> · Filtr natijasi: <strong className="text-[#091813] dark:text-[#F7F4EC]">{filteredSurahs.length} ta</strong></>
              )}
            </span>
            {displayedSurahs.length < filteredSurahs.length && (
              <button
                type="button"
                onClick={() => setVisibleLimit(114)}
                className="font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
              >
                Barcha {filteredSurahs.length} surani koʻrsatish
              </button>
            )}
          </div>

          {filteredSurahs.length === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <p className="text-sm text-[#587068] dark:text-[#9CAFA7]">
                Tanlangan filtr boʻyicha sura topilmadi. Boshqa soʻrov kiriting yoki «Barchasi»ni tanlang.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterMode('all');
                  setRevelationFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#C8A85E] text-[#F7F4EC] dark:text-[#04120D] text-xs font-bold cursor-pointer"
              >
                Filtrlarni tozalash
              </button>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {displayedSurahs.map((surah) => {
                  const mem = store.memorized[surah.number];
                  const memorizedAyahs = mem?.memorizedAyahs || 0;
                  const pct = Math.round((memorizedAyahs / surah.numberOfAyahs) * 100);
                  const isDone = memorizedAyahs >= surah.numberOfAyahs;

                  return (
                    <Card
                      key={surah.number}
                      elevated
                      className="p-5 h-full flex flex-col justify-between gap-4 transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs text-[#587068] dark:text-[#9CAFA7] font-mono-numbers">
                            {surah.number}-sura · {surah.numberOfAyahs} oyat · {surah.revelationType}
                          </div>
                          <h3 className="text-base font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                            {surah.nameUz}
                          </h3>
                          <p className="text-xs text-[#587068] dark:text-[#9CAFA7]">{surah.meaningUz}</p>
                        </div>
                        <span
                          className="font-arabic text-2xl text-[#064E3B] dark:text-[#C8A85E] shrink-0"
                          dir="rtl"
                        >
                          {surah.nameAr}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono-numbers">
                          <span className="text-[#587068] dark:text-[#9CAFA7]">
                            {memorizedAyahs} / {surah.numberOfAyahs} oyat
                          </span>
                          <span className={isDone ? 'text-[#064E3B] dark:text-[#34D399] font-bold' : 'font-semibold text-[#091813] dark:text-[#F7F4EC]'}>
                            {pct}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#C8A85E] to-[#10B981] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void openSurahStudio(surah.number)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[40px] rounded-xl text-xs font-bold bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] hover:bg-[#064E3B]/15 dark:hover:bg-[#C8A85E]/25 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Oyatma-oyat yodlash & Audio</span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpdateSurahProgress(surah.number, surah.numberOfAyahs, 5)}
                            disabled={isDone}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold az-liquid-glass-pill text-[#091813] dark:text-[#F7F4EC] hover:border-emerald-500/40 disabled:opacity-40 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+5 oyat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateSurahProgress(
                                surah.number,
                                surah.numberOfAyahs,
                                isDone ? 'reset' : 'full'
                              )
                            }
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                              isDone
                                ? 'bg-[#064E3B] text-[#F7F4EC] hover:brightness-110'
                                : 'bg-[#064E3B] dark:bg-[#10B981] text-[#F7F4EC] dark:text-[#04120D] hover:brightness-105'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isDone ? 'Yodlangan' : 'Toʻliq'}</span>
                          </button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {displayedSurahs.length < filteredSurahs.length && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => Math.min(114, prev + 30))}
                    className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#064E3B] dark:bg-[#C8A85E] text-[#F7F4EC] dark:text-[#04120D] text-xs font-bold hover:brightness-105 transition cursor-pointer"
                  >
                    Yana 30 ta sura yuklash ({displayedSurahs.length} / {filteredSurahs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(114)}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] hover:bg-[#064E3B]/5 cursor-pointer"
                  >
                    Barcha 114 surani ochish
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: MUROJAA SPACED REPETITION */}
      {activeSubTab === 'murojaa' && (
        <div className="space-y-5">
          <Card className="p-6">
            <h2 className="text-lg font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
              Aqlli Murojaʼa (1 · 3 · 7 · 16 · 35 kunlik takrorlash)
            </h2>
            <p className="text-sm text-[#587068] dark:text-[#9CAFA7] mt-1">
              Yodlangan suralar unutilmasligi uchun har bir takrorlashdan soʻng keyingi interval avtomatik uzayadi.
            </p>
          </Card>

          {stats.dueReviews.length === 0 ? (
            <Card elevated className="p-10 text-center space-y-3">
              <Award className="w-10 h-10 text-[#C8A85E] mx-auto" />
              <h3 className="text-base font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                Bugungi murojaʼa navbati boʻsh
              </h3>
              <p className="text-sm text-[#587068] dark:text-[#9CAFA7] max-w-md mx-auto">
                Avval «Hifz — 114 Sura» boʻlimida yodlagan suralaringizni belgilang — ular avtomatik ravishda 1, 3, 7, 16 va 35 kunlik murojaʼa jadvaliga tushadi.
              </p>
              <Button variant="emerald" onClick={() => setActiveSubTab('hifz')}>
                Suralarni belgilash
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stats.dueReviews.map((entry) => {
                const surah = SURAHS_LIST.find((s) => s.number === entry.surahNumber);
                const nextInterval =
                  MUROJAA_INTERVALS_DAYS[Math.min(entry.stage + 1, MUROJAA_INTERVALS_DAYS.length - 1)];
                return (
                  <div key={entry.surahNumber}>
                    <Card elevated className="p-5 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs text-[#8B6B2E] dark:text-[#C8A85E] font-semibold">
                          Bosqich {entry.stage + 1}/5 · Keyingi takrorlash: {nextInterval} kundan soʻng
                        </div>
                        <h3 className="text-base font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                          {entry.surahNumber}. {surah?.nameUz || `Sura ${entry.surahNumber}`} ({entry.memorizedAyahs} oyat)
                        </h3>
                        <p className="text-xs text-[#587068] dark:text-[#9CAFA7] font-mono-numbers">
                          Oxirgi takrorlash: {entry.lastReviewedAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" onClick={() => void openSurahStudio(entry.surahNumber)}>
                          Ochish
                        </Button>
                        <Button variant="emerald" onClick={() => handleCompleteMurojaa(entry.surahNumber)}>
                          Takrorladim
                        </Button>
                      </div>
                    </Card>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ISTIQOMAT DAILY TRACKER */}
      {activeSubTab === 'istiqomat' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card elevated className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                Bugungi Istiqomat Rejasi
              </h2>
              <span className="text-xs text-[#587068] dark:text-[#9CAFA7] font-mono-numbers">{today}</span>
            </div>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {[
                { key: 'bomdod' as const, title: 'Bomdod namozi va tonggi baraka', desc: 'Vaqti kirganda ado etish' },
                { key: 'tilovat' as const, title: 'Kunlik Qurʼon tilovati', desc: 'Kamida 1 sahifa yoki 10 oyat' },
                { key: 'hifz' as const, title: 'Yangi oyat yodlash (Hifz)', desc: `Kunlik maqsad: ${store.dailyGoalAyahs} oyat` },
                { key: 'murojaa' as const, title: 'Murojaʼa (Eski yodlanganlarni takrorlash)', desc: 'Kamida 15 daqiqa mustahkamlash' },
                { key: 'zikr' as const, title: 'Tonggi va kechki zikrlar', desc: 'Hisnul Muslim asosida zikr va duo' },
              ].map((item) => {
                const checked = todayHabits[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleToggleHabit(item.key)}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer group min-h-[56px]"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#34D399]">
                        {item.title}
                      </div>
                      <div className="text-xs text-[#587068] dark:text-[#9CAFA7]">{item.desc}</div>
                    </div>
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center border transition-colors shrink-0 ${
                        checked
                          ? 'bg-[#064E3B] dark:bg-[#10B981] border-transparent text-[#F7F4EC] dark:text-[#04120D]'
                          : 'border-black/20 dark:border-white/25'
                      }`}
                    >
                      {checked && <CheckCircle2 className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card elevated className="p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#C8A85E]" />
              <h2 className="text-lg font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                Oxirgi 14 Kunlik Doimiylik
              </h2>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {last14Days.map((dayStr) => {
                const d = store.dailyHabits[dayStr];
                const score = d
                  ? [d.bomdod, d.tilovat, d.hifz, d.murojaa, d.zikr].filter(Boolean).length
                  : 0;
                const intensityClass =
                  score === 0
                    ? 'bg-black/[0.04] dark:bg-white/[0.05] text-[#587068] dark:text-[#9CAFA7]'
                    : score <= 2
                    ? 'bg-emerald-500/20 text-[#064E3B] dark:text-[#F7F4EC]'
                    : score <= 4
                    ? 'bg-emerald-600/75 text-white'
                    : 'bg-[#064E3B] dark:bg-[#10B981] text-[#F7F4EC] dark:text-[#04120D] font-bold';
                return (
                  <div
                    key={dayStr}
                    title={`${dayStr}: ${score}/5 amal bajarilgan`}
                    className={`rounded-xl p-2.5 text-center ${intensityClass}`}
                  >
                    <div className="text-[10px] opacity-80 font-mono-numbers">{dayStr.slice(5)}</div>
                    <div className="text-sm font-bold mt-0.5 font-mono-numbers">{score}/5</div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-[#587068] dark:text-[#9CAFA7] leading-relaxed">
              Rasululloh sollallohu alayhi vasallam: <em>«Allohga eng mahbub amal — oz boʻlsa ham davomli qilinganidir»</em> (Imom Buxoriy va Muslim rivoyati).
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export const HifzIstiqomatView: React.FC = () => (
  <FeatureErrorBoundary
    featureName="Hifz va Istiqomat"
    fallbackHint="114 sura yodlash sahifasida kutilmagan xatolik yuz berdi. Saqlangan hifz natijalaringiz xavfsiz — «Qayta yuklash» tugmasini bosing."
  >
    <HifzIstiqomatInner />
  </FeatureErrorBoundary>
);
