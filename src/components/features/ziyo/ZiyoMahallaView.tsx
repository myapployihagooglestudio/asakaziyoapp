import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag, HandHeart, MapPin, MessageSquare, Plus, Search, ShieldCheck } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type { MahallaPost, MahallaPostType } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

const DISTRICTS = ['all', 'Asaka markaz', 'Niyozbotir', 'Qadim', 'Fayzobod', 'Kujgan', 'Boshqa'];
const TYPES: { id: 'all' | MahallaPostType; uz: string; ru: string; en: string }[] = [
  { id: 'all', uz: 'Barchasi', ru: 'Все', en: 'All' },
  { id: 'hashar', uz: 'Hashar', ru: 'Хашар', en: 'Hashar' },
  { id: 'help_request', uz: 'Qoʻshni yordam', ru: 'Помощь соседям', en: 'Neighbor Help' },
  { id: 'announcement', uz: 'Eʼlon', ru: 'Объявление', en: 'Announcement' },
  { id: 'lost_found', uz: 'Topilmalar', ru: 'Находки', en: 'Lost & Found' },
];

export const ZiyoMahallaView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const [posts, setPosts] = useState<MahallaPost[]>([]);
  const [district, setDistrict] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MahallaPostType>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showComposer, setShowComposer] = useState(false);
  const [newDistrict, setNewDistrict] = useState('Asaka markaz');
  const [newType, setNewType] = useState<MahallaPostType>('help_request');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newContact, setNewContact] = useState('');
  const [creating, setCreating] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ziyoApi.getMahallaPosts({ district, type: typeFilter, search });
      setPosts(res.posts);
    } catch (err: any) {
      setError(err?.message || 'Mahalla postlarini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [district, typeFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await ziyoApi.createMahallaPost({
        district: newDistrict,
        type: newType,
        title: newTitle,
        body: newBody,
        contactHint: newContact || undefined,
      });
      setNewTitle('');
      setNewBody('');
      setNewContact('');
      setShowComposer(false);
      void ziyoApi
        .recordActivity({ moduleId: 'mahalla', title: `${newDistrict}: ${newTitle}`, resumePath: '/ziyo/mahalla' })
        .catch(() => {});
      await load();
    } catch (err: any) {
      setError(err?.message || 'Post yaratilmadi');
    } finally {
      setCreating(false);
    }
  };

  const handleSupport = async (postId: string) => {
    try {
      const res = await ziyoApi.toggleMahallaSupport(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err: any) {
      setError(err?.message || 'Amal bajarilmadi');
    }
  };

  const handleComment = async (postId: string) => {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    try {
      const res = await ziyoApi.addMahallaComment(postId, text);
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err: any) {
      setError(err?.message || 'Izoh qoʻshilmadi');
    }
  };

  const handleReport = async (postId: string) => {
    try {
      await ziyoApi.reportMahallaPost(postId);
      await load();
    } catch {
      // ignore
    }
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Mahalla', ru: 'ZIYO Махалля', en: 'ZIYO Mahalla' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Asaka mahallalari uchun ishonchli qoʻshnichilik platformasi: hashar tashabbuslari, yordam soʻrovlari va hududiy eʼlonlar.',
          ru: 'Локальное сообщество махаллей Асаки: хашары, взаимопомощь соседей и проверенные объявления.',
          en: 'Trusted neighborhood board for Asaka communities: hashar initiatives, neighbor help requests, and local announcements.',
        },
        locale
      )}
      canonicalPath="/ziyo/mahalla"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
      rightAction={
        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{pickZiyoText({ 'uz-Latn': 'Yangi eʼlon', ru: 'Новое объявление', en: 'New Post' }, locale)}</span>
        </button>
      }
    >
      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5F736C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Mahalla eʼlonlaridan qidirish...', ru: 'Поиск по объявлениям...', en: 'Search neighborhood posts...' }, locale)}
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
        </div>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
        >
          {DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d === 'all' ? pickZiyoText({ 'uz-Latn': 'Barcha mahallalar', ru: 'Все махалли', en: 'All Districts' }, locale) : d}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTypeFilter(t.id)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              typeFilter === t.id
                ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                : 'bg-white dark:bg-[#0D1A15] border border-[#064E3B]/12 dark:border-white/10 text-[#4F635C] dark:text-[#9DB2AA]'
            }`}
          >
            {pickTrilingual(t.uz, t.ru, t.en, locale)}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showComposer && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-xl border border-[#064E3B]/20 dark:border-[#10B981]/30 bg-white dark:bg-[#0D1A15] space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={newDistrict}
              onChange={(e) => setNewDistrict(e.target.value)}
              className="min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
            >
              {DISTRICTS.filter((d) => d !== 'all').map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as MahallaPostType)}
              className="min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
            >
              {TYPES.filter((t) => t.id !== 'all').map((t) => (
                <option key={t.id} value={t.id}>{pickTrilingual(t.uz, t.ru, t.en, locale)}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            minLength={4}
            maxLength={140}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Sarlavha...', ru: 'Заголовок...', en: 'Title...' }, locale)}
            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <textarea
            required
            minLength={10}
            maxLength={1200}
            rows={3}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Batafsil maʼlumot...', ru: 'Подробное описание...', en: 'Details...' }, locale)}
            className="w-full px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <input
            type="text"
            maxLength={120}
            value={newContact}
            onChange={(e) => setNewContact(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Manzil yoki moʻljal (ixtiyoriy)', ru: 'Адрес или ориентир (необязательно)', en: 'Location hint (optional)' }, locale)}
            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={creating}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-sm font-semibold cursor-pointer"
            >
              {pickZiyoText({ 'uz-Latn': 'Chop etish', ru: 'Опубликовать', en: 'Publish' }, locale)}
            </button>
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#064E3B]/15 dark:border-white/12 text-sm text-[#4F635C] dark:text-[#9DB2AA] cursor-pointer"
            >
              {pickZiyoText({ 'uz-Latn': 'Bekor qilish', ru: 'Отмена', en: 'Cancel' }, locale)}
            </button>
          </div>
        </form>
      )}

      {posts.length === 0 && !loading ? (
        <div className="p-8 rounded-xl border border-dashed border-[#064E3B]/20 dark:border-white/15 text-center space-y-2">
          <MapPin className="w-7 h-7 mx-auto text-[#5F736C]" />
          <p className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0]">
            {pickZiyoText({ 'uz-Latn': 'Ushbu filtr boʻyicha eʼlon topilmadi', ru: 'Объявления не найдены', en: 'No matching posts found' }, locale)}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F736C] dark:text-[#8EA39B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#064E3B] dark:text-[#10B981]">{post.district}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.authorName}</span>
                  {post.verified && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {pickZiyoText({ 'uz-Latn': 'Tasdiqlangan', ru: 'Проверено', en: 'Verified' }, locale)}
                      </span>
                    </>
                  )}
                </div>
                <span className="tabular-nums">{post.createdAt.slice(0, 10)}</span>
              </div>

              <h3 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">{post.title}</h3>
              <p className="text-sm text-[#3F534C] dark:text-[#B9CBC4] leading-relaxed">{post.body}</p>

              {post.contactHint && (
                <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{post.contactHint}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void handleSupport(post.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#10B981] hover:underline cursor-pointer tabular-nums"
                  >
                    <HandHeart className="w-4 h-4" />
                    <span>
                      {pickZiyoText({ 'uz-Latn': 'Qoʻllab-quvvatlash', ru: 'Поддержать', en: 'Support' }, locale)} ({post.supporterIds.length})
                    </span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#5F736C] dark:text-[#8EA39B] tabular-nums">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{post.comments.length}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReport(post.id)}
                  className="inline-flex items-center gap-1 text-xs text-[#5F736C] hover:text-rose-600 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{pickZiyoText({ 'uz-Latn': 'Shikoyat', ru: 'Пожаловаться', en: 'Report' }, locale)}</span>
                </button>
              </div>

              {post.comments.length > 0 && (
                <div className="space-y-2 pt-2">
                  {post.comments.slice(-4).map((c) => (
                    <div key={c.id} className="text-xs text-[#3F534C] dark:text-[#B9CBC4]">
                      <span className="font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">{c.userName}: </span>
                      <span>{c.text}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={commentDrafts[post.id] || ''}
                  onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  placeholder={pickZiyoText({ 'uz-Latn': 'Izoh yozish...', ru: 'Написать комментарий...', en: 'Write a comment...' }, locale)}
                  className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
                />
                <button
                  type="button"
                  onClick={() => void handleComment(post.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer"
                >
                  {pickZiyoText({ 'uz-Latn': 'Yuborish', ru: 'Отправить', en: 'Send' }, locale)}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </ZiyoModuleShell>
  );
};
