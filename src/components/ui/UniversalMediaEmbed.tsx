import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  detectSocialUrlStatic,
  inferDefaultAspectRatio,
  MediaAspectRatio,
  SocialMediaContentType,
  SocialMediaPlatform,
} from '../../services/socialMediaPostsHelper';

export interface UniversalMediaEmbedProps {
  platform?: SocialMediaPlatform;
  contentType?: SocialMediaContentType;
  aspectRatio?: MediaAspectRatio;
  originalUrl?: string;
  embedUrl?: string;
  mediaUrl?: string;
  previewImage?: string;
  title?: string;
  externalAvailability?: 'active' | 'unavailable_or_private' | 'unchecked';
  availabilityMessage?: string;
  compact?: boolean;
  className?: string;
}

declare global {
  interface Window {
    instgrm?: {
      Embeds?: {
        process: () => void;
      };
    };
  }
}

let instagramScriptPromise: Promise<void> | null = null;

function ensureInstagramEmbedScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.instgrm?.Embeds?.process) return Promise.resolve();
  if (instagramScriptPromise) return instagramScriptPromise;

  instagramScriptPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-asaka-ig-embed="true"], script[src*="instagram.com/embed.js"]'
    );
    if (existing) {
      if (window.instgrm?.Embeds?.process) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => resolve(), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://www.instagram.com/embed.js';
    script.async = true;
    script.defer = true;
    script.dataset.asakaIgEmbed = 'true';
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.body.appendChild(script);
  });

  return instagramScriptPromise;
}

function getContainerClass(ratio: MediaAspectRatio, compact?: boolean): string {
  if (ratio === '9:16') {
    return compact
      ? 'w-full max-w-[300px] mx-auto aspect-[9/16]'
      : 'w-full max-w-[380px] mx-auto aspect-[9/16]';
  }
  if (ratio === '1:1') {
    return compact
      ? 'w-full max-w-[440px] mx-auto aspect-square'
      : 'w-full max-w-[540px] mx-auto aspect-square';
  }
  return 'w-full aspect-video';
}

/* ============================================================================
 * 1. YOUTUBE RENDERER (Video, Shorts 9:16, Playlist, Privacy-enhanced + fallback)
 * ============================================================================ */
