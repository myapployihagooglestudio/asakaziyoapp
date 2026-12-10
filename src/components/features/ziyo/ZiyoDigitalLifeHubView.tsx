import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Accessibility,
  ArrowRight,
  BookHeart,
  Calendar,
  CheckCircle2,
  HandHeart,
  History,
  Languages,
  Lock,
  MapPin,
  QrCode,
  Search,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type {
  CrossPlatformActivityRecord,
  ZiyoModuleToggleConfig,
  ZiyoPriorityModuleId,
  ZiyoQrVerifyResult,
} from '../../../types/ziyoDigitalLife';

interface ServiceCardSpec {
  id: ZiyoPriorityModuleId;
  path: string;
  titleUz: string;
  titleRu: string;
  titleEn: string;
  descUz: string;
  descRu: string;
  descEn: string;
  icon: React.ReactNode;
}

const PRIORITY_SERVICES: ServiceCardSpec[] = [
  {
    id: 'booking',
    path: '/ziyo/booking',
    titleUz: 'ZIYO Booking',
    titleRu: 'ZIYO Запись',
    titleEn: 'ZIYO Booking',
    descUz: 'Imom maslahati, nikoh qabuli, tajvid ustozi va oila maslahati uchun onlayn bron hamda QR chipta.',
    descRu: 'Онлайн-запись к имаму, на никах и уроки таджвида с QR-билетом.',
    descEn: 'Online scheduling for Imam consultations, nikah appointments, and Tajwid sessions with QR tickets.',
    icon: <Calendar className="w-5 h-5" />,
  },
  {
    id: 'languages',
    path: '/ziyo/languages',
    titleUz: 'ZIYO Languages',
    titleRu: 'ZIYO Языки',
    titleEn: 'ZIYO Languages',
    descUz: 'Arab tili, Qurʼon lugʻati, yangi oʻzbek alifbosi, ingliz va rus tillari boʻyicha interaktiv darslar.',
    descRu: 'Интерактивные курсы арабского, словаря Корана, нового алфавита, английского и русского.',
    descEn: 'Interactive flashcards, quizzes, and XP progress across Arabic, Quranic vocab, New Uzbek, English & Russian.',
    icon: <Languages className="w-5 h-5" />,
  },
  {
    id: 'mahalla',
    path: '/ziyo/mahalla',
    titleUz: 'ZIYO Mahalla',
    titleRu: 'ZIYO Махалля',
    titleEn: 'ZIYO Mahalla',
    descUz: 'Asaka mahallalari eʼlonlari, qoʻshni yordam soʻrovlari va hashar tashabbuslari.',
    descRu: 'Объявления махаллей Асаки, взаимопомощь соседей и хашары.',
    descEn: 'Trusted Asaka neighborhood board for hashar initiatives, neighbor help requests, and local notices.',
    icon: <MapPin className="w-5 h-5" />,
  },
  {
    id: 'volunteer',
    path: '/ziyo/volunteer',
    titleUz: 'ZIYO Volunteer',
    titleRu: 'ZIYO Волонтёры',
    titleEn: 'ZIYO Volunteer',
    descUz: 'Tasdiqlangan xayriya aksiyalari, koʻngilli soatlarini qayd etish va QR sertifikat.',
    descRu: 'Проверенные волонтёрские акции, учёт часов и QR-сертификаты.',
    descEn: 'Verified charity drives, volunteer hours tracking, leaderboard, and signed QR certificates.',
    icon: <HandHeart className="w-5 h-5" />,
  },
  {
    id: 'kids',
    path: '/ziyo/kids',
    titleUz: 'ZIYO Kids',
    titleRu: 'ZIYO Детям',
    titleEn: 'ZIYO Kids',
    descUz: 'Bolalar uchun xavfsiz odob-axloq hikoyalari va PIN bilan himoyalangan ota-ona nazorati.',
    descRu: 'Безопасные обучающие истории для детей и родительский контроль с PIN.',
    descEn: 'Child-safe moral stories, quizzes, and PIN-protected parental age/time controls.',
    icon: <BookHeart className="w-5 h-5" />,
  },
  {
    id: 'finance',
    path: '/ziyo/finance',
    titleUz: 'ZIYO Finance',
    titleRu: 'ZIYO Финансы',
    titleEn: 'ZIYO Finance',
    descUz: 'Shaxsiy halol budjet, sadaqa va jamgʻarma hisoboti, oylik limitlar va CSV eksport.',
    descRu: 'Личный бюджет, учёт садаки, лимиты категорий и экспорт CSV.',
    descEn: 'Private per-user halal budget ledger, category limits, zakat estimate, and CSV export.',
    icon: <Wallet className="w-5 h-5" />,
  },
  {
    id: 'vault',
    path: '/ziyo/vault',
    titleUz: 'ZIYO Vault',
    titleRu: 'ZIYO Сейф',
    titleEn: 'ZIYO Vault',
    descUz: 'AES-256-GCM bilan shifrlangan shaxsiy hujjatlar, vasiyatnoma va maxfiy yozuvlar ombori.',
    descRu: 'Личный сейф документов и заметок с шифрованием AES-256-GCM.',
    descEn: 'AES-256-GCM encrypted personal vault with zero-plaintext storage for private documents.',
    icon: <Lock className="w-5 h-5" />,
  },
];

