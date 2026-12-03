import React, { useState } from 'react';
import { Download, X, Smartphone, Share, PlusSquare, CheckCircle2, Monitor } from 'lucide-react';
import { usePWAInstall } from '../../../hooks/usePWAInstall';

const DISMISS_UNTIL_KEY = 'asaka_ziyo_pwa_install_card_dismissed_until_v1';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7-day non-intrusive cooldown

interface PwaInstallCardProps {
  forceOpen?: boolean;
  onDismiss?: () => void;
}

export const PwaInstallCard: React.FC<PwaInstallCardProps> = ({ forceOpen = false, onDismiss }) => {
  const {
    isInstallable,
    isInstalled,
    isStandalone,
    isIOS,
    isAndroid,
    promptInstall,
  } = usePWAInstall();

  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (forceOpen) return false;
    if (typeof window === 'undefined') return true;
    try {
      const until = Number(window.localStorage.getItem(DISMISS_UNTIL_KEY) || 0);
      return until > Date.now();
    } catch {
      return false;
    }
  });
  const [installing, setInstalling] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installedNow, setInstalledNow] = useState(false);

  // Never show when already installed / running in standalone PWA mode (unless explicitly forced open)
  if ((isInstalled || isStandalone) && !forceOpen) return null;
  if (dismissed && !forceOpen) return null;

  const handleCooldownDismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_UNTIL_KEY, String(Date.now() + COOLDOWN_MS));
    } catch {
      // ignore
    }
    setDismissed(true);
    onDismiss?.();
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      const accepted = await promptInstall();
      setInstalling(false);
      if (accepted) {
        setInstalledNow(true);
        window.setTimeout(() => {
          setDismissed(true);
          onDismiss?.();
        }, 1800);
        return;
      }
      return;
    }
    // Honest platform-specific guidance when native prompt isn't supported (e.g., iOS Safari or already dismissed browser banner)
    setShowManualGuide(true);
  };

  return (
    <div
      className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-[400px] z-[70] animate-fade-in"
      role="region"
      aria-label="ASAKA ZIYO ilovasini oʻrnatish taklifi"
    >
      <div className="rounded-3xl bg-white dark:bg-[#0E1A15] border border-[#064E3B]/15 dark:border-[#C8A85E]/30 shadow-[0_20px_60px_rgba(6,78,59,0.22)] dark:shadow-[0_24px_70px_rgba(0,0,0,0.7)] p-5 text-[#091813] dark:text-[#F7F4EC]">
        <div className="flex items-start gap-3.5">
          <img
            src="/pwa-192x192.png"
            alt="ASAKA ZIYO"
            className="w-12 h-12 rounded-2xl object-cover border border-[#C8A85E]/40 shrink-0 shadow-sm"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold leading-snug text-[#091813] dark:text-[#F7F4EC]">
                ASAKA ZIYO’ni qurilmangizga oʻrnating
              </h3>
              <button
                type="button"
                onClick={handleCooldownDismiss}
                aria-label="Yopish"
                className="p-1 rounded-lg text-[#587068] hover:text-[#091813] dark:text-[#9CAFA7] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#587068] dark:text-[#9CAFA7] leading-relaxed">
              Tezkor kirish, qulay foydalanish va offline imkoniyatlar — toʻliq ilova tajribasi.
            </p>
          </div>
        </div>

        {installedNow ? (
          <div className="mt-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>ASAKA ZIYO muvaffaqiyatli oʻrnatildi!</span>
          </div>
        ) : showManualGuide ? (
          <div className="mt-4 p-3.5 rounded-2xl bg-[#F4F7F5] dark:bg-[#13241D] border border-[#064E3B]/12 dark:border-white/10 space-y-2 text-xs text-[#374B44] dark:text-[#C4D3CC]">
            {isIOS ? (
              <>
                <p className="font-bold text-[#091813] dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#34D399]" />
                  iPhone / iPad (Safari):
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li className="inline-flex items-center gap-1">
                    Pastki paneldan <Share className="w-3.5 h-3.5 inline text-[#064E3B] dark:text-[#34D399]" /> <strong>Ulashish (Share)</strong> tugmasini bosing.
                  </li>
                  <li className="inline-flex items-center gap-1">
                    <PlusSquare className="w-3.5 h-3.5 inline text-[#064E3B] dark:text-[#34D399]" /> <strong>«Bosh ekranga qoʻshish» (Add to Home Screen)</strong> bandini tanlang.
                  </li>
                  <li>Yuqoridan <strong>«Qoʻshish» (Add)</strong> tugmasini bosing.</li>
                </ol>
              </>
            ) : isAndroid ? (
              <>
                <p className="font-bold text-[#091813] dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#34D399]" />
                  Android Chrome:
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Brauzer yuqori oʻng burchagidagi <strong>⋮ (Menyu)</strong> tugmasini bosing.</li>
                  <li><strong>«Ilovani oʻrnatish»</strong> yoki <strong>«Bosh ekranga qoʻshish»</strong> tugmasini tanlang.</li>
                </ol>
              </>
            ) : (
              <>
                <p className="font-bold text-[#091813] dark:text-white flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#34D399]" />
                  Desktop (Chrome / Edge):
                </p>
                <p>
                  Manzil satrining oʻng burchagidagi <strong>«Oʻrnatish» (Install ASAKA ZIYO)</strong> belgisini bosing.
                </p>
              </>
            )}
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={handleCooldownDismiss}
                className="px-3 py-1.5 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
              >
                Tushunarli
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstallClick()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#064E3B] hover:bg-[#053D2E] text-white text-xs font-bold tracking-wide shadow-sm transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{installing ? 'Oʻrnatilmoqda...' : 'OʻRNATISH'}</span>
            </button>
            <button
              type="button"
              onClick={handleCooldownDismiss}
              className="px-4 py-2.5 rounded-2xl border border-[#064E3B]/15 dark:border-white/10 text-xs font-semibold text-[#587068] dark:text-[#9CAFA7] hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
            >
              Keyinroq
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