const YouTubeEmbedRenderer: React.FC<{
  embedUrl?: string;
  originalUrl: string;
  ratio: MediaAspectRatio;
  title: string;
  unavailable?: boolean;
  availabilityMessage?: string;
  compact?: boolean;
}> = ({ embedUrl, originalUrl, ratio, title, unavailable, availabilityMessage, compact }) => {
  const [useStandardDomain, setUseStandardDomain] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const effectiveSrc = useMemo(() => {
    if (!embedUrl) return '';
    if (useStandardDomain) {
      return embedUrl.replace('www.youtube-nocookie.com', 'www.youtube.com');
    }
    return embedUrl;
  }, [embedUrl, useStandardDomain]);

  if (unavailable || !effectiveSrc) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC]">
            YouTube kontentini embed qilib boʻlmadi
          </p>
          <p className="text-xs text-[#4A625A] dark:text-[#9BB0A8]">
            {availabilityMessage ||
              'Video maxfiy (private), oʻchirilgan yoki muallif tomonidan tashqi saytlarda koʻrsatish cheklangan boʻlishi mumkin.'}
          </p>
        </div>
        {originalUrl && (
          <a
            href={originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>YouTubeʼda ochish</span>
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-2xl overflow-hidden bg-black border border-[#064E3B]/15 dark:border-white/10 shadow-sm ${getContainerClass(
          ratio,
          compact
        )}`}
      >
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#06110E] text-[#9BB0A8] gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-[#C8A85E]" />
            <span>YouTube pleyer yuklanmoqda...</span>
          </div>
        )}
        <iframe
          key={effectiveSrc}
          src={effectiveSrc}
          title={title}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#587068] dark:text-[#9CAFA7]">
        <span>
          {useStandardDomain ? 'YouTube standart pleyeri' : 'YouTube Privacy-Enhanced (nocookie) pleyeri'}
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setLoaded(false);
              setUseStandardDomain((v) => !v);
            }}
            className="font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
          >
            {useStandardDomain ? 'Privacy rejimga qaytish' : 'Video ochilmasa: standart pleyer'}
          </button>
          {originalUrl && (
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:underline"
            >
              <span>YouTube</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. FACEBOOK RENDERER (Video, Reels, Public Post + privacy notice fallback)
 * ============================================================================ */
const FacebookEmbedRenderer: React.FC<{
  embedUrl?: string;
  originalUrl: string;
  contentType: SocialMediaContentType;
  ratio: MediaAspectRatio;
  title: string;
  compact?: boolean;
}> = ({ embedUrl, originalUrl, contentType, ratio, title, compact }) => {
  const [loaded, setLoaded] = useState(false);

  const isVideoLike = contentType === 'video' || contentType === 'reel';
  const containerClass = isVideoLike
    ? getContainerClass(ratio, compact)
    : 'w-full max-w-[540px] mx-auto min-h-[420px]';

  if (!embedUrl) {
    return (
      <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-6 text-center space-y-3">
        <Film className="w-8 h-8 text-blue-500 mx-auto" />
        <p className="text-xs text-[#4A625A] dark:text-[#9BB0A8]">
          Ushbu Facebook kontenti maxfiylik cheklovi sababli faqat asl platformada ochiladi.
        </p>
        <a
          href={originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Facebookʼda koʻrish</span>
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-2xl overflow-hidden bg-white dark:bg-[#0D1A16] border border-[#064E3B]/15 dark:border-white/10 shadow-sm ${containerClass}`}
      >
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#091512] text-[#9BB0A8] gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
            <span>Facebook pleyer yuklanmoqda...</span>
          </div>
        )}
        <iframe
          src={embedUrl}
          title={title}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 w-full h-full border-0"
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#587068] dark:text-[#9CAFA7]">
        <span>Agar Facebook post maxfiy (Private) boʻlsa, uni asl sahifada koʻrishingiz mumkin.</span>
        <a
          href={originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
        >
          <span>Facebookʼda ochish</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. INSTAGRAM RENDERER (Official embed.js singleton + SPA re-process + iframe fallback)
 * ============================================================================ */
const InstagramEmbedRenderer: React.FC<{
  embedUrl?: string;
  originalUrl: string;
  ratio: MediaAspectRatio;
  title: string;
  compact?: boolean;
}> = ({ embedUrl, originalUrl, ratio, title, compact }) => {
  const [mode, setMode] = useState<'iframe' | 'blockquote'>('iframe');
  const [loaded, setLoaded] = useState(false);
  const blockquoteRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mode !== 'blockquote') return;
    let active = true;
    void ensureInstagramEmbedScript().then(() => {
      if (active && window.instgrm?.Embeds?.process) {
        try {
          window.instgrm.Embeds.process();
        } catch {
          // ignore
        }
      }
    });
    return () => {
      active = false;
    };
  }, [mode, originalUrl]);

  const containerClass =
    ratio === '9:16'
      ? compact
        ? 'w-full max-w-[330px] mx-auto min-h-[540px]'
        : 'w-full max-w-[390px] mx-auto min-h-[620px]'
      : 'w-full max-w-[460px] mx-auto min-h-[520px]';

  return (
    <div className="space-y-2">
      {mode === 'iframe' && embedUrl ? (
        <div
          className={`relative rounded-2xl overflow-hidden bg-white dark:bg-[#0D1A16] border border-[#064E3B]/15 dark:border-white/10 shadow-sm ${containerClass}`}
        >
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#091512] text-[#9BB0A8] gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-pink-400" />
              <span>Instagram kontenti yuklanmoqda...</span>
            </div>
          )}
          <iframe
            src={embedUrl}
            title={title}
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 w-full h-full border-0 bg-white"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      ) : (
        <div
          ref={blockquoteRef}
          className="w-full max-w-[460px] mx-auto rounded-2xl overflow-hidden bg-white p-2 border border-[#064E3B]/15"
        >
          <blockquote
            className="instagram-media"
            data-instgrm-captioned=""
            data-instgrm-permalink={originalUrl}
            data-instgrm-version="14"
            style={{ width: '100%', minWidth: 280, margin: '0 auto' }}
          >
            <a href={originalUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-pink-600 underline">
              Instagram postini ochish
            </a>
          </blockquote>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#587068] dark:text-[#9CAFA7]">
        <span>Yopiq akkaunt yoki cheklangan Reels uchun asl havoladan foydalaning.</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setLoaded(false);
              setMode((m) => (m === 'iframe' ? 'blockquote' : 'iframe'));
            }}
            className="font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline cursor-pointer"
          >
            {mode === 'iframe' ? 'Rasmiy Embed.js rejimida ochish' : 'Iframe pleyerga qaytish'}
          </button>
          <a
            href={originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-pink-600 dark:text-pink-400 hover:underline"
          >
            <span>Instagram</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. TIKTOK RENDERER (Official vertical embed v2 + fallback)
 * ============================================================================ */
const TikTokEmbedRenderer: React.FC<{
  embedUrl?: string;
  originalUrl: string;
  title: string;
  compact?: boolean;
}> = ({ embedUrl, originalUrl, title, compact }) => {
  const [loaded, setLoaded] = useState(false);

  if (!embedUrl) {
    return (
      <div className="rounded-2xl border border-[#064E3B]/15 dark:border-white/10 bg-[#0B1713] p-6 text-center space-y-3 text-white">
        <Film className="w-8 h-8 text-[#C8A85E] mx-auto" />
        <p className="text-xs text-[#9BB0A8]">
          Qisqa TikTok havolasi uchun pleyer toʻgʻridan-toʻgʻri TikTok ilovasida ochiladi.
        </p>
        <a
          href={originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs font-bold"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>TikTokʼda koʻrish</span>
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-2xl overflow-hidden bg-black border border-[#064E3B]/15 dark:border-white/10 shadow-sm ${getContainerClass(
          '9:16',
          compact
        )}`}
      >
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-black text-[#9BB0A8] gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-[#C8A85E]" />
            <span>TikTok pleyer yuklanmoqda...</span>
          </div>
        )}
        <iframe
          src={embedUrl}
          title={title}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 w-full h-full border-0"
          allow="encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
      <div className="flex items-center justify-end px-1 text-[11px]">
        <a
          href={originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[#064E3B] dark:text-[#C8A85E] hover:underline"
        >
          <span>TikTokʼda ochish</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. DIRECT HTML5 MP4 VIDEO & DIRECT IMAGE RENDERERS
 * ============================================================================ */
const DirectVideoPlayer: React.FC<{
  src: string;
  poster?: string;
  ratio: MediaAspectRatio;
  title: string;
  compact?: boolean;
}> = ({ src, poster, ratio, title, compact }) => {
  const [hasError, setHasError] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  if (hasError) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC]">
            Video faylni ijro etib boʻlmadi
          </p>
          <p className="text-xs text-[#4A625A] dark:text-[#9BB0A8]">
            Internet aloqasini tekshiring yoki video fayl manzili toʻgʻriligiga ishonch hosil qiling.
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setHasError(false);
              setRetryKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Qayta urinish</span>
          </button>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#064E3B]/20 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Faylni ochish</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-black border border-[#064E3B]/15 dark:border-white/10 shadow-sm ${getContainerClass(
        ratio,
        compact
      )}`}
    >
      {isBuffering && (
        <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C8A85E]" />
          <span>Yuklanmoqda...</span>
        </div>
      )}
      <video
        key={`${src}-${retryKey}`}
        src={src}
        poster={poster}
        title={title}
        controls
        playsInline
        preload="metadata"
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => setIsBuffering(false)}
        onCanPlay={() => setIsBuffering(false)}
        onError={() => {
          setIsBuffering(false);
          setHasError(true);
        }}
        className="w-full h-full object-contain bg-black"
      />
    </div>
  );
};

