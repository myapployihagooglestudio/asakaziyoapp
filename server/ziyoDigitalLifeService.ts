import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { CommunityIdentity } from './communityService';
import type {
  BookingCategory,
  BookingStatus,
  ClientPlatformKind,
  CrossPlatformActivityRecord,
  FinanceBudgetGoal,
  FinanceEntryType,
  FinanceSummary,
  FinanceTransaction,
  KidsAgeGroup,
  KidsParentalProfile,
  KidsStoryLesson,
  LanguageLesson,
  LanguageTrackId,
  MahallaPost,
  MahallaPostType,
  UserLanguageProgress,
  VaultCategory,
  VaultItemDecrypted,
  VaultItemMetadata,
  VolunteerCampaign,
  VolunteerCategory,
  VolunteerHoursLog,
  ZiyoAdminOverview,
  ZiyoAuditEntry,
  ZiyoBookingRecord,
  ZiyoBookingServiceOffering,
  ZiyoModuleToggleConfig,
  ZiyoPriorityModuleId,
  ZiyoQrVerifyResult,
} from '../src/types/ziyoDigitalLife';

interface StoredKidsParentalRecord {
  userId: string;
  childName: string;
  allowedAgeGroup: KidsAgeGroup;
  dailyLimitMinutes: number;
  pinSalt?: string;
  pinHash?: string;
  completedStoryIds: string[];
  totalStars: number;
  minutesUsedToday: number;
  lastUsageDate: string;
  updatedAt: string;
}

