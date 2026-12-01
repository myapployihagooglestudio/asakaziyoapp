import type { EditorialCmsService } from './editorialCmsServer';

export interface ResolvedRouteSeo {
  statusCode: number;
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article';
  ogImage: string;
  publishedTime?: string;
  modifiedTime?: string;
  authorName?: string;
  jsonLd: Array<Record<string, any>>;
  noscriptHtml: string;
}

const KNOWN_STATIC_ROUTES: Record<string, { title: string; description: string; heading: string }> = {
  '/': {
    title: 'ASAKA ZIYO — Islomiy Raqamli Ekotizim va Media Portali',
    description:
      'ASAKA ZIYO: Qurʼoni Karim 114 sura, aniq namoz vaqtlari, sahih hadislar, zikrlar, maqolalar, yangiliklar, audio, Reels va masjid tadbirlari.',
    heading: 'ASAKA ZIYO — Universal Islomiy Raqamli Ekotizim',
  },
  '/all': {
    title: 'Barchasi — ASAKA ZIYO Ekotizimi Boʻlimlari',
    description:
      'ASAKA ZIYO platformasidagi barcha boʻlimlar katalogi: Qurʼon, Hifz, Namoz vaqtlari, Hadis, Zikr, Medialar, AI Ustoz va shaxsiy xizmatlar.',
    heading: 'ASAKA ZIYO — Barcha Boʻlimlar',
  },
  '/quran': {
    title: 'Qurʼoni Karim — 114 Sura, Tarjima va Qiroat | ASAKA ZIYO',
    description: 'Qurʼoni Karimning barcha 114 surasi, arabcha Usmoniy matni, oʻzbekcha maʼnolar tarjimasi va mashhur qorilar tilovati.',
    heading: 'Qurʼoni Karim — 114 Sura va Qiroatlar',
  },
  '/quran/audio': {
    title: 'Qurʼon Audio Tilovatlari — Qorilar Katalogi | ASAKA ZIYO',
    description: 'Mashhur qorilar ijrosidagi Qurʼoni Karim audio tilovatlari, suralar boʻyicha tinglash va oflayn saqlash.',
    heading: 'Qurʼon Audio Markazi',
  },
  '/hifz': {
    title: 'Hifz va Istiqomat — Qurʼon Yodlash Tizimi | ASAKA ZIYO',
    description: 'Qurʼoni Karim suralarini tizimli yodlash, kunlik murojaʼa rejasi va eslab qolish mashqlari.',
    heading: 'Hifz va Istiqomat',
  },
  '/prayer-times': {
    title: 'Namoz Vaqtlari va Qibla — Asaka va Oʻzbekiston | ASAKA ZIYO',
    description: 'Asaka shahri va Oʻzbekiston hududlari uchun 8 mahal aniq namoz vaqtlari, azon eslatmalari va Qibla kompasi.',
    heading: 'Namoz Vaqtlari Jadvali',
  },
  '/hadith': {
    title: 'Sahih Hadislar Toʻplami | ASAKA ZIYO',
    description: 'Imom Buxoriy, Imom Muslim va moʻtabar muhaddislar toʻplamlaridan sahih hadislar va sharhlar.',
    heading: 'Sahih Hadislar',
  },
  '/dhikr': {
    title: 'Tonggi va Kechki Zikrlar, Elektron Tasbeh | ASAKA ZIYO',
    description: 'Kundalik tonggi va kechki zikrlar, namozdan keyingi tasbehlar va raqamli zikr sanagichi.',
    heading: 'Zikrlar va Tasbeh',
  },
  '/dua': {
    title: 'Duolar Toʻplami — Qurʼon va Sunnat Duolari | ASAKA ZIYO',
    description: 'Kundalik hayot, oila, ilm, safar va ibodat uchun Qurʼon va sahih sunnatdan saralangan duolar.',
    heading: 'Duolar Toʻplami',
  },
  '/ai-assistant': {
    title: 'Islomiy AI Yordamchi (AI Ustoz) | ASAKA ZIYO',
    description: 'Qurʼon, hadis, ibodat odoblari va platforma boʻlimlari boʻyicha tezkor maʼrifiy yordamchi.',
    heading: 'ASAKA ZIYO AI Yordamchi',
  },
  '/community': {
    title: 'Jamiyat, Imomga Savol va Masjidlar | ASAKA ZIYO',
    description: 'Asaka shahri masjidlari, ulamolar merosi va imomga rasmiy savol yoʻllash xizmati.',
    heading: 'Jamiyat va Masjid Hayoti',
  },
  '/media': {
    title: 'Medialar — ASAKA ZIYO Professional Media Markazi',
    description:
      'ASAKA ZIYO media portali: eng muhim yangiliklar, tahririy maqolalar, audio maʼruzalar, Reels qisqa videolar, foto-galereya, eʼlonlar va tadbirlar.',
    heading: 'ASAKA ZIYO Media Markazi',
  },
  '/media/articles': {
    title: 'Maqolalar — Editorial Ilmiy-Maʼrifiy Portal | ASAKA ZIYO',
    description: 'Qurʼon va tafsir, hadis, tarix, oila, maʼnaviyat va zamonaviy hayot mavzularidagi tahririy maqolalar.',
    heading: 'Maqolalar — Editorial Portal',
  },
  '/media/news': {
    title: 'Yangiliklar — Tasdiqlangan Diniy va Hududiy Xabarlar | ASAKA ZIYO',
    description: 'Asaka, Andijon va Oʻzbekiston diniy-maʼrifiy hayotidan manbali va tasdiqlangan soʻnggi yangiliklar.',
    heading: 'Yangiliklar Portali',
  },
  '/media/audio': {
    title: 'Audio Markazi — Tilovat, Maʼruza, Suhbat va Podkastlar | ASAKA ZIYO',
    description: 'Qurʼon tilovatlari, juma maʼruzalari, suhbatlar, nasihatlar va ASAKA ZIYO podkastlari katalogi.',
    heading: 'Audio Markazi',
  },
  '/media/reels': {
    title: 'Reels va Qisqa Videolar (9:16) | ASAKA ZIYO Media',
    description: 'Maʼrifiy 9:16 qisqa videolar, 1 daqiqalik Qurʼon tadabburi va masjid hayotidan lavhalar.',
    heading: 'Reels va Qisqa Videolar',
  },
  '/media/gallery': {
    title: 'Foto Galereya va Rasmli Maqolalar | ASAKA ZIYO',
    description: 'Vodiy masjidlari meʼmorchiligi, qoʻlyozmalar va maʼrifiy tadbirlardan yuqori sifatli foto-hikoyalar.',
    heading: 'Foto Galereya va Foto-Hikoyalar',
  },
  '/media/photo-stories': {
    title: 'Rasmli Maqolalar va Foto-Hikoyalar | ASAKA ZIYO',
    description: 'Hujjatli foto-hikoyalar, tarixiy meʼmorchilik va maʼrifiy maskanlardan maxsus fotoreportajlar.',
    heading: 'Rasmli Maqolalar',
  },
  '/media/announcements': {
    title: 'Rasmiy Eʼlonlar — Masjid va Taʼlim Xabarlari | ASAKA ZIYO',
    description: 'Juma maʼruzalari, tajvid kurslari, jamoat eʼlonlari va muhim masjid xabarnomalari.',
    heading: 'Rasmiy Eʼlonlar',
  },
  '/media/events': {
    title: 'Tadbirlar Taqvim va Arxivi | ASAKA ZIYO',
    description: 'Ilmiy-maʼrifiy anjumanlar, tajvid mahorat darslari, roʻyxatdan oʻtish va oʻtgan tadbirlar arxivi.',
    heading: 'Tadbirlar va Anjumanlar',
  },
  '/media/talks': {
    title: 'Suhbatlar — Maʼrifiy Muloqotlar | ASAKA ZIYO',
    description: 'Ustozlar va ziyolilar bilan oila, tarbiya va maʼnaviyat mavzularidagi suhbatlar.',
    heading: 'Suhbatlar',
  },
  '/media/lectures': {
    title: 'Maʼruzalar — Ilmiy Dars va Xutbalar | ASAKA ZIYO',
    description: 'Tahliliy ilmiy maʼruzalar, hadis sharhlari va maʼrifiy darslar toʻplami.',
    heading: 'Maʼruzalar',
  },
  '/media/interviews': {
    title: 'Intervyular — Maxsus Tahririy Suhbatlar | ASAKA ZIYO',
    description: 'Ulamolar, qorilar, ustozlar va jamoat arboblari bilan maxsus intervyular.',
    heading: 'Intervyular',
  },
  '/media/recommended': {
    title: 'Tavsiya Etilgan Materiallar | ASAKA ZIYO',
    description: 'ASAKA ZIYO tahririyati tomonidan saralangan eng foydali maqola va materiallar.',
    heading: 'Tavsiya Etilgan Materiallar',
  },
  '/media/most-read': {
    title: 'Eng Koʻp Oʻqilgan Maqolalar | ASAKA ZIYO',
    description: 'Oʻquvchilar orasida eng koʻp qiziqish uygʻotgan va oʻqilgan maqolalar reytingi.',
    heading: 'Eng Koʻp Oʻqilganlar',
  },
  '/media/saved': {
    title: 'Saqlangan Materiallar | ASAKA ZIYO',
    description: 'Keyinroq oʻqish uchun saqlab qoʻyilgan maqolalar, xatchoʻplar va audio materiallar.',
    heading: 'Saqlangan Materiallar',
  },
  '/search': {
    title: 'Global Qidiruv — Maqola, Yangilik, Audio, Qurʼon | ASAKA ZIYO',
    description: 'ASAKA ZIYO ekotizimidagi barcha maqolalar, yangiliklar, audio, Reels, eʼlonlar va kategoriyalar boʻyicha qidiruv.',
    heading: 'ASAKA ZIYO Global Qidiruv',
  },
  '/favorites': {
    title: 'Sevimlilar va Saqlanganlar | ASAKA ZIYO',
    description: 'Saqlangan oyatlar, hadislar, zikrlar va tahririy maqolalar toʻplami.',
    heading: 'Sevimli Materiallar',
  },
  '/profile': {
    title: 'Shaxsiy Profil | ASAKA ZIYO',
    description: 'Foydalanuvchi profili, oʻqish tarixi, saqlanganlar va shaxsiy koʻrsatkichlar.',
    heading: 'Shaxsiy Profil',
  },
  '/notifications': {
    title: 'Bildirishnomalar | ASAKA ZIYO',
    description: 'Namoz vaqti eslatmalari va rasmiy masjid xabarnomalari markazi.',
    heading: 'Bildirishnomalar',
  },
  '/settings': {
    title: 'Sozlamalar — Til, Mavzu va Oflayn Kesh | ASAKA ZIYO',
    description: '5 til, yorugʻ/qorongʻi mavzu, shrift oʻlchami va PWA oflayn sozlamalari.',
    heading: 'Ilova Sozlamalari',
  },
  '/admin': {
    title: 'Admin CMS va Boshqaruv Konsoli | ASAKA ZIYO',
    description: 'ASAKA ZIYO tahririyat, maqola, media, namoz vaqtlari va Telegram boshqaruv konsoli.',
    heading: 'ASAKA ZIYO Admin Konsoli',
  },
  '/calendar': {
    title: 'Hijriy va Milodiy Taqvim | ASAKA ZIYO',
    description: 'Hijriy oylar, muborak kunlar va masjid tadbirlari taqvimi.',
    heading: 'Hijriy Taqvim',
  },
  '/fasting': {
    title: 'Roʻza Yordamchisi va Ramazon Taqvimi | ASAKA ZIYO',
    description: 'Saharlik va iftorlik vaqtlari, roʻza duolari va kunlik kuzatuv.',
    heading: 'Roʻza Yordamchisi',
  },
  '/library': {
    title: 'Raqamli Islomiy Kutubxona | ASAKA ZIYO',
    description: 'Tafsir, hadis, fiqh va maʼnaviyatga oid ilmiy kitoblar va materiallar.',
    heading: 'Raqamli Kutubxona',
  },
  '/quiz': {
    title: 'Islomiy Bilim Viktorinasi | ASAKA ZIYO',
    description: 'Qurʼon, hadis va tarix boʻyicha kunlik interaktiv savol-javoblar.',
    heading: 'Kunlik Viktorina',
  },
  '/quran-quiz': {
    title: 'Qurʼon Audio Viktorinasi | ASAKA ZIYO',
    description: 'Tilovatni tinglab sura va oyatni topish boʻyicha kundalik audio viktorina.',
    heading: 'Qurʼon Audio Viktorinasi',
  },
  '/khatm-planner': {
    title: 'Qurʼon Xatmi Rejalashtiruvchisi | ASAKA ZIYO',
    description: '30 juzlik Qurʼon xatmini kunlik tartib bilan rejalashtirish va kuzatish.',
    heading: 'Qurʼon Xatmi Rejasi',
  },
  '/prayer-journal': {
    title: 'Namoz Kundaligi | ASAKA ZIYO',
    description: 'Kundalik besh vaqt namoz va nafl ibodatlarni shaxsiy kuzatib borish.',
    heading: 'Namoz Kundaligi',
  },
  '/ask-imam': {
    title: 'Imomga Savol Yuborish | ASAKA ZIYO',
    description: 'Diniy-maʼrifiy masalalar yuzasidan rasmiy imomlarga savol yoʻllash.',
    heading: 'Imomga Savol',
  },
  '/scholars': {
    title: 'Ulamolar va Allomalar Merosi | ASAKA ZIYO',
    description: 'Movarounnahr va islom olamining buyuk ulamolari hayoti va ilmiy merosi.',
    heading: 'Ulamolar Merosi',
  },
  '/mosques': {
    title: 'Asaka va Hududiy Masjidlar Katalogi | ASAKA ZIYO',
    description: 'Masjidlar manzillari, juma vaqtlari va Qibla yoʻnalishi.',
    heading: 'Masjidlar Katalogi',
  },
  '/academy': {
    title: 'Qurʼon va Tajvid Akademiyasi | ASAKA ZIYO',
    description: 'Tajvid qoidalari, harflar maxraji va tizimli oʻquv darslari.',
    heading: 'Qurʼon Akademiyasi',
  },
  '/achievements': {
    title: 'Shaxsiy Yutuqlar | ASAKA ZIYO',
    description: 'Ibodat, tilovat va mutolaa intizomi boʻyicha shaxsiy yutuqlar.',
    heading: 'Shaxsiy Yutuqlar',
  },
  '/messages': {
    title: 'Rasmiy Xabarlar Kanali | ASAKA ZIYO',
    description: 'Masjid maʼmuriyati va tahririyatining rasmiy xabarlar lentasi.',
    heading: 'Rasmiy Xabarlar',
  },
  '/premium': {
    title: 'ASAKA ZIYO Premium & Tanlov | ASAKA ZIYO',
    description: 'Qoʻshimcha audio kutubxona va ilmiy tanlov imkoniyatlari.',
    heading: 'ASAKA ZIYO Premium',
  },
  '/daily-archive': {
    title: 'Kunlik Oyat va Hadis Arxivi | ASAKA ZIYO',
    description: 'Kunlik saralangan oyatlar, hadislar va hikmatlar arxivi.',
    heading: 'Kunlik Arxiv',
  },
  '/reminders': {
    title: 'Namoz va Azon Eslatmalari | ASAKA ZIYO',
    description: 'Har bir namoz vaqti uchun alohida azon va oldindan ogohlantirish sozlamalari.',
    heading: 'Azon Eslatmalari',
  },
  '/display': {
    title: 'Smart Mosque Display (TV) | ASAKA ZIYO',
    description: 'Masjidlar uchun 24/7 katta ekranli namoz vaqtlari va oyatlar displeyi.',
    heading: 'Smart Mosque Display',
  },
  '/masjid-tv': {
    title: 'Masjid Namoz Vaqtlari Tablosi | ASAKA ZIYO',
    description: 'Masjid zallari uchun jonli namoz vaqtlari elektron tablosi.',
    heading: 'Masjid TV Tablosi',
  },
};

