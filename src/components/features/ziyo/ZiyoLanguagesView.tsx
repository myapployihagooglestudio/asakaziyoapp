import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, CheckCircle2, Flame, Trophy } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickTrilingual, pickZiyoText } from '../../../utils/ziyoLocale';
import type { LanguageLesson, LanguageTrackId, UserLanguageProgress } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

const TRACKS: { id: 'all' | LanguageTrackId; uz: string; ru: string; en: string }[] = [
  { id: 'all', uz: 'Barcha yoʻnalishlar', ru: 'Все курсы', en: 'All Tracks' },
  { id: 'arabic_basics', uz: 'Arab tili', ru: 'Арабский', en: 'Arabic' },
  { id: 'quran_vocab', uz: 'Qurʼon lugʻati', ru: 'Словарь Корана', en: 'Quran Vocab' },
  { id: 'new_uzbek_script', uz: 'Yangi alifbo', ru: 'Новый алфавит', en: 'New Uzbek' },
  { id: 'english_daily', uz: 'Ingliz tili', ru: 'Английский', en: 'English' },
  { id: 'russian_daily', uz: 'Rus tili', ru: 'Русский', en: 'Russian' },
];

export const ZiyoLanguagesView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const [track, setTrack] = useState<'all' | LanguageTrackId>('all');
  const [lessons, setLessons] = useState<LanguageLesson[]>([]);
  const [progress, setProgress] = useState<UserLanguageProgress | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<{ scorePercent: number; xpAwarded: number; correctCount: number; totalQuestions: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getLanguages(track === 'all' ? undefined : track);
      setLessons(data.lessons);
      setProgress(data.progress);
      if (data.lessons.length > 0 && !data.lessons.some((l) => l.id === activeLessonId)) {
        setActiveLessonId(data.lessons[0].id);
        setAnswers({});
        setQuizResult(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Til darslarini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [track, activeLessonId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeLesson = lessons.find((l) => l.id === activeLessonId) || lessons[0];

  const handleQuizSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson) return;
    const answerArray = activeLesson.quiz.map((_, idx) => answers[idx] ?? -1);
    if (answerArray.some((v) => v < 0)) {
      setError(pickZiyoText({ 'uz-Latn': 'Barcha savollarga javob tanlang.', ru: 'Ответьте на все вопросы.', en: 'Please answer all questions.' }, locale));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await ziyoApi.submitLanguageQuiz(activeLesson.id, answerArray);
      setQuizResult({
        scorePercent: res.scorePercent,
        xpAwarded: res.xpAwarded,
        correctCount: res.correctCount,
        totalQuestions: res.totalQuestions,
      });
      setProgress(res.progress);
      void ziyoApi
        .recordActivity({
          moduleId: 'languages',
          title: activeLesson.titleUz,
          resumePath: '/ziyo/languages',
          progressPercent: res.scorePercent,
        })
        .catch(() => {});
    } catch (err: any) {
      setError(err?.message || 'Natija saqlanmadi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Languages', ru: 'ZIYO Языки', en: 'ZIYO Languages' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Arab tili, Qurʼon lugʻati, yangi oʻzbek lotin alifbosi, ingliz va rus tillari boʻyicha interaktiv darslar, kartochkalar va XP progressi.',
          ru: 'Интерактивные уроки, карточки и тесты по арабскому языку, словарю Корана, новому узбекскому алфавиту, английскому и русскому.',
          en: 'Interactive flashcards, quizzes, and cross-platform XP progress across Arabic, Quranic vocabulary, New Uzbek script, English, and Russian.',
        },
        locale
      )}
      canonicalPath="/ziyo/languages"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
    >
      {/* Metrics Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">XP</div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-[#C8A85E]" />
            <span>{progress?.totalXp ?? 0}</span>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Kunlik seriya', ru: 'Серия дней', en: 'Day Streak' }, locale)}
          </div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>{progress?.streakDays ?? 0}</span>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Yakunlangan darslar', ru: 'Пройдено уроков', en: 'Completed' }, locale)}
          </div>
          <div className="mt-1 text-xl font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums">
            {progress?.completedLessonIds.length ?? 0} / {lessons.length}
          </div>
        </div>
      </div>

      {/* Track Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TRACKS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTrack(t.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              track === t.id
                ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                : 'bg-white dark:bg-[#0D1A15] border border-[#064E3B]/12 dark:border-white/10 text-[#4F635C] dark:text-[#9DB2AA] hover:text-[#0B1B16] dark:hover:text-white'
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Lesson List */}
        <div className="lg:col-span-4 space-y-2">
          {lessons.map((lesson) => {
            const completed = progress?.completedLessonIds.includes(lesson.id);
            const selected = activeLesson?.id === lesson.id;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => {
                  setActiveLessonId(lesson.id);
                  setAnswers({});
                  setQuizResult(null);
                  setError(null);
                }}
                className={`w-full p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                  selected
                    ? 'border-[#064E3B] dark:border-[#10B981] bg-[#064E3B]/[0.05] dark:bg-[#10B981]/[0.08]'
                    : 'border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15] hover:border-[#064E3B]/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                    {pickTrilingual(lesson.titleUz, lesson.titleRu, lesson.titleEn, locale)}
                  </span>
                  {completed && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />}
                </div>
                <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-2 tabular-nums">
                  <span>{lesson.durationMinutes} min</span>
                  <span aria-hidden="true">·</span>
                  <span>+{lesson.xpReward} XP</span>
                  {progress?.quizScores[lesson.id] !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{progress.quizScores[lesson.id]}%</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Lesson Cards + Quiz */}
        {activeLesson && (
          <div className="lg:col-span-8 space-y-5">
            <div className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#5F736C] dark:text-[#8EA39B]">
                <BookOpen className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
                <span>
                  {pickZiyoText({ 'uz-Latn': 'Lugʻat kartochkalari', ru: 'Карточки слов', en: 'Vocabulary Flashcards' }, locale)}
                </span>
              </div>
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
                {activeLesson.cards.map((card) => (
                  <div key={card.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-lg font-bold text-[#0B1B16] dark:text-[#F7F5F0]">{card.term}</div>
                      <div className="text-xs text-[#064E3B] dark:text-[#C8A85E] font-medium">{card.transliteration}</div>
                    </div>
                    <div className="sm:text-right">
                      <div className="text-sm font-medium text-[#0B1B16] dark:text-[#E5ECE9]">
                        {pickTrilingual(card.meaningUz, card.meaningRu, card.meaningEn, locale)}
                      </div>
                      <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] mt-0.5">{card.example}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleQuizSubmit}
              className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-5"
            >
              <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                {pickZiyoText({ 'uz-Latn': 'Dars boʻyicha tezkor test', ru: 'Быстрый тест по уроку', en: 'Lesson Mastery Quiz' }, locale)}
              </h2>

              {activeLesson.quiz.map((q, qIdx) => (
                <div key={q.id} className="space-y-2.5">
                  <div className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0]">
                    {qIdx + 1}. {pickTrilingual(q.promptUz, q.promptRu, q.promptEn, locale)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = answers[qIdx] === optIdx;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`min-h-[42px] px-3.5 py-2 rounded-lg border text-left text-xs font-medium transition-colors cursor-pointer ${
                            picked
                              ? 'border-[#064E3B] dark:border-[#10B981] bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                              : 'border-[#064E3B]/15 dark:border-white/12 text-[#0B1B16] dark:text-[#E5ECE9] hover:border-[#064E3B]/40'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {quizResult && (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-sm text-emerald-800 dark:text-emerald-300 tabular-nums">
                  {pickZiyoText(
                    {
                      'uz-Latn': `Natija: ${quizResult.correctCount}/${quizResult.totalQuestions} (${quizResult.scorePercent}%) · +${quizResult.xpAwarded} XP qoʻshildi!`,
                      ru: `Результат: ${quizResult.correctCount}/${quizResult.totalQuestions} (${quizResult.scorePercent}%) · +${quizResult.xpAwarded} XP`,
                      en: `Score: ${quizResult.correctCount}/${quizResult.totalQuestions} (${quizResult.scorePercent}%) · +${quizResult.xpAwarded} XP earned`,
                    },
                    locale
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-sm font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? pickZiyoText({ 'uz-Latn': 'Tekshirilmoqda...', ru: 'Проверка...', en: 'Checking...' }, locale)
                  : pickZiyoText({ 'uz-Latn': 'Javoblarni tekshirish', ru: 'Проверить ответы', en: 'Submit Answers' }, locale)}
              </button>
            </form>
          </div>
        )}
      </div>
    </ZiyoModuleShell>
  );
};
