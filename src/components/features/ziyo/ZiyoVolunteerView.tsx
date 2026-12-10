import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, Calendar, Clock, MapPin, QrCode, Users, CheckCircle2 } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { getOrCreateLocalCommunityIdentity } from '../../../utils/communityClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type { VolunteerCampaign, VolunteerHoursLog } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

export const ZiyoVolunteerView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';
  const myUserId = getOrCreateLocalCommunityIdentity().userId;

  const [campaigns, setCampaigns] = useState<VolunteerCampaign[]>([]);
  const [myHours, setMyHours] = useState<VolunteerHoursLog[]>([]);
  const [leaderboard, setLeaderboard] = useState<{ userId: string; userName: string; totalHours: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [logCampaignId, setLogCampaignId] = useState('');
  const [logHours, setLogHours] = useState('2');
  const [logSummary, setLogSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getVolunteerData();
      setCampaigns(data.campaigns);
      setMyHours(data.myHours);
      setLeaderboard(data.leaderboard);
      if (!logCampaignId && data.campaigns.length > 0) {
        setLogCampaignId(data.campaigns[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Koʻngillilar maʼlumotini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [logCampaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleJoin = async (campaignId: string) => {
    try {
      await ziyoApi.toggleJoinVolunteer(campaignId);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Qoʻshilib boʻlmadi');
    }
  };

  const handleLogHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logCampaignId) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await ziyoApi.logVolunteerHours({
        campaignId: logCampaignId,
        hours: Number(logHours),
        summary: logSummary,
      });
      setLogSummary('');
      setFeedback(
        pickZiyoText(
          {
            'uz-Latn': 'Koʻngilli soatingiz yuborildi! Admin tasdiqlaganidan soʻng QR sertifikat beriladi.',
            ru: 'Часы волонтёрства отправлены! После подтверждения администратором будет выдан QR-сертификат.',
            en: 'Volunteer hours submitted! A verified QR certificate will be issued upon admin approval.',
          },
          locale
        )
      );
      void ziyoApi
        .recordActivity({ moduleId: 'volunteer', title: `${logHours}h — ${logSummary.slice(0, 60)}`, resumePath: '/ziyo/volunteer' })
        .catch(() => {});
      await load();
    } catch (err: any) {
      setError(err?.message || 'Soat yozilmadi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Volunteer', ru: 'ZIYO Волонтёры', en: 'ZIYO Volunteer' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Tasdiqlangan xayriya va hashar aksiyalari, koʻngilli soatlarini hisoblash va kriptografik QR sertifikatlar.',
          ru: 'Проверенные благотворительные и волонтёрские акции, учёт часов и подтверждённые QR-сертификаты.',
          en: 'Verified charity and community campaigns, volunteer hours logging, and signed QR certificates.',
        },
        locale
      )}
      canonicalPath="/ziyo/volunteer"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
    >
      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
            {pickZiyoText({ 'uz-Latn': 'Faol aksiyalar', ru: 'Активные акции', en: 'Active Campaigns' }, locale)}
          </h2>
          {campaigns.map((c) => {
            const joined = c.participantIds.includes(myUserId);
            return (
              <div
                key={c.id}
                className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                      {pickTrilingual(c.titleUz, c.titleRu, c.titleEn, locale)}
                    </h3>
                    <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex flex-wrap items-center gap-2 mt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{c.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{c.location}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleJoin(c.id)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      joined
                        ? 'border border-[#064E3B] dark:border-[#10B981] text-[#064E3B] dark:text-[#10B981]'
                        : 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                    }`}
                  >
                    {joined
                      ? pickZiyoText({ 'uz-Latn': 'Ishtirok etmoqdasiz', ru: 'Вы участвуете', en: 'Joined' }, locale)
                      : pickZiyoText({ 'uz-Latn': 'Qoʻshilish', ru: 'Присоединиться', en: 'Join' }, locale)}
                  </button>
                </div>
                <p className="text-sm text-[#3F534C] dark:text-[#B9CBC4]">{c.description}</p>
                <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-2 tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {c.participantIds.length} / {c.targetVolunteers} {pickZiyoText({ 'uz-Latn': 'koʻngilli', ru: 'волонтёров', en: 'volunteers' }, locale)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{c.organizerName}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Log hours form */}
          <form
            onSubmit={handleLogHours}
            className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
          >
            <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
              <span>{pickZiyoText({ 'uz-Latn': 'Koʻngilli soatini qayd etish', ru: 'Записать часы волонтёрства', en: 'Log Volunteer Hours' }, locale)}</span>
            </h2>
            <select
              value={logCampaignId}
              onChange={(e) => setLogCampaignId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{pickTrilingual(c.titleUz, c.titleRu, c.titleEn, locale)}</option>
              ))}
            </select>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="24"
              required
              value={logHours}
              onChange={(e) => setLogHours(e.target.value)}
              placeholder="2"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
            />
            <textarea
              rows={2}
              required
              minLength={5}
              maxLength={400}
              value={logSummary}
              onChange={(e) => setLogSummary(e.target.value)}
              placeholder={pickZiyoText({ 'uz-Latn': 'Bajarilgan vazifa tavsifi...', ru: 'Описание выполненной работы...', en: 'Summary of work completed...' }, locale)}
              className="w-full px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
            />
            <button
              type="submit"
              disabled={submitting || !logCampaignId}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {pickZiyoText({ 'uz-Latn': 'Tasdiqlashga yuborish', ru: 'Отправить на подтверждение', en: 'Submit for Verification' }, locale)}
            </button>
          </form>

          {/* My Hours & Certificates */}
          <div className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3">
            <h3 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
              {pickZiyoText({ 'uz-Latn': 'Mening soatlarim va QR sertifikatlarim', ru: 'Мои часы и сертификаты', en: 'My Hours & Certificates' }, locale)}
            </h3>
            {myHours.length === 0 ? (
              <p className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                {pickZiyoText({ 'uz-Latn': 'Hali soatlar qayd etilmagan.', ru: 'Часы пока не записаны.', en: 'No hours logged yet.' }, locale)}
              </p>
            ) : (
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
                {myHours.map((h) => (
                  <div key={h.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums">{h.hours} soat</span>
                      <span className={h.status === 'approved' ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400'}>
                        {h.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#4F635C] dark:text-[#9DB2AA]">{h.summary}</p>
                    {h.certificateCode && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#064E3B] dark:text-[#C8A85E]">
                        <QrCode className="w-3.5 h-3.5" />
                        <span>{h.certificateCode}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {leaderboard.length > 0 && (
            <div className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-2.5">
              <h3 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#C8A85E]" />
                <span>{pickZiyoText({ 'uz-Latn': 'Faol koʻngillilar', ru: 'Активные волонтёры', en: 'Top Volunteers' }, locale)}</span>
              </h3>
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 text-xs">
                {leaderboard.map((row, idx) => (
                  <div key={row.userId} className="py-2 flex items-center justify-between">
                    <span className="text-[#0B1B16] dark:text-[#E5ECE9]">{idx + 1}. {row.userName}</span>
                    <span className="font-semibold tabular-nums text-[#064E3B] dark:text-[#10B981]">{row.totalHours} h</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ZiyoModuleShell>
  );
};