interface StoredVaultProfile {
  userId: string;
  verifierSalt: string;
  verifierHash: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredEncryptedVaultItem {
  id: string;
  userId: string;
  category: VaultCategory;
  title: string;
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  ciphertextBase64: string;
  sizeBytes: number;
  encryptionAlgorithm: 'aes-256-gcm';
  createdAt: string;
  updatedAt: string;
}

interface ZiyoStoreData {
  version: number;
  modules: ZiyoModuleToggleConfig[];
  bookingOfferings: ZiyoBookingServiceOffering[];
  bookings: ZiyoBookingRecord[];
  languageLessons: LanguageLesson[];
  languageProgress: Record<string, UserLanguageProgress>;
  mahallaPosts: MahallaPost[];
  volunteerCampaigns: VolunteerCampaign[];
  volunteerHours: VolunteerHoursLog[];
  kidsStories: KidsStoryLesson[];
  kidsProfiles: Record<string, StoredKidsParentalRecord>;
  financeTransactions: FinanceTransaction[];
  financeBudgets: FinanceBudgetGoal[];
  vaultProfiles: Record<string, StoredVaultProfile>;
  vaultItems: StoredEncryptedVaultItem[];
  activities: CrossPlatformActivityRecord[];
  auditLogs: ZiyoAuditEntry[];
  updatedAt: string;
}

export interface ZiyoDigitalLifeServiceDeps {
  dataDir?: string;
  writeFirestoreDoc?: (
    collectionName: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string }>;
}

const PRIORITY_MODULE_IDS: ZiyoPriorityModuleId[] = [
  'booking',
  'languages',
  'mahalla',
  'volunteer',
  'kids',
  'finance',
  'vault',
];

const DEFAULT_BOOKING_OFFERINGS: ZiyoBookingServiceOffering[] = [
  {
    id: 'svc-imam-consult',
    category: 'imam_consultation',
    titleUz: 'Imom-xatib bilan shaxsiy maslahat',
    titleRu: 'Личная консультация с имамом',
    titleEn: 'Private Consultation with Imam',
    specialistName: 'MuhammadSolih Hoji Jome Masjidi Imom-xatibi',
    location: 'Asaka shahri, MuhammadSolih Hoji Jome Masjidi',
    durationMinutes: 30,
    availableSlots: ['09:30', '10:30', '11:30', '14:30', '15:30', '16:30'],
    active: true,
  },
  {
    id: 'svc-nikah-office',
    category: 'nikah_ceremony',
    titleUz: 'Nikoh va oilaviy marosim qabuli',
    titleRu: 'Запись на никах и семейные обряды',
    titleEn: 'Nikah & Family Ceremony Booking',
    specialistName: 'Asaka Jome Masjidi Nikoh Boʻlimi',
    location: 'Asaka shahri, Jome Masjidi Qabulxonasi',
    durationMinutes: 45,
    availableSlots: ['10:00', '11:00', '14:00', '15:00', '16:00'],
    active: true,
  },
  {
    id: 'svc-tajwid-mentor',
    category: 'tajwid_lesson',
    titleUz: 'Tajvid va Qurʼon qiroati suhbati',
    titleRu: 'Встреча с преподавателем таджвида',
    titleEn: 'Tajwid & Recitation Mentor Session',
    specialistName: 'Qori va Tajvid Ustozi',
    location: 'Asaka Ziyo Ilm Markazi / Onlayn',
    durationMinutes: 40,
    availableSlots: ['09:00', '10:00', '14:00', '16:00', '18:00'],
    active: true,
  },
  {
    id: 'svc-family-counsel',
    category: 'family_counseling',
    titleUz: 'Oila va maʼnaviy tarbiya maslahati',
    titleRu: 'Семейная и духовная консультация',
    titleEn: 'Family & Spiritual Counseling',
    specialistName: 'Maʼnaviyat va Oila Mutaxassisi',
    location: 'Asaka Ziyo Maslahat Markazi',
    durationMinutes: 45,
    availableSlots: ['10:00', '11:30', '14:30', '16:30'],
    active: true,
  },
];

const DEFAULT_LANGUAGE_LESSONS: LanguageLesson[] = [
  {
    id: 'lang-ar-01',
    trackId: 'arabic_basics',
    level: 'beginner',
    titleUz: 'Arab tili: Kundalik salomlashish va odob iboralari',
    titleRu: 'Арабский язык: Приветствия и выражения вежливости',
    titleEn: 'Arabic Basics: Daily Greetings & Etiquette',
    durationMinutes: 8,
    xpReward: 40,
    cards: [
      {
        id: 'c-ar-1',
        term: 'السَّلَامُ عَلَيْكُمْ',
        transliteration: 'Assalamu alaykum',
        meaningUz: 'Sizga tinchlik va omonlik boʻlsin',
        meaningRu: 'Мир вам и благополучие',
        meaningEn: 'Peace be upon you',
        example: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
      },
      {
        id: 'c-ar-2',
        term: 'جَزَاكَ اللَّهُ خَيْرًا',
        transliteration: 'Jazakallohu xoyron',
        meaningUz: 'Alloh sizni yaxshilik bilan mukofotlasin',
        meaningRu: 'Да воздаст вам Аллах благом',
        meaningEn: 'May Allah reward you with goodness',
        example: 'شُكْرًا، جَزَاكَ اللَّهُ خَيْرًا',
      },
      {
        id: 'c-ar-3',
        term: 'بِسْمِ اللَّهِ',
        transliteration: 'Bismillah',
        meaningUz: 'Allohning nomi bilan',
        meaningRu: 'С именем Аллаха',
        meaningEn: 'In the name of Allah',
        example: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      },
    ],
    quiz: [
      {
        id: 'q-ar-1',
        promptUz: '«جَزَاكَ اللَّهُ خَيْرًا» iborasining maʼnosi nima?',
        promptRu: 'Что означает «جَزَاكَ اللَّهُ خَيْرًا»?',
        promptEn: 'What does «جَزَاكَ اللَّهُ خَيْرًا» mean?',
        options: [
          'Alloh sizni yaxshilik bilan mukofotlasin',
          'Xayrli tong',
          'Qayerga ketyapsiz?',
          'Xush kelibsiz',
        ],
        correctIndex: 0,
      },
      {
        id: 'q-ar-2',
        promptUz: 'Har bir xayrli ish qaysi ibora bilan boshlanadi?',
        promptRu: 'С какого выражения начинается благое дело?',
        promptEn: 'Which phrase begins every good action?',
        options: ['Ilal liqo', 'Bismillah', 'Sabahul xoyr', 'Afvan'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'lang-qv-01',
    trackId: 'quran_vocab',
    level: 'beginner',
    titleUz: 'Qurʼon lugʻati: Eng koʻp uchraydigan 4 ta asosiy kalima',
    titleRu: 'Словарь Корана: 4 ключевых слова',
    titleEn: 'Quranic Vocabulary: 4 High-Frequency Roots',
    durationMinutes: 10,
    xpReward: 50,
    cards: [
      {
        id: 'c-qv-1',
        term: 'رَحْمَةٌ',
        transliteration: 'Rahmatun',
        meaningUz: 'Rahmat, mehribonlik',
        meaningRu: 'Милость, милосердие',
        meaningEn: 'Mercy, compassion',
        example: 'وَرَحْمَتِي وَسِعَتْ كُلَّ شَيْءٍ',
      },
      {
        id: 'c-qv-2',
        term: 'هُدًى',
        transliteration: 'Hudan',
        meaningUz: 'Hidoyat, toʻgʻri yoʻl',
        meaningRu: 'Верное руководство',
        meaningEn: 'Guidance',
        example: 'هُدًى لِّلْمُتَّقِينَ',
      },
      {
        id: 'c-qv-3',
        term: 'صَبْرٌ',
        transliteration: 'Sabrun',
        meaningUz: 'Sabr, matonat',
        meaningRu: 'Терпение, стойкость',
        meaningEn: 'Patience, perseverance',
        example: 'إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
      },
      {
        id: 'c-qv-4',
        term: 'عِلْمٌ',
        transliteration: 'Ilmun',
        meaningUz: 'Ilm, bilim',
        meaningRu: 'Знание',
        meaningEn: 'Knowledge',
        example: 'رَبِّ زِدْنِي عِلْمًا',
      },
    ],
    quiz: [
      {
        id: 'q-qv-1',
        promptUz: '«هُدًى» kalimasi nimani anglatadi?',
        promptRu: 'Что означает слово «هُدًى»?',
        promptEn: 'What does «هُدًى» mean?',
        options: ['Hidoyat (toʻgʻri yoʻl)', 'Kecha', 'Safar', 'Bozor'],
        correctIndex: 0,
      },
      {
        id: 'q-qv-2',
        promptUz: '«رَبِّ زِدْنِي عِلْمًا» duosidagi «عِلْمًا» soʻzining maʼnosi?',
        promptRu: 'Значение слова «عِلْمًا» в дуа?',
        promptEn: 'Meaning of «عِلْمًا» in the dua?',
        options: ['Boylik', 'Ilm', 'Uzoq umr', 'Kuch'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'lang-uznew-01',
    trackId: 'new_uzbek_script',
    level: 'beginner',
    titleUz: 'Yangi oʻzbek lotin alifbosi: ş, ç, ö, ğ qoidalari',
    titleRu: 'Новый узбекский латинский алфавит: ş, ç, ö, ğ',
    titleEn: 'New Uzbek Latin Script: ş, ç, ö, ğ Mastery',
    durationMinutes: 6,
    xpReward: 35,
    cards: [
      {
        id: 'c-uz-1',
        term: 'sh → ş',
        transliteration: 'Shahar → Şahar',
        meaningUz: '«sh» harf birikmasi «ş» bilan yoziladi',
        meaningRu: 'Сочетание «sh» пишется как «ş»',
        meaningEn: 'Digraph "sh" becomes "ş"',
        example: 'Asaka şahri, yaxşi niyat',
      },
      {
        id: 'c-uz-2',
        term: 'ch → ç',
        transliteration: 'Chiroyli → Çiroyli',
        meaningUz: '«ch» harf birikmasi «ç» bilan yoziladi',
        meaningRu: 'Сочетание «ch» пишется как «ç»',
        meaningEn: 'Digraph "ch" becomes "ç"',
        example: 'Oçiq qalb, keçki zikr',
      },
      {
        id: 'c-uz-3',
        term: 'oʻ → ö / gʻ → ğ',
        transliteration: 'Oʻzbekiston → Özbekiston, Gʻamxoʻr → Ğamxör',
        meaningUz: '«oʻ» → «ö», «gʻ» → «ğ» tarzida yoziladi',
        meaningRu: '«oʻ» → «ö», «gʻ» → «ğ»',
        meaningEn: '"oʻ" becomes "ö" and "gʻ" becomes "ğ"',
        example: 'Özbekiston, töğri yöl, ğayrat',
      },
    ],
    quiz: [
      {
        id: 'q-uz-1',
        promptUz: '«Oʻzbekiston shaharlari» yangi alifboda qanday yoziladi?',
        promptRu: 'Как пишется «Oʻzbekiston shaharlari» в новом алфавите?',
        promptEn: 'How is "Oʻzbekiston shaharlari" written in the new script?',
        options: [
          'Özbekiston şaharlari',
          'Ozbekiston shaharlari',
          'Özbekiston çaharlari',
          'Ğzbekiston şaharlari',
        ],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'lang-en-01',
    trackId: 'english_daily',
    level: 'beginner',
    titleUz: 'Ingliz tili: Hurmatli muloqot va yordam soʻrash',
    titleRu: 'Английский язык: Вежливое общение',
    titleEn: 'English Daily: Polite Communication & Community',
    durationMinutes: 7,
    xpReward: 35,
    cards: [
      {
        id: 'c-en-1',
        term: 'Could you please help me?',
        transliteration: 'Kud yu pliz help mi?',
        meaningUz: 'Iltimos, menga yordam bera olasizmi?',
        meaningRu: 'Не могли бы вы мне помочь?',
        meaningEn: 'Polite request for assistance',
        example: 'Excuse me, could you please help me find the library?',
      },
      {
        id: 'c-en-2',
        term: 'I appreciate your kindness',
        transliteration: 'Ay aprisheyt yor kayndnes',
        meaningUz: 'Mehribonligingizni qadrlayman',
        meaningRu: 'Я ценю вашу доброту',
        meaningEn: 'Expressing gratitude warmly',
        example: 'Thank you so much, I appreciate your kindness.',
      },
    ],
    quiz: [
      {
        id: 'q-en-1',
        promptUz: '«I appreciate your kindness» qaysi maʼnoni bildiradi?',
        promptRu: 'Что означает «I appreciate your kindness»?',
        promptEn: 'What does "I appreciate your kindness" express?',
        options: ['Mehribonligingizni qadrlayman', 'Vaqt necha boʻldi?', 'Ertaga koʻrishamiz', 'Kechirasiz'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'lang-ru-01',
    trackId: 'russian_daily',
    level: 'beginner',
    titleUz: 'Rus tili: Mahalla va jamoat joylarida xushmuomala suhbat',
    titleRu: 'Русский язык: Вежливое общение в обществе',
    titleEn: 'Russian Daily: Polite Community Phrases',
    durationMinutes: 7,
    xpReward: 35,
    cards: [
      {
        id: 'c-ru-1',
        term: 'Будьте добры, подскажите...',
        transliteration: 'Budte dobri, podskajite...',
        meaningUz: 'Marhamat qilib, aytib bera olasizmi...',
        meaningRu: 'Вежливое обращение с вопросом',
        meaningEn: 'Would you kindly tell me...',
        example: 'Будьте добры, подскажите время приёма.',
      },
      {
        id: 'c-ru-2',
        term: 'Большое спасибо за помощь',
        transliteration: 'Bolshoye spasibo za pomosh',
        meaningUz: 'Yordamingiz uchun katta rahmat',
        meaningRu: 'Выражение благодарности за помощь',
        meaningEn: 'Thank you very much for your help',
        example: 'Большое спасибо за помощь нашей махалле!',
      },
    ],
    quiz: [
      {
        id: 'q-ru-1',
        promptUz: '«Yordamingiz uchun katta rahmat» rus tilida qanday aytiladi?',
        promptRu: 'Как сказать по-русски «Спасибо за помощь»?',
        promptEn: 'How do you say "Thank you very much for your help" in Russian?',
        options: [
          'Большое спасибо за помощь',
          'До свидания',
          'Доброе утро',
          'Извините пожалуйста',
        ],
        correctIndex: 0,
      },
    ],
  },
];

const DEFAULT_MAHALLA_POSTS: MahallaPost[] = [
  {
    id: 'mah-official-1',
    district: 'Asaka markaz',
    type: 'hashar',
    title: 'MuhammadSolih Hoji Jome Masjidi atrofi obodonlashtirish hashari',
    body: 'Shanba kuni tonggi 07:30 da masjid hovlisi va qoʻshni koʻchalarda daraxt oqlash va tozalik hashari tashkil etiladi. Barcha mahalla ahli taklif etiladi.',
    authorId: 'staff_asaka_ziyo',
    authorName: 'ASAKA ZIYO Rasmiy',
    contactHint: 'Asaka markaz, Jome masjidi hovlisi',
    verified: true,
    pinned: true,
    status: 'active',
    supporterIds: [],
    comments: [],
    reportsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_VOLUNTEER_CAMPAIGNS: VolunteerCampaign[] = [
  {
    id: 'vol-official-1',
    titleUz: 'Masjid va Mahalla Obodonlashtirish Hashari',
    titleRu: 'Хашар по благоустройству мечети и махалли',
    titleEn: 'Mosque & Neighborhood Beautification Drive',
    description: 'Asaka tumani jome masjidi hududini tozalash, gul ekish va keksalarga koʻmak berish koʻngilli aksiyasi.',
    category: 'mosque_hashar',
    location: 'Asaka shahri, Andijon viloyati',
    date: '2026-12-12',
    targetVolunteers: 40,
    organizerName: 'ASAKA ZIYO Koʻngillilar Kengashi',
    verified: true,
    status: 'open',
    participantIds: [],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vol-official-2',
    titleUz: 'Yolgʻiz keksalarga oziq-ovqat yetkazish aksiyasi',
    titleRu: 'Доставка продуктов одиноким пожилым',
    titleEn: 'Elderly Care & Essentials Delivery',
    description: 'Mahalla fuqarolar yigʻini bilan hamkorlikda ehtiyojmand keksa otaxon va onaxonlarga kundalik zarur mahsulotlarni yetkazish.',
    category: 'elderly_care',
    location: 'Asaka tumani mahallalari',
    date: '2026-12-15',
    targetVolunteers: 20,
    organizerName: 'ASAKA ZIYO Ijtimoiy Boʻlimi',
    verified: true,
    status: 'open',
    participantIds: [],
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_KIDS_STORIES: KidsStoryLesson[] = [
  {
    id: 'kids-01',
    ageGroup: '4-6',
    topic: 'odab',
    titleUz: 'Salom berishning sehri',
    titleRu: 'Волшебство приветствия',
    titleEn: 'The Beauty of Saying Salam',
    moralUz: 'Kattalarga va doʻstlarga birinchi boʻlib salom berish mehr va hurmatni oshiradi.',
    moralRu: 'Первым здороваться со старшими и друзьями укрепляет доброту и уважение.',
    moralEn: 'Greeting elders and friends first spreads kindness and respect.',
    bodyUz: 'Kichkina Yusuf har kuni ertalab hovliga chiqqanida bobosi, buvisi va qoʻshnilarga tabassum bilan «Assalomu alaykum!» der edi. Hamma uni yaxshi koʻrib, duo qilar edi. Salom — qalblarni bogʻlaydigan eng chiroyli kalitdir.',
    bodyRu: 'Маленький Юсуф каждое утро выходил во двор и с улыбкой говорил дедушке, бабушке и соседям «Ассаляму алейкум!». Все очень любили его и желали добра. Приветствие — самый красивый ключ к сердцам.',
    bodyEn: 'Little Yusuf smiled every morning and said "Assalamu alaykum!" to his grandparents and neighbors. Everyone loved his cheerful manners. A warm greeting is the sweetest key to hearts.',
    quizQuestionUz: 'Yusuf har kuni ertalab qoʻshnilarga nima der edi?',
    quizOptionsUz: ['Assalomu alaykum!', 'Hech narsa demasdi', 'Jahli chiqardi'],
    correctOptionIndex: 0,
    starsReward: 10,
    published: true,
  },
  {
    id: 'kids-02',
    ageGroup: '7-9',
    topic: 'quran_values',
    titleUz: 'Rostgoʻy bolakay va omonat',
    titleRu: 'Правдивый мальчик и доверие',
    titleEn: 'The Honest Child & Trustworthiness',
    moralUz: 'Rostgoʻylik va omonatga xiyonat qilmaslik insonni hamma joyda aziz qiladi.',
    moralRu: 'Правдивость и бережное отношение к доверенному делают человека уважаемым.',
    moralEn: 'Truthfulness and keeping trusts earn respect everywhere.',
    bodyUz: 'Bilol maktabdan qaytayotganda doʻkon oldida tushib qolgan hamyonni koʻrib qoldi. U hech ikkilanmay hamyonni egasiga qaytarib berdi. Doʻkon egasi Bilolning halolligiga tasanno aytdi. Halollik — har doim eng toʻgʻri yoʻldir.',
    bodyRu: 'Возвращаясь из школы, Билол увидел кошелёк у магазина и сразу вернул его владельцу. Хозяин магазина похвалил Билола за честность. Честность всегда ведёт к добру.',
    bodyEn: 'Walking home from school, Bilol found a dropped wallet outside a shop and immediately returned it to its owner. The shopkeeper praised his honesty. Truthfulness always leads to goodness.',
    quizQuestionUz: 'Bilol tushib qolgan hamyonni koʻrganda nima qildi?',
    quizOptionsUz: ['Egasiga qaytarib berdi', 'Yashirib qoʻydi', 'Eʼtibor bermadi'],
    correctOptionIndex: 0,
    starsReward: 15,
    published: true,
  },
  {
    id: 'kids-03',
    ageGroup: '10-12',
    topic: 'science_nature',
    titleUz: 'Asalarining ajoyib mehnati va tafakkur',
    titleRu: 'Удивительный труд пчелы и размышление',
    titleEn: 'The Amazing Honeybee & Reflection',
    moralUz: 'Tabiatdagi har bir jonzot mukammal tartib bilan yaratilgan; ilm oʻrganish va tabiatni asrash bizning burchimizdir.',
    moralRu: 'Каждое творение в природе устроено мудро; учиться и беречь природу — наш долг.',
    moralEn: 'Every creature reflects remarkable design; learning science and caring for nature is our duty.',
    bodyUz: 'Asalarilar olti burchakli mum uyalarini eng kam material bilan eng mustahkam shaklda qurishadi. Ular guldan-gulga uchib tabiatni changlantiradi va shifobaxsh asal beradi. Ilm va tafakkur bilan atrofimizni oʻrgansak, yaratilish hikmatini chuqurroq anglaymiz.',
    bodyRu: 'Пчёлы строят шестиугольные соты, идеально сочетая прочность и экономию воска. Они опыляют цветы и дарят целебный мёд. Изучая природу, мы глубже понимаем мудрость творения.',
    bodyEn: 'Honeybees build hexagonal honeycombs that maximize strength with minimal wax, pollinating blossoms and producing healing honey. Studying nature deepens our gratitude and curiosity.',
    quizQuestionUz: 'Asalarilar uyasi qanday geometrik shaklda quriladi?',
    quizOptionsUz: ['Olti burchakli', 'Uchburchakli', 'Doirasimon'],
    correctOptionIndex: 0,
    starsReward: 20,
    published: true,
  },
];

const NISAB_THRESHOLD_UZS = 45_000_000; // Approx. 85g gold reference threshold (advisory)

export class ZiyoDigitalLifeService {
  private readonly storePath: string;
  private readonly writeFirestoreDoc?: ZiyoDigitalLifeServiceDeps['writeFirestoreDoc'];
  private readonly qrSigningSecret: string;
  private store: ZiyoStoreData;

  constructor(deps: ZiyoDigitalLifeServiceDeps = {}) {
    const dir = deps.dataDir || path.join(process.cwd(), 'data');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.storePath = path.join(dir, 'ziyo_digital_life_store.json');
    this.writeFirestoreDoc = deps.writeFirestoreDoc;
    this.qrSigningSecret =
      process.env.ZIYO_QR_SIGNING_SECRET?.trim() ||
      process.env.JWT_SECRET?.trim() ||
      crypto.randomBytes(32).toString('hex');
    this.store = this.loadOrInitStore();
  }

  private createDefaultStore(): ZiyoStoreData {
    const now = new Date().toISOString();
    return {
      version: 1,
      modules: PRIORITY_MODULE_IDS.map((id) => ({
        id,
        enabled: true,
        updatedAt: now,
      })),
      bookingOfferings: DEFAULT_BOOKING_OFFERINGS,
      bookings: [],
      languageLessons: DEFAULT_LANGUAGE_LESSONS,
      languageProgress: {},
      mahallaPosts: DEFAULT_MAHALLA_POSTS,
      volunteerCampaigns: DEFAULT_VOLUNTEER_CAMPAIGNS,
      volunteerHours: [],
      kidsStories: DEFAULT_KIDS_STORIES,
      kidsProfiles: {},
      financeTransactions: [],
      financeBudgets: [],
      vaultProfiles: {},
      vaultItems: [],
      activities: [],
      auditLogs: [],
      updatedAt: now,
    };
  }

  private loadOrInitStore(): ZiyoStoreData {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ZiyoStoreData>;
        const defaults = this.createDefaultStore();
        return {
          ...defaults,
          ...parsed,
          modules: Array.isArray(parsed.modules) && parsed.modules.length > 0 ? parsed.modules : defaults.modules,
          bookingOfferings:
            Array.isArray(parsed.bookingOfferings) && parsed.bookingOfferings.length > 0
              ? parsed.bookingOfferings
              : defaults.bookingOfferings,
          languageLessons:
            Array.isArray(parsed.languageLessons) && parsed.languageLessons.length > 0
              ? parsed.languageLessons
              : defaults.languageLessons,
          kidsStories:
            Array.isArray(parsed.kidsStories) && parsed.kidsStories.length > 0
              ? parsed.kidsStories
              : defaults.kidsStories,
          mahallaPosts: Array.isArray(parsed.mahallaPosts) ? parsed.mahallaPosts : defaults.mahallaPosts,
          volunteerCampaigns: Array.isArray(parsed.volunteerCampaigns)
            ? parsed.volunteerCampaigns
            : defaults.volunteerCampaigns,
          bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
          volunteerHours: Array.isArray(parsed.volunteerHours) ? parsed.volunteerHours : [],
          financeTransactions: Array.isArray(parsed.financeTransactions) ? parsed.financeTransactions : [],
          financeBudgets: Array.isArray(parsed.financeBudgets) ? parsed.financeBudgets : [],
          vaultProfiles: parsed.vaultProfiles && typeof parsed.vaultProfiles === 'object' ? parsed.vaultProfiles : {},
          vaultItems: Array.isArray(parsed.vaultItems) ? parsed.vaultItems : [],
          languageProgress:
            parsed.languageProgress && typeof parsed.languageProgress === 'object' ? parsed.languageProgress : {},
          kidsProfiles: parsed.kidsProfiles && typeof parsed.kidsProfiles === 'object' ? parsed.kidsProfiles : {},
          activities: Array.isArray(parsed.activities) ? parsed.activities : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        };
      }
    } catch (err) {
      console.warn('[ZiyoDigitalLifeService] Failed loading store, initializing defaults:', err);
    }
    const fresh = this.createDefaultStore();
    this.store = fresh;
    this.persist();
    return fresh;
  }

  private persist(): void {
    this.store.updatedAt = new Date().toISOString();
    const tmpPath = `${this.storePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.store, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.storePath);

    if (this.writeFirestoreDoc) {
      // Non-blocking anonymized ecosystem summary mirror (never mirrors private finance/vault contents)
      void this.writeFirestoreDoc('ziyo_ecosystem', 'platform_summary', {
        updatedAt: this.store.updatedAt,
        modules: this.store.modules,
        bookingsCount: this.store.bookings.length,
        mahallaPostsCount: this.store.mahallaPosts.length,
        volunteerCampaignsCount: this.store.volunteerCampaigns.length,
        languageLearnersCount: Object.keys(this.store.languageProgress).length,
        kidsStoriesCount: this.store.kidsStories.length,
        auditLogsCount: this.store.auditLogs.length,
      }).catch(() => {});
    }
  }

  private assertModuleEnabled(moduleId: ZiyoPriorityModuleId): void {
    const cfg = this.store.modules.find((m) => m.id === moduleId);
    if (cfg && !cfg.enabled) {
      throw new Error(
        cfg.maintenanceNote || `ZIYO ${moduleId} moduli vaqtincha texnik xizmat rejimida oʻchirilgan.`
      );
    }
  }

  private recordAudit(
    actor: CommunityIdentity,
    action: string,
    module: string,
    details: string,
    targetId?: string
  ): void {
    const entry: ZiyoAuditEntry = {
      id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      actorId: actor.userId,
      actorName: actor.displayName,
      action,
      module,
      targetId,
      details: details.slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    this.store.auditLogs.unshift(entry);
    if (this.store.auditLogs.length > 500) {
      this.store.auditLogs = this.store.auditLogs.slice(0, 500);
    }
  }

  private signQrCode(prefix: 'AZB' | 'AZV', recordId: string): string {
    const sig = crypto
      .createHmac('sha256', this.qrSigningSecret)
      .update(`${prefix}:${recordId}`)
      .digest('hex')
      .slice(0, 10)
      .toUpperCase();
    return `${prefix}-${recordId.slice(-6).toUpperCase()}-${sig}`;
  }

  // ==================== PUBLIC CONFIG & CROSS-PLATFORM SYNC ====================

  getModulesConfig(): ZiyoModuleToggleConfig[] {
    return this.store.modules;
  }

  getActivities(identity: CommunityIdentity): CrossPlatformActivityRecord[] {
    return this.store.activities
      .filter((a) => a.userId === identity.userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 12);
  }

  recordActivity(
    identity: CommunityIdentity,
    input: {
      platform?: ClientPlatformKind;
      moduleId: string;
      title: string;
      resumePath: string;
      progressPercent?: number;
      meta?: Record<string, string | number>;
    }
  ): CrossPlatformActivityRecord {
    const platform: ClientPlatformKind =
      input.platform && ['web', 'pwa', 'telegram_miniapp', 'android'].includes(input.platform)
        ? input.platform
        : 'web';
    const moduleId = String(input.moduleId || '').trim().slice(0, 48);
    const title = String(input.title || '').trim().slice(0, 120);
    const resumePath = String(input.resumePath || '/ziyo').trim().slice(0, 180);
    if (!moduleId || !title || !resumePath.startsWith('/')) {
      throw new Error('Faoliyat maʼlumotlari notoʻgʻri formatda.');
    }
    const progressPercent =
      typeof input.progressPercent === 'number' && Number.isFinite(input.progressPercent)
        ? Math.max(0, Math.min(100, Math.round(input.progressPercent)))
        : undefined;

    const existingIdx = this.store.activities.findIndex(
      (a) => a.userId === identity.userId && a.moduleId === moduleId && a.resumePath === resumePath
    );
    const now = new Date().toISOString();
    const record: CrossPlatformActivityRecord = {
      id: existingIdx >= 0 ? this.store.activities[existingIdx].id : `act_${Date.now().toString(36)}`,
      userId: identity.userId,
      platform,
      moduleId,
      title,
      resumePath,
      progressPercent,
      meta: input.meta,
      updatedAt: now,
    };
    if (existingIdx >= 0) {
      this.store.activities[existingIdx] = record;
    } else {
      this.store.activities.unshift(record);
    }
    if (this.store.activities.length > 2000) {
      this.store.activities = this.store.activities.slice(0, 2000);
    }
    this.persist();
    return record;
  }

  verifyQrCode(rawCode: string): ZiyoQrVerifyResult {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || code.length < 8) {
      return { valid: false, code, reason: 'QR kod formati notoʻgʻri.' };
    }
    if (code.startsWith('AZB-')) {
      const booking = this.store.bookings.find((b) => b.ticketCode.toUpperCase() === code);
      if (!booking) {
        return { valid: false, code, reason: 'Bron chiptasi bazada topilmadi.' };
      }
      const expected = this.signQrCode('AZB', booking.id);
      if (expected !== booking.ticketCode) {
        return { valid: false, code, reason: 'Chipta kriptografik imzosi mos kelmadi.' };
      }
      return {
        valid: booking.status !== 'cancelled' && booking.status !== 'rejected',
        kind: 'booking_ticket',
        code: booking.ticketCode,
        holderName: booking.userName,
        title: booking.serviceTitle,
        date: `${booking.date} ${booking.slot}`,
        status: booking.status,
        issuedAt: booking.createdAt,
      };
    }
    if (code.startsWith('AZV-')) {
      const log = this.store.volunteerHours.find((h) => h.certificateCode?.toUpperCase() === code);
      if (!log || log.status !== 'approved') {
        return { valid: false, code, reason: 'Tasdiqlangan koʻngilli sertifikati topilmadi.' };
      }
      const campaign = this.store.volunteerCampaigns.find((c) => c.id === log.campaignId);
      return {
        valid: true,
        kind: 'volunteer_certificate',
        code: log.certificateCode || code,
        holderName: log.userName,
        title: campaign ? `${campaign.titleUz} (${log.hours} soat)` : `${log.hours} soat koʻngilli mehnati`,
        date: log.createdAt.slice(0, 10),
        status: log.status,
        issuedAt: log.createdAt,
      };
    }
    return { valid: false, code, reason: 'Nomaʼlum ASAKA ZIYO QR prefiksi.' };
  }

  // ==================== 1. ZIYO BOOKING ====================

  listBookingData(identity: CommunityIdentity, dateFilter?: string) {
    this.assertModuleEnabled('booking');
    const offerings = this.store.bookingOfferings.filter((o) => o.active);
    const myBookings = this.store.bookings
      .filter((b) => b.userId === identity.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const bookedSlotsMap: Record<string, string[]> = {};
    if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      for (const b of this.store.bookings) {
        if (b.date === dateFilter && (b.status === 'pending' || b.status === 'confirmed')) {
          if (!bookedSlotsMap[b.serviceId]) bookedSlotsMap[b.serviceId] = [];
          bookedSlotsMap[b.serviceId].push(b.slot);
        }
      }
    }

    return { offerings, myBookings, bookedSlotsMap };
  }

  createBooking(
    identity: CommunityIdentity,
    input: { serviceId: string; date: string; slot: string; phone: string; notes?: string }
  ): ZiyoBookingRecord {
    this.assertModuleEnabled('booking');
    const service = this.store.bookingOfferings.find((s) => s.id === input.serviceId && s.active);
    if (!service) {
      throw new Error('Tanlangan xizmat topilmadi yoki faol emas.');
    }
    const date = String(input.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Sana YYYY-MM-DD formatida kiritilishi shart.');
    }
    const slot = String(input.slot || '').trim();
    if (!service.availableSlots.includes(slot)) {
      throw new Error('Tanlangan vaqt sloti ushbu xizmat uchun mavjud emas.');
    }
    const phone = String(input.phone || '').trim().slice(0, 32);
    if (phone.length < 7) {
      throw new Error('Aloqa telefon raqamingizni toʻgʻri kiriting.');
    }
    const conflict = this.store.bookings.find(
      (b) =>
        b.serviceId === service.id &&
        b.date === date &&
        b.slot === slot &&
        (b.status === 'pending' || b.status === 'confirmed')
    );
    if (conflict) {
      throw new Error('Ushbu sana va vaqt allaqachon band qilingan. Boshqa vaqt tanlang.');
    }

    const id = `bk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    const record: ZiyoBookingRecord = {
      id,
      ticketCode: this.signQrCode('AZB', id),
      serviceId: service.id,
      serviceTitle: service.titleUz,
      category: service.category,
      specialistName: service.specialistName,
      location: service.location,
      userId: identity.userId,
      userName: identity.displayName,
      phone,
      date,
      slot,
      notes: String(input.notes || '').trim().slice(0, 400),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    this.store.bookings.unshift(record);
    this.persist();
    return record;
  }

  cancelBooking(identity: CommunityIdentity, bookingId: string): ZiyoBookingRecord {
    this.assertModuleEnabled('booking');
    const booking = this.store.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Bron topilmadi.');
    if (booking.userId !== identity.userId && !identity.isStaffAdmin) {
      throw new Error('Faqat oʻzingizning broningizni bekor qila olasiz.');
    }
    booking.status = 'cancelled';
    booking.updatedAt = new Date().toISOString();
    this.persist();
    return booking;
  }

  adminUpdateBookingStatus(
    admin: CommunityIdentity,
    bookingId: string,
    status: BookingStatus,
    adminNote?: string
  ): ZiyoBookingRecord {
    const allowed: BookingStatus[] = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
    if (!allowed.includes(status)) throw new Error('Notoʻgʻri bron holati.');
    const booking = this.store.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Bron topilmadi.');
    booking.status = status;
    if (adminNote !== undefined) booking.adminNote = String(adminNote).trim().slice(0, 300);
    booking.updatedAt = new Date().toISOString();
    this.recordAudit(admin, `booking_${status}`, 'booking', `${booking.serviceTitle} (${booking.date} ${booking.slot})`, booking.id);
    this.persist();
    return booking;
  }

  // ==================== 2. ZIYO LANGUAGES ====================

  getLanguagesData(identity: CommunityIdentity, trackFilter?: LanguageTrackId) {
    this.assertModuleEnabled('languages');
    const lessons = trackFilter
      ? this.store.languageLessons.filter((l) => l.trackId === trackFilter)
      : this.store.languageLessons;
    const progress: UserLanguageProgress = this.store.languageProgress[identity.userId] || {
      userId: identity.userId,
      totalXp: 0,
      streakDays: 0,
      completedLessonIds: [],
      quizScores: {},
      lastStudiedAt: '',
    };
    return { lessons, progress };
  }

  submitLanguageLessonQuiz(
    identity: CommunityIdentity,
    lessonId: string,
    answers: number[]
  ): { scorePercent: number; correctCount: number; totalQuestions: number; xpAwarded: number; progress: UserLanguageProgress } {
    this.assertModuleEnabled('languages');
    const lesson = this.store.languageLessons.find((l) => l.id === lessonId);
    if (!lesson) throw new Error('Dars topilmadi.');
    if (!Array.isArray(answers) || answers.length !== lesson.quiz.length) {
      throw new Error('Barcha test savollariga javob belgilang.');
    }

    let correctCount = 0;
    lesson.quiz.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) correctCount++;
    });
    const scorePercent = lesson.quiz.length > 0 ? Math.round((correctCount / lesson.quiz.length) * 100) : 100;

    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const existing = this.store.languageProgress[identity.userId] || {
      userId: identity.userId,
      totalXp: 0,
      streakDays: 0,
      completedLessonIds: [],
      quizScores: {},
      lastStudiedAt: '',
    };

    const alreadyCompleted = existing.completedLessonIds.includes(lesson.id);
    const xpAwarded = !alreadyCompleted && scorePercent >= 50 ? lesson.xpReward : scorePercent === 100 && !alreadyCompleted ? lesson.xpReward : 5;

    const lastDay = existing.lastStudiedAt ? existing.lastStudiedAt.slice(0, 10) : '';
    let streakDays = existing.streakDays;
    if (lastDay !== todayKey) {
      const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
      streakDays = lastDay === yesterday ? existing.streakDays + 1 : 1;
    }

    const updated: UserLanguageProgress = {
      userId: identity.userId,
      totalXp: existing.totalXp + xpAwarded,
      streakDays,
      completedLessonIds:
        scorePercent >= 50 && !alreadyCompleted
          ? [...existing.completedLessonIds, lesson.id]
          : existing.completedLessonIds,
      quizScores: {
        ...existing.quizScores,
        [lesson.id]: Math.max(existing.quizScores[lesson.id] || 0, scorePercent),
      },
      lastStudiedAt: now.toISOString(),
      lastLessonId: lesson.id,
    };

    this.store.languageProgress[identity.userId] = updated;
    this.persist();
    return {
      scorePercent,
      correctCount,
      totalQuestions: lesson.quiz.length,
      xpAwarded,
      progress: updated,
    };
  }

  // ==================== 3. ZIYO MAHALLA ====================

  listMahallaPosts(district?: string, type?: MahallaPostType, search?: string): MahallaPost[] {
    this.assertModuleEnabled('mahalla');
    const q = String(search || '').trim().toLowerCase();
    return this.store.mahallaPosts
      .filter((p) => p.status !== 'hidden')
      .filter((p) => (!district || district === 'all' ? true : p.district.toLowerCase() === district.toLowerCase()))
      .filter((p) => (!type ? true : p.type === type))
      .filter((p) =>
        !q
          ? true
          : p.title.toLowerCase().includes(q) ||
            p.body.toLowerCase().includes(q) ||
            p.district.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  }

  createMahallaPost(
    identity: CommunityIdentity,
    input: { district: string; type: MahallaPostType; title: string; body: string; contactHint?: string }
  ): MahallaPost {
    this.assertModuleEnabled('mahalla');
    const allowedTypes: MahallaPostType[] = ['announcement', 'help_request', 'hashar', 'lost_found'];
    if (!allowedTypes.includes(input.type)) throw new Error('Notoʻgʻri eʼlon turi.');
    const district = String(input.district || '').trim().slice(0, 60);
    const title = String(input.title || '').trim().slice(0, 140);
    const body = String(input.body || '').trim().slice(0, 1200);
    if (!district || title.length < 4 || body.length < 10) {
      throw new Error('Mahalla nomi, sarlavha (kamida 4 belgi) va matn (kamida 10 belgi) kiritilishi shart.');
    }

    const now = new Date().toISOString();
    const post: MahallaPost = {
      id: `mah_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      district,
      type: input.type,
      title,
      body,
      authorId: identity.userId,
      authorName: identity.displayName,
      contactHint: input.contactHint ? String(input.contactHint).trim().slice(0, 120) : undefined,
      verified: identity.isStaffAdmin,
      pinned: false,
      status: 'active',
      supporterIds: [identity.userId],
      comments: [],
      reportsCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.store.mahallaPosts.unshift(post);
    this.persist();
    return post;
  }

  toggleMahallaSupport(identity: CommunityIdentity, postId: string): MahallaPost {
    this.assertModuleEnabled('mahalla');
    const post = this.store.mahallaPosts.find((p) => p.id === postId && p.status !== 'hidden');
    if (!post) throw new Error('Mahalla posti topilmadi.');
    const idx = post.supporterIds.indexOf(identity.userId);
    if (idx >= 0) post.supporterIds.splice(idx, 1);
    else post.supporterIds.push(identity.userId);
    post.updatedAt = new Date().toISOString();
    this.persist();
    return post;
  }

  addMahallaComment(identity: CommunityIdentity, postId: string, text: string): MahallaPost {
    this.assertModuleEnabled('mahalla');
    const post = this.store.mahallaPosts.find((p) => p.id === postId && p.status !== 'hidden');
    if (!post) throw new Error('Mahalla posti topilmadi.');
    const clean = String(text || '').trim().slice(0, 500);
    if (clean.length < 2) throw new Error('Izoh matni boʻsh boʻlmasligi kerak.');
    post.comments.push({
      id: `mc_${Date.now().toString(36)}`,
      userId: identity.userId,
      userName: identity.displayName,
      text: clean,
      createdAt: new Date().toISOString(),
    });
    post.updatedAt = new Date().toISOString();
    this.persist();
    return post;
  }

  reportMahallaPost(postId: string): { reportsCount: number } {
    this.assertModuleEnabled('mahalla');
    const post = this.store.mahallaPosts.find((p) => p.id === postId);
    if (!post) throw new Error('Post topilmadi.');
    post.reportsCount += 1;
    this.persist();
    return { reportsCount: post.reportsCount };
  }

  adminModerateMahallaPost(
    admin: CommunityIdentity,
    postId: string,
    patch: { verified?: boolean; pinned?: boolean; status?: 'active' | 'resolved' | 'hidden' }
  ): MahallaPost {
    const post = this.store.mahallaPosts.find((p) => p.id === postId);
    if (!post) throw new Error('Post topilmadi.');
    if (typeof patch.verified === 'boolean') post.verified = patch.verified;
    if (typeof patch.pinned === 'boolean') post.pinned = patch.pinned;
    if (patch.status && ['active', 'resolved', 'hidden'].includes(patch.status)) post.status = patch.status;
    post.updatedAt = new Date().toISOString();
    this.recordAudit(admin, 'mahalla_moderate', 'mahalla', `${post.title} -> status=${post.status}, verified=${post.verified}`, post.id);
    this.persist();
    return post;
  }

  // ==================== 4. ZIYO VOLUNTEER ====================

  getVolunteerData(identity: CommunityIdentity) {
    this.assertModuleEnabled('volunteer');
    const campaigns = this.store.volunteerCampaigns.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const myHours = this.store.volunteerHours
      .filter((h) => h.userId === identity.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const approvedHoursMap = new Map<string, { userId: string; userName: string; totalHours: number }>();
    for (const h of this.store.volunteerHours) {
      if (h.status !== 'approved') continue;
      const cur = approvedHoursMap.get(h.userId) || { userId: h.userId, userName: h.userName, totalHours: 0 };
      cur.totalHours += h.hours;
      approvedHoursMap.set(h.userId, cur);
    }
    const leaderboard = Array.from(approvedHoursMap.values())
      .sort((a, b) => b.totalHours - a.totalHours)
      .slice(0, 10);
    return { campaigns, myHours, leaderboard };
  }

  toggleJoinVolunteerCampaign(identity: CommunityIdentity, campaignId: string): VolunteerCampaign {
    this.assertModuleEnabled('volunteer');
    const campaign = this.store.volunteerCampaigns.find((c) => c.id === campaignId);
    if (!campaign) throw new Error('Aksiya topilmadi.');
    if (campaign.status !== 'open') throw new Error('Ushbu aksiya yopilgan.');
    const idx = campaign.participantIds.indexOf(identity.userId);
    if (idx >= 0) campaign.participantIds.splice(idx, 1);
    else campaign.participantIds.push(identity.userId);
    this.persist();
    return campaign;
  }

  logVolunteerHours(
    identity: CommunityIdentity,
    input: { campaignId: string; hours: number; summary: string }
  ): VolunteerHoursLog {
    this.assertModuleEnabled('volunteer');
    const campaign = this.store.volunteerCampaigns.find((c) => c.id === input.campaignId);
    if (!campaign) throw new Error('Aksiya topilmadi.');
    const hours = Number(input.hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
      throw new Error('Soat qiymati 0.5 dan 24 gacha boʻlishi kerak.');
    }
    const summary = String(input.summary || '').trim().slice(0, 400);
    if (summary.length < 5) throw new Error('Bajarilgan ish haqida qisqa izoh yozing.');

    const record: VolunteerHoursLog = {
      id: `vh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      campaignId: campaign.id,
      userId: identity.userId,
      userName: identity.displayName,
      hours: Math.round(hours * 10) / 10,
      summary,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.store.volunteerHours.unshift(record);
    this.persist();
    return record;
  }

  adminCreateVolunteerCampaign(
    admin: CommunityIdentity,
    input: {
      titleUz: string;
      titleRu?: string;
      titleEn?: string;
      description: string;
      category: VolunteerCategory;
      location: string;
      date: string;
      targetVolunteers: number;
    }
  ): VolunteerCampaign {
    const titleUz = String(input.titleUz || '').trim().slice(0, 140);
    const description = String(input.description || '').trim().slice(0, 800);
    const location = String(input.location || '').trim().slice(0, 120);
    if (!titleUz || !description || !location) throw new Error('Aksiya maydonlari toʻliq toʻldirilishi shart.');

    const campaign: VolunteerCampaign = {
      id: `vol_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      titleUz,
      titleRu: String(input.titleRu || titleUz).trim().slice(0, 140),
      titleEn: String(input.titleEn || titleUz).trim().slice(0, 140),
      description,
      category: input.category || 'mosque_hashar',
      location,
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || '')) ? input.date : new Date().toISOString().slice(0, 10),
      targetVolunteers: Math.max(1, Math.min(1000, Math.round(Number(input.targetVolunteers) || 20))),
      organizerName: admin.displayName,
      verified: true,
      status: 'open',
      participantIds: [],
      createdAt: new Date().toISOString(),
    };
    this.store.volunteerCampaigns.unshift(campaign);
    this.recordAudit(admin, 'volunteer_campaign_create', 'volunteer', campaign.titleUz, campaign.id);
    this.persist();
    return campaign;
  }

  adminVerifyVolunteerHours(
    admin: CommunityIdentity,
    hoursLogId: string,
    status: 'approved' | 'rejected'
  ): VolunteerHoursLog {
    const log = this.store.volunteerHours.find((h) => h.id === hoursLogId);
    if (!log) throw new Error('Koʻngilli soati yozuvi topilmadi.');
    log.status = status;
    log.verifiedBy = admin.displayName;
    if (status === 'approved' && !log.certificateCode) {
      log.certificateCode = this.signQrCode('AZV', log.id);
    }
    this.recordAudit(admin, `volunteer_hours_${status}`, 'volunteer', `${log.userName} (${log.hours}h)`, log.id);
    this.persist();
    return log;
  }

  // ==================== 5. ZIYO KIDS (with scrypt Parental Control) ====================

  private getOrCreateKidsRecord(identity: CommunityIdentity): StoredKidsParentalRecord {
    const today = new Date().toISOString().slice(0, 10);
    let rec = this.store.kidsProfiles[identity.userId];
    if (!rec) {
      rec = {
        userId: identity.userId,
        childName: 'Yosh bilimdon',
        allowedAgeGroup: '7-9',
        dailyLimitMinutes: 30,
        completedStoryIds: [],
        totalStars: 0,
        minutesUsedToday: 0,
        lastUsageDate: today,
        updatedAt: new Date().toISOString(),
      };
      this.store.kidsProfiles[identity.userId] = rec;
    } else if (rec.lastUsageDate !== today) {
      rec.minutesUsedToday = 0;
      rec.lastUsageDate = today;
    }
    return rec;
  }

  private toPublicKidsProfile(rec: StoredKidsParentalRecord): KidsParentalProfile {
    return {
      userId: rec.userId,
      childName: rec.childName,
      allowedAgeGroup: rec.allowedAgeGroup,
      dailyLimitMinutes: rec.dailyLimitMinutes,
      hasPin: Boolean(rec.pinHash && rec.pinSalt),
      completedStoryIds: rec.completedStoryIds,
      totalStars: rec.totalStars,
      minutesUsedToday: rec.minutesUsedToday,
      updatedAt: rec.updatedAt,
    };
  }

  private verifyKidsPin(rec: StoredKidsParentalRecord, pin?: string): boolean {
    if (!rec.pinHash || !rec.pinSalt) return true;
    const candidate = String(pin || '').trim();
    if (!candidate) return false;
    const derived = crypto.scryptSync(candidate, rec.pinSalt, 32);
    const expected = Buffer.from(rec.pinHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  getKidsData(identity: CommunityIdentity) {
    this.assertModuleEnabled('kids');
    const rec = this.getOrCreateKidsRecord(identity);
    const ageRank: Record<KidsAgeGroup, number> = { '4-6': 1, '7-9': 2, '10-12': 3 };
    const maxRank = ageRank[rec.allowedAgeGroup];
    const stories = this.store.kidsStories.filter((s) => s.published && ageRank[s.ageGroup] <= maxRank);
    return { profile: this.toPublicKidsProfile(rec), stories };
  }

  updateKidsParentalControls(
    identity: CommunityIdentity,
    input: {
      currentPin?: string;
      newPin?: string;
      childName?: string;
      allowedAgeGroup?: KidsAgeGroup;
      dailyLimitMinutes?: number;
    }
  ): KidsParentalProfile {
    this.assertModuleEnabled('kids');
    const rec = this.getOrCreateKidsRecord(identity);
    if (rec.pinHash && !this.verifyKidsPin(rec, input.currentPin)) {
      throw new Error('Ota-ona PIN kodi notoʻgʻri.');
    }
    if (input.newPin !== undefined && input.newPin !== '') {
      const cleanPin = String(input.newPin).trim();
      if (!/^\d{4,6}$/.test(cleanPin)) {
        throw new Error('PIN kod 4–6 ta raqamdan iborat boʻlishi kerak.');
      }
      const salt = crypto.randomBytes(16).toString('hex');
      rec.pinSalt = salt;
      rec.pinHash = crypto.scryptSync(cleanPin, salt, 32).toString('hex');
    }
    if (input.childName !== undefined) {
      const name = String(input.childName).trim().slice(0, 60);
      if (name) rec.childName = name;
    }
    if (input.allowedAgeGroup && ['4-6', '7-9', '10-12'].includes(input.allowedAgeGroup)) {
      rec.allowedAgeGroup = input.allowedAgeGroup;
    }
    if (input.dailyLimitMinutes !== undefined) {
      const mins = Math.round(Number(input.dailyLimitMinutes));
      if (Number.isFinite(mins)) rec.dailyLimitMinutes = Math.max(10, Math.min(120, mins));
    }
    rec.updatedAt = new Date().toISOString();
    this.persist();
    return this.toPublicKidsProfile(rec);
  }

  completeKidsStoryQuiz(
    identity: CommunityIdentity,
    storyId: string,
    selectedIndex: number
  ): { correct: boolean; starsAwarded: number; profile: KidsParentalProfile } {
    this.assertModuleEnabled('kids');
    const rec = this.getOrCreateKidsRecord(identity);
    if (rec.minutesUsedToday >= rec.dailyLimitMinutes) {
      throw new Error('Bugungi bolalar uchun belgilangan vaqt limiti tugadi.');
    }
    const story = this.store.kidsStories.find((s) => s.id === storyId && s.published);
    if (!story) throw new Error('Hikoya topilmadi.');
    const correct = selectedIndex === story.correctOptionIndex;
    let starsAwarded = 0;
    if (correct && !rec.completedStoryIds.includes(story.id)) {
      rec.completedStoryIds.push(story.id);
      rec.totalStars += story.starsReward;
      starsAwarded = story.starsReward;
    }
    rec.minutesUsedToday = Math.min(rec.dailyLimitMinutes, rec.minutesUsedToday + 5);
    rec.updatedAt = new Date().toISOString();
    this.persist();
    return { correct, starsAwarded, profile: this.toPublicKidsProfile(rec) };
  }

  // ==================== 6. ZIYO FINANCE (STRICT USER PRIVACY ISOLATION) ====================

  getFinanceData(identity: CommunityIdentity, monthFilter?: string): {
    transactions: FinanceTransaction[];
    budgets: FinanceBudgetGoal[];
    summary: FinanceSummary;
  } {
    this.assertModuleEnabled('finance');
    const allUserTx = this.store.financeTransactions
      .filter((t) => t.userId === identity.userId)
      .filter((t) => (!monthFilter ? true : t.date.startsWith(monthFilter)))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    const budgets = this.store.financeBudgets.filter((b) => b.userId === identity.userId);

    let totalIncome = 0;
    let totalExpense = 0;
    let totalSadaqa = 0;
    let totalSavings = 0;
    const categoryBreakdown: Record<string, number> = {};

    for (const tx of allUserTx) {
      const uzsAmount = tx.currency === 'USD' ? tx.amount * 12_800 : tx.amount;
      if (tx.type === 'income') totalIncome += uzsAmount;
      else if (tx.type === 'expense') {
        totalExpense += uzsAmount;
        categoryBreakdown[tx.category] = (categoryBreakdown[tx.category] || 0) + uzsAmount;
      } else if (tx.type === 'sadaqa') {
        totalSadaqa += uzsAmount;
        categoryBreakdown[tx.category] = (categoryBreakdown[tx.category] || 0) + uzsAmount;
      } else if (tx.type === 'savings') {
        totalSavings += uzsAmount;
      }
    }

    const netBalance = totalIncome - totalExpense - totalSadaqa;
    const zakatableBase = Math.max(0, totalSavings + Math.max(0, netBalance));
    const estimatedZakatDue = zakatableBase >= NISAB_THRESHOLD_UZS ? Math.round(zakatableBase * 0.025) : 0;

    return {
      transactions: allUserTx,
      budgets,
      summary: {
        totalIncome,
        totalExpense,
        totalSadaqa,
        totalSavings,
        netBalance,
        estimatedZakatDue,
        nisabThresholdUzs: NISAB_THRESHOLD_UZS,
        categoryBreakdown,
      },
    };
  }

  addFinanceTransaction(
    identity: CommunityIdentity,
    input: {
      type: FinanceEntryType;
      category: string;
      amount: number;
      currency?: 'UZS' | 'USD';
      note?: string;
      date?: string;
    }
  ): FinanceTransaction {
    this.assertModuleEnabled('finance');
    const allowedTypes: FinanceEntryType[] = ['income', 'expense', 'sadaqa', 'savings'];
    if (!allowedTypes.includes(input.type)) throw new Error('Notoʻgʻri moliyaviy operatsiya turi.');
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) {
      throw new Error('Summa musbat va toʻgʻri qiymat boʻlishi kerak.');
    }
    const category = String(input.category || 'Umumiy').trim().slice(0, 60);
    const currency: 'UZS' | 'USD' = input.currency === 'USD' ? 'USD' : 'UZS';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || ''))
      ? String(input.date)
      : new Date().toISOString().slice(0, 10);

    const tx: FinanceTransaction = {
      id: `fin_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      userId: identity.userId,
      type: input.type,
      category,
      amount: Math.round(amount * 100) / 100,
      currency,
      note: String(input.note || '').trim().slice(0, 240),
      date,
      createdAt: new Date().toISOString(),
    };
    this.store.financeTransactions.unshift(tx);
    this.persist();
    return tx;
  }

  deleteFinanceTransaction(identity: CommunityIdentity, txId: string): { deleted: boolean } {
    this.assertModuleEnabled('finance');
    const idx = this.store.financeTransactions.findIndex(
      (t) => t.id === txId && t.userId === identity.userId
    );
    if (idx < 0) throw new Error('Yozuv topilmadi yoki sizga tegishli emas.');
    this.store.financeTransactions.splice(idx, 1);
    this.persist();
    return { deleted: true };
  }

  upsertFinanceBudget(
    identity: CommunityIdentity,
    input: { category: string; monthlyLimit: number; currency?: 'UZS' | 'USD' }
  ): FinanceBudgetGoal {
    this.assertModuleEnabled('finance');
    const category = String(input.category || '').trim().slice(0, 60);
    const monthlyLimit = Number(input.monthlyLimit);
    if (!category || !Number.isFinite(monthlyLimit) || monthlyLimit <= 0) {
      throw new Error('Kategoriya va oylik limit toʻgʻri kiritilishi shart.');
    }
    const existing = this.store.financeBudgets.find(
      (b) => b.userId === identity.userId && b.category.toLowerCase() === category.toLowerCase()
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.monthlyLimit = monthlyLimit;
      existing.currency = input.currency === 'USD' ? 'USD' : 'UZS';
      existing.updatedAt = now;
      this.persist();
      return existing;
    }
    const created: FinanceBudgetGoal = {
      id: `bgt_${Date.now().toString(36)}`,
      userId: identity.userId,
      category,
      monthlyLimit,
      currency: input.currency === 'USD' ? 'USD' : 'UZS',
      updatedAt: now,
    };
    this.store.financeBudgets.push(created);
    this.persist();
    return created;
  }

  // ==================== 7. ZIYO VAULT (REAL AES-256-GCM ENCRYPTION) ====================

  getVaultStatus(identity: CommunityIdentity): {
    initialized: boolean;
    items: VaultItemMetadata[];
  } {
    this.assertModuleEnabled('vault');
    const profile = this.store.vaultProfiles[identity.userId];
    const items: VaultItemMetadata[] = this.store.vaultItems
      .filter((i) => i.userId === identity.userId)
      .map((i) => ({
        id: i.id,
        category: i.category,
        title: i.title,
        createdAt: i.createdAt,
        updatedAt: i.updatedAt,
        sizeBytes: i.sizeBytes,
        encryptionAlgorithm: i.encryptionAlgorithm,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { initialized: Boolean(profile), items };
  }

  initializeVaultPassphrase(identity: CommunityIdentity, passphrase: string): { initialized: boolean } {
    this.assertModuleEnabled('vault');
    const clean = String(passphrase || '');
    if (clean.length < 6 || clean.length > 128) {
      throw new Error('Ombor maxfiy kaliti kamida 6 ta belgidan iborat boʻlishi shart.');
    }
    if (this.store.vaultProfiles[identity.userId]) {
      throw new Error('Shaxsiy ombor allaqachon faollashtirilgan.');
    }
    const verifierSalt = crypto.randomBytes(16).toString('hex');
    const verifierHash = crypto.scryptSync(clean, verifierSalt, 32).toString('hex');
    const now = new Date().toISOString();
    this.store.vaultProfiles[identity.userId] = {
      userId: identity.userId,
      verifierSalt,
      verifierHash,
      createdAt: now,
      updatedAt: now,
    };
    this.persist();
    return { initialized: true };
  }

  private assertVaultPassphrase(identity: CommunityIdentity, passphrase: string): void {
    const profile = this.store.vaultProfiles[identity.userId];
    if (!profile) {
      throw new Error('Avval shaxsiy ombor uchun maxfiy kalit yarating.');
    }
    const derived = crypto.scryptSync(String(passphrase || ''), profile.verifierSalt, 32);
    const expected = Buffer.from(profile.verifierHash, 'hex');
    if (derived.length !== expected.length || !crypto.timingSafeEqual(derived, expected)) {
      throw new Error('Maxfiy kalit notoʻgʻri. Shifrlangan maʼlumot ochilmadi.');
    }
  }

  createVaultItem(
    identity: CommunityIdentity,
    input: { passphrase: string; category: VaultCategory; title: string; secretContent: string }
  ): VaultItemMetadata {
    this.assertModuleEnabled('vault');
    this.assertVaultPassphrase(identity, input.passphrase);

    const allowedCats: VaultCategory[] = ['document', 'wasiyat', 'financial_note', 'family_record', 'emergency'];
    if (!allowedCats.includes(input.category)) throw new Error('Notoʻgʻri ombor kategoriyasi.');
    const title = String(input.title || '').trim().slice(0, 120);
    const secretContent = String(input.secretContent || '');
    if (title.length < 2 || secretContent.trim().length < 1 || secretContent.length > 32_000) {
      throw new Error('Sarlavha va shifrlanadigan matn (maks. 32KB) kiritilishi shart.');
    }

    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(input.passphrase, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(secretContent, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const now = new Date().toISOString();

    const stored: StoredEncryptedVaultItem = {
      id: `vlt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      userId: identity.userId,
      category: input.category,
      title,
      saltHex: salt.toString('hex'),
      ivHex: iv.toString('hex'),
      authTagHex: authTag.toString('hex'),
      ciphertextBase64: encrypted.toString('base64'),
      sizeBytes: Buffer.byteLength(secretContent, 'utf8'),
      encryptionAlgorithm: 'aes-256-gcm',
      createdAt: now,
      updatedAt: now,
    };

    this.store.vaultItems.unshift(stored);
    this.persist();

    return {
      id: stored.id,
      category: stored.category,
      title: stored.title,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      sizeBytes: stored.sizeBytes,
      encryptionAlgorithm: stored.encryptionAlgorithm,
    };
  }

  decryptVaultItem(
    identity: CommunityIdentity,
    itemId: string,
    passphrase: string
  ): VaultItemDecrypted {
    this.assertModuleEnabled('vault');
    this.assertVaultPassphrase(identity, passphrase);
    const item = this.store.vaultItems.find((i) => i.id === itemId && i.userId === identity.userId);
    if (!item) throw new Error('Shifrlangan yozuv topilmadi yoki sizga tegishli emas.');

    const key = crypto.scryptSync(passphrase, Buffer.from(item.saltHex, 'hex'), 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(item.ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(item.authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(item.ciphertextBase64, 'base64')),
      decipher.final(),
    ]).toString('utf8');

    return {
      id: item.id,
      category: item.category,
      title: item.title,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      sizeBytes: item.sizeBytes,
      encryptionAlgorithm: item.encryptionAlgorithm,
      secretContent: decrypted,
    };
  }

  deleteVaultItem(identity: CommunityIdentity, itemId: string, passphrase: string): { deleted: boolean } {
    this.assertModuleEnabled('vault');
    this.assertVaultPassphrase(identity, passphrase);
    const idx = this.store.vaultItems.findIndex((i) => i.id === itemId && i.userId === identity.userId);
    if (idx < 0) throw new Error('Yozuv topilmadi yoki sizga tegishli emas.');
    this.store.vaultItems.splice(idx, 1);
    this.persist();
    return { deleted: true };
  }

  // ==================== ADMIN CONTROL CENTER ====================

  getAdminOverview(): ZiyoAdminOverview {
    const financeUsers = new Set(this.store.financeTransactions.map((t) => t.userId));
    return {
      modules: this.store.modules,
      stats: {
        totalBookings: this.store.bookings.length,
        pendingBookings: this.store.bookings.filter((b) => b.status === 'pending').length,
        totalMahallaPosts: this.store.mahallaPosts.length,
        totalVolunteerCampaigns: this.store.volunteerCampaigns.length,
        pendingVolunteerHours: this.store.volunteerHours.filter((h) => h.status === 'pending').length,
        totalLanguageLearners: Object.keys(this.store.languageProgress).length,
        totalKidsStories: this.store.kidsStories.length,
        encryptedVaultRecordsCount: this.store.vaultItems.length,
        activeFinanceUsersCount: financeUsers.size,
      },
      bookings: this.store.bookings.slice(0, 100),
      mahallaPosts: this.store.mahallaPosts.slice(0, 100),
      volunteerCampaigns: this.store.volunteerCampaigns.slice(0, 100),
      volunteerHours: this.store.volunteerHours.slice(0, 100),
      kidsStories: this.store.kidsStories,
      auditLogs: this.store.auditLogs.slice(0, 100),
    };
  }

  adminToggleModule(
    admin: CommunityIdentity,
    moduleId: ZiyoPriorityModuleId,
    enabled: boolean,
    maintenanceNote?: string
  ): ZiyoModuleToggleConfig {
    if (!PRIORITY_MODULE_IDS.includes(moduleId)) {
      throw new Error('Nomaʼlum ZIYO moduli.');
    }
    const existing = this.store.modules.find((m) => m.id === moduleId);
    const now = new Date().toISOString();
    if (existing) {
      existing.enabled = Boolean(enabled);
      existing.maintenanceNote = maintenanceNote ? String(maintenanceNote).trim().slice(0, 200) : undefined;
      existing.updatedAt = now;
      existing.updatedBy = admin.displayName;
    } else {
      this.store.modules.push({
        id: moduleId,
        enabled: Boolean(enabled),
        maintenanceNote,
        updatedAt: now,
        updatedBy: admin.displayName,
      });
    }
    this.recordAudit(
      admin,
      enabled ? 'module_enabled' : 'module_disabled',
      moduleId,
      `ZIYO ${moduleId} -> ${enabled ? 'ON' : 'OFF'}`
    );
    this.persist();
    return this.store.modules.find((m) => m.id === moduleId)!;
  }
}
