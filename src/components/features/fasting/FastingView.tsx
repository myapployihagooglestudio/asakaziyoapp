import React, { useMemo, useState } from 'react';
import { FastingDayEntry, UserFastingJournal } from '../../../types';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { PageHero } from '../../ui/PageHero';
import { StaggerGrid, StaggerCard, ScrollReveal } from '../../ui/MotionPrimitives';
import {
  getStoredFastingJournal,
  getStoredPrayerSchedule,
  toggleCompletedFast,
} from '../../../utils/databaseService';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Moon,
} from 'lucide-react';

function subtractMinutesFromTime(hhmm: string, mins: number): string {
  const match = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return hhmm;
  const total = ((Number(match[1]) * 60 + Number(match[2]) - mins) % 1440 + 1440) % 1440;
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function buildUpcomingFastingDays(): FastingDayEntry[] {
  const schedule = getStoredPrayerSchedule();
  const times = Array.isArray(schedule?.times) ? schedule.times : [];
  const fajr =
    times.find((t: any) => ['bomdod', 'fajr', 'subh'].includes(String(t.key || t.id || '').toLowerCase()))?.time ||
    '05:15';
  const maghrib =
    times.find((t: any) => ['shom', 'maghrib'].includes(String(t.key || t.id || '').toLowerCase()))?.time ||
    '17:10';
  const imsak = subtractMinutesFromTime(fajr, 10);

  const dayNamesUz = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
  const entries: FastingDayEntry[] = [];
  const base = new Date();
  for (let offset = 0; offset < 14 && entries.length < 4; offset++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
    const dow = d.getDay();
    // Include today + upcoming Sunnah Monday (1) and Thursday (4) fasting days
    if (offset === 0 || dow === 1 || dow === 4) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label =
        offset === 0
          ? `Bugun (${dayNamesUz[dow]}) — ${schedule?.hijriDate || 'Asaka Rasmiy Taqvimi'}`
          : `${dayNamesUz[dow]} (Sunnat nafl roʻzasi)`;
      entries.push({
        date: iso,
        hijriDate: label,
        imsakTime: imsak,
        fajrTime: fajr,
        iftarTime: maghrib,
        suhoorDuaAr: 'نَوَيْتُ أَنْ أَصُومَ صَوْمَ النَّفْلِ خَالِصًا لِلَّهِ تَعَالَى',
        suhoorDuaUz: 'Navaytu an asuma sovman nafli xolisan lillahi taʼala.',
        iftarDuaAr: 'اللَّهُمَّ لَكَ صُمْتُ وَبِكَ آمَنْتُ وَعَلَيْكَ تَوَكَّلْتُ وَعَلَى رِزْقِكَ أَفْطَرْتُ',
        iftarDuaUz: 'Allohumma laka sumtu va bika amantu va aʼlayka tavakkaltu va aʼla rizqika aftartu.',
      });
    }
  }
  return entries;
}

