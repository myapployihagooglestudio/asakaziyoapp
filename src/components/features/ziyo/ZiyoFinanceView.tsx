import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Plus, Trash2, Wallet, ShieldCheck } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickZiyoText } from '../../../utils/ziyoLocale';
import type { FinanceBudgetGoal, FinanceEntryType, FinanceSummary, FinanceTransaction } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

const CATEGORIES = ['Oylik maosh', 'Oziq-ovqat', 'Uy-joy', 'Taʼlim', 'Transport', 'Sadaqa va xayriya', 'Jamgʻarma', 'Boshqa'];

export const ZiyoFinanceView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudgetGoal[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState<FinanceEntryType>('expense');
  const [category, setCategory] = useState('Oziq-ovqat');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const [budgetCat, setBudgetCat] = useState('Oziq-ovqat');
  const [budgetLimit, setBudgetLimit] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getFinanceData(month);
      setTransactions(data.transactions);
      setBudgets(data.budgets);
      setSummary(data.summary);
    } catch (err: any) {
      setError(err?.message || 'Moliyaviy maʼlumotlarni yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await ziyoApi.addFinanceTransaction({
        type,
        category,
        amount: Number(amount),
        currency: 'UZS',
        note,
        date,
      });
      setAmount('');
      setNote('');
      void ziyoApi
        .recordActivity({ moduleId: 'finance', title: `${category} (${Number(amount).toLocaleString()} UZS)`, resumePath: '/ziyo/finance' })
        .catch(() => {});
      await load();
    } catch (err: any) {
      setError(err?.message || 'Yozuv saqlanmadi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ziyoApi.upsertFinanceBudget({ category: budgetCat, monthlyLimit: Number(budgetLimit), currency: 'UZS' });
      setBudgetLimit('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Budjet limiti saqlanmadi');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await ziyoApi.deleteFinanceTransaction(id);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Oʻchirib boʻlmadi');
    }
  };

  const handleExportCsv = () => {
    const header = 'Date,Type,Category,Amount,Currency,Note\n';
    const rows = transactions
      .map((t) => `${t.date},${t.type},"${t.category.replace(/"/g, '""')}",${t.amount},${t.currency},"${t.note.replace(/"/g, '""')}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ziyo-finance-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fmt = (n: number) => `${Math.round(n).toLocaleString('uz-UZ')} UZS`;

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Finance', ru: 'ZIYO Финансы', en: 'ZIYO Finance' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'Shaxsiy halol budjet, sadaqa va jamgʻarma hisoboti. Maʼlumotlaringiz faqat sizning hisobingizga izolyatsiya qilingan.',
          ru: 'Личный халяльный бюджет, учёт садаки и накоплений. Данные строго изолированы для вашего аккаунта.',
          en: 'Private personal halal budget, charity tracker, and advisory zakat helper strictly isolated to your account.',
        },
        locale
      )}
      canonicalPath="/ziyo/finance"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
      rightAction={
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={transactions.length === 0}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] text-xs font-medium text-[#0B1B16] dark:text-[#E5ECE9] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          <span>CSV</span>
        </button>
      }
    >
      {/* Privacy note + month filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 text-xs text-[#064E3B] dark:text-[#10B981]">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {pickZiyoText(
              { 'uz-Latn': 'Shaxsiy izolyatsiya: moliyaviy yozuvlaringizni boshqa foydalanuvchilar yoki adminlar koʻra olmaydi.', ru: 'Приватная изоляция: ваши транзакции доступны только вам.', en: 'Strict user isolation: only you can view or edit your transactions.' },
              locale
            )}
          </span>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] text-xs text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
        />
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Daromad', ru: 'Доход', en: 'Income' }, locale)}
          </div>
          <div className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
            {fmt(summary?.totalIncome ?? 0)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Xarajat', ru: 'Расходы', en: 'Expenses' }, locale)}
          </div>
          <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums font-mono">
            {fmt(summary?.totalExpense ?? 0)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Sadaqa / Xayriya', ru: 'Садака', en: 'Charity' }, locale)}
          </div>
          <div className="mt-1 text-lg font-bold text-[#C8A85E] tabular-nums font-mono">
            {fmt(summary?.totalSadaqa ?? 0)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          <div className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            {pickZiyoText({ 'uz-Latn': 'Sof qoldiq', ru: 'Баланс', en: 'Net Balance' }, locale)}
          </div>
          <div className="mt-1 text-lg font-bold text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums font-mono">
            {fmt(summary?.netBalance ?? 0)}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          {/* Add Transaction */}
          <form
            onSubmit={handleAdd}
            className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
          >
            <h2 className="text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
              <span>{pickZiyoText({ 'uz-Latn': 'Yangi operatsiya', ru: 'Новая операция', en: 'Add Transaction' }, locale)}</span>
            </h2>
            <div className="grid grid-cols-4 gap-1.5">
              {(['expense', 'income', 'sadaqa', 'savings'] as FinanceEntryType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    type === t
                      ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                      : 'border border-[#064E3B]/12 dark:border-white/10 text-[#4F635C] dark:text-[#9DB2AA]'
                  }`}
                >
                  {t === 'expense' ? 'Xarajat' : t === 'income' ? 'Daromad' : t === 'sadaqa' ? 'Sadaqa' : 'Jamgʻarma'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
              />
            </div>
            <input
              type="number"
              required
              min={100}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Summa (UZS)"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
            />
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={pickZiyoText({ 'uz-Latn': 'Izoh (ixtiyoriy)', ru: 'Заметка (опц.)', en: 'Note (optional)' }, locale)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer"
            >
              {pickZiyoText({ 'uz-Latn': 'Saqlash', ru: 'Сохранить', en: 'Save Entry' }, locale)}
            </button>
          </form>

          {/* Budget Limit & Zakat Helper */}
          <form
            onSubmit={handleSaveBudget}
            className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
              {pickZiyoText({ 'uz-Latn': 'Oylik kategoriya limiti', ru: 'Месячный лимит категории', en: 'Monthly Category Limit' }, locale)}
            </h3>
            <div className="flex gap-2">
              <select
                value={budgetCat}
                onChange={(e) => setBudgetCat(e.target.value)}
                className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                type="number"
                required
                min={1000}
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                placeholder="Limit UZS"
                className="w-32 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0] tabular-nums"
              />
              <button type="submit" className="min-h-[38px] px-3 rounded-lg bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer">
                OK
              </button>
            </div>
            {budgets.length > 0 && (
              <div className="space-y-2 pt-2">
                {budgets.map((b) => {
                  const spent = summary?.categoryBreakdown[b.category] || 0;
                  const pct = Math.min(100, Math.round((spent / b.monthlyLimit) * 100));
                  return (
                    <div key={b.id} className="space-y-1 text-xs">
                      <div className="flex justify-between tabular-nums">
                        <span className="text-[#0B1B16] dark:text-[#E5ECE9]">{b.category}</span>
                        <span className={spent > b.monthlyLimit ? 'text-rose-600 font-semibold' : 'text-[#5F736C] dark:text-[#8EA39B]'}>
                          {fmt(spent)} / {fmt(b.monthlyLimit)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full ${spent > b.monthlyLimit ? 'bg-rose-500' : 'bg-[#064E3B] dark:bg-[#10B981]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {summary && (
              <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/10 text-xs text-[#5F736C] dark:text-[#8EA39B] space-y-1">
                <div>
                  {pickZiyoText(
                    { 'uz-Latn': 'Zakot dastlabki orientir (2.5%, nisob taxminan 45 mln UZS):', ru: 'Ориентир закята (2.5% при нисабе ~45 млн UZS):', en: 'Advisory Zakat Estimate (2.5% above ~45M UZS nisab):' },
                    locale
                  )}
                </div>
                <div className="font-mono font-bold text-[#0B1B16] dark:text-[#C8A85E]">
                  {fmt(summary.estimatedZakatDue)}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Ledger Table */}
        <div className="lg:col-span-7 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] overflow-hidden">
          <div className="p-4 border-b border-[#064E3B]/10 dark:border-white/10 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
              {pickZiyoText({ 'uz-Latn': 'Operatsiyalar jurnali', ru: 'Журнал операций', en: 'Transactions Ledger' }, locale)}
            </h2>
            <span className="text-xs text-[#5F736C] dark:text-[#8EA39B] tabular-nums">{transactions.length}</span>
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Wallet className="w-7 h-7 mx-auto text-[#5F736C]" />
              <p className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0]">
                {pickZiyoText({ 'uz-Latn': 'Ushbu oy uchun yozuvlar yoʻq', ru: 'Записей за этот месяц нет', en: 'No transactions for this month' }, locale)}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
              {transactions.map((tx) => (
                <div key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0] truncate">{tx.category}</div>
                    <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-2 tabular-nums">
                      <span>{tx.date}</span>
                      {tx.note && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{tx.note}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : tx.type === 'sadaqa'
                            ? 'text-[#C8A85E]'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {tx.amount.toLocaleString('uz-UZ')} {tx.currency}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(tx.id)}
                      aria-label="Delete"
                      className="p-1.5 text-[#5F736C] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ZiyoModuleShell>
  );
};
