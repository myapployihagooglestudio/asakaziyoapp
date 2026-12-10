import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Clock, MapPin, QrCode, Search, UserCheck, XCircle, CheckCircle2 } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type { ZiyoBookingRecord, ZiyoBookingServiceOffering } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

export const ZiyoBookingView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [offerings, setOfferings] = useState<ZiyoBookingServiceOffering[]>([]);
  const [myBookings, setMyBookings] = useState<ZiyoBookingRecord[]>([]);
  const [bookedSlotsMap, setBookedSlotsMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getBookingData(selectedDate);
      setOfferings(data.offerings);
      setMyBookings(data.myBookings);
      setBookedSlotsMap(data.bookedSlotsMap);
      if (!selectedServiceId && data.offerings.length > 0) {
        setSelectedServiceId(data.offerings[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Bron maʼlumotlarini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedServiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeOffering = useMemo(
    () => offerings.find((o) => o.id === selectedServiceId) || offerings[0],
    [offerings, selectedServiceId]
  );

  const filteredOfferings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return offerings;
    return offerings.filter(
      (o) =>
        o.titleUz.toLowerCase().includes(q) ||
        o.titleRu.toLowerCase().includes(q) ||
        o.titleEn.toLowerCase().includes(q) ||
        o.specialistName.toLowerCase().includes(q)
    );
  }, [offerings, searchQuery]);

  const takenSlots = activeOffering ? bookedSlotsMap[activeOffering.id] || [] : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOffering || !selectedSlot) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await ziyoApi.createBooking({
        serviceId: activeOffering.id,
        date: selectedDate,
        slot: selectedSlot,
        phone,
        notes,
      });
      setFeedback(
        pickZiyoText(
          {
            'uz-Latn': `Bron muvaffaqiyatli yaratildi! QR chipta kodi: ${res.booking.ticketCode}`,
            ru: `Запись создана! Код QR-билета: ${res.booking.ticketCode}`,
            en: `Booking confirmed! QR Ticket Code: ${res.booking.ticketCode}`,
          },
          locale
        )
      );
      setSelectedSlot('');
      setNotes('');
      void ziyoApi
        .recordActivity({
          moduleId: 'booking',
          title: `${activeOffering.titleUz} (${selectedDate} ${res.booking.slot})`,
          resumePath: '/ziyo/booking',
          progressPercent: 100,
        })
        .catch(() => {});
      await load();
    } catch (err: any) {
      setError(err?.message || 'Bron yaratilmadi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await ziyoApi.cancelBooking(id);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Bekor qilinmadi');
    }
  };

  const statusText = (status: ZiyoBookingRecord['status']) => {
    const map: Record<ZiyoBookingRecord['status'], [string, string, string]> = {
      pending: ['Kutilmoqda', 'Ожидает', 'Pending'],
      confirmed: ['Tasdiqlangan', 'Подтверждено', 'Confirmed'],
      completed: ['Yakunlangan', 'Завершено', 'Completed'],
      cancelled: ['Bekor qilingan', 'Отменено', 'Cancelled'],
      rejected: ['Rad etilgan', 'Отклонено', 'Rejected'],
    };
    const [uz, ru, en] = map[status];
    return pickTrilingual(uz, ru, en, locale);
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Booking', ru: 'ZIYO Запись', en: 'ZIYO Booking' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Imom maslahati, nikoh qabuli, tajvid ustozi va oila maslahatlari uchun rasmiy onlayn navbat hamda QR chipta tizimi.',
          ru: 'Официальная онлайн-запись на консультации имама, никах, уроки таджвида и семейные беседы с QR-билетом.',
          en: 'Official online scheduling for Imam consultations, nikah appointments, Tajwid mentors, and family counseling with signed QR tickets.',
        },
        locale
      )}
      canonicalPath="/ziyo/booking"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
    >
      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="text-xs font-semibold underline cursor-pointer">
            {pickZiyoText({ 'uz-Latn': 'Qayta urinish', ru: 'Повторить', en: 'Retry' }, locale)}
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Service selection + Booking form */}
        <div className="lg:col-span-7 space-y-5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#5F736C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pickZiyoText(
                { 'uz-Latn': 'Xizmat yoki mutaxassis qidirish...', ru: 'Поиск услуги или специалиста...', en: 'Search service or specialist...' },
                locale
              )}
              className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] text-sm text-[#0B1B16] dark:text-[#F7F5F0] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#10B981]"
            />
          </div>

          {loading && offerings.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded-xl bg-stone-200/60 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredOfferings.map((svc) => {
                const isSelected = activeOffering?.id === svc.id;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => {
                      setSelectedServiceId(svc.id);
                      setSelectedSlot('');
                    }}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-[#064E3B] dark:border-[#10B981] bg-[#064E3B]/[0.05] dark:bg-[#10B981]/[0.08]'
                        : 'border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15] hover:border-[#064E3B]/30 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                      {pickTrilingual(svc.titleUz, svc.titleRu, svc.titleEn, locale)}
                    </div>
                    <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{svc.specialistName}</span>
                    </div>
                    <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-2 tabular-nums">
                      <span>{svc.durationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{svc.location}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {activeOffering && (
            <form
              onSubmit={handleSubmit}
              className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#064E3B]/10 dark:border-white/10">
                <div>
                  <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                    {pickTrilingual(activeOffering.titleUz, activeOffering.titleRu, activeOffering.titleEn, locale)}
                  </h2>
                  <p className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{activeOffering.location}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#4F635C] dark:text-[#9DB2AA] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {pickZiyoText({ 'uz-Latn': 'Sana', ru: 'Дата', en: 'Date' }, locale)}
                  </span>
                  <input
                    type="date"
                    min={todayStr}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedSlot('');
                    }}
                    required
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#4F635C] dark:text-[#9DB2AA]">
                    {pickZiyoText({ 'uz-Latn': 'Aloqa telefoni', ru: 'Контактный телефон', en: 'Contact Phone' }, locale)}
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    required
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#4F635C] dark:text-[#9DB2AA] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {pickZiyoText({ 'uz-Latn': 'Boʻsh vaqt slotini tanlang', ru: 'Выберите свободное время', en: 'Select an available time slot' }, locale)}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {activeOffering.availableSlots.map((slot) => {
                    const isTaken = takenSlots.includes(slot);
                    const isPicked = selectedSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isTaken}
                        onClick={() => setSelectedSlot(slot)}
                        className={`min-h-[40px] px-2 py-2 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          isTaken
                            ? 'opacity-40 cursor-not-allowed border-stone-300 dark:border-white/10 line-through text-stone-400'
                            : isPicked
                              ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] border-[#064E3B] dark:border-[#10B981] cursor-pointer'
                              : 'border-[#064E3B]/15 dark:border-white/12 text-[#0B1B16] dark:text-[#E5ECE9] hover:border-[#064E3B] dark:hover:border-[#10B981] cursor-pointer'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#4F635C] dark:text-[#9DB2AA]">
                  {pickZiyoText({ 'uz-Latn': 'Qisqa izoh (ixtiyoriy)', ru: 'Комментарий (необязательно)', en: 'Short note (optional)' }, locale)}
                </span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  className="w-full px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || !selectedSlot || phone.trim().length < 7}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-45 cursor-pointer"
              >
                {submitting
                  ? pickZiyoText({ 'uz-Latn': 'Saqlanmoqda...', ru: 'Сохранение...', en: 'Booking...' }, locale)
                  : pickZiyoText({ 'uz-Latn': 'Bronni tasdiqlash', ru: 'Подтвердить запись', en: 'Confirm Booking' }, locale)}
              </button>
            </form>
          )}
        </div>

        {/* Right: My Bookings & Signed QR Tickets */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
              {pickZiyoText({ 'uz-Latn': 'Mening bronlarim', ru: 'Мои записи', en: 'My Bookings' }, locale)}
            </h2>
            <span className="text-xs text-[#5F736C] dark:text-[#8EA39B] tabular-nums">{myBookings.length}</span>
          </div>

          {myBookings.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/15 text-center space-y-2">
              <Calendar className="w-7 h-7 mx-auto text-[#5F736C] dark:text-[#8EA39B]" />
              <p className="text-sm font-medium text-[#0B1B16] dark:text-[#E5ECE9]">
                {pickZiyoText({ 'uz-Latn': 'Hozircha bronlar yoʻq', ru: 'Записей пока нет', en: 'No bookings yet' }, locale)}
              </p>
              <p className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                {pickZiyoText(
                  { 'uz-Latn': 'Chap tomondan kerakli xizmat va vaqt slotini tanlab birinchi broningizni yarating.', ru: 'Выберите услугу и время слева, чтобы создать первую запись.', en: 'Select a service and time slot on the left to schedule your first appointment.' },
                  locale
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
              {myBookings.map((b) => (
                <div key={b.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">{b.serviceTitle}</div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        b.status === 'confirmed' || b.status === 'completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : b.status === 'pending'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {statusText(b.status)}
                    </span>
                  </div>
                  <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{b.date}</span>
                    <span aria-hidden="true">·</span>
                    <span>{b.slot}</span>
                    <span aria-hidden="true">·</span>
                    <span>{b.phone}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#064E3B] dark:text-[#C8A85E]">
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{b.ticketCode}</span>
                    </div>
                    {(b.status === 'pending' || b.status === 'confirmed') && (
                      <button
                        type="button"
                        onClick={() => void handleCancel(b.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{pickZiyoText({ 'uz-Latn': 'Bekor qilish', ru: 'Отменить', en: 'Cancel' }, locale)}</span>
                      </button>
                    )}
                  </div>
                  {b.adminNote && (
                    <p className="text-xs text-[#4F635C] dark:text-[#9DB2AA] pt-1">
                      {b.adminNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ZiyoModuleShell>
  );
};