const DirectImageViewer: React.FC<{
  src: string;
  title: string;
}> = ({ src, title }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="rounded-2xl border border-[#064E3B]/15 dark:border-white/10 bg-[#064E3B]/5 dark:bg-white/[0.03] p-8 text-center space-y-2">
        <ImageIcon className="w-8 h-8 text-[#587068] dark:text-[#9CAFA7] mx-auto" />
        <p className="text-xs text-[#587068] dark:text-[#9CAFA7]">Rasmni yuklab boʻlmadi.</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl overflow-hidden border border-[#064E3B]/15 dark:border-white/10 bg-black/5 dark:bg-black/40">
      <img
        src={src}
        alt={title}
        onError={() => setFailed(true)}
        className="w-full max-h-[620px] object-contain mx-auto"
        loading="lazy"
      />
    </div>
  );
};

/* ============================================================================
 * UNIVERSAL MEDIA EMBED DISPATCHER
 * ============================================================================ */
export const UniversalMediaEmbed: React.FC<UniversalMediaEmbedProps> = ({
  platform,
  contentType,
  aspectRatio = 'auto',
  originalUrl = '',
  embedUrl,
  mediaUrl,
  previewImage,
  title = 'ASAKA ZIYO Media',
  externalAvailability,
  availabilityMessage,
  compact = false,
  className = '',
}) => {
  const resolved = useMemo(() => {
    const rawCandidate = originalUrl || mediaUrl || '';
    const detected = rawCandidate ? detectSocialUrlStatic(rawCandidate) : null;

    const finalPlatform: SocialMediaPlatform =
      platform && platform !== 'direct'
        ? platform
        : detected?.valid
        ? detected.platform
        : platform || 'direct';

    const finalContentType: SocialMediaContentType =
      contentType || (detected?.valid ? detected.contentType : 'video');

    const finalEmbedUrl = embedUrl || (detected?.valid ? detected.embedUrl : undefined);
    const finalOriginalUrl =
      (detected?.valid ? detected.normalizedUrl : originalUrl) || mediaUrl || '';
    const finalRatio: MediaAspectRatio =
      aspectRatio && aspectRatio !== 'auto'
        ? aspectRatio
        : inferDefaultAspectRatio(finalPlatform, finalContentType);

    return {
      platform: finalPlatform,
      contentType: finalContentType,
      embedUrl: finalEmbedUrl,
      originalUrl: finalOriginalUrl,
      mediaSrc: mediaUrl || (finalPlatform === 'direct' ? finalOriginalUrl : ''),
      ratio: finalRatio,
    };
  }, [platform, contentType, aspectRatio, originalUrl, embedUrl, mediaUrl]);

  return (
    <div className={`w-full max-w-full overflow-hidden ${className}`}>
      {resolved.platform === 'youtube' ? (
        <YouTubeEmbedRenderer
          embedUrl={resolved.embedUrl}
          originalUrl={resolved.originalUrl}
          ratio={resolved.ratio}
          title={title}
          unavailable={externalAvailability === 'unavailable_or_private'}
          availabilityMessage={availabilityMessage}
          compact={compact}
        />
      ) : resolved.platform === 'facebook' ? (
        <FacebookEmbedRenderer
          embedUrl={resolved.embedUrl}
          originalUrl={resolved.originalUrl}
          contentType={resolved.contentType}
          ratio={resolved.ratio}
          title={title}
          compact={compact}
        />
      ) : resolved.platform === 'instagram' ? (
        <InstagramEmbedRenderer
          embedUrl={resolved.embedUrl}
          originalUrl={resolved.originalUrl}
          ratio={resolved.ratio}
          title={title}
          compact={compact}
        />
      ) : resolved.platform === 'tiktok' ? (
        <TikTokEmbedRenderer
          embedUrl={resolved.embedUrl}
          originalUrl={resolved.originalUrl}
          title={title}
          compact={compact}
        />
      ) : resolved.contentType === 'photo' || resolved.contentType === 'carousel' ? (
        <DirectImageViewer src={resolved.mediaSrc || previewImage || ''} title={title} />
      ) : resolved.mediaSrc ? (
        <DirectVideoPlayer
          src={resolved.mediaSrc}
          poster={previewImage}
          ratio={resolved.ratio}
          title={title}
          compact={compact}
        />
      ) : (
        <div className="rounded-2xl border border-[#064E3B]/15 dark:border-white/10 p-6 text-center space-y-2">
          <Play className="w-7 h-7 text-[#587068] dark:text-[#9CAFA7] mx-auto" />
          <p className="text-xs text-[#587068] dark:text-[#9CAFA7]">
            Media manbasi koʻrsatilmagan.
          </p>
        </div>
      )}
    </div>
  );
};
