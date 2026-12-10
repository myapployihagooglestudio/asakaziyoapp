import React, { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'motion/react';
import {
  Home,
  Search,
  Archive,
  Crown,
  BookOpen,
  Headphones,
  Flame,
  GraduationCap,
  BookMarked,
  ListChecks,
  Award,
  Library,
  Users,
  Clock,
  BellRing,
  CalendarCheck,
  Sparkles,
  HandHeart,
  ScrollText,
  Calendar,
  Moon,
  MapPin,
  Tv,
  Newspaper,
  FileText,
  Radio,
  Film,
  Images,
  Megaphone,
  CalendarDays,
  Bot,
  MessageCircleQuestion,
  MessageSquare,
  User,
  Bookmark,
  Trophy,
  Bell,
  Settings,
  Shield,
  ChevronRight,
  X,
  Smartphone,
  LayoutGrid,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import { isAdminAuthenticated } from '../../../utils/firebaseClient';
import { toNewUzbekAlphabet } from '../../../utils/newUzbekAlphabet';
import { triggerTactileHaptic } from '../../../utils/motionSystem';

interface AllSectionsHubViewProps {
  onNavigatePath: (path: string) => void;
  onOpenInstallModal?: () => void;
  onOpenTvMode?: () => void;
  unreadNotificationsCount?: number;
  unreadMessagesCount?: number;
  favoritesCount?: number;
}

type HubCategoryId = 'all' | 'primary' | 'quran_ilm' | 'worship' | 'media' | 'community' | 'personal';

interface LocalizedCopy {
  'uz-Latn': string;
  'uz-Cyrl': string;
  ru: string;
  en: string;
}

interface HubSectionItem {
  id: string;
  path: string;
  category: Exclude<HubCategoryId, 'all'>;
  title: LocalizedCopy;
  description: LocalizedCopy;
  keywords: string;
  icon: React.ReactNode;
  accent?: 'emerald' | 'gold' | 'slate';
  badgeCount?: number;
  adminOnly?: boolean;
}

function pickLocaleText(copy: LocalizedCopy, locale: string): string {
  const normalized = (locale || 'uz-Latn') as SupportedLocale;
  if (normalized === 'uz-Cyrl') return copy['uz-Cyrl'];
  if (normalized === 'ru') return copy.ru;
  if (normalized === 'en') return copy.en;
  if (normalized === 'uz-Latn-new') return toNewUzbekAlphabet(copy['uz-Latn']);
  return copy['uz-Latn'];
}

const HUB_UI_COPY = {
  title: {
    'uz-Latn': 'Barcha boʻlimlar',
    'uz-Cyrl': 'Барча бўлимлар',
    ru: 'Все разделы',
    en: 'All Sections',
  },
  subtitle: {
    'uz-Latn': 'ASAKA ZIYO ekotizimidagi barcha xizmatlar, ilmiy materiallar va ibodat vositalari bir maskanda.',
    'uz-Cyrl': 'АСАКА ЗИЁ экотизимидаги барча хизматлар, илмий материаллар ва ибодат воситалари бир масканда.',
    ru: 'Все сервисы, научные материалы и инструменты поклонения экосистемы ASAKA ZIYO в одном месте.',
    en: 'Every service, scholarly resource, and worship tool in the ASAKA ZIYO ecosystem in one place.',
  },
  searchPlaceholder: {
    'uz-Latn': 'Boʻlim qidirish (masalan: Qurʼon, Hifz, Qibla, Maqolalar)...',
    'uz-Cyrl': 'Бўлим қидириш (масалан: Қуръон, Ҳифз, Қибла, Мақолалар)...',
    ru: 'Поиск раздела (например: Коран, Хифз, Кибла, Статьи)...',
    en: 'Search sections (e.g. Quran, Hifz, Qibla, Articles)...',
  },
  clearSearch: {
    'uz-Latn': 'Qidiruvni tozalash',
    'uz-Cyrl': 'Қидирувни тозалаш',
    ru: 'Очистить поиск',
    en: 'Clear search',
  },
  emptyTitle: {
    'uz-Latn': 'Hech qanday boʻlim topilmadi',
    'uz-Cyrl': 'Ҳеч қандай бўлим топилмади',
    ru: 'Разделы не найдены',
    en: 'No matching sections found',
  },
  emptyDesc: {
    'uz-Latn': 'Boshqa kalit soʻz kiriting yoki barcha boʻlimlar roʻyxatini koʻrish uchun qidiruvni tozalang.',
    'uz-Cyrl': 'Бошқа калит сўз киритинг ёки барча бўлимлар рўйхатини кўриш учун қидирувни тозаланг.',
    ru: 'Введите другой запрос или сбросьте поиск, чтобы увидеть все разделы.',
    en: 'Try another keyword or clear your search to browse every section.',
  },
  installPwaTitle: {
    'uz-Latn': 'Ilovani oʻrnatish (PWA)',
    'uz-Cyrl': 'Иловани ўрнатиш (PWA)',
    ru: 'Установить приложение (PWA)',
    en: 'Install App (PWA)',
  },
  installPwaDesc: {
    'uz-Latn': 'Oflayn rejim va tezkor kirish',
    'uz-Cyrl': 'Офлайн режим ва тезкор кириш',
    ru: 'Офлайн-режим и быстрый доступ',
    en: 'Offline access and native icon',
  },
  mosqueTvTitle: {
    'uz-Latn': 'Masjid Jamoat Ekrani',
    'uz-Cyrl': 'Масжид Жамоат Экрани',
    ru: 'Экран Мечети (TV)',
    en: 'Mosque Display Screen',
  },
  mosqueTvDesc: {
    'uz-Latn': 'Katta ekran uchun namoz tablosi',
    'uz-Cyrl': 'Катта экран учун намоз таблоси',
    ru: 'Табло времени намаза для ТВ',
    en: 'Full-screen prayer timetable',
  },
  totalSectionsLabel: {
    'uz-Latn': 'boʻlim',
    'uz-Cyrl': 'бўлим',
    ru: 'разд.',
    en: 'sections',
  },
};

const CATEGORIES: { id: HubCategoryId; label: LocalizedCopy }[] = [
  {
    id: 'all',
    label: { 'uz-Latn': 'Barchasi', 'uz-Cyrl': 'Барчаси', ru: 'Все', en: 'All' },
  },
  {
    id: 'primary',
    label: { 'uz-Latn': 'Asosiy', 'uz-Cyrl': 'Асосий', ru: 'Основное', en: 'Core' },
  },
  {
    id: 'quran_ilm',
    label: { 'uz-Latn': 'Qurʼon va Ilm', 'uz-Cyrl': 'Қуръон ва Илм', ru: 'Коран и Знания', en: 'Quran & Learning' },
  },
  {
    id: 'worship',
    label: { 'uz-Latn': 'Ibodat va Vaqt', 'uz-Cyrl': 'Ибодат ва Вақт', ru: 'Поклонение и Время', en: 'Worship & Time' },
  },
  {
    id: 'media',
    label: { 'uz-Latn': 'Medialar', 'uz-Cyrl': 'Медиалар', ru: 'Медиа и Статьи', en: 'Media Portal' },
  },
  {
    id: 'community',
    label: { 'uz-Latn': 'Hamjamiyat va AI', 'uz-Cyrl': 'Ҳамжамият ва АИ', ru: 'Община и ИИ', en: 'Community & AI' },
  },
  {
    id: 'personal',
    label: { 'uz-Latn': 'Shaxsiy', 'uz-Cyrl': 'Шахсий', ru: 'Личное', en: 'Personal' },
  },
];

export const AllSectionsHubView: React.FC<AllSectionsHubViewProps> = ({
  onNavigatePath,
  onOpenInstallModal,
  onOpenTvMode,
  unreadNotificationsCount = 0,
  unreadMessagesCount = 0,
  favoritesCount = 0,
}) => {
  const { i18n } = useTranslation('navigation');
  const prefersReduced = useReducedMotion();
  const locale = i18n.language || 'uz-Latn';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HubCategoryId>('all');
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminAuthenticated());

  useEffect(() => {
    const refreshAuth = () => setIsAdmin(isAdminAuthenticated());
    refreshAuth();
    window.addEventListener('storage', refreshAuth);
    window.addEventListener('focus', refreshAuth);
    window.addEventListener('asaka-admin-auth-changed', refreshAuth);
    window.addEventListener('asaka-unified-auth-changed', refreshAuth);
    return () => {
      window.removeEventListener('storage', refreshAuth);
      window.removeEventListener('focus', refreshAuth);
      window.removeEventListener('asaka-admin-auth-changed', refreshAuth);
      window.removeEventListener('asaka-unified-auth-changed', refreshAuth);
    };
  }, []);

  const allItems: HubSectionItem[] = useMemo(
    () => [
      // 1. ASOSIY
      {
        id: 'home',
        path: '/',
        category: 'primary',
        title: { 'uz-Latn': 'Bosh sahifa', 'uz-Cyrl': 'Бош саҳифа', ru: 'Главная', en: 'Home' },
        description: {
          'uz-Latn': 'Asaka namoz vaqtlari, kun oyati va tezkor xizmatlar',
          'uz-Cyrl': 'Асака намоз вақтлари, кун ояти ва тезкор хизматлар',
          ru: 'Время намаза в Асаке, аят дня и быстрые сервисы',
          en: 'Asaka prayer times, daily verse, and quick services',
        },
        keywords: 'home bosh sahifa asosiy main dashboard',
        icon: <Home className="w-5 h-5" />,
      },
      {
        id: 'search',
        path: '/search',
        category: 'primary',
        title: { 'uz-Latn': 'Global Qidiruv', 'uz-Cyrl': 'Глобал Қидирув', ru: 'Глобальный поиск', en: 'Global Search' },
        description: {
          'uz-Latn': 'Qurʼon, hadis, maqola va barcha boʻlimlar boʻyicha izlash',
          'uz-Cyrl': 'Қуръон, ҳадис, мақола ва барча бўлимлар бўйича излаш',
          ru: 'Поиск по Корану, хадисам, статьям и разделам',
          en: 'Search across Quran, hadith, articles, and modules',
        },
        keywords: 'search qidiruv izlash find',
        icon: <Search className="w-5 h-5" />,
      },
      {
        id: 'daily_archive',
        path: '/daily-archive',
        category: 'primary',
        title: { 'uz-Latn': 'Kunlik Arxiv', 'uz-Cyrl': 'Кунлик Архив', ru: 'Ежедневный архив', en: 'Daily Archive' },
        description: {
          'uz-Latn': 'Oʻtgan kunlarning oyat, hadis va hikmatlari jamlanmasi',
          'uz-Cyrl': 'Ўтган кунларнинг оят, ҳадис ва ҳикматлари жамланмаси',
          ru: 'Архив аятов, хадисов и наставлений прошлых дней',
          en: 'Archive of previous daily verses, hadiths, and reflections',
        },
        keywords: 'daily archive kunlik arxiv hikmat',
        icon: <Archive className="w-5 h-5" />,
      },
      {
        id: 'premium',
        path: '/premium',
        category: 'primary',
        title: { 'uz-Latn': 'Premium & Tanlov', 'uz-Cyrl': 'Премиум ва Танлов', ru: 'Премиум и Конкурс', en: 'Premium & Contest' },
        description: {
          'uz-Latn': 'Maxsus imkoniyatlar, obuna rejalari va sovrinli tanlovlar',
          'uz-Cyrl': 'Махсус имкониятлар, обуна режалари ва совринли танловлар',
          ru: 'Особые возможности, подписка и конкурсы',
          en: 'Exclusive features, plans, and knowledge contests',
        },
        keywords: 'premium obuna tanlov subscription',
        icon: <Crown className="w-5 h-5" />,
        accent: 'gold',
      },
      {
        id: 'ziyo_life',
        path: '/ziyo',
        category: 'primary',
        title: {
          'uz-Latn': 'ZIYO Raqamli Hayot',
          'uz-Cyrl': 'ЗИЁ Рақамли Ҳаёт',
          ru: 'ZIYO Цифровая жизнь',
          en: 'ZIYO Digital Life',
        },
        description: {
          'uz-Latn': 'Booking, Languages, Mahalla, Volunteer, Kids, Finance va AES-256 Vault',
          'uz-Cyrl': 'Booking, Languages, Mahalla, Volunteer, Kids, Finance ва AES-256 Vault',
          ru: 'Запись, языки, махалля, волонтёры, детям, бюджет и сейф',
          en: 'Booking, Languages, Mahalla, Volunteer, Kids, Finance & Encrypted Vault',
        },
        keywords: 'ziyo booking languages mahalla volunteer kids finance vault qr superapp',
        icon: <LayoutGrid className="w-5 h-5" />,
        accent: 'emerald',
      },

      // 2. QUR'ON VA ILM
      {
        id: 'quran',
        path: '/quran',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Qurʼoni Karim', 'uz-Cyrl': 'Қуръони Карим', ru: 'Священный Коран', en: 'Holy Quran' },
        description: {
          'uz-Latn': '114 sura Usmoniy matni, oʻzbekcha tarjima va tafsir',
          'uz-Cyrl': '114 сура Усмоний матни, ўзбекча таржима ва тафсир',
          ru: '114 сур, арабский текст, перевод смыслов и тафсир',
          en: 'All 114 surahs with Uthmani script, translation, and tafsir',
        },
        keywords: 'quran quron sura oyat tafsir mushaf',
        icon: <BookOpen className="w-5 h-5" />,
      },
      {
        id: 'quran_audio',
        path: '/quran/audio',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Qurʼon Audio MP3', 'uz-Cyrl': 'Қуръон Аудио MP3', ru: 'Аудио Коран MP3', en: 'Quran Audio MP3' },
        description: {
          'uz-Latn': 'Mashhur qorilar tilovatlari va oflayn tinglash',
          'uz-Cyrl': 'Машҳур қорилар тиловатлари ва офлайн тинглаш',
          ru: 'Чтение известных чтецов и прослушивание офлайн',
          en: 'Recitations by renowned qaris with offline listening',
        },
        keywords: 'quran audio mp3 qori tilovat recitation',
        icon: <Headphones className="w-5 h-5" />,
      },
      {
        id: 'hifz',
        path: '/hifz',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Hifz va Murojaʼa', 'uz-Cyrl': 'Ҳифз ва Мурожаъа', ru: 'Хифз и Повторение', en: 'Hifz & Review' },
        description: {
          'uz-Latn': 'Tizimli yodlash, takrorlash va istiqomat kuzatuvi',
          'uz-Cyrl': 'Тизимли ёдлаш, такрорлаш ва истиқомат кузатуви',
          ru: 'Системное заучивание Корана и график повторений',
          en: 'Spaced-repetition Quran memorization and daily streaks',
        },
        keywords: 'hifz istiqomat yodlash memorization murojaa',
        icon: <Flame className="w-5 h-5" />,
      },
      {
        id: 'academy',
        path: '/academy',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Tajvid Akademiyasi', 'uz-Cyrl': 'Тажвид Академияси', ru: 'Академия Таджвида', en: 'Tajweed Academy' },
        description: {
          'uz-Latn': 'Harflar maxraji, tajvid qoidalari va interaktiv darslar',
          'uz-Cyrl': 'Ҳарфлар махражи, тажвид қоидалари ва интерактив дарслар',
          ru: 'Правила таджвида, махрадж букв и уроки',
          en: 'Tajweed rules, letter articulation, and structured lessons',
        },
        keywords: 'academy tajvid tajweed arab harf maxraj',
        icon: <GraduationCap className="w-5 h-5" />,
      },
      {
        id: 'khatm_planner',
        path: '/khatm-planner',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Xatm Rejasi', 'uz-Cyrl': 'Хатм Режаси', ru: 'План Хатма', en: 'Khatm Planner' },
        description: {
          'uz-Latn': '30 juz Qurʼon xatmini kunlik tartibda rejalashtirish',
          'uz-Cyrl': '30 жуз Қуръон хатмини кунлик тартибда режалаштириш',
          ru: 'Планировщик полного прочтения 30 джузов Корана',
          en: 'Schedule and track a complete 30-juz Quran reading plan',
        },
        keywords: 'khatm xatm juz reja planner',
        icon: <BookMarked className="w-5 h-5" />,
      },
      {
        id: 'quran_quiz',
        path: '/quran-quiz',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Qurʼon Audio Viktorinasi', 'uz-Cyrl': 'Қуръон Аудио Викторинаси', ru: 'Аудио-викторина Корана', en: 'Quran Audio Quiz' },
        description: {
          'uz-Latn': 'Tilovatni tinglab sura va oyatni topish mashqlari',
          'uz-Cyrl': 'Тиловатни тинглаб сура ва оятни топиш машқлари',
          ru: 'Угадывание сур и аятов по аудио-чтению',
          en: 'Identify surahs and verses from audio recitations',
        },
        keywords: 'quran quiz viktorina audio test',
        icon: <ListChecks className="w-5 h-5" />,
      },
      {
        id: 'quiz',
        path: '/quiz',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Dars va Testlar', 'uz-Cyrl': 'Дарс ва Тестлар', ru: 'Викторина и Тесты', en: 'Knowledge Quizzes' },
        description: {
          'uz-Latn': 'Aqoid, fiqh, siyrat va hadis boʻyicha bilim sinovi',
          'uz-Cyrl': 'Ақоид, фиқҳ, сийрат ва ҳадис бўйича билим синови',
          ru: 'Интерактивные тесты по истории, фикху и хадисам',
          en: 'Interactive quizzes on fiqh, seerah, and Islamic history',
        },
        keywords: 'quiz test viktorina bilim savol javob',
        icon: <Award className="w-5 h-5" />,
      },
      {
        id: 'library',
        path: '/library',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Raqamli Kutubxona', 'uz-Cyrl': 'Рақамли Кутубхона', ru: 'Цифровая библиотека', en: 'Digital Library' },
        description: {
          'uz-Latn': 'Moʻtabar kitoblar, risolalar va maʼrifiy qoʻllanmalar',
          'uz-Cyrl': 'Мўътабар китоблар, рисолалар ва маърифий қўлланмалар',
          ru: 'Достоверные книги, трактаты и учебные пособия',
          en: 'Authentic books, treatises, and educational guides',
        },
        keywords: 'library kutubxona kitoblar books',
        icon: <Library className="w-5 h-5" />,
      },
      {
        id: 'scholars',
        path: '/scholars',
        category: 'quran_ilm',
        title: { 'uz-Latn': 'Ulamolar va Qorilar', 'uz-Cyrl': 'Уламолар ва Қорилар', ru: 'Учёные и Чтецы', en: 'Scholars & Qaris' },
        description: {
          'uz-Latn': 'Movarounnahr allomalari hayoti va ilmiy merosi',
          'uz-Cyrl': 'Мовароуннаҳр алломалари ҳаёти ва илмий мероси',
          ru: 'Биографии и наследие великих учёных Мавераннахра',
          en: 'Lives and scholarly legacy of Transoxiana scholars',
        },
        keywords: 'scholars ulamolar allomalar qorilar buxoriy',
        icon: <Users className="w-5 h-5" />,
      },

      // 3. IBODAT VA VAQT
      {
        id: 'prayer',
        path: '/prayer-times',
        category: 'worship',
        title: { 'uz-Latn': 'Namoz Vaqtlari', 'uz-Cyrl': 'Намоз Вақтлари', ru: 'Время намаза', en: 'Prayer Times' },
        description: {
          'uz-Latn': 'Asaka va barcha hududlar uchun aniq 8 mahal jadval',
          'uz-Cyrl': 'Асака ва барча ҳудудлар учун аниқ 8 маҳал жадвал',
          ru: 'Точное расписание намазов для Асаки и регионов',
          en: 'Verified daily prayer timetable for Asaka and regions',
        },
        keywords: 'prayer namoz bomdod peshin asr shom xufton vaqt',
        icon: <Clock className="w-5 h-5" />,
      },
      {
        id: 'reminders',
        path: '/reminders',
        category: 'worship',
        title: { 'uz-Latn': 'Azon va Eslatmalar', 'uz-Cyrl': 'Азон ва Эслатмалар', ru: 'Азан и Напоминания', en: 'Adhan & Alerts' },
        description: {
          'uz-Latn': 'Namoz oldi ogohlantirishlari va azon ovozini sozlash',
          'uz-Cyrl': 'Намоз олди огоҳлантиришлари ва азон овозини созлаш',
          ru: 'Настройка азана и предварительных уведомлений',
          en: 'Configure adhan recitations and pre-prayer alerts',
        },
        keywords: 'reminders azon adhan eslatma bildirishnoma',
        icon: <BellRing className="w-5 h-5" />,
      },
      {
        id: 'prayer_journal',
        path: '/prayer-journal',
        category: 'worship',
        title: { 'uz-Latn': 'Namoz Kundaligi', 'uz-Cyrl': 'Намоз Кундалиги', ru: 'Дневник намаза', en: 'Prayer Journal' },
        description: {
          'uz-Latn': 'Kundalik farz va nafl ibodatlarni shaxsiy kuzatish',
          'uz-Cyrl': 'Кундалик фарз ва нафл ибодатларни шахсий кузатиш',
          ru: 'Личный трекер обязательных и дополнительных молитв',
          en: 'Track daily obligatory and voluntary prayers',
        },
        keywords: 'prayer journal namoz kundalik tracker',
        icon: <CalendarCheck className="w-5 h-5" />,
      },
      {
        id: 'dhikr',
        path: '/dhikr',
        category: 'worship',
        title: { 'uz-Latn': 'Zikr va Tasbeh', 'uz-Cyrl': 'Зикр ва Тасбеҳ', ru: 'Зикры и Тасбих', en: 'Dhikr & Tasbih' },
        description: {
          'uz-Latn': 'Tonggi va kechki zikrlar hamda raqamli tasbeh sanagichi',
          'uz-Cyrl': 'Тонгги ва кечки зикрлар ҳамда рақамли тасбеҳ санагичи',
          ru: 'Утренние и вечерние зикры, электронный тасбих',
          en: 'Morning and evening adhkar with tactile digital tasbih',
        },
        keywords: 'dhikr zikr tasbeh tasbih subhanallah',
        icon: <Sparkles className="w-5 h-5" />,
      },
      {
        id: 'dua',
        path: '/dua',
        category: 'worship',
        title: { 'uz-Latn': 'Duolar Toʻplami', 'uz-Cyrl': 'Дуолар Тўплами', ru: 'Сборник Дуа', en: 'Dua Collection' },
        description: {
          'uz-Latn': 'Qurʼon va sahih sunnatdan saralangan kundalik duolar',
          'uz-Cyrl': 'Қуръон ва саҳиҳ суннатдан сараланган кундалик дуолар',
          ru: 'Избранные дуа из Корана и достоверной Сунны',
          en: 'Authentic supplications from the Quran and Sunnah',
        },
        keywords: 'dua duo duolar supplication',
        icon: <HandHeart className="w-5 h-5" />,
      },
      {
        id: 'hadith',
        path: '/hadith',
        category: 'worship',
        title: { 'uz-Latn': 'Sahih Hadislar', 'uz-Cyrl': 'Саҳиҳ Ҳадислар', ru: 'Достоверные Хадисы', en: 'Authentic Hadith' },
        description: {
          'uz-Latn': 'Imom Buxoriy va Muslim toʻplamlaridan arabcha matn va sharh',
          'uz-Cyrl': 'Имом Бухорий ва Муслим тўпламларидан арабча матн ва шарҳ',
          ru: 'Хадисы из сводов Бухари и Муслима с пояснениями',
          en: 'Verified hadiths from Bukhari and Muslim with commentary',
        },
        keywords: 'hadith hadis buxoriy muslim sunnat',
        icon: <ScrollText className="w-5 h-5" />,
      },
      {
        id: 'calendar',
        path: '/calendar',
        category: 'worship',
        title: { 'uz-Latn': 'Hijriy Taqvim', 'uz-Cyrl': 'Ҳижрий Тақвим', ru: 'Хиджри календарь', en: 'Hijri Calendar' },
        description: {
          'uz-Latn': 'Hijriy va milodiy sanalar, muborak kechalar va oylar',
          'uz-Cyrl': 'Ҳижрий ва милодий саналар, муборак кечалар ва ойлар',
          ru: 'Соответствие дат по Хиджре и памятные исламские дни',
          en: 'Hijri-Gregorian calendar and blessed Islamic dates',
        },
        keywords: 'calendar taqvim hijriy ramazon hayit',
        icon: <Calendar className="w-5 h-5" />,
      },
      {
        id: 'fasting',
        path: '/fasting',
        category: 'worship',
        title: { 'uz-Latn': 'Roʻza Yordamchisi', 'uz-Cyrl': 'Рўза Ёрдамчиси', ru: 'Помощник поста', en: 'Fasting Guide' },
        description: {
          'uz-Latn': 'Saharlik, iftorlik vaqtlari, niyat va roʻza duolari',
          'uz-Cyrl': 'Саҳарлик, ифторлик вақтлари, ният ва рўза дуолари',
          ru: 'Время сухура и ифтара, намерение и дуа поста',
          en: 'Suhoor and iftar schedule, intentions, and fasting duas',
        },
        keywords: 'fasting roza ramazon saharlik iftorlik',
        icon: <Moon className="w-5 h-5" />,
      },
      {
        id: 'mosques',
        path: '/mosques',
        category: 'worship',
        title: { 'uz-Latn': 'Masjidlar va Qibla', 'uz-Cyrl': 'Масжидлар ва Қибла', ru: 'Мечети и Кибла', en: 'Mosques & Qibla' },
        description: {
          'uz-Latn': 'Asaka masjidlari katalogi, juma vaqti va Qibla kompasi',
          'uz-Cyrl': 'Асака масжидлари каталоги, жума вақти ва Қибла компаси',
          ru: 'Каталог мечетей Асаки, время Джума и компас Киблы',
          en: 'Asaka mosque directory, Jummah times, and Qibla compass',
        },
        keywords: 'mosques masjid qibla kompas manzil',
        icon: <MapPin className="w-5 h-5" />,
      },
      {
        id: 'masjid_tv',
        path: '/masjid-tv',
        category: 'worship',
        title: { 'uz-Latn': 'Masjid TV Tablosi', 'uz-Cyrl': 'Масжид ТВ Таблоси', ru: 'ТВ-табло мечети', en: 'Masjid TV Board' },
        description: {
          'uz-Latn': 'Masjid ekranlari uchun toʻliq ekranli jonli namoz tablosi',
          'uz-Cyrl': 'Масжид экранлари учун тўлиқ экранли жонли намоз таблоси',
          ru: 'Полноэкранное табло расписания для мониторов мечети',
          en: 'Full-screen live prayer display for mosque screens',
        },
        keywords: 'masjid tv display tablo ekran',
        icon: <Tv className="w-5 h-5" />,
      },

      // 4. MEDIALAR VA NASHRLAR
      {
        id: 'media',
        path: '/media',
        category: 'media',
        title: { 'uz-Latn': 'Media Markazi', 'uz-Cyrl': 'Медиа Маркази', ru: 'Медиа-центр', en: 'Media Center' },
        description: {
          'uz-Latn': 'ASAKA ZIYO rasmiy media portali — barcha nashrlar',
          'uz-Cyrl': 'АСАКА ЗИЁ расмий медиа портали — барча нашрлар',
          ru: 'Официальный медиа-портал ASAKA ZIYO',
          en: 'Official ASAKA ZIYO editorial and multimedia portal',
        },
        keywords: 'media portal markaz editorial',
        icon: <Newspaper className="w-5 h-5" />,
      },
      {
        id: 'media_articles',
        path: '/media/articles',
        category: 'media',
        title: { 'uz-Latn': 'Maqolalar', 'uz-Cyrl': 'Мақолалар', ru: 'Статьи', en: 'Articles' },
        description: {
          'uz-Latn': 'Tahririy ilmiy-maʼrifiy maqolalar va sharhlar',
          'uz-Cyrl': 'Таҳририй илмий-маърифий мақолалар ва шарҳлар',
          ru: 'Аналитические и просветительские статьи редакции',
          en: 'Editorial essays, research pieces, and reflections',
        },
        keywords: 'articles maqolalar maqola editorial',
        icon: <FileText className="w-5 h-5" />,
      },
      {
        id: 'media_news',
        path: '/media/news',
        category: 'media',
        title: { 'uz-Latn': 'Yangiliklar', 'uz-Cyrl': 'Янгиликлар', ru: 'Новости', en: 'News' },
        description: {
          'uz-Latn': 'Asaka va Oʻzbekiston diniy-maʼrifiy hayotidan rasmiy xabarlar',
          'uz-Cyrl': 'Асака ва Ўзбекистон диний-маърифий ҳаётидан расмий хабарлар',
          ru: 'Официальные новости религиозной и общественной жизни',
          en: 'Verified regional and community news updates',
        },
        keywords: 'news yangiliklar xabarlar',
        icon: <Radio className="w-5 h-5" />,
      },
      {
        id: 'media_audio',
        path: '/media/audio',
        category: 'media',
        title: { 'uz-Latn': 'Audio Markazi', 'uz-Cyrl': 'Аудио Маркази', ru: 'Аудио-центр', en: 'Audio Hub' },
        description: {
          'uz-Latn': 'Maʼruzalar, suhbatlar, tilovatlar va podkastlar',
          'uz-Cyrl': 'Маърузалар, суҳбатлар, тиловатлар ва подкастлар',
          ru: 'Лекции, беседы, проповеди и подкасты',
          en: 'Lectures, sermons, talks, and audio podcasts',
        },
        keywords: 'audio maruza suhbat podkast',
        icon: <Headphones className="w-5 h-5" />,
      },
      {
        id: 'media_reels',
        path: '/media/reels',
        category: 'media',
        title: { 'uz-Latn': 'Reels Videolar', 'uz-Cyrl': 'Reels Видеолар', ru: 'Reels и Видео', en: 'Reels & Shorts' },
        description: {
          'uz-Latn': 'Maʼrifiy qisqa videolar va masjid hayotidan lavhalar',
          'uz-Cyrl': 'Маърифий қисқа видеолар ва масжид ҳаётидан лавҳалар',
          ru: 'Короткие просветительские видео и сюжеты',
          en: 'Short vertical educational videos and clips',
        },
        keywords: 'reels video qisqa lavha shorts',
        icon: <Film className="w-5 h-5" />,
      },
      {
        id: 'media_gallery',
        path: '/media/gallery',
        category: 'media',
        title: { 'uz-Latn': 'Foto Galereya', 'uz-Cyrl': 'Фото Галерея', ru: 'Фотогалерея', en: 'Photo Gallery' },
        description: {
          'uz-Latn': 'Foto-hikoyalar, masjid meʼmorchiligi va tadbir lavhalari',
          'uz-Cyrl': 'Фото-ҳикоялар, масжид меъморчилиги ва тадбир лавҳалари',
          ru: 'Фоторепортажи, архитектура мечетей и события',
          en: 'Photo stories, mosque architecture, and event albums',
        },
        keywords: 'gallery foto rasm galereya photo',
        icon: <Images className="w-5 h-5" />,
      },
      {
        id: 'media_announcements',
        path: '/media/announcements',
        category: 'media',
        title: { 'uz-Latn': 'Rasmiy Eʼlonlar', 'uz-Cyrl': 'Расмий Эълонлар', ru: 'Объявления', en: 'Announcements' },
        description: {
          'uz-Latn': 'Masjid eʼlonlari, juma xabarlari va muhim eslatmalar',
          'uz-Cyrl': 'Масжид эълонлари, жума хабарлари ва муҳим эслатмалар',
          ru: 'Официальные объявления мечети и общины',
          en: 'Official mosque announcements and community notices',
        },
        keywords: 'announcements elonlar elon xabar',
        icon: <Megaphone className="w-5 h-5" />,
      },
      {
        id: 'media_events',
        path: '/media/events',
        category: 'media',
        title: { 'uz-Latn': 'Tadbirlar', 'uz-Cyrl': 'Тадбирлар', ru: 'События', en: 'Events' },
        description: {
          'uz-Latn': 'Ilmiy-maʼrifiy uchrashuvlar, kurslar va anjumanlar',
          'uz-Cyrl': 'Илмий-маърифий учрашувлар, курслар ва анжуманлар',
          ru: 'Встречи, образовательные курсы и мероприятия',
          en: 'Seminars, courses, and community gatherings',
        },
        keywords: 'events tadbirlar anjuman kurs uchrashuv',
        icon: <CalendarDays className="w-5 h-5" />,
      },

      // 5. HAMJAMIYAT VA AI
      {
        id: 'community',
        path: '/community',
        category: 'community',
        title: { 'uz-Latn': 'Hamjamiyat', 'uz-Cyrl': 'Ҳамжамият', ru: 'Сообщество', en: 'Community' },
        description: {
          'uz-Latn': 'Chatlar, guruhlar, Stories, faollik reytingi, tadbirlar va AI Moderator',
          'uz-Cyrl': 'Чатлар, гуруҳлар, Stories, фаоллик рейтинги, тадбирлар ва AI Модератор',
          ru: 'Чаты, группы, Stories, рейтинг активности, события и ИИ-модератор',
          en: 'Live chats, groups, Stories, activity leaderboard, events, and AI Moderator',
        },
        keywords: 'community hamjamiyat chat guruh stories reyting tadbirlar dm',
        icon: <Users className="w-5 h-5" />,
        accent: 'emerald',
      },
      {
        id: 'ai_assistant',
        path: '/ai-assistant',
        category: 'community',
        title: { 'uz-Latn': 'AI Islomiy Ustoz', 'uz-Cyrl': 'АИ Исломий Устоз', ru: 'ИИ Наставник', en: 'AI Islamic Guide' },
        description: {
          'uz-Latn': 'Maʼrifiy savollar va platforma boʻyicha aqlli yordamchi',
          'uz-Cyrl': 'Маърифий саволлар ва платформа бўйича ақлли ёрдамчи',
          ru: 'Интеллектуальный помощник по знаниям и платформе',
          en: 'Smart educational guide for Islamic knowledge and navigation',
        },
        keywords: 'ai assistant ustoz yordamchi chat',
        icon: <Bot className="w-5 h-5" />,
      },
      {
        id: 'ask_imam',
        path: '/ask-imam',
        category: 'community',
        title: { 'uz-Latn': 'Imomga Savol', 'uz-Cyrl': 'Имомга Савол', ru: 'Вопрос Имаму', en: 'Ask the Imam' },
        description: {
          'uz-Latn': 'Diniy-maʼrifiy masalalar yuzasidan rasmiy murojaat',
          'uz-Cyrl': 'Диний-маърифий масалалар юзасидан расмий мурожаат',
          ru: 'Официальное обращение к имамам по вопросам религии',
          en: 'Submit questions directly to verified local imams',
        },
        keywords: 'ask imam imom savol fatvo javob',
        icon: <MessageCircleQuestion className="w-5 h-5" />,
      },
      {
        id: 'messages',
        path: '/messages',
        category: 'community',
        title: { 'uz-Latn': 'Xabarlar', 'uz-Cyrl': 'Хабарлар', ru: 'Сообщения', en: 'Messages' },
        description: {
          'uz-Latn': 'Rasmiy xabarlar kanali va murojaat javoblari',
          'uz-Cyrl': 'Расмий хабарлар канали ва мурожаат жавоблари',
          ru: 'Официальный канал сообщений и ответов',
          en: 'Official messages channel and inquiry replies',
        },
        keywords: 'messages xabarlar aloqa chat',
        icon: <MessageSquare className="w-5 h-5" />,
        badgeCount: unreadMessagesCount,
      },

      // 6. SHAXSIY
      {
        id: 'profile',
        path: '/profile',
        category: 'personal',
        title: { 'uz-Latn': 'Shaxsiy Profil', 'uz-Cyrl': 'Шахсий Профил', ru: 'Личный профиль', en: 'Personal Profile' },
        description: {
          'uz-Latn': 'Hisob maʼlumotlari, faollik va sinxronizatsiya',
          'uz-Cyrl': 'Ҳисоб маълумотлари, фаоллик ва синхронизация',
          ru: 'Данные аккаунта, статистика и синхронизация',
          en: 'Account details, activity summary, and cloud sync',
        },
        keywords: 'profile profil hisob account',
        icon: <User className="w-5 h-5" />,
      },
      {
        id: 'favorites',
        path: '/favorites',
        category: 'personal',
        title: { 'uz-Latn': 'Sevimlilar', 'uz-Cyrl': 'Севимлилар', ru: 'Избранное', en: 'Favorites' },
        description: {
          'uz-Latn': 'Saqlab qoʻyilgan oyat, hadis, duo va maqolalar',
          'uz-Cyrl': 'Сақлаб қўйилган оят, ҳадис, дуо ва мақолалар',
          ru: 'Сохранённые аяты, хадисы, дуа и статьи',
          en: 'Your saved verses, hadiths, duas, and articles',
        },
        keywords: 'favorites sevimlilar saqlangan bookmarks',
        icon: <Bookmark className="w-5 h-5" />,
        badgeCount: favoritesCount > 0 ? favoritesCount : undefined,
      },
      {
        id: 'achievements',
        path: '/achievements',
        category: 'personal',
        title: { 'uz-Latn': 'Yutuqlar', 'uz-Cyrl': 'Ютуқлар', ru: 'Достижения', en: 'Achievements' },
        description: {
          'uz-Latn': 'Oʻqish, hifz va ibodat intizomidagi natijalaringiz',
          'uz-Cyrl': 'Ўқиш, ҳифз ва ибодат интизомидаги натижаларингиз',
          ru: 'Ваш прогресс в чтении, хифзе и регулярности',
          en: 'Milestones across reading, hifz, and daily habits',
        },
        keywords: 'achievements yutuqlar progress nishon',
        icon: <Trophy className="w-5 h-5" />,
      },
      {
        id: 'notifications',
        path: '/notifications',
        category: 'personal',
        title: { 'uz-Latn': 'Bildirishnomalar', 'uz-Cyrl': 'Билдиришномалар', ru: 'Уведомления', en: 'Notifications' },
        description: {
          'uz-Latn': 'Namoz eslatmalari va rasmiy tizim xabarnomalari',
          'uz-Cyrl': 'Намоз эслатмалари ва расмий тизим хабарномалари',
          ru: 'Напоминания о намазе и системные оповещения',
          en: 'Prayer reminders and official platform alerts',
        },
        keywords: 'notifications bildirishnomalar alerts',
        icon: <Bell className="w-5 h-5" />,
        badgeCount: unreadNotificationsCount,
      },
      {
        id: 'settings',
        path: '/settings',
        category: 'personal',
        title: { 'uz-Latn': 'Sozlamalar', 'uz-Cyrl': 'Созламалар', ru: 'Настройки', en: 'Settings' },
        description: {
          'uz-Latn': '5 til, yorugʻ/qorongʻi mavzu, shrift va oflayn kesh',
          'uz-Cyrl': '5 тил, ёруғ/қоронғи мавзу, шрифт ва офлайн кеш',
          ru: '5 языков, светлая/тёмная тема, шрифты и кэш',
          en: '5 languages, light/dark theme, typography, and offline cache',
        },
        keywords: 'settings sozlamalar til mavzu theme dark light',
        icon: <Settings className="w-5 h-5" />,
      },
      // Strict RBAC: Ma'muriyat console is ONLY rendered if authorized admin/staff session is authenticated
      {
        id: 'admin',
        path: '/admin',
        category: 'personal',
        title: { 'uz-Latn': 'Maʼmuriyat', 'uz-Cyrl': 'Маъмурият', ru: 'Администрация', en: 'Administration' },
        description: {
          'uz-Latn': 'Tahririyat CMS, media yuklash, hamjamiyat va tizim boshqaruvi',
          'uz-Cyrl': 'Таҳририят CMS, медиа юклаш, ҳамжамият ва тизим бошқаруви',
          ru: 'Редакционная CMS, управление медиа, сообществом и системой',
          en: 'Editorial CMS, media uploads, community & system administration',
        },
        keywords: 'admin mamuriyat maʼmuriyat boshqaruv cms',
        icon: <Shield className="w-5 h-5" />,
        accent: 'gold',
        adminOnly: true,
      },
    ],
    [favoritesCount, unreadMessagesCount, unreadNotificationsCount],
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (item.adminOnly && !isAdmin) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      const titleText = pickLocaleText(item.title, locale).toLowerCase();
      const descText = pickLocaleText(item.description, locale).toLowerCase();
      const uzTitle = item.title['uz-Latn'].toLowerCase();
      const cyrTitle = item.title['uz-Cyrl'].toLowerCase();
      return (
        titleText.includes(q) ||
        descText.includes(q) ||
        uzTitle.includes(q) ||
        cyrTitle.includes(q) ||
        item.keywords.includes(q)
      );
    });
  }, [allItems, isAdmin, locale, searchQuery, selectedCategory]);

  const groupedSections = useMemo(() => {
    const order: Exclude<HubCategoryId, 'all'>[] = [
      'primary',
      'quran_ilm',
      'worship',
      'media',
      'community',
      'personal',
    ];
    return order
      .map((catId) => {
        const catMeta = CATEGORIES.find((c) => c.id === catId)!;
        const items = visibleItems.filter((item) => item.category === catId);
        return {
          id: catId,
          label: pickLocaleText(catMeta.label, locale),
          items,
        };
      })
      .filter((group) => group.items.length > 0);
  }, [visibleItems, locale]);

  const handleOpen = (path: string) => {
    triggerTactileHaptic(8);
    onNavigatePath(path);
  };

  return (
    <section className="space-y-6 pb-8" aria-label={pickLocaleText(HUB_UI_COPY.title, locale)}>
      {/* IQRA x Leafora Sanctuary Header & Live Search Surface */}
      <div className="az-iqra-hero rounded-[28px] p-5 sm:p-7 text-[#F7F5EE] relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#E3CC93]">
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>ASAKA ZIYO · EKOTIZIM</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {pickLocaleText(HUB_UI_COPY.title, locale)}
            </h1>
            <p className="text-sm text-[#D1E3DC] max-w-2xl leading-relaxed">
              {pickLocaleText(HUB_UI_COPY.subtitle, locale)}
            </p>
          </div>
          <div className="az-iqra-glass-tile px-3.5 py-2 rounded-xl text-xs font-semibold text-[#E3CC93] font-mono-numbers shrink-0 self-start sm:self-end">
            {visibleItems.length} {pickLocaleText(HUB_UI_COPY.totalSectionsLabel, locale)}
          </div>
        </div>

        {/* Live Search Input */}
        <div className="relative z-10 mt-5">
          <Search className="w-4 h-4 text-[#C6DCD3] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={pickLocaleText(HUB_UI_COPY.searchPlaceholder, locale)}
            aria-label={pickLocaleText(HUB_UI_COPY.searchPlaceholder, locale)}
            className="w-full min-h-[48px] pl-11 pr-11 py-3 rounded-2xl bg-white/[0.1] border border-white/[0.16] backdrop-blur-md text-sm text-white placeholder-[#B8D0C7] focus:outline-none focus:ring-2 focus:ring-[#E3CC93]/55 focus:border-[#E3CC93] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={pickLocaleText(HUB_UI_COPY.clearSearch, locale)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#D1E3DC] hover:bg-white/[0.12] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs with Spring Indicator */}
        <div
          role="tablist"
          aria-label={pickLocaleText(HUB_UI_COPY.title, locale)}
          className="relative z-10 mt-4 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerTactileHaptic(6);
                  setSelectedCategory(cat.id);
                }}
                className={`relative shrink-0 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-[#051812]'
                    : 'text-[#D6E6E0] hover:text-white bg-white/[0.07] hover:bg-white/[0.13]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hub-category-active"
                    transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#E3CC93] shadow-sm"
                  />
                )}
                <span className="relative z-10">{pickLocaleText(cat.label, locale)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Utility Actions (PWA Install + Masjid TV) */}
      {!searchQuery.trim() && selectedCategory === 'all' && (onOpenInstallModal || onOpenTvMode) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {onOpenInstallModal && (
            <button
              type="button"
              onClick={() => {
                triggerTactileHaptic(8);
                onOpenInstallModal();
              }}
              className="group flex items-center justify-between gap-3 p-4 rounded-2xl az-iqra-hero text-[#F7F5EE] hover:brightness-105 transition-all cursor-pointer text-left min-h-[68px]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl az-iqra-glass-tile flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 text-[#E3CC93]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {pickLocaleText(HUB_UI_COPY.installPwaTitle, locale)}
                  </div>
                  <div className="text-xs text-[#C6DCD3] truncate">
                    {pickLocaleText(HUB_UI_COPY.installPwaDesc, locale)}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#E3CC93] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          {onOpenTvMode && (
            <button
              type="button"
              onClick={() => {
                triggerTactileHaptic(8);
                onOpenTvMode();
              }}
              className="group flex items-center justify-between gap-3 p-4 rounded-2xl az-leafora-panel hover:border-[#C8A85E]/50 transition-all cursor-pointer text-left min-h-[68px]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#C8A85E]/15 flex items-center justify-center shrink-0">
                  <Tv className="w-5 h-5 text-[#9A7A3A] dark:text-[#E3CC93]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#091813] dark:text-[#F7F5EE] truncate">
                    {pickLocaleText(HUB_UI_COPY.mosqueTvTitle, locale)}
                  </div>
                  <div className="text-xs text-[#526B62] dark:text-[#96ABA3] truncate">
                    {pickLocaleText(HUB_UI_COPY.mosqueTvDesc, locale)}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9A7A3A] dark:text-[#E3CC93] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
        </div>
      )}

      {/* Categorized Bento Directory */}
      {groupedSections.length === 0 ? (
        <div className="rounded-[24px] az-leafora-panel p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#064E3B]/8 dark:bg-white/[0.06] flex items-center justify-center text-[#064E3B] dark:text-[#C8A85E]">
            <Search className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-[#091813] dark:text-[#F7F4EC]">
            {pickLocaleText(HUB_UI_COPY.emptyTitle, locale)}
          </h2>
          <p className="text-xs text-[#526B62] dark:text-[#9AB0A7] max-w-md mx-auto">
            {pickLocaleText(HUB_UI_COPY.emptyDesc, locale)}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="mt-2 inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#040B08] text-xs font-semibold cursor-pointer"
          >
            {pickLocaleText(HUB_UI_COPY.clearSearch, locale)}
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {groupedSections.map((group) => (
            <div key={group.id} className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-[#064E3B] dark:text-[#C8A85E]">
                  {group.label}
                </h2>
                <span className="text-[11px] font-medium text-[#5F776F] dark:text-[#8FA69D] tabular-nums">
                  {group.items.length}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {group.items.map((item) => {
                  const isGold = item.accent === 'gold';
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                      onClick={() => handleOpen(item.path)}
                      className={`group relative flex items-center gap-3.5 p-4 min-h-[76px] rounded-[20px] text-left transition-[transform,border-color,box-shadow,background-color] duration-150 cursor-pointer ${
                        isGold
                          ? 'bg-[#C8A85E]/[0.1] dark:bg-[#C8A85E]/[0.08] border border-[#C8A85E]/35 hover:border-[#C8A85E]/65'
                          : 'az-leafora-panel hover:border-[#064E3B]/28 dark:hover:border-[#C8A85E]/38'
                      } hover:-translate-y-0.5`}
                    >
                      <div
                        className={`relative w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isGold
                            ? 'bg-[#C8A85E]/20 text-[#8F6D22] dark:text-[#E5C97B]'
                            : 'bg-[#F7F5EE] dark:bg-white/[0.06] text-[#9A7A3A] dark:text-[#D8BC78] border border-[#C8A85E]/25 group-hover:bg-[#064E3B] group-hover:text-[#F7F5EE] group-hover:border-[#064E3B] dark:group-hover:bg-[#C8A85E] dark:group-hover:text-[#040B08]'
                        }`}
                      >
                        {item.icon}
                        {item.badgeCount && item.badgeCount > 0 ? (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                            {item.badgeCount > 99 ? '99+' : item.badgeCount}
                          </span>
                        ) : null}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                          {pickLocaleText(item.title, locale)}
                        </div>
                        <div className="mt-0.5 text-xs text-[#526B62] dark:text-[#96ABA3] line-clamp-2 leading-snug">
                          {pickLocaleText(item.description, locale)}
                        </div>
                      </div>

                      <ChevronRight className="w-4 h-4 text-[#7D968D] dark:text-[#6E867D] shrink-0 group-hover:translate-x-0.5 group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-all" />
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
