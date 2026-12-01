import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  CalendarDays,
  MapPin,
  Clock,
  UserCheck,
  Users,
  ArrowLeft,
  Download,
  Phone,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import {
  EditorialAnnouncementCategory,
  EditorialAnnouncementItem,
  EditorialEventItem,
} from '../../../types/editorial';
import {
  editorialApi,
  formatEditorialDate,
  localizeEditorialField,
  recordReadingHistory,
} from '../../../utils/editorialClient';
import { useDocumentSeo } from '../../../hooks/useDocumentSeo';
import {
  EditorialBreadcrumbs,
  EditorialImage,
  EditorialLoadingSkeleton,
  localizeUi,
} from './EditorialShared';

const ANNOUNCEMENT_CATS: Record<'all' | EditorialAnnouncementCategory, string> = {
  all: 'Barchasi',
  urgent: 'Shoshilinch',
  mosque: 'Masjid',
  education: 'Taʼlim',
  community: 'Jamiyat',
  general: 'Umumiy',
};

export const AnnouncementsPortalPage: React.FC<{
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ locale, onNavigatePath }) => {
  const [items, setItems] = useState<EditorialAnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | EditorialAnnouncementCategory>('all');

  useDocumentSeo({
    title: 'Eʼlonlar — ASAKA ZIYO',
    description: 'Asaka masjidlari, taʼlim mashgʻulotlari va jamoat eʼlonlari.',
    canonicalPath: '/media/announcements',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .listAnnouncements(category === 'all' ? undefined : category)
      .then((res) => {
        if (active) setItems(res.items || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Eʼlonlar', locale) },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <div className="border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
            {localizeUi('Rasmiy bildirishnomalar', locale)}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Eʼlonlar', locale)}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(Object.entries(ANNOUNCEMENT_CATS) as Array<['all' | EditorialAnnouncementCategory, string]>).map(
          ([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                category === key
                  ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                  : 'border border-[#064E3B]/12 dark:border-white/[0.1] text-[#334F46] dark:text-[#B5C6BF]'
              }`}
            >
              {localizeUi(label, locale)}
            </button>
          )
        )}
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#526B62]">Eʼlonlar topilmadi.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item) => (
            <article
              key={item.id}
              onClick={() => onNavigatePath(`/media/announcements/${item.slug}`)}
              className="group cursor-pointer p-6 rounded-2xl border border-[#064E3B]/12 dark:border-white/[0.08] bg-white/75 dark:bg-[#0D1A16]/75 hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#526B62] dark:text-[#8FA69D]">
                <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
                  {item.isUrgent ? <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> : <Megaphone className="w-3.5 h-3.5" />}
                  {localizeUi(ANNOUNCEMENT_CATS[item.category] || 'Eʼlon', locale)}
                </span>
                <span className="font-mono-numbers">{formatEditorialDate(item.publishedAt, locale)}</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors">
                {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
              </h2>
              <p className="text-sm text-[#49635B] dark:text-[#98AEA5] leading-relaxed">
                {localizeEditorialField(item.summary, locale, item.translations?.[locale]?.summary).text}
              </p>
              {item.location && (
                <p className="text-xs text-[#526B62] dark:text-[#8FA69D] inline-flex items-center gap-1.5 pt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E]" />
                  <span>{item.location}</span>
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const AnnouncementDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [item, setItem] = useState<EditorialAnnouncementItem | null>(null);
  const [related, setRelated] = useState<EditorialAnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .getAnnouncement(slug)
      .then((res) => {
        if (!active) return;
        setItem(res.announcement);
        setRelated(res.related || []);
        recordReadingHistory({
          kind: 'announcement',
          slug: res.announcement.slug,
          title: res.announcement.title,
          path: `/media/announcements/${res.announcement.slug}`,
        });
        editorialApi.engage({ kind: 'announcement', action: 'view', idOrSlug: res.announcement.slug });
      })
      .catch(() => {
        if (active) setItem(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useDocumentSeo({
    title: item ? `${item.title} — Eʼlonlar | ASAKA ZIYO` : 'Eʼlon — ASAKA ZIYO',
    description: item?.summary || 'ASAKA ZIYO rasmiy eʼloni.',
    canonicalPath: `/media/announcements/${slug}`,
  });

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (!item) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-[#526B62]">Eʼlon topilmadi.</p>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/announcements')}
          className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
        >
          Eʼlonlarga qaytish
        </button>
      </div>
    );
  }

  return (
    <article className="max-w-3xl mx-auto space-y-7 pb-16">
      <div className="flex items-center justify-between gap-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Eʼlonlar', locale), path: '/media/announcements' },
            { label: item.title },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/announcements')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Barcha eʼlonlar</span>
        </button>
      </div>

      <header className="space-y-3 border-b border-[#064E3B]/12 dark:border-white/[0.08] pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
          {localizeUi(ANNOUNCEMENT_CATS[item.category] || 'Eʼlon', locale)} · {formatEditorialDate(item.publishedAt, locale)}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
          {localizeEditorialField(item.title, locale, item.translations?.[locale]?.title).text}
        </h1>
        <p className="text-base text-[#3D574F] dark:text-[#A9BDB5]">
          {localizeEditorialField(item.summary, locale, item.translations?.[locale]?.summary).text}
        </p>
      </header>

      {item.coverImage && (
        <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-[#0B2E24]">
          <EditorialImage src={item.coverImage} alt={item.title} eager className="w-full h-full object-cover" />
        </div>
      )}

      <div className="text-[17px] leading-[1.82] text-[#172822] dark:text-[#E2E8E5] whitespace-pre-line">
        {localizeEditorialField(item.body, locale, item.translations?.[locale]?.body).text}
      </div>

      {(item.location || item.organizer || item.contactInfo) && (
        <div className="p-5 rounded-2xl bg-[#064E3B]/[0.04] dark:bg-white/[0.03] border border-[#064E3B]/12 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {item.location && (
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#526B62]">Manzil</p>
                <p className="font-medium text-[#091813] dark:text-[#F7F4EC]">{item.location}</p>
              </div>
            </div>
          )}
          {item.organizer && (
            <div className="flex items-start gap-2">
              <Users className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#526B62]">Tashkilotchi</p>
                <p className="font-medium text-[#091813] dark:text-[#F7F4EC]">{item.organizer}</p>
              </div>
            </div>
          )}
          {item.contactInfo && (
            <div className="flex items-start gap-2">
              <Phone className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#526B62]">Aloqa</p>
                <p className="font-medium text-[#091813] dark:text-[#F7F4EC]">{item.contactInfo}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {related.length > 0 && (
        <section className="pt-8 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">Boshqa eʼlonlar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {related.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onNavigatePath(`/media/announcements/${r.slug}`)}
                className="text-left p-4 rounded-xl border border-[#064E3B]/12 dark:border-white/[0.08] cursor-pointer hover:border-[#064E3B]/35"
              >
                <p className="text-xs font-mono-numbers text-[#526B62]">{formatEditorialDate(r.publishedAt, locale)}</p>
                <p className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] mt-1">{r.title}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
};

export const EventsPortalPage: React.FC<{
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ locale, onNavigatePath }) => {
  const [items, setItems] = useState<EditorialEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<'upcoming' | 'past' | 'all'>('upcoming');

  useDocumentSeo({
    title: 'Tadbirlar taqvimi — ASAKA ZIYO',
    description: 'Yaqinlashayotgan diniy-maʼrifiy tadbirlar, maʼruzalar, Qurʼon darslari va oʻtgan tadbirlar arxivi.',
    canonicalPath: '/media/events',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .listEvents(scope)
      .then((res) => {
        if (active) setItems(res.items || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope]);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Tadbirlar', locale) },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/[0.1] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
              {localizeUi('Taqvim, roʻyxatdan oʻtish va arxiv', locale)}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
              {localizeUi('Tadbirlar', locale)}
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['upcoming', 'Yaqinlashayotgan'],
                ['past', 'Oʻtganlar arxivi'],
                ['all', 'Barchasi'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScope(key)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                  scope === key
                    ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                    : 'border border-[#064E3B]/15 dark:border-white/12 text-[#334F46] dark:text-[#B5C6BF]'
                }`}
              >
                {localizeUi(label, locale)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <EditorialLoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#526B62]">Ushbu boʻlimda tadbirlar topilmadi.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
          {items.map((ev) => (
            <article
              key={ev.id}
              onClick={() => onNavigatePath(`/media/events/${ev.slug}`)}
              className="group cursor-pointer rounded-2xl overflow-hidden border border-[#064E3B]/12 dark:border-white/[0.08] bg-white/75 dark:bg-[#0D1A16]/75 hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors flex flex-col"
            >
              <div className="aspect-[16/9] bg-[#0B2E24] overflow-hidden">
                <EditorialImage
                  src={ev.coverImage}
                  alt={ev.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono-numbers text-[#064E3B] dark:text-[#C8A85E] font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {ev.eventDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {ev.eventTime}
                      {ev.endTime ? ` – ${ev.endTime}` : ''}
                    </span>
                  </div>
                  <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC] group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E] transition-colors">
                    {localizeEditorialField(ev.title, locale, ev.translations?.[locale]?.title).text}
                  </h2>
                  <p className="text-sm text-[#49635B] dark:text-[#98AEA5] line-clamp-2">
                    {localizeEditorialField(ev.summary, locale, ev.translations?.[locale]?.summary).text}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/[0.08] flex items-center justify-between text-xs text-[#526B62] dark:text-[#8FA69D]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    {ev.location}
                  </span>
                  <span className="font-mono-numbers shrink-0">
                    {ev.registeredCount}
                    {ev.capacity ? ` / ${ev.capacity}` : ''} ishtirokchi
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const EventDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
}> = ({ slug, locale, onNavigatePath }) => {
  const [ev, setEv] = useState<EditorialEventItem | null>(null);
  const [related, setRelated] = useState<EditorialEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [attendeeName, setAttendeeName] = useState('');
  const [regStatus, setRegStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [regMessage, setRegMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    editorialApi
      .getEvent(slug)
      .then((res) => {
        if (!active) return;
        setEv(res.event);
        setRelated(res.related || []);
        editorialApi.engage({ kind: 'event', action: 'view', idOrSlug: res.event.slug });
      })
      .catch(() => {
        if (active) setEv(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useDocumentSeo({
    title: ev ? `${ev.title} — Tadbirlar | ASAKA ZIYO` : 'Tadbir — ASAKA ZIYO',
    description: ev?.summary || 'ASAKA ZIYO maʼrifiy tadbirlar sahifasi.',
    canonicalPath: `/media/events/${slug}`,
    ogImage: ev?.coverImage,
    jsonLd: ev
      ? {
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: ev.title,
          description: ev.summary,
          startDate: `${ev.eventDate}T${ev.eventTime}:00+05:00`,
          location: { '@type': 'Place', name: ev.location, address: ev.address || ev.location },
        }
      : undefined,
  });

  if (loading) return <EditorialLoadingSkeleton rows={2} />;
  if (!ev) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-[#526B62]">Tadbir topilmadi.</p>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/events')}
          className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
        >
          Tadbirlarga qaytish
        </button>
      </div>
    );
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = attendeeName.trim();
    if (!key) return;
    setRegStatus('submitting');
    setRegMessage('');
    try {
      const res = await editorialApi.registerForEvent(ev.slug, key);
      if (res.ok && res.event) {
        setEv(res.event);
        setRegStatus('done');
        setRegMessage('Siz tadbirga muvaffaqiyatli roʻyxatdan oʻtdingiz!');
        setAttendeeName('');
      } else {
        setRegStatus('error');
        setRegMessage(res.error || 'Roʻyxatdan oʻtishda xatolik yuz berdi.');
      }
    } catch (err) {
      setRegStatus('error');
      setRegMessage(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    }
  };

  const downloadIcs = () => {
    const dtStart = `${ev.eventDate.replace(/-/g, '')}T${ev.eventTime.replace(':', '')}00`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ASAKA ZIYO//Events//UZ',
      'BEGIN:VEVENT',
      `SUMMARY:${ev.title}`,
      `DTSTART:${dtStart}`,
      `LOCATION:${ev.location}`,
      `DESCRIPTION:${ev.summary}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.slug}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="max-w-4xl mx-auto space-y-8 pb-16">
      <div className="flex items-center justify-between gap-3">
        <EditorialBreadcrumbs
          items={[
            { label: localizeUi('Bosh sahifa', locale), path: '/' },
            { label: localizeUi('Medialar', locale), path: '/media' },
            { label: localizeUi('Tadbirlar', locale), path: '/media/events' },
            { label: ev.title },
          ]}
          onNavigatePath={onNavigatePath}
        />
        <button
          type="button"
          onClick={() => onNavigatePath('/media/events')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Tadbirlar taqvimi</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-5">
          <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#0B2E24]">
            <EditorialImage src={ev.coverImage} alt={ev.title} eager className="w-full h-full object-cover" />
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeEditorialField(ev.title, locale, ev.translations?.[locale]?.title).text}
          </h1>
          <p className="text-base text-[#3D574F] dark:text-[#A9BDB5] leading-relaxed">
            {localizeEditorialField(ev.summary, locale, ev.translations?.[locale]?.summary).text}
          </p>
          <div className="text-[16px] leading-[1.8] text-[#172822] dark:text-[#E2E8E5] whitespace-pre-line">
            {localizeEditorialField(ev.description, locale, ev.translations?.[locale]?.description).text}
          </div>
        </div>

        <aside className="lg:col-span-5 space-y-5">
          <div className="p-6 rounded-2xl border border-[#064E3B]/15 dark:border-white/[0.1] bg-white/80 dark:bg-[#0D1A16]/80 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#064E3B] dark:text-[#C8A85E]">
              Tadbir maʼlumotlari
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
                <div>
                  <dt className="text-[11px] text-[#526B62]">Sana va vaqt</dt>
                  <dd className="font-semibold font-mono-numbers text-[#091813] dark:text-[#F7F4EC]">
                    {ev.eventDate} · {ev.eventTime}
                    {ev.endTime ? ` – ${ev.endTime}` : ''}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
                <div>
                  <dt className="text-[11px] text-[#526B62]">Joylashuv</dt>
                  <dd className="font-semibold text-[#091813] dark:text-[#F7F4EC]">{ev.location}</dd>
                  {ev.address && <dd className="text-xs text-[#526B62]">{ev.address}</dd>}
                </div>
              </div>
              {ev.speaker && (
                <div className="flex items-start gap-2.5">
                  <UserCheck className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
                  <div>
                    <dt className="text-[11px] text-[#526B62]">Maʼruzachi</dt>
                    <dd className="font-semibold text-[#091813] dark:text-[#F7F4EC]">{ev.speaker}</dd>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E] mt-0.5 shrink-0" />
                <div>
                  <dt className="text-[11px] text-[#526B62]">Roʻyxatdan oʻtganlar</dt>
                  <dd className="font-semibold font-mono-numbers text-[#091813] dark:text-[#F7F4EC]">
                    {ev.registeredCount}
                    {ev.capacity ? ` / ${ev.capacity}` : ''}
                  </dd>
                </div>
              </div>
            </dl>

            <button
              type="button"
              onClick={downloadIcs}
              className="w-full py-2.5 px-4 min-h-[42px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] inline-flex items-center justify-center gap-2 hover:bg-[#064E3B]/5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Taqvimga eslatma qoʻshish (.ics)</span>
            </button>

            {ev.registrationEnabled && (
              <form onSubmit={handleRegister} className="pt-3 border-t border-[#064E3B]/10 dark:border-white/[0.08] space-y-3">
                <label className="block text-xs font-semibold text-[#091813] dark:text-[#F7F4EC]">
                  Ishtirokchi sifatida roʻyxatdan oʻtish
                </label>
                <input
                  type="text"
                  required
                  value={attendeeName}
                  onChange={(e) => setAttendeeName(e.target.value)}
                  placeholder="Ismingiz yoki telefon/Telegram"
                  className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-sm bg-white dark:bg-[#071410] border border-[#064E3B]/20 dark:border-white/15 text-[#091813] dark:text-[#F7F4EC]"
                />
                <button
                  type="submit"
                  disabled={regStatus === 'submitting'}
                  className="w-full py-2.5 px-4 min-h-[44px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {regStatus === 'submitting' ? 'Yuborilmoqda...' : 'Roʻyxatdan oʻtish'}
                </button>
                {regMessage && (
                  <p
                    className={`text-xs flex items-center gap-1.5 ${
                      regStatus === 'done' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {regStatus === 'done' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{regMessage}</span>
                  </p>
                )}
              </form>
            )}
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="pt-8 border-t border-[#064E3B]/12 dark:border-white/[0.08] space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">Boshqa tadbirlar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {related.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onNavigatePath(`/media/events/${r.slug}`)}
                className="text-left p-4 rounded-xl border border-[#064E3B]/12 dark:border-white/[0.08] hover:border-[#064E3B]/35 cursor-pointer"
              >
                <p className="text-xs font-mono-numbers text-[#064E3B] dark:text-[#C8A85E]">
                  {r.eventDate} · {r.eventTime}
                </p>
                <p className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] mt-1">{r.title}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
