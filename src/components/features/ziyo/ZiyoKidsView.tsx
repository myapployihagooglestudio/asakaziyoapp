import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookHeart, Lock, Shield, Star, CheckCircle2 } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type { KidsAgeGroup, KidsParentalProfile, KidsStoryLesson } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

export const ZiyoKidsView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const [profile, setProfile] = useState<KidsParentalProfile | null>(null);
  const [stories, setStories] = useState<KidsStoryLesson[]>([]);
  const [activeStoryId, setActiveStoryId] = useState('');
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Parental Controls Drawer
  const [showParental, setShowParental] = useState(false);
  const [childName, setChildName] = useState('');
  const [ageGroup, setAgeGroup] = useState<KidsAgeGroup>('7-9');
  const [dailyLimit, setDailyLimit] = useState(30);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [savingParental, setSavingParental] = useState(false);
  const [parentalMsg, setParentalMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getKidsData();
      setProfile(data.profile);
      setStories(data.stories);
      setChildName(data.profile.childName);
      setAgeGroup(data.profile.allowedAgeGroup);
      setDailyLimit(data.profile.dailyLimitMinutes);
      if (data.stories.length > 0 && !data.stories.some((s) => s.id === activeStoryId)) {
        setActiveStoryId(data.stories[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Bolalar boʻlimini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [activeStoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeStory = stories.find((s) => s.id === activeStoryId) || stories[0];

  const handleAnswer = async () => {
    if (!activeStory || selectedOpt === null) return;
    setError(null);
    try {
      const res = await ziyoApi.completeKidsStory(activeStory.id, selectedOpt);
      setProfile(res.profile);
      setQuizFeedback(
        res.correct
          ? pickZiyoText(
              {
                'uz-Latn': `Barakalla! Toʻgʻri javob! ${res.starsAwarded > 0 ? `+${res.starsAwarded} yulduzcha berildi!` : 'Hikoya yakunlandi.'}`,
                ru: `Молодец! Правильный ответ! ${res.starsAwarded > 0 ? `+${res.starsAwarded} звёзд!` : ''}`,
                en: `Well done! Correct answer! ${res.starsAwarded > 0 ? `+${res.starsAwarded} stars earned!` : ''}`,
              },
              locale
            )
          : pickZiyoText(
              { 'uz-Latn': 'Yana bir bor hikoyani oʻqib, qayta urinib koʻring.', ru: 'Попробуйте ещё раз.', en: 'Try reading the story again!' },
              locale
            )
      );
      void ziyoApi
        .recordActivity({ moduleId: 'kids', title: activeStory.titleUz, resumePath: '/ziyo/kids', progressPercent: 100 })
        .catch(() => {});
    } catch (err: any) {
      setError(err?.message || 'Natija saqlanmadi');
    }
  };

  const handleSaveParental = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingParental(true);
    setError(null);
    setParentalMsg(null);
    try {
      const res = await ziyoApi.updateKidsParental({
        currentPin: currentPin || undefined,
        newPin: newPin || undefined,
        childName,
        allowedAgeGroup: ageGroup,
        dailyLimitMinutes: dailyLimit,
      });
      setProfile(res.profile);
      setCurrentPin('');
      setNewPin('');
      setParentalMsg(
        pickZiyoText({ 'uz-Latn': 'Ota-ona nazorati saqlandi.', ru: 'Родительский контроль обновлён.', en: 'Parental controls saved.' }, locale)
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Sozlama saqlanmadi');
    } finally {
      setSavingParental(false);
    }
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Kids', ru: 'ZIYO Детям', en: 'ZIYO Kids' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Bolalar uchun xavfsiz odob-axloq hikoyalari, interaktiv savollar va PIN bilan himoyalangan ota-ona nazorati.',
          ru: 'Безопасные обучающие истории для детей, интерактивные вопросы и родительский контроль с PIN-кодом.',
          en: 'Child-safe stories, interactive quizzes, and PIN-protected parental controls with age & screen-time filtering.',
        },
        locale
      )}
      canonicalPath="/ziyo/kids"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
      rightAction={
        <button
          type="button"
          onClick={() => setShowParental((v) => !v)}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0D1A15] text-xs font-semibold text-[#0B1B16] dark:text-[#F7F5F0] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Shield className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
          <span>{pickZiyoText({ 'uz-Latn': 'Ota-ona nazorati', ru: 'Родительский контроль', en: 'Parental Controls' }, locale)}</span>
        </button>
      }
    >
      {/* Safe Kids Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Yulduzchalar', ru: 'Звёзды', en: 'Stars' }, locale)}
          </div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums flex items-center gap-1.5">
            <Star className="w-4 h-4 text-[#C8A85E]" />
            <span>{profile?.totalStars ?? 0}</span>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Yosh filtri', ru: 'Возрастной фильтр', en: 'Age Filter' }, locale)}
          </div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums">
            {profile?.allowedAgeGroup || '7-9'}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Kunlik vaqt', ru: 'Лимит дня', en: 'Daily Limit' }, locale)}
          </div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums">
            {profile?.minutesUsedToday ?? 0} / {profile?.dailyLimitMinutes ?? 30} min
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showParental && (
        <form
          onSubmit={handleSaveParental}
          className="p-5 rounded-xl border border-[#064E3B]/25 dark:border-[#10B981]/30 bg-white dark:bg-[#0D1A15] space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
            <Lock className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
            <span>
              {pickZiyoText(
                { 'uz-Latn': 'Ota-ona nazorati va xavfsizlik (serverda shifrlangan PIN)', ru: 'Родительский контроль (защита PIN)', en: 'Parental Controls (Server-Hashed PIN)' },
                locale
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                {pickZiyoText({ 'uz-Latn': 'Farzand ismi', ru: 'Имя ребёнка', en: 'Child Name' }, locale)}
              </span>
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                {pickZiyoText({ 'uz-Latn': 'Yosh toifasi', ru: 'Возрастная группа', en: 'Age Group' }, locale)}
              </span>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as KidsAgeGroup)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              >
                <option value="4-6">4–6 yosh</option>
                <option value="7-9">7–9 yosh</option>
                <option value="10-12">10–12 yosh</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
                {pickZiyoText({ 'uz-Latn': 'Kunlik limit (daqiqa)', ru: 'Лимит (минут/день)', en: 'Daily Limit (min)' }, locale)}
              </span>
              <input
                type="number"
                min={10}
                max={120}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profile?.hasPin && (
              <input
                type="password"
                inputMode="numeric"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                required
                placeholder={pickZiyoText({ 'uz-Latn': 'Joriy PIN kod (majburiy)', ru: 'Текущий PIN', en: 'Current PIN (required)' }, locale)}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              />
            )}
            <input
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder={pickZiyoText({ 'uz-Latn': 'Yangi 4-6 raqamli PIN (ixtiyoriy)', ru: 'Новый PIN 4-6 цифр (опц.)', en: 'Set new 4-6 digit PIN (optional)' }, locale)}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
            />
          </div>
          {parentalMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{parentalMsg}</p>}
          <button
            type="submit"
            disabled={savingParental}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer"
          >
            {pickZiyoText({ 'uz-Latn': 'Sozlamalarni saqlash', ru: 'Сохранить настройки', en: 'Save Controls' }, locale)}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-2">
          {stories.map((s) => {
            const done = profile?.completedStoryIds.includes(s.id);
            const selected = activeStory?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveStoryId(s.id);
                  setSelectedOpt(null);
                  setQuizFeedback(null);
                }}
                className={`w-full p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                  selected
                    ? 'border-[#064E3B] dark:border-[#10B981] bg-[#064E3B]/[0.05] dark:bg-[#10B981]/[0.08]'
                    : 'border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                    {pickTrilingual(s.titleUz, s.titleRu, s.titleEn, locale)}
                  </span>
                  {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                </div>
                <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] tabular-nums">
                  {s.ageGroup} · +{s.starsReward} ★
                </div>
              </button>
            );
          })}
        </div>

        {activeStory && (
          <div className="lg:col-span-8 p-6 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-5">
            <div className="flex items-center gap-2 text-xs text-[#5F736C] dark:text-[#8EA39B]">
              <BookHeart className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
              <span>{activeStory.ageGroup}</span>
              <span aria-hidden="true">·</span>
              <span>+{activeStory.starsReward} ★</span>
            </div>
            <h2 className="text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0]">
              {pickTrilingual(activeStory.titleUz, activeStory.titleRu, activeStory.titleEn, locale)}
            </h2>
            <p className="text-base text-[#273933] dark:text-[#DCE6E2] leading-relaxed">
              {pickTrilingual(activeStory.bodyUz, activeStory.bodyRu, activeStory.bodyEn, locale)}
            </p>
            <div className="p-4 rounded-xl bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#064E3B] dark:text-[#C8A85E] font-medium">
              {pickTrilingual(activeStory.moralUz, activeStory.moralRu, activeStory.moralEn, locale)}
            </div>

            <div className="pt-4 border-t border-[#064E3B]/10 dark:border-white/10 space-y-3">
              <div className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                {activeStory.quizQuestionUz}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeStory.quizOptionsUz.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedOpt(idx)}
                    className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-medium text-left cursor-pointer ${
                      selectedOpt === idx
                        ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] border-[#064E3B] dark:border-[#10B981]'
                        : 'border-[#064E3B]/15 dark:border-white/12 text-[#0B1B16] dark:text-[#E5ECE9]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {quizFeedback && (
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{quizFeedback}</p>
              )}
              <button
                type="button"
                disabled={selectedOpt === null}
                onClick={() => void handleAnswer()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                {pickZiyoText({ 'uz-Latn': 'Javobni tekshirish', ru: 'Проверить ответ', en: 'Check Answer' }, locale)}
              </button>
            </div>
          </div>
        )}
      </div>
    </ZiyoModuleShell>
  );
};
