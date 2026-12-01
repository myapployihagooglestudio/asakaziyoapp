import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  EditorialAnnouncementItem,
  EditorialAnalyticsSummary,
  EditorialArticle,
  EditorialAudioItem,
  EditorialAuthor,
  EditorialCategory,
  EditorialEventItem,
  EditorialGalleryItem,
  EditorialNewsItem,
  EditorialReelItem,
  EditorialRevision,
  EditorialSearchQueryStat,
  EditorialWorkflowStatus,
  MediaLibraryAsset,
} from '../types/editorial';

export interface EditorialCmsStore {
  version: number;
  updatedAt: string;
  categories: EditorialCategory[];
  authors: EditorialAuthor[];
  articles: EditorialArticle[];
  news: EditorialNewsItem[];
  audio: EditorialAudioItem[];
  reels: EditorialReelItem[];
  galleries: EditorialGalleryItem[];
  announcements: EditorialAnnouncementItem[];
  events: EditorialEventItem[];
  mediaLibrary: MediaLibraryAsset[];
  analytics: {
    pageViews: number;
    searchQueries: EditorialSearchQueryStat[];
    trafficSources: Record<string, number>;
  };
}

export interface EditorialCmsDeps {
  storePath?: string;
  uploadsRoot?: string;
  serverWriteFirestoreDoc?: (
    collectionName: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success: boolean; error?: string }>;
  onPublishToTelegram?: (payload: {
    kind: 'article' | 'news' | 'announcement' | 'event';
    id: string;
    slug: string;
    title: string;
    summary: string;
    category: string;
    actor: string;
  }) => Promise<void>;
}

const VALID_STATUSES = new Set<EditorialWorkflowStatus>([
  'draft',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'archived',
]);

