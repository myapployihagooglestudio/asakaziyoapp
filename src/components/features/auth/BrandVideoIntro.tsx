import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, SkipForward } from 'lucide-react';
import { BrandIntroClientConfig } from '../../../utils/unifiedAuthClient';

interface BrandVideoIntroProps {
  config: BrandIntroClientConfig;
  onComplete: () => void;
}

export const BrandVideoIntro: React.FC<BrandVideoIntroProps> = ({ config, onComplete }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 320);
  };

  useEffect(() => {
    // Respect prefers-reduced-motion: show clean static brand crest briefly then transition
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced) {
      setHasError(true);
      const t = window.setTimeout(finishIntro, 1200);
      return () => window.clearTimeout(t);
    }

    // Hard safety guard so intro can NEVER hang indefinitely even on slow networks
    const maxWaitMs = Math.max(8500, (config.durationSec || 6) * 1000 + 3500);
    const guardTimer = window.setTimeout(finishIntro, maxWaitMs);

    const v = videoRef.current;
    if (v) {
      v.muted = true;
      v.playsInline = true;
      const playPromise = v.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If browser blocks autoplay even muted, cleanly switch to static logo fallback
          setHasError(true);
          window.setTimeout(finishIntro, 1800);
        });
      }
    }

    return () => window.clearTimeout(guardTimer);
  }, [config.videoUrl, config.durationSec]);

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !isMuted;
    v.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      void v.play().catch(() => {});
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#020705] text-[#F7F4EC] transition-opacity duration-300 select-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #07261C 0%, #03110C 52%, #010504 100%)',
      }}
      role="dialog"
      aria-label="ASAKA ZIYO kirish videosi"
    >
      {/* Top subtle controls (Audio toggle + Skip) */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-2">
        {!hasError && (
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Ovozni yoqish' : 'Ovozni oʻchirish'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/45 hover:bg-black/65 border border-[#C8A85E]/30 text-xs font-medium text-[#F5EFE0] backdrop-blur-md transition cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-[#C8A85E]" /> : <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />}
            <span className="hidden sm:inline">{isMuted ? 'Ovozni yoqish' : 'Ovoz yoqilgan'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={finishIntro}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-black/45 hover:bg-black/65 border border-white/15 text-xs font-semibold text-[#F5EFE0] backdrop-blur-md transition cursor-pointer"
        >
          <span>Oʻtkazib yuborish</span>
          <SkipForward className="w-3.5 h-3.5 text-[#C8A85E]" />
        </button>
      </div>

      {/* Responsive aspect-locked stage (Zero stretching on desktop/tablet, clean fit on mobile) */}
      <div className="relative w-full h-full flex items-center justify-center p-0 sm:p-6">
        {!hasError ? (
          <div className="relative w-full h-full sm:w-auto sm:h-[88vh] sm:max-h-[820px] sm:aspect-[9/16] sm:rounded-3xl overflow-hidden sm:border sm:border-[#C8A85E]/25 sm:shadow-[0_24px_80px_rgba(0,0,0,0.7)] bg-[#020705] flex items-center justify-center">
            {/* Static brand logo underneath until first video frame decodes -> ZERO black/white flash */}
            {!videoReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#020705]">
                <img
                  src={config.fallbackLogoUrl || '/images/asaka-ziyo-logo-seal.jpg'}
                  alt="ASAKA ZIYO"
                  className="w-24 h-24 rounded-full object-cover border-2 border-[#C8A85E]/60 shadow-[0_0_40px_rgba(200,168,94,0.25)]"
                />
                <div className="text-center">
                  <p className="font-serif text-xl font-bold tracking-[0.16em] text-[#E6C77A]">
                    {config.titleUz || 'ASAKA ZIYO'}
                  </p>
                </div>
              </div>
            )}

            <video
              ref={videoRef}
              src={config.videoUrl}
              poster={config.fallbackLogoUrl || '/images/asaka-ziyo-logo-seal.jpg'}
              playsInline
              muted={isMuted}
              autoPlay
              preload="auto"
              onLoadedData={() => setVideoReady(true)}
              onPlaying={() => setVideoReady(true)}
              onEnded={finishIntro}
              onError={() => {
                setHasError(true);
                window.setTimeout(finishIntro, 1800);
              }}
              className={`w-full h-full object-contain transition-opacity duration-300 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        ) : (
          /* Graceful Static ASAKA ZIYO Brand Crest Fallback */
          <div className="flex flex-col items-center justify-center text-center px-6 space-y-5 animate-fade-in">
            <div className="relative">
              <div className="absolute -inset-4 rounded-full bg-[#C8A85E]/15 blur-2xl" />
              <img
                src={config.fallbackLogoUrl || '/images/asaka-ziyo-logo-seal.jpg'}
                alt="ASAKA ZIYO"
                className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full object-cover border-2 border-[#C8A85E]/70 shadow-2xl"
              />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[#E6C77A]">
                {config.titleUz || 'ASAKA ZIYO'}
              </h1>
              <p className="text-sm text-[#B7C7BF] max-w-xs mx-auto">
                {config.subtitleUz || 'Ilmiy-maʼrifiy islomiy raqamli platforma'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
