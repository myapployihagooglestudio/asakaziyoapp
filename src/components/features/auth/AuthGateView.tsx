import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Send,
  Eye,
  EyeOff,
  Lock,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  ArrowRight,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import {
  StoredUnifiedAuthSession,
  loginAsEmployee,
  startTelegramWebLogin,
  checkTelegramLoginStatus,
  authenticateMiniAppIfPresent,
  grantGuestGatePass,
} from '../../../utils/unifiedAuthClient';

interface AuthGateViewProps {
  onAuthenticated: (session: StoredUnifiedAuthSession) => void;
  onContinueAsGuest: () => void;
  onReplayIntro?: () => void;
}

type AuthMode = 'choose' | 'telegram' | 'employee' | 'reset_password';

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  onAuthenticated,
  onContinueAsGuest,
  onReplayIntro,
}) => {
  const [mode, setMode] = useState<AuthMode>('choose');

  // Employee login state
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [employeeError, setEmployeeError] = useState<string | null>(null);

  // Password reset state
  const [resetLoginId, setResetLoginId] = useState('');
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  // Telegram Web/PWA login state
  const [tgLoading, setTgLoading] = useState(false);
  const [tgToken, setTgToken] = useState<string | null>(null);
  const [tgDeepLink, setTgDeepLink] = useState<string | null>(null);
  const [tgBotUsername, setTgBotUsername] = useState<string>('AsakaZiyoBot');
  const [tgBotConfigured, setTgBotConfigured] = useState<boolean>(true);
  const [tgExpiresAt, setTgExpiresAt] = useState<number | null>(null);
  const [tgRemainingSec, setTgRemainingSec] = useState<number>(0);
  const [tgStatus, setTgStatus] = useState<'idle' | 'pending' | 'confirmed' | 'expired' | 'error'>('idle');
  const [tgError, setTgError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  // Auto-authenticate if running inside official Telegram Mini App with signed initData
  useEffect(() => {
    let active = true;
    void authenticateMiniAppIfPresent().then((session) => {
      if (active && session) {
        onAuthenticated(session);
      }
    });
    return () => {
      active = false;
    };
  }, [onAuthenticated]);

  // Countdown + smart bounded polling for Telegram login (stops on confirm/expiry/unmount, pauses when tab hidden)
  useEffect(() => {
    if (mode !== 'telegram' || !tgToken || tgStatus !== 'pending' || !tgExpiresAt) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const MAX_ATTEMPTS = 200; // hard upper bound (10 min at 3s interval)

    const tickCountdown = window.setInterval(() => {
      const rem = Math.max(0, Math.floor((tgExpiresAt - Date.now()) / 1000));
      setTgRemainingSec(rem);
      if (rem <= 0) {
        setTgStatus('expired');
      }
    }, 1000);

    const pollOnce = async () => {
      if (cancelled) return;
      if (document.hidden) {
        pollTimerRef.current = window.setTimeout(pollOnce, 3000);
        return;
      }
      if (Date.now() >= tgExpiresAt || attempts >= MAX_ATTEMPTS) {
        setTgStatus('expired');
        return;
      }
      attempts += 1;
      const res = await checkTelegramLoginStatus(tgToken);
      if (cancelled) return;
      if (res.ok && res.status === 'confirmed' && res.session) {
        setTgStatus('confirmed');
        onAuthenticated(res.session);
        return;
      }
      if (res.ok && (res.status === 'expired' || res.status === 'consumed')) {
        setTgStatus('expired');
        return;
      }
      pollTimerRef.current = window.setTimeout(pollOnce, 3000);
    };

    pollTimerRef.current = window.setTimeout(pollOnce, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(tickCountdown);
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, [mode, tgToken, tgStatus, tgExpiresAt, onAuthenticated]);

  const handleStartTelegramAuth = async () => {
    setMode('telegram');
    setTgLoading(true);
    setTgError(null);
    setTgStatus('idle');

    const res = await startTelegramWebLogin();
    setTgLoading(false);
    if (!res.ok || !res.token || !res.deepLink) {
      setTgStatus('error');
      setTgError(res.error || 'Telegram kirish sessiyasini boshlab boʻlmadi.');
      return;
    }

    setTgToken(res.token);
    setTgDeepLink(res.deepLink);
    setTgBotUsername(res.botUsername || 'AsakaZiyoBot');
    setTgBotConfigured(res.botConfigured !== false);
    const expMs = res.expiresAt ? new Date(res.expiresAt).getTime() : Date.now() + 600_000;
    setTgExpiresAt(expMs);
    setTgRemainingSec(Math.max(0, Math.floor((expMs - Date.now()) / 1000)));
    setTgStatus('pending');
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmployeeError(null);
    if (!loginId.trim() || !password) {
      setEmployeeError('Login va parolni toʻliq kiriting.');
      return;
    }
    setEmployeeLoading(true);
    const res = await loginAsEmployee(loginId.trim(), password);
    setEmployeeLoading(false);
    if (!res.ok || !res.session) {
      setEmployeeError(res.error || 'Login yoki parol notoʻgʻri.');
      return;
    }
    onAuthenticated(res.session);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetLoading(true);
    setResetMessage(null);
    try {
      const res = await fetch('/api/auth/employee/password-reset-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: resetLoginId.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      setResetMessage(
        json?.message ||
          'Parolni tiklash soʻrovi Super Admin paneliga yuborildi.'
      );
    } catch {
      setResetMessage('Soʻrov yuborishda tarmoq xatoligi yuz berdi.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleCopyDeepLink = async () => {
    if (!tgDeepLink) return;
    try {
      await navigator.clipboard.writeText(tgDeepLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#F8F7F4] dark:bg-[#060B09] text-[#091813] dark:text-[#F5F2EA]">
      <div className="w-full max-w-xl space-y-6">
        {/* Institutional Brand Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center">
            <img
              src="/images/asaka-ziyo-logo-seal.jpg"
              alt="ASAKA ZIYO"
              className="w-16 h-16 rounded-full object-cover border-2 border-[#C8A85E]/70 shadow-lg"
            />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#064E3B] dark:text-[#C8A85E]">
              ASAKA ZIYO · RASMIY KIRISH
            </p>
            <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-[#091813] dark:text-[#F7F4EC]">
              Tizimga xush kelibsiz
            </h1>
            <p className="mt-1.5 text-sm text-[#587068] dark:text-[#9CAFA7] max-w-md mx-auto">
              Barcha qurilmalarda yagona doimiy profil, Hifz yutuqlari, sevimlilar va media kontentlar sinxronizatsiyasi.
            </p>
          </div>
        </div>

        {/* Main Auth Surface */}
        <div className="rounded-3xl bg-white dark:bg-[#0D1713] border border-[#064E3B]/12 dark:border-white/10 shadow-[0_20px_60px_rgba(6,78,59,0.08)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.5)] p-6 sm:p-8">
          {mode === 'choose' && (
            <div className="space-y-4">
              {/* Option 1: Regular User via Telegram */}
              <button
                type="button"
                onClick={() => void handleStartTelegramAuth()}
                className="w-full text-left group p-5 rounded-2xl border-2 border-[#064E3B]/15 hover:border-[#064E3B] dark:border-white/10 dark:hover:border-[#34D399] bg-[#F8FAF9] dark:bg-[#11201A] transition-all cursor-pointer"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#0088CC]/15 text-[#0088CC] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                    <Send className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#091813] dark:text-[#F7F4EC]">
                        Foydalanuvchi sifatida kirish
                      </h2>
                      <ArrowRight className="w-4 h-4 text-[#064E3B] dark:text-[#34D399] group-hover:translate-x-1 transition-transform shrink-0" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#0088CC] dark:text-[#38BDF8]">
                      Telegram orqali tezkor va xavfsiz kirish
                    </p>
                    <p className="mt-1.5 text-xs text-[#587068] dark:text-[#9CAFA7] leading-relaxed">
                      Oddiy foydalanuvchilar uchun. Bir marta tasdiqlang — Web, PWA, Telegram Mini App va Botda bitta doimiy profil ishlaydi.
                    </p>
                  </div>
                </div>
              </button>

              {/* Option 2: Employee Login */}
              <button
                type="button"
                onClick={() => {
                  setEmployeeError(null);
                  setMode('employee');
                }}
                className="w-full text-left group p-5 rounded-2xl border border-[#064E3B]/15 hover:border-[#C8A85E] dark:border-white/10 dark:hover:border-[#C8A85E] bg-white dark:bg-[#0A1310] transition-all cursor-pointer"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#091813] dark:text-[#F7F4EC]">
                        Xodim sifatida kirish
                      </h2>
                      <ArrowRight className="w-4 h-4 text-[#587068] group-hover:text-[#C8A85E] group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                      Login va parol orqali (RBAC rollar bilan)
                    </p>
                    <p className="mt-1.5 text-xs text-[#587068] dark:text-[#9CAFA7] leading-relaxed">
                      ASAKA ZIYO xodimlari, muharrirlar, media menejerlar, moderatorlar va administratorlar uchun maxsus kirish.
                    </p>
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Telegram One-Time Auth Panel */}
          {mode === 'telegram' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#0088CC]/15 text-[#0088CC] flex items-center justify-center">
                    <Send className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">Telegram orqali kirish</h2>
                    <p className="text-xs text-[#587068] dark:text-[#9CAFA7]">
                      Rasmiy @{tgBotUsername} bot orqali bir martalik tasdiqlash
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('choose')}
                  className="text-xs font-semibold text-[#587068] hover:text-[#091813] dark:text-[#9CAFA7] dark:hover:text-white cursor-pointer"
                >
                  Orqaga
                </button>
              </div>

              {tgLoading && (
                <div className="py-10 flex flex-col items-center gap-3 text-center">
                  <RefreshCw className="w-7 h-7 text-[#064E3B] dark:text-[#34D399] animate-spin" />
                  <p className="text-sm text-[#587068] dark:text-[#9CAFA7]">
                    Xavfsiz bir martalik kirish havolasi yaratilmoqda...
                  </p>
                </div>
              )}

              {!tgLoading && tgStatus === 'pending' && tgDeepLink && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#F4F7F5] dark:bg-[#11201A] border border-[#064E3B]/15 dark:border-white/10 space-y-2.5 text-sm">
                    <p className="font-semibold text-[#091813] dark:text-[#F7F4EC]">
                      Qanday tasdiqlanadi:
                    </p>
                    <ol className="list-decimal list-inside space-y-1.5 text-xs text-[#41574F] dark:text-[#B4C5BD]">
                      <li>Quyidagi «Telegram’da ochish» tugmasini bosing.</li>
                      <li>Rasmiy <strong>@{tgBotUsername}</strong> botida <strong>Start / Boshlash</strong> tugmasini bosing.</li>
                      <li>Tasdiqlangach, ushbu sahifa avtomatik ravishda ASAKA ZIYO profilingizni ochadi.</li>
                    </ol>
                  </div>

                  {!tgBotConfigured && (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Eslatma: Server muhitida <code>TELEGRAM_BOT_TOKEN</code> ulanmagan. Real Telegram bot tasdiqlashi uchun bot tokeni faollashtirilgan boʻlishi kerak.
                      </span>
                    </div>
                  )}

                  <a
                    href={tgDeepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-[#0088CC] hover:bg-[#0077B5] text-white text-sm font-bold shadow-md transition"
                  >
                    <Send className="w-4 h-4" />
                    <span>Telegram’da ochish (@{tgBotUsername})</span>
                    <ExternalLink className="w-4 h-4 opacity-80" />
                  </a>

                  <div className="flex items-center justify-between gap-3 pt-1 text-xs">
                    <span className="inline-flex items-center gap-2 text-[#064E3B] dark:text-[#34D399] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      Tasdiqlash kutilmoqda · {formatCountdown(tgRemainingSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyDeepLink()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#064E3B]/15 dark:border-white/10 text-[#41574F] dark:text-[#B4C5BD] hover:bg-black/5 dark:hover:bg-white/5 font-medium cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'Nusxalandi' : 'Havolani nusxalash'}</span>
                    </button>
                  </div>
                </div>
              )}

              {!tgLoading && (tgStatus === 'expired' || tgStatus === 'error') && (
                <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-center space-y-3">
                  <AlertCircle className="w-7 h-7 text-rose-600 dark:text-rose-400 mx-auto" />
                  <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                    {tgStatus === 'expired'
                      ? 'Bir martalik kirish havolasining muddati tugadi.'
                      : tgError || 'Kirish jarayonida xatolik yuz berdi.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleStartTelegramAuth()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Yangi havola olish</span>
                  </button>
                </div>
              )}

              {tgStatus === 'confirmed' && (
                <div className="py-6 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-[#10B981] mx-auto" />
                  <p className="text-sm font-bold">Kirish tasdiqlandi! Bosh sahifa ochilmoqda...</p>
                </div>
              )}
            </div>
          )}

          {/* Employee Login Form */}
          {mode === 'employee' && (
            <form onSubmit={handleEmployeeSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] flex items-center justify-center">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">Xodim sifatida kirish</h2>
                    <p className="text-xs text-[#587068] dark:text-[#9CAFA7]">
                      Shaxsiy xodim login va parolingizni kiriting
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('choose')}
                  className="text-xs font-semibold text-[#587068] hover:text-[#091813] dark:text-[#9CAFA7] dark:hover:text-white cursor-pointer"
                >
                  Orqaga
                </button>
              </div>

              {employeeError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{employeeError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="emp-login" className="block text-xs font-semibold text-[#41574F] dark:text-[#B4C5BD]">
                  Xodim logini yoki email
                </label>
                <input
                  id="emp-login"
                  type="text"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Masalan: muharrir01"
                  className="w-full px-4 py-3 rounded-xl bg-[#F8FAF9] dark:bg-[#09110E] border border-[#064E3B]/15 dark:border-white/10 text-sm focus:outline-none focus:border-[#064E3B] dark:focus:border-[#34D399]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emp-pass" className="block text-xs font-semibold text-[#41574F] dark:text-[#B4C5BD]">
                  Parol
                </label>
                <div className="relative">
                  <input
                    id="emp-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-4 pr-11 py-3 rounded-xl bg-[#F8FAF9] dark:bg-[#09110E] border border-[#064E3B]/15 dark:border-white/10 text-sm focus:outline-none focus:border-[#064E3B] dark:focus:border-[#34D399]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Parolni yashirish' : 'Parolni koʻrsatish'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#587068] hover:text-[#091813] dark:text-[#9CAFA7] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <span className="inline-flex items-center gap-1.5 text-[#587068] dark:text-[#9CAFA7]">
                  <Lock className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#34D399]" />
                  Huquqlar rolingiz boʻyicha beriladi
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setResetLoginId(loginId);
                    setResetMessage(null);
                    setMode('reset_password');
                  }}
                  className="font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
                >
                  Parolni unutdingizmi?
                </button>
              </div>

              <button
                type="submit"
                disabled={employeeLoading}
                className="w-full py-3.5 rounded-2xl bg-[#064E3B] hover:bg-[#053D2E] disabled:opacity-60 text-white text-sm font-bold shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {employeeLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Tekshirilmoqda...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Xodim profiliga kirish</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Password Reset Request Panel */}
          {mode === 'reset_password' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
                  <h2 className="text-base font-bold">Parolni tiklash soʻrovi</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('employee')}
                  className="text-xs font-semibold text-[#587068] hover:text-[#091813] dark:text-[#9CAFA7] cursor-pointer"
                >
                  Orqaga
                </button>
              </div>

              <p className="text-xs text-[#587068] dark:text-[#9CAFA7] leading-relaxed">
                Xavfsizlik sababli xodim parollari Super Admin tasdigʻi orqali yangilanadi. Loginingizni yuboring — soʻrov darhol qayd etiladi.
              </p>

              <input
                type="text"
                value={resetLoginId}
                onChange={(e) => setResetLoginId(e.target.value)}
                placeholder="Xodim logini"
                required
                className="w-full px-4 py-3 rounded-xl bg-[#F8FAF9] dark:bg-[#09110E] border border-[#064E3B]/15 dark:border-white/10 text-sm focus:outline-none focus:border-[#064E3B]"
              />

              {resetMessage && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-900 dark:text-emerald-200">
                  {resetMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={resetLoading}
                className="w-full py-3 rounded-2xl bg-[#064E3B] text-white text-sm font-bold cursor-pointer"
              >
                {resetLoading ? 'Yuborilmoqda...' : 'Tiklash soʻrovini yuborish'}
              </button>
            </form>
          )}
        </div>

        {/* Footer subtle actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-xs text-[#587068] dark:text-[#9CAFA7]">
          <button
            type="button"
            onClick={() => {
              grantGuestGatePass();
              onContinueAsGuest();
            }}
            className="hover:text-[#064E3B] dark:hover:text-[#34D399] font-medium underline underline-offset-4 cursor-pointer"
          >
            Mehmon sifatida davom etish
          </button>
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-1.5 hover:text-[#064E3B] dark:hover:text-[#C8A85E] font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Kirish videosini qayta koʻrish</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