export function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function absoluteUrl(origin: string, maybeRelative?: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (!maybeRelative) return `${cleanOrigin}/pwa-512x512.png`;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  return `${cleanOrigin}${maybeRelative.startsWith('/') ? '' : '/'}${maybeRelative}`;
}

function buildBreadcrumbs(origin: string, trail: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(origin, item.path),
    })),
  };
}

export function resolveRouteSeo(
  rawPathname: string,
  origin: string,
  cms: EditorialCmsService
): ResolvedRouteSeo {
  const pathname = (rawPathname || '/').replace(/\/+$/, '') || '/';
  const defaultOg = absoluteUrl(origin, '/images/editorial_mosque_courtyard.jpg');

  // 1. Dynamic Quran Surah route: /quran/surah/:surahId
  const surahMatch = pathname.match(/^\/quran\/surah\/(\d{1,3})$/i);
  if (surahMatch) {
    const surahNum = Number(surahMatch[1]);
    if (surahNum >= 1 && surahNum <= 114) {
      const title = `${surahNum}-Sura — Qurʼoni Karim Matni va Tarjimasi | ASAKA ZIYO`;
      const description = `Qurʼoni Karim ${surahNum}-surasi arabcha Usmoniy matni, oʻzbekcha maʼnolar tarjimasi va qorilar tilovati.`;
      return {
        statusCode: 200,
        title,
        description,
        canonicalPath: `/quran/surah/${surahNum}`,
        ogType: 'article',
        ogImage: absoluteUrl(origin, '/images/quran_illumination_art_1793634658336.jpg'),
        jsonLd: [
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Qurʼon', path: '/quran' },
            { name: `${surahNum}-sura`, path: `/quran/surah/${surahNum}` },
          ]),
        ],
        noscriptHtml: `<main><h1>${escapeHtmlAttr(title)}</h1><p>${escapeHtmlAttr(description)}</p></main>`,
      };
    }
  }

  // 2. Article detail: /media/articles/:slug
  const artMatch = pathname.match(/^\/media\/articles\/([^/]+)$/i);
  if (artMatch) {
    const slug = decodeURIComponent(artMatch[1]);
    const detail = cms.getArticleBySlug(slug, false);
    if (detail) {
      const { article, author, category } = detail;
      const title = article.seo?.title || `${article.title} | ASAKA ZIYO`;
      const description = article.seo?.description || article.excerpt || article.subtitle;
      const ogImage = absoluteUrl(origin, article.seo?.ogImage || article.coverImage);
      const canonicalPath = `/media/articles/${article.slug}`;
      const bodyPreview = article.blocks
        .filter((b) => b.text)
        .slice(0, 4)
        .map((b) => `<p>${escapeHtmlAttr(b.text || '')}</p>`)
        .join('');

      return {
        statusCode: 200,
        title,
        description,
        canonicalPath,
        ogType: 'article',
        ogImage,
        publishedTime: article.publishedAt,
        modifiedTime: article.updatedAt,
        authorName: author?.name || 'ASAKA ZIYO Tahririyati',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: article.title,
            description,
            image: [ogImage],
            datePublished: article.publishedAt,
            dateModified: article.updatedAt,
            author: {
              '@type': 'Person',
              name: author?.name || 'ASAKA ZIYO Tahririyati',
            },
            publisher: {
              '@type': 'Organization',
              name: 'ASAKA ZIYO',
              logo: {
                '@type': 'ImageObject',
                url: absoluteUrl(origin, '/pwa-512x512.png'),
              },
            },
            mainEntityOfPage: absoluteUrl(origin, canonicalPath),
            articleSection: category?.name || 'Maqolalar',
            keywords: (article.tags || []).join(', '),
          },
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Maqolalar', path: '/media/articles' },
            { name: article.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(article.title)}</h1><p>${escapeHtmlAttr(article.subtitle)}</p>${bodyPreview}</article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 3. Category page: /media/categories/:slug
  const catMatch = pathname.match(/^\/media\/categories\/([^/]+)$/i);
  if (catMatch) {
    const slug = decodeURIComponent(catMatch[1]);
    const cat = cms.getCategoryBySlug(slug);
    if (cat && cat.isActive) {
      const title = `${cat.name} — Maqolalar va Materiallar | ASAKA ZIYO`;
      const description = cat.description || `${cat.name} kategoriyasidagi tahririy maqolalar va materiallar.`;
      const canonicalPath = `/media/categories/${cat.slug}`;
      return {
        statusCode: 200,
        title,
        description,
        canonicalPath,
        ogType: 'website',
        ogImage: defaultOg,
        jsonLd: [
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Maqolalar', path: '/media/articles' },
            { name: cat.name, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<main><h1>${escapeHtmlAttr(cat.name)}</h1><p>${escapeHtmlAttr(description)}</p></main>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 4. News detail: /media/news/:slug
  const newsMatch = pathname.match(/^\/media\/news\/([^/]+)$/i);
  if (newsMatch) {
    const slug = decodeURIComponent(newsMatch[1]);
    const detail = cms.getNewsBySlug(slug, false);
    if (detail) {
      const { news } = detail;
      const title = news.seo?.title || `${news.title} | ASAKA ZIYO Yangiliklar`;
      const description = news.seo?.description || news.summary;
      const ogImage = absoluteUrl(origin, news.coverImage);
      const canonicalPath = `/media/news/${news.slug}`;
      return {
        statusCode: 200,
        title,
        description,
        canonicalPath,
        ogType: 'article',
        ogImage,
        publishedTime: news.publishedAt,
        modifiedTime: news.updatedAt,
        authorName: news.sourceName || 'ASAKA ZIYO Axborot Xizmati',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: news.title,
            description,
            image: [ogImage],
            datePublished: news.publishedAt,
            dateModified: news.updatedAt,
            author: { '@type': 'Organization', name: news.sourceName || 'ASAKA ZIYO' },
            publisher: {
              '@type': 'Organization',
              name: 'ASAKA ZIYO',
              logo: { '@type': 'ImageObject', url: absoluteUrl(origin, '/pwa-512x512.png') },
            },
            mainEntityOfPage: absoluteUrl(origin, canonicalPath),
          },
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Yangiliklar', path: '/media/news' },
            { name: news.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(news.title)}</h1><p>${escapeHtmlAttr(news.summary)}</p>${news.bodyParagraphs.map((p) => `<p>${escapeHtmlAttr(p)}</p>`).join('')}</article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 5. Audio detail: /media/audio/:slug
  const audioMatch = pathname.match(/^\/media\/audio\/([^/]+)$/i);
  if (audioMatch) {
    const detail = cms.getAudioBySlug(decodeURIComponent(audioMatch[1]), false);
    if (detail) {
      const { audio } = detail;
      const canonicalPath = `/media/audio/${audio.slug}`;
      return {
        statusCode: 200,
        title: `${audio.title} — Audio | ASAKA ZIYO`,
        description: audio.description,
        canonicalPath,
        ogType: 'article',
        ogImage: absoluteUrl(origin, audio.coverImage),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'AudioObject',
            name: audio.title,
            description: audio.description,
            duration: `PT${Math.max(1, audio.durationSec)}S`,
            author: { '@type': 'Person', name: audio.speakerName },
            contentUrl: absoluteUrl(origin, audio.audioUrl),
          },
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Audio', path: '/media/audio' },
            { name: audio.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(audio.title)}</h1><p>${escapeHtmlAttr(audio.description)}</p></article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 6. Reel detail: /media/reels/:slug
  const reelMatch = pathname.match(/^\/media\/reels\/([^/]+)$/i);
  if (reelMatch) {
    const detail = cms.getReelBySlug(decodeURIComponent(reelMatch[1]), false);
    if (detail) {
      const { reel } = detail;
      const canonicalPath = `/media/reels/${reel.slug}`;
      return {
        statusCode: 200,
        title: `${reel.title} — Reels | ASAKA ZIYO`,
        description: reel.caption,
        canonicalPath,
        ogType: 'article',
        ogImage: absoluteUrl(origin, reel.coverImage),
        jsonLd: [
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Reels', path: '/media/reels' },
            { name: reel.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(reel.title)}</h1><p>${escapeHtmlAttr(reel.caption)}</p></article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 7. Gallery detail: /media/gallery/:slug
  const galMatch = pathname.match(/^\/media\/gallery\/([^/]+)$/i);
  if (galMatch) {
    const detail = cms.getGalleryBySlug(decodeURIComponent(galMatch[1]), false);
    if (detail) {
      const { gallery } = detail;
      const canonicalPath = `/media/gallery/${gallery.slug}`;
      return {
        statusCode: 200,
        title: `${gallery.title} — Foto Galereya | ASAKA ZIYO`,
        description: gallery.subtitle,
        canonicalPath,
        ogType: 'article',
        ogImage: absoluteUrl(origin, gallery.coverImage),
        jsonLd: [
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Galereya', path: '/media/gallery' },
            { name: gallery.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(gallery.title)}</h1><p>${escapeHtmlAttr(gallery.subtitle)}</p></article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 8. Announcement detail: /media/announcements/:slug
  const annMatch = pathname.match(/^\/media\/announcements\/([^/]+)$/i);
  if (annMatch) {
    const detail = cms.getAnnouncementBySlug(decodeURIComponent(annMatch[1]), false);
    if (detail) {
      const { announcement } = detail;
      const canonicalPath = `/media/announcements/${announcement.slug}`;
      return {
        statusCode: 200,
        title: `${announcement.title} — Eʼlon | ASAKA ZIYO`,
        description: announcement.summary,
        canonicalPath,
        ogType: 'article',
        ogImage: absoluteUrl(origin, announcement.coverImage),
        jsonLd: [
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Eʼlonlar', path: '/media/announcements' },
            { name: announcement.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(announcement.title)}</h1><p>${escapeHtmlAttr(announcement.body)}</p></article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 9. Event detail: /media/events/:slug
  const evtMatch = pathname.match(/^\/media\/events\/([^/]+)$/i);
  if (evtMatch) {
    const detail = cms.getEventBySlug(decodeURIComponent(evtMatch[1]), false);
    if (detail) {
      const { event } = detail;
      const canonicalPath = `/media/events/${event.slug}`;
      return {
        statusCode: 200,
        title: `${event.title} — Tadbir | ASAKA ZIYO`,
        description: event.summary,
        canonicalPath,
        ogType: 'article',
        ogImage: absoluteUrl(origin, event.coverImage),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Event',
            name: event.title,
            description: event.description,
            startDate: `${event.eventDate}T${event.eventTime}:00+05:00`,
            location: {
              '@type': 'Place',
              name: event.location,
              address: event.address || event.location,
            },
            image: [absoluteUrl(origin, event.coverImage)],
          },
          buildBreadcrumbs(origin, [
            { name: 'Bosh sahifa', path: '/' },
            { name: 'Medialar', path: '/media' },
            { name: 'Tadbirlar', path: '/media/events' },
            { name: event.title, path: canonicalPath },
          ]),
        ],
        noscriptHtml: `<article><h1>${escapeHtmlAttr(event.title)}</h1><p>${escapeHtmlAttr(event.description)}</p></article>`,
      };
    }
    return build404Seo(pathname, origin);
  }

  // 10. Static known routes
  const staticEntry = KNOWN_STATIC_ROUTES[pathname.toLowerCase()];
  if (staticEntry) {
    return {
      statusCode: 200,
      title: staticEntry.title,
      description: staticEntry.description,
      canonicalPath: pathname,
      ogType: 'website',
      ogImage: defaultOg,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'ASAKA ZIYO',
          url: absoluteUrl(origin, pathname),
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'All',
          description: staticEntry.description,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
      ],
      noscriptHtml: `<main><h1>${escapeHtmlAttr(staticEntry.heading)}</h1><p>${escapeHtmlAttr(staticEntry.description)}</p></main>`,
    };
  }

  return build404Seo(pathname, origin);
}

function build404Seo(pathname: string, origin: string): ResolvedRouteSeo {
  return {
    statusCode: 404,
    title: 'Sahifa topilmadi (404) | ASAKA ZIYO',
    description: 'Soʻralgan sahifa topilmadi. ASAKA ZIYO bosh sahifasi yoki Medialar boʻlimiga qayting.',
    canonicalPath: pathname,
    ogType: 'website',
    ogImage: absoluteUrl(origin, '/pwa-512x512.png'),
    jsonLd: [],
    noscriptHtml: '<main><h1>404 — Sahifa topilmadi</h1><p><a href="/">Bosh sahifaga qaytish</a></p></main>',
  };
}

export function injectSeoIntoHtml(rawHtml: string, seo: ResolvedRouteSeo, origin: string): string {
  const canonicalUrl = absoluteUrl(origin, seo.canonicalPath);
  const safeTitle = escapeHtmlAttr(seo.title);
  const safeDesc = escapeHtmlAttr(seo.description);
  const safeCanonical = escapeHtmlAttr(canonicalUrl);
  const safeImage = escapeHtmlAttr(seo.ogImage);

  const jsonLdScripts = seo.jsonLd
    .map((obj) => `<script type="application/ld+json" data-ssr-seo="1">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n    ');

  const metaBlock = [
    `<link rel="canonical" href="${safeCanonical}" data-ssr-seo="1" />`,
    `<meta property="og:type" content="${seo.ogType}" data-ssr-seo="1" />`,
    `<meta property="og:url" content="${safeCanonical}" data-ssr-seo="1" />`,
    `<meta property="og:title" content="${safeTitle}" data-ssr-seo="1" />`,
    `<meta property="og:description" content="${safeDesc}" data-ssr-seo="1" />`,
    `<meta property="og:image" content="${safeImage}" data-ssr-seo="1" />`,
    `<meta property="og:site_name" content="ASAKA ZIYO" data-ssr-seo="1" />`,
    `<meta name="twitter:card" content="summary_large_image" data-ssr-seo="1" />`,
    `<meta name="twitter:title" content="${safeTitle}" data-ssr-seo="1" />`,
    `<meta name="twitter:description" content="${safeDesc}" data-ssr-seo="1" />`,
    `<meta name="twitter:image" content="${safeImage}" data-ssr-seo="1" />`,
    seo.publishedTime ? `<meta property="article:published_time" content="${escapeHtmlAttr(seo.publishedTime)}" data-ssr-seo="1" />` : '',
    seo.modifiedTime ? `<meta property="article:modified_time" content="${escapeHtmlAttr(seo.modifiedTime)}" data-ssr-seo="1" />` : '',
    jsonLdScripts,
  ]
    .filter(Boolean)
    .join('\n    ');

  let html = rawHtml;
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  }
  if (/<meta\s+name="description"[^>]*>/i.test(html)) {
    html = html.replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`);
  }
  html = html.replace('</head>', `    ${metaBlock}\n  </head>`);
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"></div>\n    <noscript>${seo.noscriptHtml}</noscript>`
  );
  return html;
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(origin: string, cms: EditorialCmsService): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const urls: Array<{ loc: string; lastmod?: string; priority: string; changefreq: string }> = [
    { loc: '/', priority: '1.0', changefreq: 'daily' },
    { loc: '/quran', priority: '0.9', changefreq: 'weekly' },
    { loc: '/quran/audio', priority: '0.8', changefreq: 'weekly' },
    { loc: '/hifz', priority: '0.8', changefreq: 'weekly' },
    { loc: '/prayer-times', priority: '0.9', changefreq: 'daily' },
    { loc: '/hadith', priority: '0.8', changefreq: 'weekly' },
    { loc: '/dhikr', priority: '0.8', changefreq: 'weekly' },
    { loc: '/dua', priority: '0.8', changefreq: 'weekly' },
    { loc: '/ai-assistant', priority: '0.7', changefreq: 'weekly' },
    { loc: '/community', priority: '0.7', changefreq: 'weekly' },
    { loc: '/media', priority: '0.95', changefreq: 'hourly' },
    { loc: '/media/articles', priority: '0.9', changefreq: 'daily' },
    { loc: '/media/news', priority: '0.9', changefreq: 'hourly' },
    { loc: '/media/audio', priority: '0.85', changefreq: 'daily' },
    { loc: '/media/reels', priority: '0.8', changefreq: 'daily' },
    { loc: '/media/gallery', priority: '0.8', changefreq: 'weekly' },
    { loc: '/media/photo-stories', priority: '0.8', changefreq: 'weekly' },
    { loc: '/media/announcements', priority: '0.85', changefreq: 'daily' },
    { loc: '/media/events', priority: '0.85', changefreq: 'daily' },
    { loc: '/search', priority: '0.6', changefreq: 'weekly' },
  ];

  for (const cat of cms.getCategories(false)) {
    urls.push({ loc: `/media/categories/${cat.slug}`, priority: '0.75', changefreq: 'daily' });
  }
  for (const art of cms.listArticles({ limit: 200 }).items) {
    urls.push({ loc: `/media/articles/${art.slug}`, lastmod: art.updatedAt, priority: '0.85', changefreq: 'weekly' });
  }
  for (const n of cms.listNews({ limit: 200 }).items) {
    urls.push({ loc: `/media/news/${n.slug}`, lastmod: n.updatedAt, priority: '0.85', changefreq: 'daily' });
  }
  for (const a of cms.listAudio().items) {
    urls.push({ loc: `/media/audio/${a.slug}`, lastmod: a.updatedAt, priority: '0.75', changefreq: 'monthly' });
  }
  for (const r of cms.listReels().items) {
    urls.push({ loc: `/media/reels/${r.slug}`, lastmod: r.updatedAt, priority: '0.7', changefreq: 'weekly' });
  }
  for (const g of cms.listGalleries().items) {
    urls.push({ loc: `/media/gallery/${g.slug}`, lastmod: g.updatedAt, priority: '0.75', changefreq: 'monthly' });
  }
  for (const an of cms.listAnnouncements().items) {
    urls.push({ loc: `/media/announcements/${an.slug}`, lastmod: an.updatedAt, priority: '0.75', changefreq: 'weekly' });
  }
  for (const ev of cms.listEvents().items) {
    urls.push({ loc: `/media/events/${ev.slug}`, lastmod: ev.updatedAt, priority: '0.8', changefreq: 'weekly' });
  }

  const rows = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(`${cleanOrigin}${u.loc}`)}</loc>${
          u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''
        }\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>`;
}

export function buildRssFeedXml(origin: string, cms: EditorialCmsService): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const articles = cms.listArticles({ limit: 25 }).items;
  const news = cms.listNews({ limit: 25 }).items;

  const combined = [
    ...articles.map((a) => ({
      title: a.title,
      link: `${cleanOrigin}/media/articles/${a.slug}`,
      description: a.excerpt || a.subtitle,
      category: a.categorySlug,
      pubDate: new Date(a.publishedAt).toUTCString(),
      ts: Date.parse(a.publishedAt) || 0,
    })),
    ...news.map((n) => ({
      title: n.title,
      link: `${cleanOrigin}/media/news/${n.slug}`,
      description: n.summary,
      category: 'Yangiliklar',
      pubDate: new Date(n.publishedAt).toUTCString(),
      ts: Date.parse(n.publishedAt) || 0,
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 40);

  const itemsXml = combined
    .map(
      (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.link)}</guid>
      <description>${escapeXml(item.description)}</description>
      <category>${escapeXml(item.category)}</category>
      <pubDate>${escapeXml(item.pubDate)}</pubDate>
    </item>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>ASAKA ZIYO — Maqolalar va Yangiliklar</title>
    <link>${escapeXml(cleanOrigin)}/media</link>
    <description>ASAKA ZIYO rasmiy maʼrifiy maqolalar va tasdiqlangan yangiliklar tasmasi</description>
    <language>uz</language>
    <atom:link href="${escapeXml(cleanOrigin)}/rss.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;
}
