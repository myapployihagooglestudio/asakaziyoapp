import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, KeyRound, Lock, Plus, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import { pickZiyoText } from '../../../utils/ziyoLocale';
import type { VaultCategory, VaultItemDecrypted, VaultItemMetadata } from '../../../types/ziyoDigitalLife';
import { ZiyoModuleShell } from './ZiyoModuleShell';

export const ZiyoVaultView: React.FC<{ onNavigatePath: (path: string) => void }> = ({ onNavigatePath }) => {
  const { i18n } = useTranslation();
  const locale = i18n.language || 'uz-Latn';

  const [initialized, setInitialized] = useState(false);
  const [items, setItems] = useState<VaultItemMetadata[]>([]);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [unlockedItem, setUnlockedItem] = useState<VaultItemDecrypted | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [category, setCategory] = useState<VaultCategory>('document');
  const [title, setTitle] = useState('');
  const [secretContent, setSecretContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ziyoApi.getVaultStatus();
      setInitialized(data.initialized);
      setItems(data.items);
    } catch (err: any) {
      setError(err?.message || 'Ombor holatini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphrase.length < 6) {
      setError('Maxfiy kalit kamida 6 ta belgidan iborat boʻlishi shart.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Maxfiy kalitlar bir-biriga mos kelmadi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await ziyoApi.initVault(passphrase);
      setConfirmPassphrase('');
      setFeedback(
        pickZiyoText(
          { 'uz-Latn': 'AES-256-GCM shifrlangan shaxsiy omboringiz faollashtirildi!', ru: 'Личное хранилище AES-256-GCM активировано!', en: 'Your AES-256-GCM encrypted vault is initialized!' },
          locale
        )
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Ombor faollashtirilmadi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase) {
      setError('Avval maxfiy kalitingizni kiriting.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await ziyoApi.createVaultItem({ passphrase, category, title, secretContent });
      setTitle('');
      setSecretContent('');
      setFeedback(
        pickZiyoText({ 'uz-Latn': 'Yozuv AES-256-GCM algoritmi bilan shifrlanib saqlandi.', ru: 'Запись зашифрована AES-256-GCM и сохранена.', en: 'Record encrypted with AES-256-GCM and stored.' }, locale)
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Shifrlab saqlanmadi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecrypt = async (id: string) => {
    if (!passphrase) {
      setError('Yozuvni ochish uchun maxfiy kalitingizni kiriting.');
      return;
    }
    setError(null);
    try {
      const res = await ziyoApi.decryptVaultItem(id, passphrase);
      setUnlockedItem(res.item);
    } catch (err: any) {
      setError(err?.message || 'Yozuv ochilmadi');
    }
  };

  const handleDelete = async (id: string) => {
    if (!passphrase) {
      setError('Oʻchirish uchun maxfiy kalitingizni kiriting.');
      return;
    }
    setError(null);
    try {
      await ziyoApi.deleteVaultItem(id, passphrase);
      if (unlockedItem?.id === id) setUnlockedItem(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Oʻchirib boʻlmadi');
    }
  };

  return (
    <ZiyoModuleShell
      locale={locale}
      title={pickZiyoText({ 'uz-Latn': 'ZIYO Vault', ru: 'ZIYO Сейф', en: 'ZIYO Vault' }, locale)}
      subtitle={pickZiyoText(
        {
          'uz-Latn': 'AES-256-GCM va scrypt kalit himoyasi bilan shifrlangan shaxsiy hujjatlar, vasiyatnoma va favqulodda yozuvlar ombori.',
          ru: 'Зашифрованное хранилище личных документов и заметок с защитой AES-256-GCM и scrypt.',
          en: 'AES-256-GCM & scrypt encrypted personal vault for private documents, wills, and emergency records.',
        },
        locale
      )}
      canonicalPath="/ziyo/vault"
      onNavigatePath={onNavigatePath}
      onRefresh={() => void load()}
      loading={loading}
    >
      <div className="p-4 rounded-xl border border-[#064E3B]/15 dark:border-[#10B981]/25 bg-[#064E3B]/[0.04] dark:bg-[#10B981]/[0.06] flex items-start gap-3 text-xs text-[#0B1B16] dark:text-[#DCE6E2]">
        <ShieldCheck className="w-4 h-4 text-[#064E3B] dark:text-[#10B981] shrink-0 mt-0.5" />
        <span>
          {pickZiyoText(
            {
              'uz-Latn': 'Maxfiylik kafolati: maxfiy kalitingiz hech qachon ochiq koʻrinishda saqlanmaydi. Har bir yozuv alohida tasodifiy salt va IV bilan AES-256-GCM shifrlanadi; maʼmuriyat ham yozuvlaringizni oʻqiy olmaydi.',
              ru: 'Гарантия приватности: ваш ключ не хранится в открытом виде. Каждая запись шифруется AES-256-GCM с уникальными salt и IV.',
              en: 'Zero-plaintext guarantee: your passphrase is never stored in plaintext. Each record is encrypted with unique random salt/IV via AES-256-GCM; even admins cannot decrypt it.',
            },
            locale
          )}
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-sm text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {!initialized && !loading ? (
        <form
          onSubmit={handleInit}
          className="max-w-lg p-6 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-white dark:bg-[#0D1A15] space-y-4"
        >
          <div className="flex items-center gap-2 text-base font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
            <KeyRound className="w-5 h-5 text-[#064E3B] dark:text-[#10B981]" />
            <span>
              {pickZiyoText({ 'uz-Latn': 'Shaxsiy ombor maxfiy kalitini yarating', ru: 'Создайте мастер-ключ хранилища', en: 'Create Vault Master Passphrase' }, locale)}
            </span>
          </div>
          <input
            type="password"
            required
            minLength={6}
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Maxfiy kalit (kamida 6 belgi)', ru: 'Мастер-ключ (мин. 6 символов)', en: 'Passphrase (min 6 chars)' }, locale)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassphrase}
            onChange={(e) => setConfirmPassphrase(e.target.value)}
            placeholder={pickZiyoText({ 'uz-Latn': 'Maxfiy kalitni tasdiqlang', ru: 'Повторите мастер-ключ', en: 'Confirm passphrase' }, locale)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-sm font-semibold cursor-pointer"
          >
            {pickZiyoText({ 'uz-Latn': 'Omborni faollashtirish', ru: 'Активировать сейф', en: 'Initialize Encrypted Vault' }, locale)}
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Session Passphrase + Encrypt New Record */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-2">
              <label className="text-xs font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#C8A85E]" />
                <span>{pickZiyoText({ 'uz-Latn': 'Sessiya maxfiy kaliti (faqat xotirada)', ru: 'Ключ сессии (только в памяти)', en: 'Session Passphrase (in-memory only)' }, locale)}</span>
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              />
            </div>

            <form
              onSubmit={handleAddItem}
              className="p-5 rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3"
            >
              <h2 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
                <span>{pickZiyoText({ 'uz-Latn': 'Yangi shifrlangan yozuv', ru: 'Новая зашифрованная запись', en: 'Encrypt New Record' }, locale)}</span>
              </h2>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultCategory)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-xs text-[#0B1B16] dark:text-[#F7F5F0]"
              >
                <option value="document">Shaxsiy hujjat</option>
                <option value="wasiyat">Vasiyatnoma / Omonat</option>
                <option value="financial_note">Moliyaviy eslatma</option>
                <option value="family_record">Oilaviy yozuv</option>
                <option value="emergency">Favqulodda aloqa</option>
              </select>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={pickZiyoText({ 'uz-Latn': 'Yozuv nomi...', ru: 'Название записи...', en: 'Record label...' }, locale)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              />
              <textarea
                rows={4}
                required
                value={secretContent}
                onChange={(e) => setSecretContent(e.target.value)}
                placeholder={pickZiyoText({ 'uz-Latn': 'Shifrlanadigan maxfiy matn...', ru: 'Секретный текст для шифрования...', en: 'Confidential content to encrypt...' }, locale)}
                className="w-full px-3 py-2 rounded-lg border border-[#064E3B]/15 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#F7F5F0]"
              />
              <button
                type="submit"
                disabled={submitting || !passphrase}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                {pickZiyoText({ 'uz-Latn': 'AES-256-GCM bilan shifrlash', ru: 'Зашифровать AES-256-GCM', en: 'Encrypt & Store' }, locale)}
              </button>
            </form>
          </div>

          {/* Right: Encrypted Records + Decrypted Viewer */}
          <div className="lg:col-span-7 space-y-4">
            {unlockedItem && (
              <div className="p-5 rounded-xl border border-[#064E3B] dark:border-[#10B981] bg-white dark:bg-[#0D1A15] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0]">
                    <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{unlockedItem.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUnlockedItem(null)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5F736C] hover:text-[#0B1B16] dark:hover:text-white cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{pickZiyoText({ 'uz-Latn': 'Yopish', ru: 'Скрыть', en: 'Lock View' }, locale)}</span>
                  </button>
                </div>
                <pre className="p-3.5 rounded-lg bg-[#F7F5F0] dark:bg-[#071410] text-sm text-[#0B1B16] dark:text-[#E5ECE9] whitespace-pre-wrap break-words font-sans">
                  {unlockedItem.secretContent}
                </pre>
              </div>
            )}

            <div className="rounded-xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0D1A15] overflow-hidden">
              <div className="p-4 border-b border-[#064E3B]/10 dark:border-white/10 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0B1B16] dark:text-[#F7F5F0] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#064E3B] dark:text-[#10B981]" />
                  <span>{pickZiyoText({ 'uz-Latn': 'Shifrlangan yozuvlarim', ru: 'Мои зашифрованные записи', en: 'Encrypted Records' }, locale)}</span>
                </h2>
                <span className="text-xs text-[#5F736C] dark:text-[#8EA39B] tabular-nums">{items.length}</span>
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Lock className="w-7 h-7 mx-auto text-[#5F736C]" />
                  <p className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0]">
                    {pickZiyoText({ 'uz-Latn': 'Ombor boʻsh', ru: 'Хранилище пусто', en: 'Vault is empty' }, locale)}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
                  {items.map((item) => (
                    <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#0B1B16] dark:text-[#F7F5F0] truncate">{item.title}</div>
                        <div className="text-xs text-[#5F736C] dark:text-[#8EA39B] flex items-center gap-2 tabular-nums">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.encryptionAlgorithm.toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.sizeBytes} B</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleDecrypt(item.id)}
                          className="min-h-[34px] px-3 py-1 rounded-lg border border-[#064E3B]/20 dark:border-white/15 text-xs font-medium text-[#064E3B] dark:text-[#10B981] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{pickZiyoText({ 'uz-Latn': 'Ochish', ru: 'Открыть', en: 'Decrypt' }, locale)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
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
        </div>
      )}
    </ZiyoModuleShell>
  );
};
