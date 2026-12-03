import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { communityApi, formatTashkentDateTime } from '../../../utils/communityClient';
import { StoryComposerModal } from '../community/StoryComposerModal';

type AdminCommunitySubTab =
  | 'overview'
  | 'groups'
  | 'members'
  | 'moderation'
  | 'ai_moderator'
  | 'stories'
  | 'ranking'
  | 'events'
  | 'audit';

export const CommunityManagementAdminPanel: React.FC<{ onStatus?: (msg: string) => void }> = ({
  onStatus,
}) => {
  const [tab, setTab] = useState<AdminCommunitySubTab>('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storyModalOpen, setStoryModalOpen] = useState(false);

  // Create Group form
  const [grpTitle, setGrpTitle] = useState('');
  const [grpDesc, setGrpDesc] = useState('');
  const [grpType, setGrpType] = useState('open');
  const [grpReadOnly, setGrpReadOnly] = useState(false);

  // Create Event form
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evMode, setEvMode] = useState<'online' | 'offline'>('online');
  const [evLoc, setEvLoc] = useState('');
  const [evStart, setEvStart] = useState('');

  // Points rules form
  const [pointsDraft, setPointsDraft] = useState<any>(null);
  // AI keywords form
  const [aiKeywordsText, setAiKeywordsText] = useState('');
  const [generatingReport, setGeneratingReport] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await communityApi.adminOverview();
      setData(res);
      setPointsDraft(res.pointsRules);
      setAiKeywordsText((res.aiModerator?.customBlockedKeywords || []).join(', '));
    } catch (err: any) {
      setError(err?.message || 'Community boshqaruv maʼlumotlarini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-xs text-stone-900 dark:text-stone-100';

  if (loading && !data) {
    return (
      <div className="py-12 text-center text-sm text-stone-500">
        Community boshqaruv paneli yuklanmoqda...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm text-red-700 dark:text-red-300 space-y-2">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
        >
          Qayta urinish
        </button>
      </div>
    );
  }

  const stats = data?.stats || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
            <span>Hamjamiyat Boshqaruvi (Community Management)</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Guruhlar, moderatorlar, AI Moderator, karantin, Stories, faollik reytingi va anonim maʼmuriyat auditi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Yangilash</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'overview', label: 'Statistika' },
          { id: 'groups', label: `Guruhlar (${data?.groups?.length || 0})` },
          { id: 'members', label: `Aʼzolar (${data?.members?.length || 0})` },
          { id: 'moderation', label: `Moderatsiya (${(stats.quarantinedCount || 0) + (stats.openReports || 0)})` },
          { id: 'ai_moderator', label: 'AI Moderator' },
          { id: 'stories', label: `Stories (${stats.activeStories || 0})` },
          { id: 'ranking', label: 'Reyting & Nishonlar' },
          { id: 'events', label: `Tadbirlar (${data?.events?.length || 0})` },
          { id: 'audit', label: 'Audit Jurnali' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as AdminCommunitySubTab)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === item.id
                ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                : 'bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-stone-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'Jami aʼzolar', val: stats.totalMembers },
            { label: 'Hozir onlayn', val: stats.onlineNow },
            { label: 'Faol guruhlar', val: stats.totalGroups },
            { label: 'Jami xabarlar', val: stats.totalMessages },
            { label: 'Faol Stories', val: stats.activeStories },
            { label: 'Arxiv Stories', val: stats.archivedStories },
            { label: 'Ochiq shikoyatlar', val: stats.openReports },
            { label: 'Karantindagi xabarlar', val: stats.quarantinedCount },
            { label: 'Kutilayotgan tadbirlar', val: stats.upcomingEvents },
          ].map((c) => (
            <div
              key={c.label}
              className="p-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16]"
            >
              <p className="text-[11px] text-stone-500">{c.label}</p>
              <p className="text-2xl font-bold font-mono-numbers mt-1 text-[#064E3B] dark:text-[#C8A85E]">
                {c.val ?? 0}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* GROUPS */}
      {tab === 'groups' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!grpTitle.trim()) return;
              await communityApi.adminCreateGroup({
                title: grpTitle.trim(),
                description: grpDesc.trim(),
                type: grpType,
                isReadOnlyForMembers: grpReadOnly,
              });
              setGrpTitle('');
              setGrpDesc('');
              await loadOverview();
              onStatus?.('Yangi hamjamiyat guruhi yaratildi!');
            }}
            className="p-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#064E3B]" />
              <span>Yangi guruh yaratish</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={grpTitle}
                onChange={(e) => setGrpTitle(e.target.value)}
                placeholder="Guruh nomi..."
                className={inputCls}
                required
              />
              <select value={grpType} onChange={(e) => setGrpType(e.target.value)} className={inputCls}>
                <option value="open">Ochiq guruh</option>
                <option value="closed">Yopiq guruh</option>
                <option value="thematic">Mavzuli guruh</option>
                <option value="announcement">Rasmiy eʼlonlar kanali</option>
                <option value="qa">Savol-javob</option>
                <option value="mosque">Masjid / Mahalla</option>
                <option value="lessons">Darslar / Taʼlim</option>
                <option value="admin_service">Admin xizmat guruhi</option>
              </select>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={grpReadOnly}
                  onChange={(e) => setGrpReadOnly(e.target.checked)}
                />
                <span>Faqat adminlar yoza olsin</span>
              </label>
            </div>
            <input
              type="text"
              value={grpDesc}
              onChange={(e) => setGrpDesc(e.target.value)}
              placeholder="Guruh haqida qisqacha tavsif..."
              className={inputCls}
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer">
              Guruhni yaratish
            </button>
          </form>

          <div className="space-y-2">
            {(data?.groups || []).map((g: any) => (
              <div
                key={g.id}
                className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-sm">{g.title}</p>
                  <p className="text-stone-500">
                    Turi: {g.type} · Aʼzolar: {g.memberIds?.length || 0} · Xabarlar: {g.messageCount || 0}
                  </p>
                </div>
                <span className="px-2 py-1 rounded bg-[#064E3B]/10 text-[#064E3B] dark:text-[#C8A85E] font-semibold">
                  {g.isReadOnlyForMembers ? 'Faqat admin' : 'Ochiq suhbat'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MEMBERS & ROLES */}
      {tab === 'members' && (
        <div className="space-y-2.5">
          {(data?.members || []).map((m: any) => (
            <div
              key={m.userId}
              className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-sm">
                  {m.displayName}{' '}
                  <span className="text-stone-400 font-normal">@{m.username}</span>
                </p>
                <p className="text-stone-500">
                  Rol: <span className="font-semibold uppercase">{m.communityRole}</span> · Ball: {m.pointsTotal} ·{' '}
                  {m.banned ? 'BLOKLANGAN' : m.mutedUntil ? 'Vaqtincha ovozsiz (muted)' : 'Faol'}
                </p>
              </div>

              {m.userId !== 'asaka_ziyo_admin' && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={m.communityRole}
                    onChange={async (e) => {
                      await communityApi.adminUpdateMember(m.userId, { communityRole: e.target.value });
                      await loadOverview();
                      onStatus?.('Aʼzo roli yangilandi.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510]"
                  >
                    <option value="member">Member</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await communityApi.adminUpdateMember(
                        m.userId,
                        m.mutedUntil ? { unmute: true } : { muteHours: 24 }
                      );
                      await loadOverview();
                      onStatus?.(m.mutedUntil ? 'Ovoz cheklovi olindi' : '24 soatga ovozsiz qilindi');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                  >
                    {m.mutedUntil ? 'Unmute' : '24h Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await communityApi.adminUpdateMember(m.userId, {
                        ban: !m.banned,
                        humanConfirmed: true,
                        banReason: 'Inson-moderator qarori bilan cheklandi',
                      });
                      await loadOverview();
                      onStatus?.(m.banned ? 'Blokdan chiqarildi' : 'Inson-moderator tasdigʻi bilan bloklandi');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 font-semibold cursor-pointer"
                  >
                    {m.banned ? 'Blokdan ochish' : 'Tasdiqlab bloklash'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* MODERATION & QUARANTINE */}
      {tab === 'moderation' && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>AI Moderator karantini ({data?.quarantinedMessages?.length || 0})</span>
            </h3>
            {(data?.quarantinedMessages || []).length === 0 ? (
              <p className="text-xs text-stone-500">Karantinda kutayotgan xabar yoʻq.</p>
            ) : (
              data.quarantinedMessages.map((msg: any) => (
                <div
                  key={msg.id}
                  className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/5 space-y-2 text-xs"
                >
                  <div className="flex justify-between">
                    <span className="font-bold">{msg.senderDisplayName}</span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">
                      AI Level {msg.aiFlagLevel} · {msg.aiFlagCategory}
                    </span>
                  </div>
                  <p className="text-sm">{msg.text}</p>
                  <p className="text-stone-500">Sabab: {msg.aiFlagReason}</p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await communityApi.adminResolveQuarantine(msg.id, 'approve');
                        await loadOverview();
                        onStatus?.('Xabar tasdiqlandi va koʻrsatildi.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Tasdiqlash (Koʻrsatish)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await communityApi.adminResolveQuarantine(msg.id, 'delete');
                        await loadOverview();
                        onStatus?.('Xabar oʻchirildi.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Oʻchirish
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <span>Shikoyatlar ({data?.reports?.length || 0})</span>
            </h3>
            {(data?.reports || []).map((r: any) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold">
                    [{r.source === 'ai_moderator' ? 'AI Moderator' : 'Foydalanuvchi'}] {r.reason} ·{' '}
                    <span className="uppercase text-amber-600">{r.status}</span>
                  </p>
                  <p className="text-stone-600 dark:text-stone-300">{r.targetPreview}</p>
                  {r.details && <p className="text-stone-500">{r.details}</p>}
                </div>
                {r.status === 'open' && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await communityApi.adminResolveReport(r.id, 'resolved', 'Hal qilindi');
                        await loadOverview();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#064E3B] text-white font-bold cursor-pointer"
                    >
                      Hal qilindi
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await communityApi.adminResolveReport(r.id, 'dismissed', 'Rad etildi');
                        await loadOverview();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 cursor-pointer"
                    >
                      Rad etish
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI MODERATOR SETTINGS & DAILY REPORT */}
      {tab === 'ai_moderator' && data?.aiModerator && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Bot className="w-5 h-5 text-sky-600" />
                <span>ASAKA ZIYO AI Moderator Sozlamalari</span>
              </h3>
              <button
                type="button"
                disabled={generatingReport}
                onClick={async () => {
                  setGeneratingReport(true);
                  try {
                    await communityApi.adminGenerateDailyAiReport();
                    await loadOverview();
                    onStatus?.('Kunlik AI moderator hisoboti tuzildi!');
                  } finally {
                    setGeneratingReport(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generatingReport ? 'Tuzilmoqda...' : 'Kunlik AI hisobot tuzish'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={data.aiModerator.enabled}
                  onChange={async (e) => {
                    await communityApi.adminUpdateAiConfig({ enabled: e.target.checked });
                    await loadOverview();
                  }}
                />
                <span>AI Moderator faol</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={data.aiModerator.autoQuarantineLevel3}
                  onChange={async (e) => {
                    await communityApi.adminUpdateAiConfig({ autoQuarantineLevel3: e.target.checked });
                    await loadOverview();
                  }}
                />
                <span>3-darajada vaqtincha karantin (hech qachon auto-ban qilmaydi)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={data.aiModerator.allowAutoAnswerQuestions}
                  onChange={async (e) => {
                    await communityApi.adminUpdateAiConfig({ allowAutoAnswerQuestions: e.target.checked });
                    await loadOverview();
                  }}
                />
                <span>@AI savollariga javob berish</span>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiKeywordsText}
                onChange={(e) => setAiKeywordsText(e.target.value)}
                placeholder="Qoʻshimcha taqiqlangan soʻzlar (vergul bilan)..."
                className={inputCls}
              />
              <button
                type="button"
                onClick={async () => {
                  const list = aiKeywordsText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  await communityApi.adminUpdateAiConfig({ customBlockedKeywords: list });
                  await loadOverview();
                  onStatus?.('AI filtr kalit soʻzlari saqlandi');
                }}
                className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Kalit soʻzlarni saqlash
              </button>
            </div>

            {(data.aiModerator.dailyReports || []).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-white/10">
                <h4 className="text-xs font-bold uppercase text-stone-500">Kunlik AI Moderator Hisobotlari</h4>
                {data.aiModerator.dailyReports.map((rep: any) => (
                  <div key={rep.id} className="p-3.5 rounded-xl bg-sky-500/8 border border-sky-500/20 text-xs space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{rep.dateKey}</span>
                      <span>
                        Flag: {rep.flaggedCount} · Karantin: {rep.quarantinedCount} · Ogohlantirish: {rep.warningsCount}
                      </span>
                    </div>
                    <p>{rep.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STORIES */}
      {tab === 'stories' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-stone-500">Barcha faol va arxivlangan Storylar nazorati</p>
            <button
              type="button"
              onClick={() => setStoryModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Rasmiy Admin Story qoʻshish</span>
            </button>
          </div>
          <div className="space-y-2">
            {(data?.stories || []).map((st: any) => (
              <div
                key={st.id}
                className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {st.authorDisplayName}{' '}
                    {st.isAdminStory && <span className="text-[#C8A85E]">[Rasmiy Admin Story]</span>}{' '}
                    {st.archived && <span className="text-stone-400">[Arxiv]</span>}
                    {st.removed && <span className="text-red-500">[Olib tashlangan]</span>}
                  </p>
                  <p className="text-stone-600 dark:text-stone-300">{st.text || st.mediaUrl}</p>
                  <p className="text-stone-400">
                    Koʻrishlar: {st.views?.length || 0} · Muddati: {formatTashkentDateTime(st.expiresAt)}
                  </p>
                </div>
                {!st.removed && (
                  <button
                    type="button"
                    onClick={async () => {
                      await communityApi.adminRemoveStory(st.id, 'Admin tomonidan olib tashlandi');
                      await loadOverview();
                      onStatus?.('Story olib tashlandi.');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Olib tashlash
                  </button>
                )}
              </div>
            ))}
          </div>
          {storyModalOpen && (
            <StoryComposerModal
              isStaffAdmin
              onClose={() => setStoryModalOpen(false)}
              onCreated={() => {
                void loadOverview();
                onStatus?.('Rasmiy Admin Story joylandi!');
              }}
            />
          )}
        </div>
      )}

      {/* RANKING & BADGES */}
      {tab === 'ranking' && pointsDraft && (
        <div className="p-5 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#C8A85E]" />
            <span>Ball qoidalari va anti-spam limitlari</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {[
              { key: 'messagePoints', label: 'Xabar bali' },
              { key: 'helpfulReplyPoints', label: 'Foydali javob bali' },
              { key: 'reactionReceivedPoints', label: 'Reaksiya bali' },
              { key: 'storyPoints', label: 'Story bali' },
              { key: 'eventRsvpPoints', label: 'Tadbir RSVP bali' },
              { key: 'dailyTotalCap', label: 'Kunlik maksimal ball' },
              { key: 'minMessageLength', label: 'Min xabar uzunligi' },
              { key: 'cooldownSeconds', label: 'Anti-spam cooldown (soniya)' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-stone-500 font-semibold">{f.label}</label>
                <input
                  type="number"
                  value={pointsDraft[f.key] ?? 0}
                  onChange={(e) => setPointsDraft({ ...pointsDraft, [f.key]: Number(e.target.value) })}
                  className={`${inputCls} mt-1`}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={async () => {
              await communityApi.adminUpdatePointsRules(pointsDraft);
              await loadOverview();
              onStatus?.('Reyting ball qoidalari yangilandi!');
            }}
            className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
          >
            Qoidalarni saqlash
          </button>
        </div>
      )}

      {/* EVENTS */}
      {tab === 'events' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!evTitle.trim()) return;
              await communityApi.adminCreateEvent({
                title: evTitle.trim(),
                description: evDesc.trim(),
                mode: evMode,
                locationOrLink: evLoc.trim() || 'ASAKA ZIYO',
                startAt: evStart || undefined,
              });
              setEvTitle('');
              setEvDesc('');
              setEvLoc('');
              await loadOverview();
              onStatus?.('Yangi hamjamiyat tadbiri yaratildi!');
            }}
            className="p-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#064E3B]" />
              <span>Yangi tadbir qoʻshish</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Tadbir nomi..."
                className={inputCls}
                required
              />
              <select value={evMode} onChange={(e) => setEvMode(e.target.value as any)} className={inputCls}>
                <option value="online">Onlayn</option>
                <option value="offline">Oflayn (Masjid / Markaz)</option>
              </select>
              <input
                type="text"
                value={evLoc}
                onChange={(e) => setEvLoc(e.target.value)}
                placeholder="Manzil yoki onlayn havola..."
                className={inputCls}
              />
              <input
                type="datetime-local"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                className={inputCls}
              />
            </div>
            <textarea
              rows={2}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Tadbir tavsifi..."
              className={inputCls}
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer">
              Tadbir yaratish
            </button>
          </form>
        </div>
      )}

      {/* AUDIT LOGS (Includes Anonymous Admin real sender audit trail!) */}
      {tab === 'audit' && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4 text-[#C8A85E]" />
            <span>Hamjamiyat Audit Jurnali (Anonim admin xabarlari va moderator qarorlari)</span>
          </h3>
          {(data?.auditLogs || []).length === 0 ? (
            <p className="text-xs text-stone-500">Hozircha audit yozuvlari yoʻq.</p>
          ) : (
            data.auditLogs.map((log: any) => (
              <div
                key={log.id}
                className="p-3 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-[#064E3B] dark:text-[#C8A85E]">{log.action}</span>{' '}
                  · <span>{log.actorName} ({log.actorRole})</span>
                  {log.details?.preview && (
                    <p className="text-stone-500 mt-0.5">Matn: {log.details.preview}</p>
                  )}
                </div>
                <span className="font-mono-numbers text-stone-400">
                  {formatTashkentDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