export const FastingView: React.FC = () => {
  const userId = 'asaka_user_current';
  const [journal, setJournal] = useState<UserFastingJournal>(() => getStoredFastingJournal(userId));
  const fastingDays = useMemo(() => buildUpcomingFastingDays(), []);

  const handleToggleFast = (dateStr: string) => {
    const updated = toggleCompletedFast(userId, dateStr);
    setJournal(updated);
  };

  return (
    <div className="max-w-5xl mx-auto pb-16 space-y-8">
      <PageHero
        variant="sanctuary"
        kicker="Ramazon · Nafl Roʻzalar · Asaka Rasmiy Vaqtlari"
        title="Roʻza Taqvimi va Duo Yordamchisi"
        subtitle="Asaka shahri rasmiy taqvimi boʻyicha Saharlik (ogʻiz yopish) va Iftorlik (ogʻiz ochish) vaqtlari hamda sunnat duolar."
        aside={
          <div className="rounded-2xl bg-white/[0.06] border border-white/[0.12] p-5 backdrop-blur-md space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#C8A85E]">
              <Moon className="w-4 h-4" />
              <span>Qayd etilgan roʻzalar</span>
            </div>
            <div className="text-3xl font-display font-extrabold font-mono-numbers text-[#F7F4EC]">
              {journal.completedFasts.length} <span className="text-sm font-normal text-[#A4B9B1]">kun</span>
            </div>
            <p className="text-xs text-[#A4B9B1]">Shaxsiy roʻza kundaligingizda saqlangan</p>
          </div>
        }
      />

      {/* Distinction Note */}
      <ScrollReveal>
        <Card className="p-5 space-y-1.5">
          <div className="font-bold text-xs uppercase tracking-wider text-[#8B6B2E] dark:text-[#C8A85E] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Imsak va Bomdod vaqti farqi</span>
          </div>
          <p className="text-sm text-[#3B554D] dark:text-[#A4B9B1] leading-relaxed">
            Ehtiyot yuzasidan <strong className="text-[#091813] dark:text-[#F7F4EC]">ogʻiz yopish (Imsak)</strong> vaqti Bomdod namozi kirishidan 10 daqiqa oldin belgilangan. Ogʻiz ochish esa Shom namozi azonining ayni vaqtiga toʻgʻri keladi.
          </p>
        </Card>
      </ScrollReveal>

      {/* Fasting Days List */}
      <StaggerGrid className="space-y-5">
        {fastingDays.map((day) => {
          const isDone = journal.completedFasts.includes(day.date);

          return (
            <StaggerCard key={day.date}>
              <Card elevated className="p-6 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#C8A85E]/15 text-[#8B6B2E] dark:text-[#C8A85E] flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-display font-bold text-[#091813] dark:text-[#F7F4EC]">
                        {day.hijriDate}
                      </h3>
                      <p className="text-xs text-[#587068] dark:text-[#9CAFA7] font-mono-numbers">
                        Milodiy: {day.date}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 font-mono-numbers">
                    <div>
                      <span className="text-[11px] text-[#587068] dark:text-[#9CAFA7] block">
                        Ogʻiz yopish (Imsak)
                      </span>
                      <strong className="text-[#8B6B2E] dark:text-[#C8A85E] text-base">
                        {day.imsakTime}
                      </strong>
                    </div>
                    <div className="h-7 w-px bg-black/10 dark:bg-white/10" aria-hidden="true" />
                    <div>
                      <span className="text-[11px] text-[#587068] dark:text-[#9CAFA7] block">
                        Ogʻiz ochish (Iftor)
                      </span>
                      <strong className="text-[#064E3B] dark:text-[#34D399] text-base">
                        {day.iftarTime}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Duas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#F4EFE3]/70 dark:bg-[#050E0B]/80 border border-[#C8A85E]/20 space-y-2">
                    <div className="text-xs font-bold text-[#8B6B2E] dark:text-[#C8A85E]">
                      Saharlik niyati
                    </div>
                    <p dir="rtl" className="font-arabic text-base text-right leading-[2.1] text-[#091813] dark:text-[#F7F4EC]">
                      {day.suhoorDuaAr}
                    </p>
                    <p className="text-xs italic text-[#3B554D] dark:text-[#A4B9B1] leading-relaxed">
                      {day.suhoorDuaUz}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F4EFE3]/70 dark:bg-[#050E0B]/80 border border-emerald-500/20 space-y-2">
                    <div className="text-xs font-bold text-[#064E3B] dark:text-[#34D399]">
                      Iftorlik duosi
                    </div>
                    <p dir="rtl" className="font-arabic text-base text-right leading-[2.1] text-[#091813] dark:text-[#F7F4EC]">
                      {day.iftarDuaAr}
                    </p>
                    <p className="text-xs italic text-[#3B554D] dark:text-[#A4B9B1] leading-relaxed">
                      {day.iftarDuaUz}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
                  <span className="text-xs text-[#587068] dark:text-[#9CAFA7]">
                    {isDone ? 'Ushbu kungi roʻza qayd etildi' : 'Roʻza tutgan boʻlsangiz tasdiqlang'}
                  </span>
                  <Button
                    size="sm"
                    variant={isDone ? 'outline' : 'emerald'}
                    onClick={() => handleToggleFast(day.date)}
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    <span>{isDone ? 'Roʻza tutildi (Bekor qilish)' : 'Roʻzani qayd qilish'}</span>
                  </Button>
                </div>
              </Card>
            </StaggerCard>
          );
        })}
      </StaggerGrid>
    </div>
  );
};