const UPCOMING_PHASE_4_2 = [
  'ZIYO Meros',
  'ZIYO Mehr',
  'ZIYO Hamdardlik',
  'ZIYO Wellness',
  'ZIYO Creator Studio',
  'ZIYO Navbat',
  'ZIYO Nasab',
  'ZIYO Services',
  'ZIYO Intelligence',
  'ZIYO Automation',
  'ZIYO Geo',
  'ZIYO Cloud',
];

export const ZiyoDigitalLifeHubView: React.FC<{ onNavigatePath: (path: string) => void }> = ({
  onNavigatePath,
}) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const [modulesConfig, setModulesConfig] = useState<ZiyoModuleToggleConfig[]>([]);
  const [activities, setActivities] = useState<CrossPlatformActivityRecord[]>([]);
  const [search, setSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<ZiyoQrVerifyResult | null>(null);
  const [verifyingQr, setVerifyingQr] = useState(false);

  const [fontScale, setFontScale] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('ziyo_a11y_scale')) || 100;
    } catch {
      return 100;
    }
  });

  const load = useCallback(async () => {
    try {
      const [modRes, actRes] = await Promise.all([ziyoApi.getModules(), ziyoApi.getActivities()]);
      setModulesConfig(modRes.modules);
      setActivities(actRes.activities);
    } catch {
      // non-fatal on hub initial load
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const applyFontScale = (scale: number) => {
    setFontScale(scale);
    try {
      localStorage.setItem('ziyo_a11y_scale', String(scale));
      document.documentElement.style.fontSize = `${scale}%`;
    } catch {
      // ignore
    }
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setVerifyingQr(true);
    try {
      const res = await ziyoApi.verifyQr(qrInput.trim());
      setQrResult(res.verification);
    } catch {
      setQrResult({ valid: false, code: qrInput.trim(), reason: 'Tekshiruvda xatolik yuz berdi.' });
    } finally {
      setVerifyingQr(false);
    }
  };

  const filteredServices = PRIORITY_SERVICES.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.titleUz.toLowerCase().includes(q) ||
      s.descUz.toLowerCase().includes(q) ||
      s.descRu.toLowerCase().includes(q) ||
      s.descEn.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* IQRA x Leafora Sanctuary Header */}
      <div className="az-iqra-hero rounded-[28px] p-5 sm:p-7 text-[#F7F5EE] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 relative z-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#E3CC93]">
            ASAKA ZIYO · {pickZiyoText({ 'uz-Latn': 'Raqamli Hayot Ekotizimi', ru: 'Экосистема цифровой жизни', en: 'Digital Life Ecosystem' }, locale)}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]">
            {pickZiyoText(
              { 'uz-Latn': 'ZIYO Super Xizmatlar Markazi', ru: 'Центр сервисов ZIYO', en: 'ZIYO Digital Life Hub' },
              locale
            )}
          </h1>
          <p className="text-sm text-[#D1E3DC] max-w-2xl leading-relaxed">
            {pickZiyoText(
              {
                'uz-Latn': 'Kundalik hayot, taʼlim, mahalla hamkorligi, koʻngillilar, oilaviy budjet va shifrlangan hujjatlar — barcha platformalarda yagona sinxronizatsiya bilan.',
                ru: 'Повседневные сервисы, обучение, махалля, волонтёрство, семейный бюджет и зашифрованный сейф с единой синхронизацией.',
                en: 'Everyday services, language learning, neighborhood cooperation, volunteering, private finance, and encrypted vault synced across Web, PWA, Telegram & Android.',
              },
              locale
            )}
          </p>
        </div>

        {/* ZIYO Accessibility Quick Scale */}
        <div className="relative z-10 az-iqra-glass-tile px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0 self-start md:self-end">
          <Accessibility className="w-4 h-4 text-[#E3CC93]" />
          {[100, 112, 125].map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => applyFontScale(sc)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                fontScale === sc
                  ? 'bg-[#E3CC93] text-[#051812]'
                  : 'text-[#D1E3DC] hover:bg-white/[0.12]'
              }`}
            >
              {sc}%
            </button>
          ))}
        </div>
      </div>

      {/* Cross-Platform Activity Resume Strip */}
      {activities.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F635C] dark:text-[#9DB2AA]">
            <History className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
            <span>
              {pickZiyoText(
                { 'uz-Latn': 'Oxirgi faoliyatni davom ettirish (Web · PWA · Telegram · Android)', ru: 'Продолжить с места остановки', en: 'Continue Across Devices' },
                locale
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activities.slice(0, 3).map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigatePath(act.resumePath)}
                className="p-4 rounded-[20px] az-leafora-panel hover:border-[#064E3B]/40 dark:hover:border-[#C8A85E]/45 text-left transition-all hover:-translate-y-0.5 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                    {act.moduleId} · {act.platform}
                  </div>
                  <div className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0] truncate mt-0.5">
                    {act.title}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#064E3B] dark:text-[#10B981] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#5F736C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={pickZiyoText({ 'uz-Latn': 'Xizmat qidirish...', ru: 'Поиск сервиса...', en: 'Search services...' }, locale)}
          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl az-leafora-panel text-sm text-[#0B1B16] dark:text-[#F7F5F0] focus:outline-none focus:ring-2 focus:ring-[#064E3B]/30 dark:focus:ring-[#C8A85E]/40"
        />
      </div>

      {/* Priority Live Modules Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredServices.map((svc) => {
          const cfg = modulesConfig.find((m) => m.id === svc.id);
          const disabled = cfg ? !cfg.enabled : false;
          return (
            <button
              key={svc.id}
              type="button"
              disabled={disabled}
              onClick={() => onNavigatePath(svc.path)}
              className={`group p-5 rounded-[22px] text-left transition-all space-y-3 flex flex-col justify-between ${
                disabled
                  ? 'opacity-55 cursor-not-allowed border border-stone-300 dark:border-white/10 bg-stone-50 dark:bg-white/[0.02]'
                  : 'az-leafora-panel hover:border-[#064E3B]/40 dark:hover:border-[#C8A85E]/45 hover:-translate-y-0.5 cursor-pointer'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#F7F5EE] dark:bg-white/[0.06] border border-[#C8A85E]/25 text-[#9A7A3A] dark:text-[#D8BC78] group-hover:bg-[#064E3B] group-hover:text-white group-hover:border-[#064E3B] dark:group-hover:bg-[#C8A85E] dark:group-hover:text-[#051812] transition-colors flex items-center justify-center">
                    {svc.icon}
                  </div>
                  <span className="text-xs font-medium text-[#5F736C] dark:text-[#8EA39B]">
                    {disabled
                      ? pickZiyoText({ 'uz-Latn': 'Texnik tanaffus', ru: 'На обслуживании', en: 'Maintenance' }, locale)
                      : pickZiyoText({ 'uz-Latn': 'Faol', ru: 'Активен', en: 'Active' }, locale)}
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0B1B16] dark:text-[#F7F5F0]">
                    {pickTrilingual(svc.titleUz, svc.titleRu, svc.titleEn, locale)}
                  </h2>
                  <p className="mt-1 text-xs text-[#4F635C] dark:text-[#9DB2AA] leading-relaxed">
                    {pickTrilingual(svc.descUz, svc.descRu, svc.descEn, locale)}
                  </p>
                </div>
              </div>
              <div className="pt-2 flex items-center justify-between text-xs font-semibold text-[#064E3B] dark:text-[#E3CC93]">
                <span>{pickZiyoText({ 'uz-Latn': 'Ochish', ru: 'Открыть', en: 'Open' }, locale)}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          );
        })}
      </section>

      {/* ZIYO QR & Trust Verifier */}
      <section className="p-5 sm:p-6 rounded-[24px] az-leafora-panel space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
          <QrCode className="w-4 h-4 text-[#C8A85E]" />
          <span>
            {pickZiyoText(
              { 'uz-Latn': 'ZIYO QR & Trust — Chipta va sertifikat tekshiruvi', ru: 'ZIYO QR & Trust — Проверка билетов и сертификатов', en: 'ZIYO QR & Trust — Ticket & Certificate Verifier' },
              locale
            )}
          </span>
        </div>
        <form onSubmit={handleVerifyQr} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="AZB-... / AZV-..."
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5EE] dark:bg-[#071410] text-sm font-mono text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <button
            type="submit"
            disabled={verifyingQr}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#064E3B] dark:bg-[#C8A85E] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer whitespace-nowrap hover:brightness-105 transition-all"
          >
            {pickZiyoText({ 'uz-Latn': 'Kriptografik tekshirish', ru: 'Проверить', en: 'Verify Code' }, locale)}
          </button>
        </form>
        {qrResult && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-start gap-2 ${
              qrResult.valid
                ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-300'
            }`}
          >
            {qrResult.valid ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
            <div>
              {qrResult.valid ? (
                <span>
                  {qrResult.code} · {qrResult.holderName} · {qrResult.title} ({qrResult.date}) · {qrResult.status}
                </span>
              ) : (
                <span>{qrResult.reason || 'Kod tasdiqlanmadi'}</span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Transparent Roadmap for Remaining Phase 4.2 Modules (No Fake Stubs) */}
      <section className="pt-2 space-y-2">
        <div className="text-xs font-semibold text-[#5F736C] dark:text-[#8EA39B]">
          {pickZiyoText(
            {
              'uz-Latn': 'Keyingi bosqichda (Phase 4.2) ishga tushiriladigan modullar:',
              ru: 'Запланировано на следующий этап (Phase 4.2):',
              en: 'Scheduled for next rollout wave (Phase 4.2):',
            },
            locale
          )}
        </div>
        <p className="text-xs text-[#4F635C] dark:text-[#9DB2AA] leading-relaxed">
          {UPCOMING_PHASE_4_2.join(' · ')}
        </p>
      </section>
    </div>
  );
};
