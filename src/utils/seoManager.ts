import { ParsedAppRoute } from './appRouter';

export interface RouteSeoPayload {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  publishedTime?: string;
  modifiedTime?: string;
  authorName?: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const DEFAULT_OG_IMAGE = '/images/editorial_mosque_courtyard.jpg';

const ROUTE_DEFAULT_SEO: Record<string, { title: string; description: string; ogImage?: string }> = {
  home: {
    title: 'ASAKA ZIYO — Islomiy Raqamli Ekotizim va Media Portali',
    description:
      'Asaka shahri va mintaqa ahli uchun zamonaviy islomiy raqamli platforma: Qurʼoni Karim, namoz vaqtlari, maqolalar, yangiliklar, audio va hadislar.',
  },
  all_sections: {
    title: 'Barchasi — ASAKA ZIYO Ekotizimi Boʻlimlari',
    description:
      'ASAKA ZIYO platformasidagi barcha boʻlimlar: Qurʼon, Hifz, Namoz vaqtlari, Hadis, Zikr, Medialar, AI Ustoz va shaxsiy xizmatlar.',
  },
  ziyo_life: {
    title: 'ZIYO Raqamli Hayot — Booking, Languages, Mahalla, Volunteer, Kids, Finance & Vault | ASAKA ZIYO',
    description:
      'ASAKA ZIYO raqamli xizmatlar ekotizimi: onlayn bron, til kurslari, mahalla hamkorligi, koʻngillilar, bolalar taʼlimi, shaxsiy budjet va AES-256 shifrlangan ombor.',
  },
  quran: {
    title: 'Qurʼoni Karim — Oʻqish, Tafsir va Audio Tilovatlar | ASAKA ZIYO',
    description:
      '114 sura matni, oʻzbekcha maʼno tarjimasi, Tafsiri Hilol va qorilar tilovatlari bilan toʻliq Qurʼoni Karim markazi.',
    ogImage: '/images/quran_illumination_art_1793634658336.jpg',
  },
  quran_surah: {
    title: 'Qurʼoni Karim Surasi — Matn, Tarjima va Tilovat | ASAKA ZIYO',
    description: 'Qurʼoni Karim surasini arabcha matn, tarjima va audio tilovat bilan oʻqing.',
    ogImage: '/images/quran_illumination_art_1793634658336.jpg',
  },
  quran_audio: {
    title: 'Qurʼon Audio Kutubxonasi — Qorilar Tilovatlari | ASAKA ZIYO',
    description: 'Mashhur qorilar ijrosidagi Qurʼoni Karim MP3 tilovatlarini tinglang va oflayn saqlang.',
    ogImage: '/images/editorial_audio_studio.jpg',
  },
  hifz: {
    title: 'Hifz va Istiqomat — Qurʼon Yodlash Tizimi | ASAKA ZIYO',
    description: 'Oraliq takrorlash (Spaced Repetition) asosida Qurʼoni Karim oyat va suralarini yodlash.',
  },
  prayer_times: {
    title: 'Asaka Namoz Vaqtlari va Qibla Yoʻnalishi | ASAKA ZIYO',
    description:
      'Asaka shahri, Oʻzbekiston va jahon shaharlari uchun tasdiqlangan kunlik namoz vaqtlari, azon eslatmalari va Qibla kompasi.',
    ogImage: '/images/asaka_dawn_spiritual_1793634658872.jpg',
  },
  hadith: {
    title: 'Sahih Hadislar Toʻplami — Buxoriy, Muslim va Navaviy | ASAKA ZIYO',
    description: 'Moʻtabar hadis kitoblaridan arabcha matn, oʻzbekcha tarjima va sharhlar bilan sahih hadislar.',
  },
  dhikr: {
    title: 'Zikr va Duolar — Raqamli Tasbeh va Tonggi-Kechki Zikrlar | ASAKA ZIYO',
    description: 'Tonggi va kechki zikrlar, namozdan keyingi tasbehlar va maʼsur duolar toʻplami.',
  },
  dua: {
    title: 'Duolar Toʻplami — Kundalik va Maʼsur Duolar | ASAKA ZIYO',
    description: 'Qurʼon va sunnatdan olingan kundalik duolar, arabcha matn, oʻqilishi va tarjimasi.',
  },
  ai_assistant: {
    title: 'ASAKA ZIYO AI Ustoz — Islomiy Bilim Yordamchisi',
    description: 'Qurʼon, hadis va maʼrifiy savollar boʻyicha manbali javob beruvchi intellektual yordamchi.',
  },
  community: {
    title: 'Masjidlar va Jamiyat — Asaka va Vodiy Masjidlari | ASAKA ZIYO',
    description: 'Asaka va Andijon viloyati jome masjidlari katalogi, juma vaqtlari va jamiyat hayoti.',
  },
  media_hub: {
    title: 'Medialar — ASAKA ZIYO Editorial Media Portali',
    description:
      'Yangiliklar, tahliliy maqolalar, audio maʼruzalar, 9:16 Reels videolar, foto-hikoyalar, eʼlonlar va tadbirlar markazi.',
    ogImage: '/images/editorial_mosque_courtyard.jpg',
  },
  media_articles: {
    title: 'Maqolalar — Ilmiy-Maʼrifiy Editorial Portal | ASAKA ZIYO',
    description:
      'Islom va maʼrifat, Qurʼon va tafsir, hadis, oila, tarix va zamonaviy hayot boʻyicha tahliliy maqolalar va suhbatlar.',
    ogImage: '/images/editorial_manuscript_study.jpg',
  },
  media_articles_category: {
    title: 'Maqola Kategoriyasi | ASAKA ZIYO Media',
    description: 'Tanlangan mavzu va kategoriya boʻyicha tahririyat maqolalari.',
    ogImage: '/images/editorial_manuscript_study.jpg',
  },
  media_article_detail: {
    title: 'Maqola | ASAKA ZIYO Editorial',
    description: 'ASAKA ZIYO tahririyat maqolasi.',
    ogImage: '/images/editorial_manuscript_study.jpg',
  },
  media_news: {
    title: 'Yangiliklar — Diniy-Maʼrifiy va Hududiy Xabarlar | ASAKA ZIYO',
    description: 'Asaka, Andijon va Oʻzbekiston diniy-maʼrifiy hayotiga oid tasdiqlangan rasmiy yangiliklar.',
    ogImage: '/images/editorial_mosque_courtyard.jpg',
  },
  media_news_detail: {
    title: 'Yangilik | ASAKA ZIYO Axborot Xizmati',
    description: 'ASAKA ZIYO tasdiqlangan yangiligi.',
    ogImage: '/images/editorial_mosque_courtyard.jpg',
  },
  media_audio: {
    title: 'Audio Markazi — Tilovatlar, Maʼruzalar va Podkastlar | ASAKA ZIYO',
    description: 'Qurʼon qiroatlari, ilmiy maʼruzalar, suhbatlar, nasihatlar va maʼrifiy podkastlar katalogi.',
    ogImage: '/images/editorial_audio_studio.jpg',
  },
  media_audio_detail: {
    title: 'Audio Material | ASAKA ZIYO Audio Markazi',
    description: 'ASAKA ZIYO rasmiy audio katalogi.',
    ogImage: '/images/editorial_audio_studio.jpg',
  },
  media_reels: {
    title: 'Reels va Qisqa Videolar — 9:16 Maʼrifiy Lavhalar | ASAKA ZIYO',
    description: 'Qisqa maʼrifiy videolar, hikmatli soʻzlar, qiroat lavhalari va masjid hayotidan 9:16 Reels.',
    ogImage: '/images/editorial_reels_vertical.jpg',
  },
  media_gallery: {
    title: 'Foto Galereya va Rasmli Hikoyalar | ASAKA ZIYO',
    description: 'Asaka va mintaqa masjidlari, ilmiy anjumanlar va tarixiy obidalardan yuqori sifatli foto-hikoyalar.',
    ogImage: '/images/editorial_mosque_courtyard.jpg',
  },
  media_photo_stories: {
    title: 'Rasmli Maqolalar va Foto-Hikoyalar | ASAKA ZIYO',
    description: 'Hujjatli fotosuratlar va tahririyat sharhlari bilan tayyorlangan rasmli hikoyalar.',
    ogImage: '/images/editorial_mosque_courtyard.jpg',
  },
  media_announcements: {
    title: 'Eʼlonlar — Masjid, Taʼlim va Jamoat Xabarlari | ASAKA ZIYO',
    description: 'Juma maʼruzalari, tajvid darslari, kurslar va rasmiy jamoat eʼlonlari.',
  },
  media_events: {
    title: 'Tadbirlar Taqvimi — Ilmiy Anjumanlar va Darslar | ASAKA ZIYO',
    description: 'Yaqinlashayotgan diniy-maʼrifiy tadbirlar, anjumanlar, qabul va oʻtgan tadbirlar arxivi.',
  },
  search: {
    title: 'Global Qidiruv — Maqolalar, Yangiliklar, Qurʼon va Audio | ASAKA ZIYO',
    description: 'ASAKA ZIYO ekotizimidagi barcha maqolalar, yangiliklar, audio, Reels, eʼlonlar va suralarni qidiring.',
  },
  favorites: {
    title: 'Saqlangan Materiallar va Xatchoʻplar | ASAKA ZIYO',
    description: 'Siz saqlab qoʻygan oyatlar, hadislar, maqolalar, audio va media materiallar.',
  },
  profile: {
    title: 'Shaxsiy Profil va Oʻqish Tarixi | ASAKA ZIYO',
    description: 'Shaxsiy koʻrsatkichlar, oʻqish tarixi, saqlanganlar va platforma sozlamalari.',
  },
  notifications: {
    title: 'Bildirishnomalar Markazi | ASAKA ZIYO',
    description: 'Namoz vaqti eslatmalari va maʼmuriyatning rasmiy xabarnomalari.',
  },
  settings: {
    title: 'Sozlamalar — Til, Mavzu va Oflayn Kesh | ASAKA ZIYO',
    description: '5 ta til, yorugʻ/qorongʻi mavzu, shrift oʻlchami va PWA oflayn sozlamalari.',
  },
  not_found: {
    title: '404 — Sahifa Topilmadi | ASAKA ZIYO',
    description: 'Soʻralgan sahifa topilmadi. ASAKA ZIYO bosh sahifasiga yoki Medialar boʻlimiga oʻting.',
  },
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(data?: Record<string, unknown> | Record<string, unknown>[]): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('asaka-route-jsonld');
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing || document.createElement('script');
  script.id = 'asaka-route-jsonld';
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function applyRouteSeo(payload: RouteSeoPayload): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${payload.canonicalPath || window.location.pathname}`;
  const ogImageUrl = payload.ogImage
    ? payload.ogImage.startsWith('http')
      ? payload.ogImage
      : `${origin}${payload.ogImage.startsWith('/') ? payload.ogImage : `/${payload.ogImage}`}`
    : `${origin}${DEFAULT_OG_IMAGE}`;

  document.title = payload.title;
  upsertMeta('name', 'description', payload.description);
  upsertCanonical(canonicalUrl);
  upsertMeta('property', 'og:type', payload.ogType || 'website');
  upsertMeta('property', 'og:site_name', 'ASAKA ZIYO');
  upsertMeta('property', 'og:title', payload.title);
  upsertMeta('property', 'og:description', payload.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImageUrl);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', payload.title);
  upsertMeta('name', 'twitter:description', payload.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);

  if (payload.publishedTime) {
    upsertMeta('property', 'article:published_time', payload.publishedTime);
  }
  if (payload.modifiedTime) {
    upsertMeta('property', 'article:modified_time', payload.modifiedTime);
  }

  upsertJsonLd(payload.jsonLd);
}

export function applyDefaultSeoForRoute(route: ParsedAppRoute): void {
  const seoKey =
    route.tab === 'not_found'
      ? 'not_found'
      : route.surahId
      ? 'quran_surah'
      : route.quranMode === 'audio'
      ? 'quran_audio'
      : route.dhikrMode === 'dua'
      ? 'dua'
      : route.tab === 'prayer'
      ? 'prayer_times'
      : route.tab === 'hifz_istiqomat'
      ? 'hifz'
      : route.mediaRoute
      ? `media_${route.mediaRoute.view}`
      : route.tab;
  const base = ROUTE_DEFAULT_SEO[seoKey] || ROUTE_DEFAULT_SEO[route.tab] || ROUTE_DEFAULT_SEO.home;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const breadcrumbItems: Array<{ '@type': string; position: number; name: string; item: string }> = [
    { '@type': 'ListItem', position: 1, name: 'Bosh sahifa', item: `${origin}/` },
  ];
  if (route.pathname.startsWith('/media')) {
    breadcrumbItems.push({ '@type': 'ListItem', position: 2, name: 'Medialar', item: `${origin}/media` });
  }
  if (route.pathname !== '/' && route.pathname !== '/media') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: base.title.split('—')[0].split('|')[0].trim(),
      item: `${origin}${route.pathname}`,
    });
  }

  applyRouteSeo({
    title: base.title,
    description: base.description,
    canonicalPath: route.pathname,
    ogType: 'website',
    ogImage: base.ogImage || DEFAULT_OG_IMAGE,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'ASAKA ZIYO',
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'All',
        url: `${origin}/`,
        description: ROUTE_DEFAULT_SEO.home.description,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
    ],
  });
}