export function slugifyEditorialText(input: string, fallbackPrefix = 'item'): string {
  const cleaned = String(input || '')
    .toLowerCase()
    .replace(/o['ʻʼ‘’`]/g, 'o')
    .replace(/g['ʻʼ‘’`]/g, 'g')
    .replace(/[ʻʼ‘’`'"]/g, '')
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .replace(/ö/g, 'o')
    .replace(/ğ/g, 'g')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 88);
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function buildDefaultCategories(): EditorialCategory[] {
  const raw: Array<[string, string, string, string, string]> = [
    ['islom-va-marifat', 'Islom va maʼrifat', 'Ислом ва маърифат', 'Ислам и просвещение', 'Islam & Enlightenment'],
    ['quron-va-tafsir', 'Qurʼon va tafsir', 'Қуръон ва тафсир', 'Коран и тафсир', 'Quran & Tafsir'],
    ['hadis-va-sunnat', 'Hadis va sunnat', 'Ҳадис ва суннат', 'Хадисы и Сунна', 'Hadith & Sunnah'],
    ['ilm-va-talim', 'Ilm va taʼlim', 'Илм ва таълим', 'Знание и образование', 'Knowledge & Education'],
    ['manaviyat-va-tarbiya', 'Maʼnaviyat va tarbiya', 'Маънавият ва тарбия', 'Духовность и воспитание', 'Spirituality & Upbringing'],
    ['oila-va-jamiyat', 'Oila va jamiyat', 'Оила ва жамият', 'Семья и общество', 'Family & Society'],
    ['tarix-va-meros', 'Tarix va meros', 'Тарих ва мерос', 'История и наследие', 'History & Heritage'],
    ['masjid-va-diniy-hayot', 'Masjid va diniy hayot', 'Масжид ва диний ҳаёт', 'Мечеть и религиозная жизнь', 'Mosque & Community Life'],
    ['soglom-turmush-va-odob', 'Sogʻlom turmush va odob', 'Соғлом турмуш ва одоб', 'Здоровый образ жизни и этикет', 'Wellbeing & Adab'],
    ['texnologiya-va-zamonaviy-hayot', 'Texnologiya va zamonaviy hayot', 'Технология ва замонавий ҳаёт', 'Технологии и современная жизнь', 'Technology & Modern Life'],
    ['asaka-va-hududiy-xabarlar', 'Asaka va hududiy xabarlar', 'Асака ва ҳудудий хабарлар', 'Новости Асаки и региона', 'Asaka & Regional News'],
    ['tahliliy-maqolalar', 'Tahliliy maqolalar', 'Таҳлилий мақолалар', 'Аналитические статьи', 'Analytical Essays'],
    ['intervyular', 'Intervyular', 'Интервьюлар', 'Интервью', 'Interviews'],
    ['maxsus-loyihalar', 'Maxsus loyihalar', 'Махсус лойиҳалар', 'Спецпроекты', 'Special Projects'],
  ];

  return raw.map(([slug, uz, cyrl, ru, en], idx) => ({
    id: `cat-${slug}`,
    slug,
    name: uz,
    description: `${uz} yoʻnalishidagi tahririyat tomonidan tasdiqlangan ilmiy-maʼrifiy materiallar.`,
    order: idx + 1,
    isActive: true,
    translations: {
      'uz-Cyrl': { name: cyrl },
      ru: { name: ru },
      en: { name: en },
    },
  }));
}

function buildDefaultAuthors(): EditorialAuthor[] {
  return [
    {
      id: 'author-abdulloh',
      slug: 'abdulloh-orinboyev',
      name: 'Abdulloh domla Oʻrinboyev',
      role: 'Islomshunos, Bosh muharrir maslahatchisi',
      bio: 'Qurʼon ilmlari, tafsir va maʼnaviy tarbiya yoʻnalishida 20 yillik tajribaga ega tadqiqotchi va ustoz.',
      avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
      verified: true,
    },
    {
      id: 'author-muzaffarxon',
      slug: 'muzaffarxon-qosimov',
      name: 'Ustoz Muzaffarxon Qosimov',
      role: 'Mudarris, tahliliy maqolalar muallifi',
      bio: 'Hadisshunoslik, vaqt intizomi va zamonaviy oila odoblari boʻyicha ilmiy maqolalar hamda suhbatlar muallifi.',
      avatarUrl: '/images/asaka-ziyo-logo-crest.png',
      verified: true,
    },
    {
      id: 'author-faxriddin',
      slug: 'faxriddin-mamasaidov',
      name: 'Faxriddin domla Mamasaidov',
      role: 'Tarixchi-sharqshunos',
      bio: 'Fargʻona vodiysi va Movarounnahr allomalari merosi, qoʻlyozma manbalar hamda madrasalar tarixi boʻyicha tadqiqotchi.',
      avatarUrl: '/images/editorial_manuscript_study.jpg',
      verified: true,
    },
    {
      id: 'author-tahririyat',
      slug: 'asaka-ziyo-tahririyati',
      name: 'ASAKA ZIYO Tahririyati',
      role: 'Rasmiy axborot va maxsus loyihalar guruhi',
      bio: 'Asaka shahri va Andijon viloyati diniy-maʼrifiy hayotini xolis, manbali va ishonchli yorituvchi tahririyat.',
      avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
      verified: true,
    },
  ];
}

function buildDefaultStore(): EditorialCmsStore {
  const now = '2026-11-30T06:00:00.000Z';
  const categories = buildDefaultCategories();
  const authors = buildDefaultAuthors();

  const articles: EditorialArticle[] = [
    {
      id: 'ed-art-1',
      slug: 'quron-qiroati-va-tadabbur-odoblari',
      originalLocale: 'uz-Latn',
      title: 'Qurʼon qiroati va tadabbur odoblari: Qalbni nurlantiruvchi amallar',
      subtitle: 'Kalomullohni shunchaki til bilan emas, butun vujud, tafakkur va xushuʼ bilan oʻqishning ruhiy hamda ilmiy asoslari',
      excerpt: 'Qurʼoni Karim — bashariyat uchun hidoyat, shifo va najot manbaidir. Uni tadabbur bilan oʻqish inson qalbida xotirjamlik va sobitqadamlik uygʻotadi.',
      categorySlug: 'quron-va-tafsir',
      sectionTag: 'article',
      authorId: 'author-abdulloh',
      coverImage: '/images/quran_illumination_art_1793634658336.jpg',
      coverCaption: 'Klassik naqshli Qurʼoni Karim nusxasi — tilovat va tadabbur ramzi',
      coverCredit: 'ASAKA ZIYO Media Arxivi',
      readTimeMinutes: 7,
      status: 'published',
      isFeatured: true,
      isEditorsPick: true,
      isRecommended: true,
      publishedAt: '2026-11-28T07:30:00.000Z',
      updatedAt: '2026-11-29T09:15:00.000Z',
      viewsCount: 4820,
      likesCount: 394,
      bookmarksCount: 218,
      tags: ['Qurʼon', 'Tadabbur', 'Tajvid', 'Qalb tarbiyasi'],
      blocks: [
        {
          id: 'b1',
          type: 'paragraph',
          text: 'Alloh taoloning Kalomi boʻlmish Qurʼoni Karim bandalarga nozil qilingan eng ulugʻ ilohiy dasturdir. Har bir moʻmin uchun ushbu muborak kitobni tilovat qilish va uning maʼnolariga chuqur nazar solish qalb xotirjamligining asosiy manbaidir.',
        },
        {
          id: 'b2',
          type: 'heading2',
          text: 'Zohiriy va botiniy odoblar uygʻunligi',
        },
        {
          id: 'b3',
          type: 'paragraph',
          text: 'Moʻtabar ulamolarimiz bayon qilganlaridek, Qurʼon tilovatining zohiriy va botiniy odoblari mavjud. Zohiriy odoblarga tahoratli boʻlish, pokiza joyda qiblaga yuzlanib oʻtirish va harflarni tajvid qoidalari bilan toʻgʻri talaffuz qilish kiradi. Botiniy odoblar esa qalbni chalgʻituvchi fikrlardan forigʻ qilish va oyat xitobini oʻziga qaratilgan deb his qilishdir.',
        },
        {
          id: 'b4',
          type: 'quote',
          text: '«Qurʼonni tartil bilan, dona-dona va tushunib oʻqing. Zero, qalb oyatlar maʼnosidan quvvat va halovat topadi.»',
          attribution: 'Imom Gʻazzoliy, «Ihyou ulumid-din» sharhlaridan',
        },
        {
          id: 'b5',
          type: 'heading3',
          text: 'Kundalik barqaror tadabbur rejasi',
        },
        {
          id: 'b6',
          type: 'list',
          ordered: false,
          items: [
            'Har kuni bomdod namozidan keyin kamida 10–15 daqiqa sokin tilovat va tarjima mutolaasi.',
            'Oʻqilgan oyatlardan bitta amaliy xulosa chiqarib, kun davomida hayotga tatbiq etish.',
            'Haftada bir marta moʻtabar tafsir kitoblaridan suraning nozil boʻlish sabablarini oʻrganish.',
          ],
        },
        {
          id: 'b7',
          type: 'table',
          headers: ['Bosqich', 'Tavsiya etilgan vaqt', 'Asosiy maqsad'],
          rows: [
            ['Tonggi tilovat', '15 daqiqa (Bomdoddan soʻng)', 'Tajvid va ravon qiroat'],
            ['Maʼno tarjimasi', '10 daqiqa (Peshin/Asr)', 'Oyatlar mazmunini anglash'],
            ['Kechki murojaʼa', '10 daqiqa (Xuftondan oldin)', 'Yodlangan suralarni mustahkamlash'],
          ],
        },
        {
          id: 'b8',
          type: 'image',
          imageUrl: '/images/editorial_manuscript_study.jpg',
          caption: 'Kutubxonada klassik tafsir va qoʻlyozma manbalarni oʻrganish jarayoni',
          credit: 'ASAKA ZIYO Fotomuxbiri',
          altText: 'Illuminated Quran manuscript on walnut bookstand in Uzbek scholarly library',
        },
        {
          id: 'b9',
          type: 'paragraph',
          text: 'Asaka ahli azaldan qiroat va ilmga oshno boʻlib kelgan. Xonadonlarda Qurʼon tilovati va uning maʼnolarini farzandlar bilan muhokama qilish oilaviy totuvlik va maʼnaviy immunitetni mustahkamlaydi.',
        },
      ],
      sources: [
        { label: 'Imom Gʻazzoliy — Ihyou ulumid-din (Tilovat odoblari bobi)', reference: '1-jild, 274-bet' },
        { label: 'Shayx Muhammad Sodiq Muhammad Yusuf — Tafsiri Hilol', reference: 'Muzzammil surasi, 4-oyat sharhi' },
      ],
      seo: {
        title: 'Qurʼon qiroati va tadabbur odoblari | ASAKA ZIYO Maqolalar',
        description: 'Qurʼoni Karimni tajvid va tadabbur bilan oʻqishning zohiriy hamda botiniy odoblari, kundalik mutolaa rejasi va ulamolar tavsiyalari.',
        ogImage: '/images/quran_illumination_art_1793634658336.jpg',
        keywords: ['Qurʼon', 'tadabbur', 'tajvid', 'Asaka Ziyo', 'maqola'],
      },
      translations: {
        'uz-Cyrl': {
          title: 'Қуръон қироати ва тадаббур одоблари: Қалбни нурлантирувчи амаллар',
          subtitle: 'Каломуллоҳни шунчаки тил билан эмас, бутун вужуд ва тафаккур билан ўқишнинг руҳий сирлари',
          excerpt: 'Қуръони Карим — башарият учун ҳидоят, шифо ва нажот манбаидир. Уни тадаббур билан ўқиш қалб хотиржамлигини беради.',
        },
        ru: {
          title: 'Этика чтения Корана и глубокого размышления: Озарение сердец',
          subtitle: 'Духовные и научные основы осознанного чтения Священного Корана',
          excerpt: 'Священный Коран — источник верного руководства, исцеления и душевного покоя для каждого верующего.',
        },
        en: {
          title: 'Etiquette of Quran Recitation and Contemplation: Illuminating the Heart',
          subtitle: 'Spiritual and scholarly foundations for reciting the Divine Word with presence and reflection',
          excerpt: 'The Holy Quran is the supreme source of guidance and tranquility; contemplative reading transforms daily character.',
        },
      },
      revisions: [
        {
          id: 'rev-1',
          timestamp: '2026-11-28T07:30:00.000Z',
          actor: 'menageradmin',
          status: 'published',
          summary: 'Birinchi tahririy nashr tasdiqlandi',
          titleSnapshot: 'Qurʼon qiroati va tadabbur odoblari: Qalbni nurlantiruvchi amallar',
          blocksCount: 9,
        },
      ],
    },
    {
      id: 'ed-art-2',
      slug: 'fargona-vodiysi-va-andijon-allomalari-ilmiy-merosi',
      originalLocale: 'uz-Latn',
      title: 'Fargʻona vodiysi va Andijon allomalari: Ilmiy meros, madrasalar va anʼana',
      subtitle: 'Movarounnahr zaminida yetishib chiqqan buyuk faqihlar, muhaddislar va mufassirlarning jahon tamaddunidagi oʻrni',
      excerpt: 'Andijon va Asaka zamini azaldan ilm-fan, fiqh va hadis maktablari gullab-yashnagan maʼrifat markazlaridan biri boʻlib kelgan.',
      categorySlug: 'tarix-va-meros',
      sectionTag: 'article',
      authorId: 'author-faxriddin',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      coverCaption: 'Vodiy meʼmorchiligi va tarixiy masjid hovlisida tonggi quyosh nurlari',
      coverCredit: 'ASAKA ZIYO Tarixiy Loyihasi',
      readTimeMinutes: 9,
      status: 'published',
      isFeatured: true,
      isEditorsPick: true,
      isRecommended: true,
      publishedAt: '2026-11-26T09:00:00.000Z',
      updatedAt: '2026-11-26T11:20:00.000Z',
      viewsCount: 3650,
      likesCount: 287,
      bookmarksCount: 164,
      tags: ['Tarix', 'Fargʻona vodiysi', 'Andijon', 'Margʻinoniy', 'Meros'],
      blocks: [
        {
          id: 'h1',
          type: 'paragraph',
          text: 'Movarounnahr mintaqasi, xususan Fargʻona vodiysi asrlar davomida butun islom olamiga mayoq boʻlgan olimlar beshigi boʻlib kelgan. Imom Burhoniddin Margʻinoniyning «Hidoya» asari bugun ham jahon miqyosida hanafiy fiqhining eng nufuzli manbasi sifatida oʻrganiladi.',
        },
        {
          id: 'h2',
          type: 'heading2',
          text: 'Asaka va Andijon madrasalarining oʻquv anʼanalari',
        },
        {
          id: 'h3',
          type: 'paragraph',
          text: 'Tarixiy vaqf hujjatlarida Asaka va atrofdagi qishloqlarda faoliyat yuritgan madrasalar, boy qoʻlyozma kutubxonalar va xattotlik maktablari haqida qimmatli maʼlumotlar saqlangan. Ushbu maskanlarda nafaqat fiqh va hadis, balki mantiq, arab tili balogʻati, tibbiyot va falakiyot ham chuqur oʻqitilgan.',
        },
        {
          id: 'h4',
          type: 'quote',
          text: '«Ilm oʻrganing, chunki ilm qorongʻulikda mayoq, yolgʻizlikda sodiq doʻst va jamiyatda sharaf mezoni boʻladi.»',
          attribution: 'Movarounnahr ustozlari hikmatlaridan',
        },
        {
          id: 'h5',
          type: 'paragraph',
          text: 'Bugungi raqamli davrda ajdodlarimiz qoldirgan boy ilmiy merosni xolis manbalar asosida zamonaviy avlodga yetkazish har bir ziyoli va maʼrifatparvar insonning muhim vazifasidir.',
        },
      ],
      sources: [
        { label: 'Burhoniddin Margʻinoniy — Al-Hidoya ilmiy tadqiqotlari' },
        { label: 'Fargʻona vodiysi qoʻlyozma fondlari katalogi' },
      ],
      translations: {
        'uz-Cyrl': {
          title: 'Фарғона водийси ва Андижон алломалари: Илмий мерос ва анъана',
          subtitle: 'Мовароуннаҳр заминида етишиб чиққан буюк фақиҳлар ва муҳаддислар мероси',
          excerpt: 'Андижон ва Асака замини азалдан илм-фан, фиқҳ ва ҳадис мактаблари гуллаб-яшнаган маърифат марказидир.',
        },
        ru: {
          title: 'Ученые Ферганской долины и Андижана: Научное наследие и традиции',
          subtitle: 'Вклад великих правоведов и мухаддисов Мавераннахра в мировую цивилизацию',
          excerpt: 'Земля Андижана и Асаки издавна славилась школами фикха, хадисоведения и богатыми рукописными библиотеками.',
        },
        en: {
          title: 'Scholars of the Fergana Valley and Andijan: Intellectual Heritage & Tradition',
          subtitle: 'How jurists, traditionists, and educators of Transoxiana shaped classical Islamic scholarship',
          excerpt: 'Andijan and Asaka have historically flourished as centers of jurisprudence, manuscript preservation, and education.',
        },
      },
    },
    {
      id: 'ed-art-3',
      slug: 'raqamli-asrda-vaqt-barakasi-va-diqqat-intizomi',
      originalLocale: 'uz-Latn',
      title: 'Raqamli asrda vaqt barakasi: Chalgʻituvchi oqimlar ichida xotirjam kun tartibi',
      subtitle: 'Smartfon va ijtimoiy tarmoqlar davrida ibodat, ilm va oilaviy masʼuliyat oʻrtasidagi oltin muvozanat',
      excerpt: 'Inson umri sanoqli nafaslardan iborat. Zamonaviy texnologiyalardan ongli foydalanish orqali kunning har bir soatini barakali qilish usullari.',
      categorySlug: 'texnologiya-va-zamonaviy-hayot',
      sectionTag: 'article',
      authorId: 'author-muzaffarxon',
      coverImage: '/images/islamic_scholarship_library_1793634659800.jpg',
      coverCaption: 'Sokin mutolaa va ongli rejalashtirish — raqamli chalgʻishlarga qarshi eng samarali vosita',
      coverCredit: 'ASAKA ZIYO Tahririyati',
      readTimeMinutes: 6,
      status: 'published',
      isFeatured: false,
      isEditorsPick: true,
      isRecommended: true,
      publishedAt: '2026-11-24T10:00:00.000Z',
      updatedAt: '2026-11-25T08:00:00.000Z',
      viewsCount: 2940,
      likesCount: 245,
      bookmarksCount: 152,
      tags: ['Vaqt', 'Texnologiya', 'Intizom', 'Maʼnaviyat'],
      blocks: [
        {
          id: 't1',
          type: 'paragraph',
          text: 'Alloh taolo Qurʼoni Karimda asrga, tongga va kechaga qasam ichib, insoniyat eʼtiborini vaqt neʼmatining beqiyos qadriga qaratadi. Bugungi axborot oqimi tezlashgan davrda eng katta sinovlardan biri — diqqatni jamlash va vaqtni behuda sarflamaslikdir.',
        },
        {
          id: 't2',
          type: 'heading2',
          text: 'Besh vaqt namoz — kun tartibining ilohiy arxitekturasi',
        },
        {
          id: 't3',
          type: 'paragraph',
          text: 'Besh vaqt namoz inson kunini tabiiy va barakali boʻlaklarga ajratadi. Bomdoddan quyosh chiqqunga qadar boʻlgan vaqt ilm va muhim ishlar uchun, peshin va asr oraligʻi kasb-kor va ijod uchun, shomdan keyingi soatlar esa oila davrasi va dam olish uchun eng qulay palladir.',
        },
        {
          id: 't4',
          type: 'list',
          ordered: true,
          items: [
            'Tonggi birinchi 30 daqiqada telefonga emas, zikr va kunlik maqsadlarga yuzlaning.',
            'Keraksiz bildirishnomalarni oʻchirib, faqat zarur xabar va namoz eslatmalarini qoldiring.',
            'Haftada bir kun «raqamli sokinlik» soatini joriy qilib, kitob mutolaasi va oilaviy suhbatga ajrating.',
          ],
        },
      ],
      sources: [{ label: 'Hasan Basriy hikmatlari va Imom Ibn Qayyim asarlari' }],
    },
    {
      id: 'ed-art-4',
      slug: 'oila-mustahkamligi-va-farzand-tarbiyasida-mehr-mezoni',
      originalLocale: 'uz-Latn',
      title: 'Oila mustahkamligi va farzand tarbiyasida mehr hamda adolat mezoni',
      subtitle: 'Nabaviy sunnat asosida xonadonda ishonch, shirinsoʻzlik va masʼuliyat muhitini barpo etish',
      excerpt: 'Sogʻlom jamiyatning poydevori — mehr-muhabbat va oʻzaro hurmat ustiga qurilgan oiladir. Farzand tarbiyasida shaxsiy namuna qanday rol oʻynaydi?',
      categorySlug: 'oila-va-jamiyat',
      sectionTag: 'talk',
      authorId: 'author-muzaffarxon',
      coverImage: '/images/asaka_dawn_spiritual_1793634658872.jpg',
      coverCaption: 'Xonadondagi xotirjamlik va oʻzaro hurmat — barqaror jamiyat poydevori',
      coverCredit: 'ASAKA ZIYO Media',
      readTimeMinutes: 8,
      status: 'published',
      isFeatured: false,
      isEditorsPick: false,
      isRecommended: true,
      publishedAt: '2026-11-22T08:00:00.000Z',
      updatedAt: '2026-11-22T08:00:00.000Z',
      viewsCount: 2510,
      likesCount: 210,
      bookmarksCount: 119,
      tags: ['Oila', 'Tarbiya', 'Sunnat', 'Jamiyat'],
      blocks: [
        {
          id: 'o1',
          type: 'paragraph',
          text: 'Paygʻambarimiz sollallohu alayhi vasallam oila aʼzolariga nisbatan eng goʻzal muomala qiluvchi zot edilar. U zotning hayot yoʻllari har bir ota-ona va turmush oʻrtoq uchun amaliy maktabdir.',
        },
        {
          id: 'o2',
          type: 'heading2',
          text: 'Tarbiya nasihatdan koʻra shaxsiy namunadan boshlanadi',
        },
        {
          id: 'o3',
          type: 'paragraph',
          text: 'Bolalar ota-onaning aytgan gapidan koʻra uning kundalik xatti-harakatini, muomalasini va qiyin vaziyatlarda oʻzini qanday tutishini kuzatib ulgʻayadi. Xonadonda kitob oʻqish, rostgoʻylik va kattalarga ehtirom tabiiy odatga aylangan boʻlsa, farzand ham shu ruhda kamol topadi.',
        },
      ],
      sources: [{ label: 'Sahihul Buxoriy, Adab kitobi' }],
    },
    {
      id: 'ed-art-5',
      slug: 'intervyu-asaka-qiroat-maktabi-va-yosh-qorilar-tayyorlash',
      originalLocale: 'uz-Latn',
      title: 'Maxsus intervyu: Asakada qiroat maktabi anʼanalari va yosh qorilarni yetishtirish tajribasi',
      subtitle: 'Ustoz Abdulloh domla bilan tajvid taʼlimi, hifz metodikasi va zamonaviy raqamli vositalar haqida ochiq suhbat',
      excerpt: 'Yosh avlodda Qurʼonga muhabbat uygʻotish, ustoz-shogird anʼanasini asrash va hifzda izchillikka erishish boʻyicha amaliy tavsiyalar.',
      categorySlug: 'intervyular',
      sectionTag: 'interview',
      authorId: 'author-tahririyat',
      coverImage: '/images/editorial_audio_studio.jpg',
      coverCaption: 'ASAKA ZIYO studiyasida oʻtkazilgan maxsus tahririy suhbat',
      coverCredit: 'ASAKA ZIYO Studio',
      readTimeMinutes: 10,
      status: 'published',
      isFeatured: true,
      isEditorsPick: false,
      isRecommended: true,
      publishedAt: '2026-11-27T14:00:00.000Z',
      updatedAt: '2026-11-27T14:00:00.000Z',
      viewsCount: 3180,
      likesCount: 278,
      bookmarksCount: 141,
      tags: ['Intervyu', 'Hifz', 'Qiroat', 'Asaka'],
      blocks: [
        {
          id: 'i1',
          type: 'paragraph',
          text: 'Bugun Asaka shahrida Qurʼon savodxonligi va tajvid ilmlariga qiziqayotgan yoshlar soni yildan-yilga ortib bormoqda. Tahririyatimiz ustoz Abdulloh domla Oʻrinboyev bilan qiroat maktabining bugungi vazifalari haqida suhbatlashdi.',
        },
        {
          id: 'i2',
          type: 'heading2',
          text: '— Ustoz, Qurʼon yodlashni boshlayotgan yoshlar uchun eng birinchi shart nima?',
        },
        {
          id: 'i3',
          type: 'paragraph',
          text: '— Eng birinchi shart — xolis niyat va harflarning maxrajini ustoz huzurida toʻgʻri yoʻlga qoʻyishdir. Koʻp yodlashdan koʻra, har kuni oz-ozdan, lekin uzluksiz va xatosiz takrorlash (murojaʼa) uzoq muddatli natija beradi.',
        },
        {
          id: 'i4',
          type: 'quote',
          text: '«Hifzda gʻolib boʻladigan kishi eng tez yodlagan emas, balki har kuni sadoqat bilan murojaʼa qilgan kishidir.»',
          attribution: 'Abdulloh domla Oʻrinboyev',
        },
      ],
      sources: [{ label: 'ASAKA ZIYO maxsus suhbati, 2026-yil noyabr' }],
    },
    {
      id: 'ed-art-6',
      slug: 'hadis-va-sunnatni-tushunishda-manba-aniqligi',
      originalLocale: 'uz-Latn',
      title: 'Hadis va sunnatni oʻrganishda manba aniqligi va sanad ilmining ahamiyati',
      subtitle: 'Ijtimoiy tarmoqlarda tarqalayotgan asossiz rivoyatlarni sahih hadislardan qanday ajratish mumkin?',
      excerpt: 'Muhaddis allomalarimiz, jumladan Imom Buxoriy tomonidan ishlab chiqilgan ilmiy tekshiruv mezonlari bugungi axborot asrida yanada dolzarbdir.',
      categorySlug: 'hadis-va-sunnat',
      sectionTag: 'lecture',
      authorId: 'author-abdulloh',
      coverImage: '/images/editorial_manuscript_study.jpg',
      coverCaption: 'Hadis toʻplamlari va manba tekshiruvi ilmiy mezonlari',
      coverCredit: 'ASAKA ZIYO Ilmiy Boʻlimi',
      readTimeMinutes: 7,
      status: 'published',
      isFeatured: false,
      isEditorsPick: true,
      isRecommended: false,
      publishedAt: '2026-11-20T06:30:00.000Z',
      updatedAt: '2026-11-20T06:30:00.000Z',
      viewsCount: 2290,
      likesCount: 196,
      bookmarksCount: 134,
      tags: ['Hadis', 'Imom Buxoriy', 'Manbashunoslik', 'Ilm'],
      blocks: [
        {
          id: 'hd1',
          type: 'paragraph',
          text: 'Islom ilmiy tamaddunining eng buyuk yutuqlaridan biri — isnod (roviylar zanjiri) va matn tanqidi ilmidir. Imom Buxoriy va Imom Muslim kabi buyuk vatandoshlarimiz har bir hadisni toʻplashda qatʼiy ilmiy mezonlarga tayanganlar.',
        },
        {
          id: 'hd2',
          type: 'heading2',
          text: 'Axborot tekshiruvi — zamonaviy musulmon masʼuliyati',
        },
        {
          id: 'hd3',
          type: 'paragraph',
          text: 'Bugungi kunda biror hikmat yoki rivoyatni ulashishdan avval uning ishonchli manbasi, kitob nomi va hadis raqamini tekshirish ham ilmiy omonat, ham maʼnaviy masʼuliyat hisoblanadi.',
        },
      ],
      sources: [{ label: 'Sahihul Buxoriy muqaddimasi' }, { label: 'Shayx Muhammad Sodiq Muhammad Yusuf — Mustalahul Hadis' }],
    },
  ];

  const news: EditorialNewsItem[] = [
    {
      id: 'ed-news-1',
      slug: 'asaka-markaziy-jome-masjidida-yangi-qiroat-zali-va-kutubxona-ochildi',
      originalLocale: 'uz-Latn',
      title: 'Asaka markaziy jome masjidida yangi zamonaviy qiroat zali va maʼrifat kutubxonasi ochildi',
      summary: 'Asaka shahridagi markaziy jome masjidida yoshlar va mutolaa ixlosmandlari uchun 3000 dan ortiq ilmiy-maʼrifiy kitoblar fondiga ega kutubxona foydalanishga topshirildi.',
      bodyParagraphs: [
        'Asaka markaziy jome masjidi qoshida toʻliq taʼmirdan chiqarilgan zamonaviy kutubxona va qiroat zali rasman ish boshladi. Yangi maskanda tafsir, hadis, fiqh, tarix hamda oʻzbek adabiyotiga oid 3000 dan ziyod nashrlar jamlangan.',
        'Kutubxonada alohida sokin mutolaa stollari, yoshlar uchun tajvid va arab yozuvi boʻyicha oʻquv burchagi hamda raqamli katalog tizimi yoʻlga qoʻyildi.',
        'Masjid maʼmuriyatining maʼlum qilishicha, kutubxona har kuni soat 09:00 dan 18:00 gacha barcha shahar aholisi uchun bepul xizmat koʻrsatadi.',
      ],
      categorySlug: 'asaka-va-hududiy-xabarlar',
      newsType: 'regional',
      sourceName: 'Asaka Ziyo Rasmiy Axborot Xizmati',
      sourceUrl: '/media/news',
      isVerifiedFact: true,
      authorId: 'author-tahririyat',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      coverCaption: 'Asaka markaziy jome masjidi hovlisi va yangi maʼrifat markazi binosi',
      coverCredit: 'ASAKA ZIYO Axborot Xizmati',
      tags: ['Asaka', 'Kutubxona', 'Masjid', 'Maʼrifat'],
      status: 'published',
      isImportant: true,
      isBreaking: true,
      publishedAt: '2026-11-30T05:10:00.000Z',
      updatedAt: '2026-11-30T06:00:00.000Z',
      viewsCount: 1890,
      likesCount: 162,
      translations: {
        'uz-Cyrl': {
          title: 'Асака марказий жоме масжидида янги замонавий қироат зали ва кутубхона очилди',
          summary: 'Асака шаҳридаги марказий жоме масжидида 3000 дан ортиқ китоб фондига эга янги маърифат кутубхонаси иш бошлади.',
        },
        ru: {
          title: 'В центральной соборной мечети Асаки открылся новый зал чтения и библиотека',
          summary: 'Фонд новой библиотеки насчитывает свыше 3000 томов исламской и просветительской литературы.',
        },
        en: {
          title: 'New Quran Recitation Hall and Community Library Opens at Asaka Central Mosque',
          summary: 'The newly inaugurated library houses over 3,000 scholarly volumes and offers daily open reading access.',
        },
      },
    },
    {
      id: 'ed-news-2',
      slug: 'andijon-viloyati-qorilar-musobaqasi-tuman-bosqichlari-boshlandi',
      originalLocale: 'uz-Latn',
      title: 'Andijon viloyatida Qurʼon musobaqasining tuman va shahar saralash bosqichlari boshlandi',
      summary: 'Hifz va tilovat yoʻnalishlari boʻyicha oʻtkazilayotgan anʼanaviy musobaqada Asaka tumani vakillari ham faol ishtirok etmoqda.',
      bodyParagraphs: [
        'Oʻzbekiston musulmonlari idorasi Andijon viloyati vakilligi rejasiga muvofiq tuman va shaharlarda anʼanaviy Qurʼon musobaqasining saralash bosqichlari start oldi.',
        'Musobaqa ikki asosiy yoʻnalish — toʻliq hifz hamda chiroyli tilovat (tajvid) mezonlari asosida tajribali hakamlar hayʼati tomonidan baholanmoqda.',
        'Gʻoliblar viloyat bosqichiga yoʻllanma oladi va maxsus esdalik sovgʻalari bilan taqdirlanadi.',
      ],
      categorySlug: 'masjid-va-diniy-hayot',
      newsType: 'religious',
      sourceName: 'OʻMI Andijon viloyati vakilligi',
      isVerifiedFact: true,
      authorId: 'author-tahririyat',
      coverImage: '/images/asaka_islamic_architecture_1793634657962.jpg',
      coverCaption: 'Andijon viloyati tuman bosqichi ishtirokchilari tayyorgarligi',
      coverCredit: 'OʻMI Andijon Matbuot Xizmati',
      tags: ['Andijon', 'Qorilar musobaqasi', 'Qurʼon'],
      status: 'published',
      isImportant: true,
      isBreaking: false,
      publishedAt: '2026-11-29T09:30:00.000Z',
      updatedAt: '2026-11-29T10:15:00.000Z',
      viewsCount: 1540,
      likesCount: 134,
    },
    {
      id: 'ed-news-3',
      slug: 'asaka-shahri-qishki-namoz-vaqtlari-taqvimi-yangilandi',
      originalLocale: 'uz-Latn',
      title: 'Asaka shahri va tuman masjidlari uchun dekabr oyi namoz vaqtlari jadvali tasdiqlandi',
      summary: '«MuhammadSolih Hoji» jome masjidi maʼmuriyati tomonidan yangi oy uchun aniq astronomik va shariat mezonlariga mos jadval eʼlon qilindi.',
      bodyParagraphs: [
        'Asaka shahri va tuman hududi uchun 2026-yil dekabr oyi namoz vaqtlari taqvimi rasmiy tasdiqdan oʻtdi va ASAKA ZIYO platformasiga joylashtirildi.',
        'Foydalanuvchilar Web App, oʻrnatilgan PWA ilovasi, Telegram Mini App va Telegram Bot orqali kunlik azon eslatmalarini real vaqt rejimida olishlari mumkin.',
      ],
      categorySlug: 'asaka-va-hududiy-xabarlar',
      newsType: 'official',
      sourceName: '«MuhammadSolih Hoji» jome masjidi maʼmuriyati',
      isVerifiedFact: true,
      authorId: 'author-tahririyat',
      coverImage: '/images/asaka_dawn_spiritual_1793634658872.jpg',
      coverCaption: 'Asaka tonggi manzarasi va namoz vaqtlari taqvimi',
      coverCredit: 'ASAKA ZIYO',
      tags: ['Namoz vaqtlari', 'Asaka', 'Taqvim'],
      status: 'published',
      isImportant: false,
      isBreaking: false,
      publishedAt: '2026-11-28T13:45:00.000Z',
      updatedAt: '2026-11-28T14:00:00.000Z',
      viewsCount: 1320,
      likesCount: 98,
    },
  ];

  const audio: EditorialAudioItem[] = [
    {
      id: 'ed-aud-1',
      slug: 'fotiha-va-tonggi-tilovat-mishary',
      title: 'Fotiha surasi va tonggi xushuʼ tilovati',
      description: 'Shayx Mishariy Roshid al-Afosiy ijrosidagi ravon tilovat — tonggi zikr va tadabbur uchun.',
      category: 'quran_tilovat',
      speakerName: 'Shayx Mishariy al-Afosiy',
      speakerRole: 'Xalqaro Qurʼon qorisi',
      coverImage: '/images/editorial_audio_studio.jpg',
      audioUrl: 'https://server8.mp3quran.net/afs/001.mp3',
      durationSec: 52,
      tags: ['Tilovat', 'Fotiha', 'Qurʼon'],
      status: 'published',
      publishedAt: '2026-11-29T05:00:00.000Z',
      updatedAt: '2026-11-29T05:00:00.000Z',
      playsCount: 1840,
      likesCount: 210,
      linkedQuranReciterId: 'mishary',
      linkedSurahNumber: 1,
    },
    {
      id: 'ed-aud-2',
      slug: 'ixlos-falaq-nos-kechki-qiroat',
      title: 'Ixlos surasi — tiniq tajvidli qiroat',
      description: 'Kundalik tonggi va kechki zikrlarda oʻqiladigan Ixlos surasining namunaviy tajvidli ijrosi.',
      category: 'qiroat',
      speakerName: 'Shayx Mishariy al-Afosiy',
      speakerRole: 'Qori',
      coverImage: '/images/quran_illumination_art_1793634658336.jpg',
      audioUrl: 'https://server8.mp3quran.net/afs/112.mp3',
      durationSec: 28,
      tags: ['Qiroat', 'Ixlos', 'Tajvid'],
      status: 'published',
      publishedAt: '2026-11-28T06:00:00.000Z',
      updatedAt: '2026-11-28T06:00:00.000Z',
      playsCount: 1420,
      likesCount: 165,
      linkedQuranReciterId: 'mishary',
      linkedSurahNumber: 112,
    },
    {
      id: 'ed-aud-3',
      slug: 'asaka-juma-maruzasi-qoshnichilik-odoblari',
      title: 'Juma maʼruzasi: Qoʻshnichilik odoblari va mahallada mehr-oqibat',
      description: 'Asaka markaziy jome masjidida oʻqilgan haftalik juma maʼruzasining toʻliq audio yozuvi va xulosalari.',
      category: 'maruza',
      speakerName: 'Abdulloh domla Oʻrinboyev',
      speakerRole: 'Imom-xatib',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      audioUrl: '/api/audio/adhan/mishary-alafasy-standard',
      durationSec: 215,
      tags: ['Maʼruza', 'Juma', 'Odob'],
      status: 'published',
      publishedAt: '2026-11-27T11:30:00.000Z',
      updatedAt: '2026-11-27T11:30:00.000Z',
      playsCount: 1190,
      likesCount: 142,
    },
    {
      id: 'ed-aud-4',
      slug: 'asaka-ziyo-podkast-raqamli-asrda-manaviy-muvozanat',
      title: 'ASAKA ZIYO Podkast #12: Raqamli asrda maʼnaviy muvozanat va oila',
      description: 'Zamonaviy texnologiyalar, farzand tarbiyasi va kitobxonlik madaniyati haqida studiya suhbati.',
      category: 'podkast',
      speakerName: 'Ustoz Muzaffarxon Qosimov',
      speakerRole: 'Podkast boshlovchisi',
      coverImage: '/images/editorial_audio_studio.jpg',
      audioUrl: '/api/audio/adhan/mishary-alafasy-melodic',
      durationSec: 240,
      tags: ['Podkast', 'Suhbat', 'Oila'],
      status: 'published',
      publishedAt: '2026-11-25T16:00:00.000Z',
      updatedAt: '2026-11-25T16:00:00.000Z',
      playsCount: 980,
      likesCount: 118,
    },
    {
      id: 'ed-aud-5',
      slug: 'qisqa-nasihat-tonggi-baraka-va-shukr',
      title: 'Qisqa nasihat: Tonggi baraka, shukr va qalb xotirjamligi',
      description: 'Ishga yoki oʻqishga ketayotganda tinglash uchun 3 daqiqalik maʼrifiy nasihat.',
      category: 'nasihat',
      speakerName: 'Faxriddin domla Mamasaidov',
      speakerRole: 'Ustoz',
      coverImage: '/images/asaka_dawn_spiritual_1793634658872.jpg',
      audioUrl: '/api/audio/adhan/mishary-alafasy-fajr',
      durationSec: 185,
      tags: ['Nasihat', 'Shukr', 'Tong'],
      status: 'published',
      publishedAt: '2026-11-23T05:30:00.000Z',
      updatedAt: '2026-11-23T05:30:00.000Z',
      playsCount: 870,
      likesCount: 94,
    },
  ];

  const reels: EditorialReelItem[] = [
    {
      id: 'ed-reel-1',
      slug: 'asaka-tonggi-azon-va-minora-manzarasi',
      title: 'Fargʻona vodiysida tonggi sokinlik va bomdod nafasi',
      caption: 'Bomdod vaqtining barakasi haqida 45 soniyalik maʼrifiy lavha. Ovozni yoqib tinglang.',
      category: 'Maʼnaviyat',
      authorName: 'ASAKA ZIYO Studio',
      coverImage: '/images/editorial_reels_vertical.jpg',
      videoUrl: '',
      audioPreviewUrl: '/api/audio/adhan/mishary-alafasy-fajr',
      durationSec: 45,
      tags: ['Bomdod', 'Asaka', 'Reels'],
      status: 'published',
      publishedAt: '2026-11-29T04:45:00.000Z',
      updatedAt: '2026-11-29T04:45:00.000Z',
      playsCount: 3420,
      likesCount: 412,
      savesCount: 185,
      captionsText: '«Ey Allohim, ummatimning tonggi vaqtlariga baraka bergin.» — Tongni zikr va reja bilan boshlang.',
    },
    {
      id: 'ed-reel-2',
      slug: 'quron-tadabburi-1-daqiqalik-hikmat',
      title: '1 daqiqalik tadabbur: Asr surasidagi insoniyat mezoni',
      caption: 'Vaqt, iymon, solih amal, haqqa va sabrga chaqirish — najotning toʻrt ustuni.',
      category: 'Qurʼon va tafsir',
      authorName: 'Abdulloh domla Oʻrinboyev',
      coverImage: '/images/quran_illumination_art_1793634658336.jpg',
      videoUrl: '',
      audioPreviewUrl: 'https://server8.mp3quran.net/afs/103.mp3',
      durationSec: 58,
      tags: ['Asr surasi', 'Tadabbur', 'Qurʼon'],
      status: 'published',
      publishedAt: '2026-11-28T12:00:00.000Z',
      updatedAt: '2026-11-28T12:00:00.000Z',
      playsCount: 2890,
      likesCount: 356,
      savesCount: 204,
      captionsText: 'Asr surasi atigi 3 oyatdan iborat boʻlsa-da, inson hayotining butun maʼnosini qamrab oladi.',
    },
    {
      id: 'ed-reel-3',
      slug: 'masjid-kutubxonasi-qisqa-ekskursiya',
      title: 'Yangi qiroat zali va kutubxonadan 40 soniyalik fotolavha',
      caption: 'Asaka markaziy jome masjidi kutubxonasidagi noyob kitoblar va sokin mutolaa muhiti.',
      category: 'Masjid hayoti',
      authorName: 'ASAKA ZIYO Media',
      coverImage: '/images/editorial_manuscript_study.jpg',
      videoUrl: '',
      audioPreviewUrl: '/api/audio/adhan/mishary-alafasy-hijaz',
      durationSec: 40,
      tags: ['Kutubxona', 'Asaka', 'Ilm'],
      status: 'published',
      publishedAt: '2026-11-27T15:20:00.000Z',
      updatedAt: '2026-11-27T15:20:00.000Z',
      playsCount: 2150,
      likesCount: 248,
      savesCount: 112,
      captionsText: 'Ilm maskanlarining obod boʻlishi — kelajak avlod maʼrifatining kafolatidir.',
    },
  ];

  const galleries: EditorialGalleryItem[] = [
    {
      id: 'ed-gal-1',
      slug: 'vodiy-masjidlari-va-islomiy-memoriy-meros',
      title: 'Vodiy masjidlari va islomiy meʼmoriy meros: Quyosh chiqishidagi lavhalar',
      subtitle: 'Asaka va Fargʻona vodiysidagi yogʻoch oʻymakorligi, gumbaz naqshlari va masjid hovlilaridan hujjatli foto-hikoya',
      kind: 'photo_story',
      categorySlug: 'tarix-va-meros',
      authorId: 'author-faxriddin',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      tags: ['Meʼmorchilik', 'Foto-hikoya', 'Vodiy'],
      status: 'published',
      publishedAt: '2026-11-27T08:00:00.000Z',
      updatedAt: '2026-11-27T08:00:00.000Z',
      viewsCount: 1960,
      likesCount: 184,
      photos: [
        {
          id: 'p1',
          imageUrl: '/images/editorial_mosque_courtyard.jpg',
          caption: 'Tonggi quyosh nurida oʻymakor yogʻoch ustunli ayvon va koʻk-zumrad koshinli peshtoq.',
          credit: 'ASAKA ZIYO Fotomuxbiri',
          altText: 'Mosque courtyard with carved walnut columns and emerald glazed tilework',
        },
        {
          id: 'p2',
          imageUrl: '/images/asaka_islamic_architecture_1793634657962.jpg',
          caption: 'Anʼanaviy gumbaz va geometrik girih naqshlar uygʻunligi.',
          credit: 'ASAKA ZIYO Arxivi',
          altText: 'Islamic architectural dome and geometric patterns',
        },
        {
          id: 'p3',
          imageUrl: '/images/editorial_reels_vertical.jpg',
          caption: 'Minora va zumrad gumbaz uzra tonggi tuman va quyosh nuri.',
          credit: 'ASAKA ZIYO Fotomuxbiri',
          altText: 'Brick minaret and emerald dome at dawn',
        },
        {
          id: 'p4',
          imageUrl: '/images/asaka_dawn_spiritual_1793634658872.jpg',
          caption: 'Bomdod namozidan keyingi osuda tong manzarasi.',
          credit: 'ASAKA ZIYO Media',
          altText: 'Peaceful dawn over mosque skyline',
        },
      ],
    },
    {
      id: 'ed-gal-2',
      slug: 'qolyozmalar-va-qiroat-sanati-galereyasi',
      title: 'Qoʻlyozmalar, xattotlik va ilmiy kutubxona xazinalari',
      subtitle: 'Movarounnahr kitobat sanʼati, zarhal bezaklar va zamonaviy ilmiy kutubxona hayotidan fotogalereya',
      kind: 'gallery',
      categorySlug: 'ilm-va-talim',
      authorId: 'author-tahririyat',
      coverImage: '/images/editorial_manuscript_study.jpg',
      tags: ['Qoʻlyozma', 'Kutubxona', 'Galereya'],
      status: 'published',
      publishedAt: '2026-11-24T11:00:00.000Z',
      updatedAt: '2026-11-24T11:00:00.000Z',
      viewsCount: 1410,
      likesCount: 129,
      photos: [
        {
          id: 'g2-1',
          imageUrl: '/images/editorial_manuscript_study.jpg',
          caption: 'Yongʻoq yogʻochidan ishlangan lavh ustidagi zarhal bezakli qoʻlyozma nusxa.',
          credit: 'ASAKA ZIYO Kutubxonasi',
          altText: 'Illuminated manuscript on carved walnut bookstand',
        },
        {
          id: 'g2-2',
          imageUrl: '/images/quran_illumination_art_1793634658336.jpg',
          caption: 'Klassik islomiy tazhib va xattotlik namunalari.',
          credit: 'ASAKA ZIYO Ilmiy Arxivi',
          altText: 'Quran illumination art detail',
        },
        {
          id: 'g2-3',
          imageUrl: '/images/islamic_scholarship_library_1793634659800.jpg',
          caption: 'Tadqiqotchilar va talabalar uchun sokin mutolaa xonasi.',
          credit: 'ASAKA ZIYO Media',
          altText: 'Islamic scholarship library reading room',
        },
      ],
    },
  ];

  const announcements: EditorialAnnouncementItem[] = [
    {
      id: 'ed-ann-1',
      slug: 'juma-maruzasi-qoshnichilik-odoblari-va-mehr-oqibat',
      title: 'Juma maʼruzasi: «Qoʻshnichilik odoblari va mahallada tinchlik-totuvlik»',
      summary: 'Bu haftagi juma suhbati soat 12:15 da Asaka markaziy jome masjidida boʻlib oʻtadi.',
      body: 'Hurmatli Asaka shahri va tumani aholisi! Joriy hafta juma maʼruzasida islomda qoʻshnining haq-huquqlari, oʻzaro mehr-oqibat va yoshlarga goʻzal oʻrnak boʻlish mavzulari yoritiladi. Jamoat namoziga erta kelib, saf tartibiga rioya qilishingizni soʻraymiz.',
      category: 'mosque',
      isUrgent: false,
      isPinned: true,
      location: 'Asaka Markaziy Jome Masjidi',
      organizer: 'Masjid maʼmuriyati',
      contactInfo: '+998 (74) 233-00-11',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      status: 'published',
      publishedAt: '2026-11-29T08:00:00.000Z',
      updatedAt: '2026-11-29T08:00:00.000Z',
      viewsCount: 1120,
    },
    {
      id: 'ed-ann-2',
      slug: 'quron-savodxonligi-va-tajvid-kurslariga-qabul-2026',
      title: 'Qurʼon savodxonligi va tajvid amaliy darslariga yangi guruhlar qabuli',
      summary: 'Dushanba va payshanba kunlari soat 16:00 da tajribali ustozlar bilan bepul maʼrifiy mashgʻulotlar.',
      body: 'Arab alifbosi, harflar maxraji va tajvid qoidalarini tizimli oʻrganish istagidagi tinglovchilar uchun yangi guruhlar shakllantirilmoqda. Roʻyxatdan oʻtish masjid kutubxonasida amalga oshiriladi.',
      category: 'education',
      isUrgent: false,
      isPinned: false,
      location: 'Masjid qoshidagi oʻquv zali',
      organizer: 'ASAKA ZIYO Taʼlim Boʻlimi',
      contactInfo: '+998 (74) 233-00-11',
      coverImage: '/images/editorial_manuscript_study.jpg',
      status: 'published',
      publishedAt: '2026-11-26T09:00:00.000Z',
      updatedAt: '2026-11-26T09:00:00.000Z',
      viewsCount: 940,
    },
    {
      id: 'ed-ann-3',
      slug: 'qishki-xayriya-va-saxovat-aksiyasi-eloni',
      title: 'Muhim eʼlon: Qish mavsumi oldidan ehtiyojmand oilalarni qoʻllab-quvvatlash aksiyasi',
      summary: 'Mahallalardagi yolgʻiz keksalar va koʻp bolali oilalarga oziq-ovqat hamda issiq kiyim-kechak yetkazib berish tashabbusi.',
      body: '«Vaqf» va mahalla faollari hamkorligida oʻtkazilayotgan saxovat haftaligida ishtirok etishni istagan hamyurtlarimiz masjid qoshidagi rasmiy muvofiqlashtirish markaziga murojaat qilishlari mumkin.',
      category: 'urgent',
      isUrgent: true,
      isPinned: true,
      location: 'Asaka tumani barcha mahallalari',
      organizer: 'Jamoat saxovat kengashi',
      status: 'published',
      publishedAt: '2026-11-30T04:00:00.000Z',
      updatedAt: '2026-11-30T04:00:00.000Z',
      viewsCount: 1380,
    },
  ];

  const events: EditorialEventItem[] = [
    {
      id: 'ed-evt-1',
      slug: 'asaka-yoshlari-ilmiy-marifiy-anjumani-2026',
      title: '«Ilm va maʼrifat — taraqqiyot poydevori» mavzusidagi ochiq davra suhbati',
      summary: 'Yoshlar, ustozlar va ota-onalar ishtirokida kitobxonlik, vaqt boshqaruvi va maʼnaviy tarbiya boʻyicha anjuman.',
      description: 'Tadbirda Andijon va Asakaning taniqli olimlari, tarixchilar va pedagoglar maʼruza qiladilar. Ishtirokchilar oʻz savollarini ochiq mikrofon orqali yoʻllashlari va kutubxona fondidan foydalanish boʻyicha yoʻriqnoma olishlari mumkin.',
      category: 'conference',
      eventDate: '2026-12-05',
      eventTime: '14:00',
      endTime: '16:30',
      location: 'Asaka Markaziy Maʼrifat Zali',
      address: 'Asaka shahri, Markaziy koʻcha, 12-uy',
      speaker: 'Abdulloh domla Oʻrinboyev va Ustoz Muzaffarxon Qosimov',
      coverImage: '/images/islamic_scholarship_library_1793634659800.jpg',
      registrationEnabled: true,
      capacity: 150,
      registeredCount: 84,
      registeredIds: [],
      status: 'published',
      publishedAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
      viewsCount: 790,
    },
    {
      id: 'ed-evt-2',
      slug: 'haftalik-tajvid-va-qiroat-mahorat-darsi',
      title: 'Haftalik tajvid va chiroyli qiroat mahorat darsi',
      summary: 'Suralarni ravon va bexato tilovat qilish boʻyicha amaliy mashgʻulot.',
      description: 'Har shanba kuni peshin namozidan soʻng oʻtkaziladigan ochiq amaliy darsda mad, idgʻom va maxraj qoidalari jonli misollar bilan tushuntiriladi.',
      category: 'quran_class',
      eventDate: '2026-12-12',
      eventTime: '13:30',
      endTime: '15:00',
      location: '«MuhammadSolih Hoji» jome masjidi oʻquv zali',
      address: 'Asaka shahri',
      speaker: 'Qori ustozlar guruhi',
      coverImage: '/images/quran_illumination_art_1793634658336.jpg',
      registrationEnabled: true,
      capacity: 60,
      registeredCount: 41,
      registeredIds: [],
      status: 'published',
      publishedAt: '2026-11-27T07:00:00.000Z',
      updatedAt: '2026-11-27T07:00:00.000Z',
      viewsCount: 620,
    },
    {
      id: 'ed-evt-3',
      slug: 'oktyabr-qorilar-tanlovi-hisobot-tadbiri',
      title: 'Oʻtgan tadbir arxivi: Kuzgi kitobxonlik va qiroat haftaligi yakunlari',
      summary: 'Asaka tumanida oʻtkazilgan maʼrifiy haftalik gʻoliblarini taqdirlash marosimi.',
      description: 'Haftalik davomida 200 dan ortiq yoshlar ishtirok etib, eng faol kitobxonlar va qiroat ixlosmandlari munosib taqdirlandilar.',
      category: 'community',
      eventDate: '2026-10-25',
      eventTime: '10:00',
      endTime: '12:30',
      location: 'Asaka Markaziy Jome Masjidi',
      speaker: 'Tashkiliy qoʻmita',
      coverImage: '/images/editorial_mosque_courtyard.jpg',
      registrationEnabled: false,
      capacity: 200,
      registeredCount: 200,
      registeredIds: [],
      status: 'published',
      publishedAt: '2026-10-20T08:00:00.000Z',
      updatedAt: '2026-10-26T08:00:00.000Z',
      viewsCount: 1180,
    },
  ];

  const mediaLibrary: MediaLibraryAsset[] = [
    {
      id: 'asset-1',
      fileName: 'editorial_mosque_courtyard.jpg',
      url: '/images/editorial_mosque_courtyard.jpg',
      storagePath: 'public/images/editorial_mosque_courtyard.jpg',
      mimeType: 'image/jpeg',
      fileType: 'image',
      sizeBytes: 245000,
      altText: 'Markaziy Osiyo masjid hovlisi va yogʻoch ustunli ayvon',
      caption: 'Tonggi quyosh nuridagi masjid hovlisi',
      credit: 'ASAKA ZIYO Media',
      uploadedBy: 'menageradmin',
      uploadedAt: now,
    },
    {
      id: 'asset-2',
      fileName: 'editorial_manuscript_study.jpg',
      url: '/images/editorial_manuscript_study.jpg',
      storagePath: 'public/images/editorial_manuscript_study.jpg',
      mimeType: 'image/jpeg',
      fileType: 'image',
      sizeBytes: 218000,
      altText: 'Lavh ustidagi klassik qoʻlyozma',
      caption: 'Ilmiy kutubxonada qoʻlyozma mutolaasi',
      credit: 'ASAKA ZIYO Arxivi',
      uploadedBy: 'menageradmin',
      uploadedAt: now,
    },
    {
      id: 'asset-3',
      fileName: 'editorial_audio_studio.jpg',
      url: '/images/editorial_audio_studio.jpg',
      storagePath: 'public/images/editorial_audio_studio.jpg',
      mimeType: 'image/jpeg',
      fileType: 'image',
      sizeBytes: 196000,
      altText: 'ASAKA ZIYO audio yozuv va podkast studiyasi',
      caption: 'Audio maʼruzalar va podkast studiyasi',
      credit: 'ASAKA ZIYO Studio',
      uploadedBy: 'menageradmin',
      uploadedAt: now,
    },
    {
      id: 'asset-4',
      fileName: 'editorial_reels_vertical.jpg',
      url: '/images/editorial_reels_vertical.jpg',
      storagePath: 'public/images/editorial_reels_vertical.jpg',
      mimeType: 'image/jpeg',
      fileType: 'image',
      sizeBytes: 210000,
      altText: 'Minora va zumrad gumbaz uzra tonggi manzara (9:16)',
      caption: '9:16 Reels muqova surati',
      credit: 'ASAKA ZIYO Media',
      uploadedBy: 'menageradmin',
      uploadedAt: now,
    },
  ];

  return {
    version: 1,
    updatedAt: now,
    categories,
    authors,
    articles,
    news,
    audio,
    reels,
    galleries,
    announcements,
    events,
    mediaLibrary,
    analytics: {
      pageViews: 14820,
      searchQueries: [
        { query: 'Qurʼon tadabbur', count: 142, lastSearchedAt: now },
        { query: 'Asaka namoz vaqtlari', count: 118, lastSearchedAt: now },
        { query: 'Fargʻona allomalari', count: 84, lastSearchedAt: now },
        { query: 'Juma maʼruzasi', count: 69, lastSearchedAt: now },
      ],
      trafficSources: {
        web: 7420,
        pwa: 3680,
        telegram_miniapp: 2490,
        telegram_bot: 1230,
      },
    },
  };
}

export class EditorialCmsService {
  private readonly storePath: string;
  private readonly uploadsRoot: string;
  private readonly deps: EditorialCmsDeps;
  private store: EditorialCmsStore;

  constructor(deps: EditorialCmsDeps = {}) {
    this.deps = deps;
    this.storePath = deps.storePath || path.resolve(process.cwd(), 'data', 'editorial_cms_store.json');
    this.uploadsRoot = deps.uploadsRoot || path.resolve(process.cwd(), 'data', 'uploads', 'editorial');
    this.store = this.loadStore();
  }

  private loadStore(): EditorialCmsStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as EditorialCmsStore;
        if (parsed && Array.isArray(parsed.articles) && Array.isArray(parsed.categories)) {
          return parsed;
        }
      }
    } catch {
      // fall through to default seeded store
    }
    const seeded = buildDefaultStore();
    this.persistStore(seeded);
    return seeded;
  }

  private persistStore(nextStore?: EditorialCmsStore): void {
    const data = nextStore || this.store;
    data.updatedAt = new Date().toISOString();
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, this.storePath);
    } catch (err) {
      console.error('[EditorialCMS] Persist warning:', err);
    }
  }

  private mirrorToFirestore(collectionName: string, docId: string, docData: Record<string, any>): void {
    if (!this.deps.serverWriteFirestoreDoc) return;
    void this.deps.serverWriteFirestoreDoc(collectionName, docId, docData).catch(() => {});
  }

  /** Auto-promote scheduled items whose scheduledAt <= now */
  private promoteDueScheduledItems(): void {
    const nowMs = Date.now();
    let changed = false;
    for (const art of this.store.articles) {
      if (art.status === 'scheduled' && art.scheduledAt && Date.parse(art.scheduledAt) <= nowMs) {
        art.status = 'published';
        art.publishedAt = art.scheduledAt;
        art.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
    for (const n of this.store.news) {
      if (n.status === 'scheduled' && n.scheduledAt && Date.parse(n.scheduledAt) <= nowMs) {
        n.status = 'published';
        n.publishedAt = n.scheduledAt;
        n.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) {
      this.persistStore();
    }
  }

  public getCategories(includeInactive = false): EditorialCategory[] {
    return this.store.categories
      .filter((c) => includeInactive || c.isActive)
      .sort((a, b) => a.order - b.order);
  }

  public getAuthors(): EditorialAuthor[] {
    return [...this.store.authors];
  }

  public getAuthorById(id?: string): EditorialAuthor | undefined {
    return this.store.authors.find((a) => a.id === id);
  }

  public getCategoryBySlug(slug?: string): EditorialCategory | undefined {
    return this.store.categories.find((c) => c.slug === slug);
  }

  public getPublicOverview() {
    this.promoteDueScheduledItems();
    const publishedArticles = this.store.articles
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedNews = this.store.news
      .filter((n) => n.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedAudio = this.store.audio
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedReels = this.store.reels
      .filter((r) => r.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedGalleries = this.store.galleries
      .filter((g) => g.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedAnnouncements = this.store.announcements
      .filter((a) => a.status === 'published')
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const publishedEvents = this.store.events
      .filter((e) => e.status === 'published')
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

    const heroArticle = publishedArticles.find((a) => a.isFeatured) || publishedArticles[0] || null;
    const mostRead = [...publishedArticles].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0)).slice(0, 6);

    return {
      heroArticle,
      featuredArticles: publishedArticles.filter((a) => a.isFeatured || a.isEditorsPick).slice(0, 6),
      recommendedArticles: publishedArticles.filter((a) => a.isRecommended).slice(0, 6),
      latestArticles: publishedArticles.slice(0, 8),
      mostReadArticles: mostRead,
      latestNews: publishedNews.slice(0, 6),
      importantNews: publishedNews.filter((n) => n.isImportant || n.isBreaking).slice(0, 4),
      latestAudio: publishedAudio.slice(0, 6),
      latestReels: publishedReels.slice(0, 6),
      latestGalleries: publishedGalleries.slice(0, 4),
      latestAnnouncements: publishedAnnouncements.slice(0, 5),
      upcomingEvents: publishedEvents.slice(0, 5),
      categories: this.getCategories(false),
      authors: this.getAuthors(),
      counts: {
        articles: publishedArticles.length,
        news: publishedNews.length,
        audio: publishedAudio.length,
        reels: publishedReels.length,
        galleries: publishedGalleries.length,
        announcements: publishedAnnouncements.length,
        events: publishedEvents.length,
      },
    };
  }

  public listArticles(opts: {
    includeAll?: boolean;
    category?: string;
    authorId?: string;
    tag?: string;
    sectionTag?: string;
    status?: EditorialWorkflowStatus;
    q?: string;
    sort?: 'latest' | 'popular' | 'oldest' | 'recommended' | 'editors_pick';
    page?: number;
    limit?: number;
  } = {}) {
    this.promoteDueScheduledItems();
    const page = Math.max(1, Number(opts.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(opts.limit) || 12));
    const q = (opts.q || '').trim().toLowerCase();

    let list = this.store.articles.filter((a) => {
      if (!opts.includeAll && a.status !== 'published') return false;
      if (opts.status && a.status !== opts.status) return false;
      if (opts.category && opts.category !== 'all' && a.categorySlug !== opts.category) return false;
      if (opts.authorId && a.authorId !== opts.authorId) return false;
      if (opts.sectionTag && a.sectionTag !== opts.sectionTag) return false;
      if (opts.tag && !a.tags.some((t) => t.toLowerCase() === opts.tag!.toLowerCase())) return false;
      if (opts.sort === 'recommended' && !a.isRecommended) return false;
      if (opts.sort === 'editors_pick' && !a.isEditorsPick) return false;
      if (q) {
        const hay = `${a.title} ${a.subtitle} ${a.excerpt} ${a.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (opts.sort === 'popular') {
      list = [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));
    } else if (opts.sort === 'oldest') {
      list = [...list].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
    } else {
      list = [...list].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const total = list.length;
    const start = (page - 1) * limit;
    const items = list.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      hasMore: start + limit < total,
      categories: this.getCategories(false),
      authors: this.getAuthors(),
    };
  }

  public getArticleBySlug(slug: string, allowUnpublished = false) {
    this.promoteDueScheduledItems();
    const article = this.store.articles.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!article) return null;

    const author = this.getAuthorById(article.authorId) || this.store.authors[0];
    const category = this.getCategoryBySlug(article.categorySlug) || this.store.categories[0];
    const relatedArticles = this.store.articles
      .filter((a) => a.status === 'published' && a.id !== article.id && a.categorySlug === article.categorySlug)
      .slice(0, 4);
    const fallbackRelated =
      relatedArticles.length >= 3
        ? relatedArticles
        : [
            ...relatedArticles,
            ...this.store.articles.filter(
              (a) =>
                a.status === 'published' &&
                a.id !== article.id &&
                !relatedArticles.some((r) => r.id === a.id)
            ),
          ].slice(0, 4);

    const authorArticles = this.store.articles
      .filter((a) => a.status === 'published' && a.id !== article.id && a.authorId === article.authorId)
      .slice(0, 4);

    return {
      article,
      author,
      category,
      relatedArticles: fallbackRelated,
      authorArticles,
    };
  }

  public listNews(opts: {
    includeAll?: boolean;
    category?: string;
    newsType?: string;
    q?: string;
    sort?: 'latest' | 'oldest' | 'popular';
    page?: number;
    limit?: number;
  } = {}) {
    this.promoteDueScheduledItems();
    const page = Math.max(1, Number(opts.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(opts.limit) || 12));
    const q = (opts.q || '').trim().toLowerCase();

    let list = this.store.news.filter((n) => {
      if (!opts.includeAll && n.status !== 'published') return false;
      if (opts.category && opts.category !== 'all' && n.categorySlug !== opts.category) return false;
      if (opts.newsType && opts.newsType !== 'all' && n.newsType !== opts.newsType) return false;
      if (q) {
        const hay = `${n.title} ${n.summary} ${n.bodyParagraphs.join(' ')} ${n.sourceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (opts.sort === 'popular') {
      list = [...list].sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));
    } else if (opts.sort === 'oldest') {
      list = [...list].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
    } else {
      list = [...list].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const total = list.length;
    const start = (page - 1) * limit;
    return {
      items: list.slice(start, start + limit),
      total,
      page,
      limit,
      hasMore: start + limit < total,
      categories: this.getCategories(false),
    };
  }

  public getNewsBySlug(slug: string, allowUnpublished = false) {
    this.promoteDueScheduledItems();
    const item = this.store.news.find(
      (n) => (n.slug === slug || n.id === slug) && (allowUnpublished || n.status === 'published')
    );
    if (!item) return null;
    const relatedNews = this.store.news
      .filter((n) => n.status === 'published' && n.id !== item.id)
      .slice(0, 4);
    return { news: item, relatedNews };
  }

  public listAudio(opts: { includeAll?: boolean; category?: string; q?: string } = {}) {
    const q = (opts.q || '').trim().toLowerCase();
    const items = this.store.audio
      .filter((a) => {
        if (!opts.includeAll && a.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && a.category !== opts.category) return false;
        if (q) {
          const hay = `${a.title} ${a.description} ${a.speakerName} ${a.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getAudioBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.audio.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!item) return null;
    const related = this.store.audio.filter((a) => a.status === 'published' && a.id !== item.id).slice(0, 5);
    return { audio: item, related };
  }

  public listReels(opts: { includeAll?: boolean; category?: string } = {}) {
    const items = this.store.reels
      .filter((r) => {
        if (!opts.includeAll && r.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && r.category.toLowerCase() !== opts.category.toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getReelBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.reels.find(
      (r) => (r.slug === slug || r.id === slug) && (allowUnpublished || r.status === 'published')
    );
    if (!item) return null;
    const related = this.store.reels.filter((r) => r.status === 'published' && r.id !== item.id);
    return { reel: item, related };
  }

  public listGalleries(opts: { includeAll?: boolean; kind?: 'photo_story' | 'gallery' } = {}) {
    const items = this.store.galleries
      .filter((g) => {
        if (!opts.includeAll && g.status !== 'published') return false;
        if (opts.kind && g.kind !== opts.kind) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getGalleryBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.galleries.find(
      (g) => (g.slug === slug || g.id === slug) && (allowUnpublished || g.status === 'published')
    );
    if (!item) return null;
    const related = this.store.galleries.filter((g) => g.status === 'published' && g.id !== item.id).slice(0, 3);
    return { gallery: item, related };
  }

  public listAnnouncements(opts: { includeAll?: boolean; category?: string } = {}) {
    const items = this.store.announcements
      .filter((a) => {
        if (!opts.includeAll && a.status !== 'published') return false;
        if (opts.category && opts.category !== 'all' && a.category !== opts.category) return false;
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return { items, total: items.length };
  }

  public getAnnouncementBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.announcements.find(
      (a) => (a.slug === slug || a.id === slug) && (allowUnpublished || a.status === 'published')
    );
    if (!item) return null;
    const related = this.store.announcements.filter((a) => a.status === 'published' && a.id !== item.id).slice(0, 4);
    return { announcement: item, related };
  }

  public listEvents(opts: { includeAll?: boolean; scope?: 'all' | 'upcoming' | 'past' } = {}) {
    const today = new Date().toISOString().slice(0, 10);
    const items = this.store.events
      .filter((e) => {
        if (!opts.includeAll && e.status !== 'published') return false;
        if (opts.scope === 'upcoming' && e.eventDate < today) return false;
        if (opts.scope === 'past' && e.eventDate >= today) return false;
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
    return { items, total: items.length };
  }

  public getEventBySlug(slug: string, allowUnpublished = false) {
    const item = this.store.events.find(
      (e) => (e.slug === slug || e.id === slug) && (allowUnpublished || e.status === 'published')
    );
    if (!item) return null;
    const related = this.store.events.filter((e) => e.status === 'published' && e.id !== item.id).slice(0, 4);
    return { event: item, related };
  }

  public registerForEvent(slug: string, attendeeKey: string): { ok: boolean; event?: EditorialEventItem; error?: string } {
    const ev = this.store.events.find((e) => (e.slug === slug || e.id === slug) && e.status === 'published');
    if (!ev) return { ok: false, error: 'Tadbir topilmadi.' };
    if (!ev.registrationEnabled) return { ok: false, error: 'Bu tadbir uchun roʻyxatdan oʻtish yopiq.' };
    const cleanKey = String(attendeeKey || '').trim().slice(0, 120);
    if (!cleanKey) return { ok: false, error: 'Foydalanuvchi identifikatori zarur.' };
    if (!Array.isArray(ev.registeredIds)) ev.registeredIds = [];
    if (!ev.registeredIds.includes(cleanKey)) {
      if (ev.capacity && ev.registeredCount >= ev.capacity) {
        return { ok: false, error: 'Joylar toʻlib boʻlgan.' };
      }
      ev.registeredIds.push(cleanKey);
      ev.registeredCount += 1;
      ev.updatedAt = new Date().toISOString();
      this.persistStore();
    }
    return { ok: true, event: ev };
  }

  public searchAll(rawQuery: string) {
    this.promoteDueScheduledItems();
    const q = String(rawQuery || '').trim();
    const lower = q.toLowerCase();
    if (q.length >= 2) {
      const existing = this.store.analytics.searchQueries.find((s) => s.query.toLowerCase() === lower);
      if (existing) {
        existing.count += 1;
        existing.lastSearchedAt = new Date().toISOString();
      } else {
        this.store.analytics.searchQueries.unshift({
          query: q.slice(0, 80),
          count: 1,
          lastSearchedAt: new Date().toISOString(),
        });
        this.store.analytics.searchQueries = this.store.analytics.searchQueries.slice(0, 50);
      }
      this.persistStore();
    }

    const match = (...fields: Array<string | undefined>) =>
      !lower || fields.some((f) => (f || '').toLowerCase().includes(lower));

    return {
      query: q,
      articles: this.store.articles
        .filter((a) => a.status === 'published' && match(a.title, a.subtitle, a.excerpt, a.tags.join(' '), a.categorySlug))
        .slice(0, 12),
      news: this.store.news
        .filter((n) => n.status === 'published' && match(n.title, n.summary, n.sourceName, n.tags.join(' ')))
        .slice(0, 10),
      audio: this.store.audio
        .filter((a) => a.status === 'published' && match(a.title, a.description, a.speakerName, a.tags.join(' ')))
        .slice(0, 10),
      reels: this.store.reels
        .filter((r) => r.status === 'published' && match(r.title, r.caption, r.category, r.tags.join(' ')))
        .slice(0, 8),
      galleries: this.store.galleries
        .filter((g) => g.status === 'published' && match(g.title, g.subtitle, g.tags.join(' ')))
        .slice(0, 8),
      announcements: this.store.announcements
        .filter((a) => a.status === 'published' && match(a.title, a.summary, a.body))
        .slice(0, 8),
      events: this.store.events
        .filter((e) => e.status === 'published' && match(e.title, e.summary, e.location))
        .slice(0, 8),
      categories: this.store.categories.filter((c) => c.isActive && match(c.name, c.slug, c.description)),
    };
  }

  public recordEngagement(params: {
    kind: 'page' | 'article' | 'news' | 'audio' | 'reel' | 'gallery' | 'announcement' | 'event';
    action: 'view' | 'like' | 'bookmark' | 'play';
    idOrSlug?: string;
    source?: string;
  }) {
    if (params.source && ['web', 'pwa', 'telegram_miniapp', 'telegram_bot'].includes(params.source)) {
      this.store.analytics.trafficSources[params.source] =
        (this.store.analytics.trafficSources[params.source] || 0) + 1;
    }
    if (params.kind === 'page') {
      this.store.analytics.pageViews += 1;
      this.persistStore();
      return { ok: true };
    }
    const key = String(params.idOrSlug || '');
    if (params.kind === 'article') {
      const a = this.store.articles.find((x) => x.id === key || x.slug === key);
      if (a) {
        if (params.action === 'view') a.viewsCount = (a.viewsCount || 0) + 1;
        if (params.action === 'like') a.likesCount = (a.likesCount || 0) + 1;
        if (params.action === 'bookmark') a.bookmarksCount = (a.bookmarksCount || 0) + 1;
      }
    } else if (params.kind === 'news') {
      const n = this.store.news.find((x) => x.id === key || x.slug === key);
      if (n) {
        if (params.action === 'view') n.viewsCount = (n.viewsCount || 0) + 1;
        if (params.action === 'like') n.likesCount = (n.likesCount || 0) + 1;
      }
    } else if (params.kind === 'audio') {
      const a = this.store.audio.find((x) => x.id === key || x.slug === key);
      if (a) {
        if (params.action === 'play' || params.action === 'view') a.playsCount = (a.playsCount || 0) + 1;
        if (params.action === 'like') a.likesCount = (a.likesCount || 0) + 1;
      }
    } else if (params.kind === 'reel') {
      const r = this.store.reels.find((x) => x.id === key || x.slug === key);
      if (r) {
        if (params.action === 'play' || params.action === 'view') r.playsCount = (r.playsCount || 0) + 1;
        if (params.action === 'like') r.likesCount = (r.likesCount || 0) + 1;
        if (params.action === 'bookmark') r.savesCount = (r.savesCount || 0) + 1;
      }
    } else if (params.kind === 'gallery') {
      const g = this.store.galleries.find((x) => x.id === key || x.slug === key);
      if (g) {
        if (params.action === 'view') g.viewsCount = (g.viewsCount || 0) + 1;
        if (params.action === 'like') g.likesCount = (g.likesCount || 0) + 1;
      }
    } else if (params.kind === 'announcement') {
      const an = this.store.announcements.find((x) => x.id === key || x.slug === key);
      if (an && params.action === 'view') an.viewsCount = (an.viewsCount || 0) + 1;
    } else if (params.kind === 'event') {
      const ev = this.store.events.find((x) => x.id === key || x.slug === key);
      if (ev && params.action === 'view') ev.viewsCount = (ev.viewsCount || 0) + 1;
    }
    this.persistStore();
    return { ok: true };
  }

  public getAnalyticsSummary(): EditorialAnalyticsSummary {
    const totalArticleViews = this.store.articles.reduce((s, a) => s + (a.viewsCount || 0), 0);
    const totalNewsViews = this.store.news.reduce((s, n) => s + (n.viewsCount || 0), 0);
    const totalAudioPlays = this.store.audio.reduce((s, a) => s + (a.playsCount || 0), 0);
    const totalReelPlays = this.store.reels.reduce((s, r) => s + (r.playsCount || 0), 0);
    const totalLikes =
      this.store.articles.reduce((s, a) => s + (a.likesCount || 0), 0) +
      this.store.news.reduce((s, n) => s + (n.likesCount || 0), 0) +
      this.store.audio.reduce((s, a) => s + (a.likesCount || 0), 0) +
      this.store.reels.reduce((s, r) => s + (r.likesCount || 0), 0);
    const totalBookmarks =
      this.store.articles.reduce((s, a) => s + (a.bookmarksCount || 0), 0) +
      this.store.reels.reduce((s, r) => s + (r.savesCount || 0), 0);

    const mostReadArticles = [...this.store.articles]
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 8)
      .map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        viewsCount: a.viewsCount || 0,
        categorySlug: a.categorySlug,
      }));

    const popularCategories = this.store.categories.map((cat) => {
      const arts = this.store.articles.filter((a) => a.categorySlug === cat.slug);
      return {
        slug: cat.slug,
        name: cat.name,
        count: arts.length,
        totalViews: arts.reduce((s, a) => s + (a.viewsCount || 0), 0),
      };
    }).sort((a, b) => b.totalViews - a.totalViews);

    return {
      totalPageViews: this.store.analytics.pageViews,
      totalArticleViews,
      totalNewsViews,
      totalAudioPlays,
      totalReelPlays,
      totalLikes,
      totalBookmarks,
      mostReadArticles,
      popularCategories,
      topSearchQueries: [...this.store.analytics.searchQueries].sort((a, b) => b.count - a.count).slice(0, 12),
      trafficSources: { ...this.store.analytics.trafficSources },
    };
  }

  // =========================================================================
  // ADMIN CMS MUTATIONS (Validated, Audited, Revisioned, Non-destructive)
  // =========================================================================

  public getAdminOverview() {
    this.promoteDueScheduledItems();
    return {
      articles: [...this.store.articles].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      news: [...this.store.news].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      audio: [...this.store.audio].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      reels: [...this.store.reels].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      galleries: [...this.store.galleries].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      announcements: [...this.store.announcements].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      events: [...this.store.events].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      categories: this.getCategories(true),
      authors: this.getAuthors(),
      mediaLibrary: [...this.store.mediaLibrary].sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)),
      analytics: this.getAnalyticsSummary(),
    };
  }

  public async upsertArticle(
    input: Partial<EditorialArticle>,
    actor: string,
    opts: { publishToTelegram?: boolean } = {}
  ): Promise<EditorialArticle> {
    const nowIso = new Date().toISOString();
    const existingIdx = input.id ? this.store.articles.findIndex((a) => a.id === input.id) : -1;
    const prev = existingIdx >= 0 ? this.store.articles[existingIdx] : null;

    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Maqola sarlavhasi boʻsh boʻlishi mumkin emas.');

    const rawSlug = slugifyEditorialText(input.slug || title, 'maqola');
    let uniqueSlug = rawSlug;
    let suffix = 2;
    while (this.store.articles.some((a) => a.slug === uniqueSlug && a.id !== prev?.id)) {
      uniqueSlug = `${rawSlug}-${suffix++}`;
    }

    const status: EditorialWorkflowStatus =
      input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'draft';

    const blocks = Array.isArray(input.blocks) ? input.blocks : prev?.blocks || [];
    const wordCount = blocks
      .map((b) => `${b.text || ''} ${(b.items || []).join(' ')}`)
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    const estimatedReadTime = Math.max(2, Math.ceil(wordCount / 180));

    const revision: EditorialRevision = {
      id: `rev-${Date.now().toString(36)}`,
      timestamp: nowIso,
      actor,
      status,
      summary: prev ? `Yangilandi (${status})` : `Yaratildi (${status})`,
      titleSnapshot: title,
      blocksCount: blocks.length,
    };

    const next: EditorialArticle = {
      id: prev?.id || `ed-art-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      slug: uniqueSlug,
      originalLocale: input.originalLocale || prev?.originalLocale || 'uz-Latn',
      title,
      subtitle: String(input.subtitle ?? prev?.subtitle ?? '').trim(),
      excerpt: String(input.excerpt ?? prev?.excerpt ?? '').trim() || title,
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'islom-va-marifat'),
      sectionTag: input.sectionTag || prev?.sectionTag || 'article',
      authorId: String(input.authorId || prev?.authorId || this.store.authors[0]?.id || 'author-tahririyat'),
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_manuscript_study.jpg'),
      coverCaption: input.coverCaption ?? prev?.coverCaption,
      coverCredit: input.coverCredit ?? prev?.coverCredit,
      blocks,
      sources: Array.isArray(input.sources) ? input.sources : prev?.sources || [],
      tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : prev?.tags || [],
      readTimeMinutes: Number(input.readTimeMinutes) || estimatedReadTime,
      status,
      isFeatured: input.isFeatured ?? prev?.isFeatured ?? false,
      isEditorsPick: input.isEditorsPick ?? prev?.isEditorsPick ?? false,
      isRecommended: input.isRecommended ?? prev?.isRecommended ?? false,
      publishedAt:
        status === 'published'
          ? prev?.status === 'published'
            ? prev.publishedAt
            : input.publishedAt || nowIso
          : prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      scheduledAt: status === 'scheduled' ? input.scheduledAt || prev?.scheduledAt : undefined,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
      bookmarksCount: prev?.bookmarksCount || 0,
      seo: input.seo ?? prev?.seo,
      translations: input.translations ?? prev?.translations,
      revisions: [revision, ...(prev?.revisions || [])].slice(0, 20),
      publishedToTelegramAt: prev?.publishedToTelegramAt,
    };

    if (existingIdx >= 0) {
      this.store.articles[existingIdx] = next;
    } else {
      this.store.articles.unshift(next);
    }

    if (status === 'published' && opts.publishToTelegram && this.deps.onPublishToTelegram) {
      await this.deps.onPublishToTelegram({
        kind: 'article',
        id: next.id,
        slug: next.slug,
        title: next.title,
        summary: next.excerpt,
        category: next.categorySlug,
        actor,
      });
      next.publishedToTelegramAt = nowIso;
    }

    this.persistStore();
    this.mirrorToFirestore('editorial_articles', next.id, next);
    return next;
  }

  public async transitionArticleStatus(
    id: string,
    status: EditorialWorkflowStatus,
    actor: string,
    opts: { scheduledAt?: string; publishToTelegram?: boolean } = {}
  ): Promise<EditorialArticle | null> {
    if (!VALID_STATUSES.has(status)) throw new Error('Notoʻgʻri editorial status.');
    const article = this.store.articles.find((a) => a.id === id || a.slug === id);
    if (!article) return null;
    return this.upsertArticle(
      {
        ...article,
        status,
        scheduledAt: opts.scheduledAt,
      },
      actor,
      { publishToTelegram: opts.publishToTelegram }
    );
  }

  public async upsertNews(
    input: Partial<EditorialNewsItem>,
    actor: string,
    opts: { publishToTelegram?: boolean } = {}
  ): Promise<EditorialNewsItem> {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.news.findIndex((n) => n.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.news[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Yangilik sarlavhasi majburiy.');

    const sourceName = String(input.sourceName ?? prev?.sourceName ?? '').trim();
    const status: EditorialWorkflowStatus =
      input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'draft';

    if (status === 'published' && !sourceName) {
      throw new Error('Manbasiz yoki tasdiqlanmagan xabarni eʼlon qilib boʻlmaydi. Rasmiy manbani kiriting.');
    }

    const rawSlug = slugifyEditorialText(input.slug || title, 'yangilik');
    let uniqueSlug = rawSlug;
    let i = 2;
    while (this.store.news.some((n) => n.slug === uniqueSlug && n.id !== prev?.id)) {
      uniqueSlug = `${rawSlug}-${i++}`;
    }

    const next: EditorialNewsItem = {
      id: prev?.id || `ed-news-${Date.now().toString(36)}`,
      slug: uniqueSlug,
      originalLocale: input.originalLocale || prev?.originalLocale || 'uz-Latn',
      title,
      summary: String(input.summary ?? prev?.summary ?? '').trim() || title,
      bodyParagraphs: Array.isArray(input.bodyParagraphs) ? input.bodyParagraphs : prev?.bodyParagraphs || [],
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'asaka-va-hududiy-xabarlar'),
      newsType: input.newsType || prev?.newsType || 'regional',
      sourceName,
      sourceUrl: input.sourceUrl ?? prev?.sourceUrl,
      isVerifiedFact: input.isVerifiedFact ?? prev?.isVerifiedFact ?? Boolean(sourceName),
      authorId: input.authorId || prev?.authorId || 'author-tahririyat',
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      coverCaption: input.coverCaption ?? prev?.coverCaption,
      coverCredit: input.coverCredit ?? prev?.coverCredit,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status,
      isImportant: input.isImportant ?? prev?.isImportant ?? false,
      isBreaking: input.isBreaking ?? prev?.isBreaking ?? false,
      publishedAt: status === 'published' ? prev?.publishedAt || nowIso : prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
      seo: input.seo ?? prev?.seo,
      translations: input.translations ?? prev?.translations,
      publishedToTelegramAt: prev?.publishedToTelegramAt,
    };

    if (idx >= 0) this.store.news[idx] = next;
    else this.store.news.unshift(next);

    if (status === 'published' && opts.publishToTelegram && this.deps.onPublishToTelegram) {
      await this.deps.onPublishToTelegram({
        kind: 'news',
        id: next.id,
        slug: next.slug,
        title: next.title,
        summary: next.summary,
        category: next.categorySlug,
        actor,
      });
      next.publishedToTelegramAt = nowIso;
    }

    this.persistStore();
    this.mirrorToFirestore('editorial_news', next.id, next);
    return next;
  }

  public upsertAudio(input: Partial<EditorialAudioItem>): EditorialAudioItem {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.audio.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.audio[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Audio sarlavhasi majburiy.');

    const next: EditorialAudioItem = {
      id: prev?.id || `ed-aud-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'audio'),
      title,
      description: String(input.description ?? prev?.description ?? ''),
      category: input.category || prev?.category || 'maruza',
      speakerName: String(input.speakerName || prev?.speakerName || 'ASAKA ZIYO'),
      speakerRole: input.speakerRole ?? prev?.speakerRole,
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_audio_studio.jpg'),
      audioUrl: String(input.audioUrl || prev?.audioUrl || ''),
      durationSec: Number(input.durationSec) || prev?.durationSec || 120,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      playsCount: prev?.playsCount || 0,
      likesCount: prev?.likesCount || 0,
      linkedQuranReciterId: input.linkedQuranReciterId ?? prev?.linkedQuranReciterId,
      linkedSurahNumber: input.linkedSurahNumber ?? prev?.linkedSurahNumber,
    };

    if (idx >= 0) this.store.audio[idx] = next;
    else this.store.audio.unshift(next);
    this.persistStore();
    return next;
  }

  public upsertReel(input: Partial<EditorialReelItem>): EditorialReelItem {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.reels.findIndex((r) => r.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.reels[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Reel sarlavhasi majburiy.');

    const next: EditorialReelItem = {
      id: prev?.id || `ed-reel-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'reel'),
      title,
      caption: String(input.caption ?? prev?.caption ?? ''),
      category: String(input.category || prev?.category || 'Maʼnaviyat'),
      authorName: String(input.authorName || prev?.authorName || 'ASAKA ZIYO Studio'),
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_reels_vertical.jpg'),
      videoUrl: String(input.videoUrl ?? prev?.videoUrl ?? ''),
      audioPreviewUrl: input.audioPreviewUrl ?? prev?.audioPreviewUrl,
      durationSec: Number(input.durationSec) || prev?.durationSec || 45,
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      playsCount: prev?.playsCount || 0,
      likesCount: prev?.likesCount || 0,
      savesCount: prev?.savesCount || 0,
      captionsText: input.captionsText ?? prev?.captionsText,
    };

    if (idx >= 0) this.store.reels[idx] = next;
    else this.store.reels.unshift(next);
    this.persistStore();
    return next;
  }

  public upsertGallery(input: Partial<EditorialGalleryItem>): EditorialGalleryItem {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.galleries.findIndex((g) => g.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.galleries[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Galereya sarlavhasi majburiy.');

    const next: EditorialGalleryItem = {
      id: prev?.id || `ed-gal-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'gallery'),
      title,
      subtitle: String(input.subtitle ?? prev?.subtitle ?? ''),
      kind: input.kind || prev?.kind || 'gallery',
      categorySlug: String(input.categorySlug || prev?.categorySlug || 'tarix-va-meros'),
      authorId: input.authorId || prev?.authorId || 'author-tahririyat',
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      photos: Array.isArray(input.photos) ? input.photos : prev?.photos || [],
      tags: Array.isArray(input.tags) ? input.tags : prev?.tags || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
      likesCount: prev?.likesCount || 0,
    };

    if (idx >= 0) this.store.galleries[idx] = next;
    else this.store.galleries.unshift(next);
    this.persistStore();
    return next;
  }

  public upsertAnnouncement(input: Partial<EditorialAnnouncementItem>): EditorialAnnouncementItem {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.announcements.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.announcements[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Eʼlon sarlavhasi majburiy.');

    const next: EditorialAnnouncementItem = {
      id: prev?.id || `ed-ann-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'elon'),
      title,
      summary: String(input.summary ?? prev?.summary ?? ''),
      body: String(input.body ?? prev?.body ?? ''),
      category: input.category || prev?.category || 'general',
      isUrgent: input.isUrgent ?? prev?.isUrgent ?? false,
      isPinned: input.isPinned ?? prev?.isPinned ?? false,
      location: input.location ?? prev?.location,
      organizer: input.organizer ?? prev?.organizer,
      contactInfo: input.contactInfo ?? prev?.contactInfo,
      coverImage: input.coverImage ?? prev?.coverImage,
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
    };

    if (idx >= 0) this.store.announcements[idx] = next;
    else this.store.announcements.unshift(next);
    this.persistStore();
    return next;
  }

  public upsertEvent(input: Partial<EditorialEventItem>): EditorialEventItem {
    const nowIso = new Date().toISOString();
    const idx = input.id ? this.store.events.findIndex((e) => e.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.events[idx] : null;
    const title = String(input.title || prev?.title || '').trim();
    if (!title) throw new Error('Tadbir nomi majburiy.');

    const next: EditorialEventItem = {
      id: prev?.id || `ed-evt-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || title, 'tadbir'),
      title,
      summary: String(input.summary ?? prev?.summary ?? ''),
      description: String(input.description ?? prev?.description ?? ''),
      category: input.category || prev?.category || 'community',
      eventDate: String(input.eventDate || prev?.eventDate || nowIso.slice(0, 10)),
      eventTime: String(input.eventTime || prev?.eventTime || '14:00'),
      endTime: input.endTime ?? prev?.endTime,
      location: String(input.location || prev?.location || 'Asaka Markaziy Jome Masjidi'),
      address: input.address ?? prev?.address,
      speaker: input.speaker ?? prev?.speaker,
      coverImage: String(input.coverImage || prev?.coverImage || '/images/editorial_mosque_courtyard.jpg'),
      registrationEnabled: input.registrationEnabled ?? prev?.registrationEnabled ?? true,
      capacity: input.capacity ?? prev?.capacity,
      registeredCount: prev?.registeredCount || 0,
      registeredIds: prev?.registeredIds || [],
      status: input.status && VALID_STATUSES.has(input.status) ? input.status : prev?.status || 'published',
      publishedAt: prev?.publishedAt || nowIso,
      updatedAt: nowIso,
      viewsCount: prev?.viewsCount || 0,
    };

    if (idx >= 0) this.store.events[idx] = next;
    else this.store.events.unshift(next);
    this.persistStore();
    return next;
  }

  public upsertCategory(input: Partial<EditorialCategory>): EditorialCategory {
    const idx = input.id ? this.store.categories.findIndex((c) => c.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.categories[idx] : null;
    const name = String(input.name || prev?.name || '').trim();
    if (!name) throw new Error('Kategoriya nomi majburiy.');
    const slug = slugifyEditorialText(input.slug || prev?.slug || name, 'cat');
    const next: EditorialCategory = {
      id: prev?.id || `cat-${slug}`,
      slug,
      name,
      description: String(input.description ?? prev?.description ?? ''),
      order: Number(input.order) || prev?.order || this.store.categories.length + 1,
      isActive: input.isActive ?? prev?.isActive ?? true,
      translations: input.translations ?? prev?.translations,
    };
    if (idx >= 0) this.store.categories[idx] = next;
    else this.store.categories.push(next);
    this.persistStore();
    return next;
  }

  public upsertAuthor(input: Partial<EditorialAuthor>): EditorialAuthor {
    const idx = input.id ? this.store.authors.findIndex((a) => a.id === input.id) : -1;
    const prev = idx >= 0 ? this.store.authors[idx] : null;
    const name = String(input.name || prev?.name || '').trim();
    if (!name) throw new Error('Muallif ismi majburiy.');
    const next: EditorialAuthor = {
      id: prev?.id || `author-${Date.now().toString(36)}`,
      slug: slugifyEditorialText(input.slug || prev?.slug || name, 'author'),
      name,
      role: String(input.role || prev?.role || 'Muallif'),
      bio: String(input.bio || prev?.bio || ''),
      avatarUrl: String(input.avatarUrl || prev?.avatarUrl || '/images/asaka-ziyo-logo-seal.jpg'),
      verified: input.verified ?? prev?.verified ?? true,
    };
    if (idx >= 0) this.store.authors[idx] = next;
    else this.store.authors.push(next);
    this.persistStore();
    return next;
  }

  public uploadMediaAsset(params: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    altText?: string;
    caption?: string;
    credit?: string;
    uploadedBy: string;
  }): MediaLibraryAsset {
    const allowedMime = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'audio/mpeg',
      'audio/mp3',
      'audio/ogg',
      'audio/wav',
      'video/mp4',
      'video/webm',
    ]);
    const mime = String(params.mimeType || '').toLowerCase();
    if (!allowedMime.has(mime)) {
      throw new Error('Qoʻllab-quvvatlanmaydigan fayl formati. Faqat JPG, PNG, WEBP, MP3, OGG, WAV, MP4, WEBM ruxsat etiladi.');
    }

    const cleanBase64 = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
      throw new Error('Fayl hajmi 0 baytdan katta va 20 MB dan kichik boʻlishi kerak.');
    }

    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'audio/mpeg': '.mp3',
      'audio/mp3': '.mp3',
      'audio/ogg': '.ogg',
      'audio/wav': '.wav',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
    };
    const ext = extMap[mime] || '.bin';
    const baseSafe = slugifyEditorialText(path.basename(params.fileName || 'media', path.extname(params.fileName || '')), 'media');
    const finalName = `${Date.now()}_${baseSafe}${ext}`;

    const resolvedRoot = path.resolve(this.uploadsRoot);
    fs.mkdirSync(resolvedRoot, { recursive: true });
    const targetPath = path.resolve(resolvedRoot, finalName);
    if (!targetPath.startsWith(resolvedRoot + path.sep)) {
      throw new Error('Xavfsizlik: yaroqsiz fayl manzili.');
    }
    fs.writeFileSync(targetPath, buffer);

    const fileType: MediaLibraryAsset['fileType'] = mime.startsWith('image/')
      ? 'image'
      : mime.startsWith('audio/')
      ? 'audio'
      : mime.startsWith('video/')
      ? 'video'
      : 'document';

    const asset: MediaLibraryAsset = {
      id: `asset-${Date.now().toString(36)}`,
      fileName: finalName,
      url: `/uploads/editorial/${finalName}`,
      storagePath: `data/uploads/editorial/${finalName}`,
      mimeType: mime,
      fileType,
      sizeBytes: buffer.length,
      altText: String(params.altText || baseSafe),
      caption: String(params.caption || ''),
      credit: String(params.credit || 'ASAKA ZIYO Media'),
      uploadedBy: params.uploadedBy,
      uploadedAt: new Date().toISOString(),
    };

    this.store.mediaLibrary.unshift(asset);
    this.persistStore();
    return asset;
  }

  public updateMediaAssetMeta(id: string, meta: Partial<Pick<MediaLibraryAsset, 'altText' | 'caption' | 'credit'>>): MediaLibraryAsset | null {
    const asset = this.store.mediaLibrary.find((a) => a.id === id);
    if (!asset) return null;
    if (meta.altText !== undefined) asset.altText = String(meta.altText);
    if (meta.caption !== undefined) asset.caption = String(meta.caption);
    if (meta.credit !== undefined) asset.credit = String(meta.credit);
    this.persistStore();
    return asset;
  }

  public archiveItem(kind: string, id: string): boolean {
    const nowIso = new Date().toISOString();
    const map: Record<string, Array<{ id: string; status: EditorialWorkflowStatus; updatedAt: string }>> = {
      article: this.store.articles,
      news: this.store.news,
      audio: this.store.audio,
      reel: this.store.reels,
      gallery: this.store.galleries,
      announcement: this.store.announcements,
      event: this.store.events,
    };
    const arr = map[kind];
    if (!arr) return false;
    const found = arr.find((x) => x.id === id);
    if (!found) return false;
    found.status = 'archived';
    found.updatedAt = nowIso;
    this.persistStore();
    return true;
  }
}
