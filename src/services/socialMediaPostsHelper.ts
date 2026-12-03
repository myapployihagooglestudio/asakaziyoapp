/**
 * ASAKA ZIYO — Universal Social Media URL Parser, Per-Platform Resolver & Legal Download Policy
 *
 * Supports:
 * - YouTube (watch?v=, youtu.be/, /shorts/, /embed/, /live/, /playlist?list=)
 * - Facebook (public posts, videos, reels, fb.watch, /share/v|r|p/) + optional server-side Meta Graph oEmbed
 * - Instagram (public posts /p/, reels /reel|reels/, video /tv/) + optional server-side Meta Graph oEmbed
 * - TikTok (video URLs, vm.tiktok.com, vt.tiktok.com) + official TikTok oEmbed
 * - Direct MP4/WebM/Ogg videos and direct JPG/PNG/WebP/GIF images (including ASAKA ZIYO persistent storage)
 *
 * Security & Compliance:
 * 1. Strict SSRF protection: blocks localhost, loopback, private LAN, link-local, metadata IPs, and non-HTTP(S) schemes.
 * 2. Zero leaked secrets: any optional Meta Graph oEmbed token is read strictly server-side from process.env.
 * 3. Legal download policy: `downloadAllowed` is strictly true ONLY for direct admin-uploaded ASAKA ZIYO storage media.
 */

export type SocialMediaPlatform = 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'direct';

export type SocialMediaContentType =
  | 'post'
  | 'photo'
  | 'video'
  | 'reel'
  | 'short'
  | 'carousel'
  | 'playlist'
  | 'channel';

export type MediaAspectRatio = 'auto' | '16:9' | '9:16' | '1:1';

export type ExternalAvailabilityStatus = 'active' | 'unavailable_or_private' | 'unchecked';

export interface SocialMediaPost {
  id: string;
  slug: string;
  platform: SocialMediaPlatform;
  originalUrl: string;
  embedUrl?: string;
  contentType: SocialMediaContentType;
  aspectRatio?: MediaAspectRatio;
  title: string;
  description: string;
  previewImage: string;
  mediaAssetId?: string;
  mediaUrl?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  authorName: string;
  categorySlug: string;
  tags: string[];
  publishedAt: string;
  adminId: string;
  createdAt: string;
  updatedAt: string;
  status: 'draft' | 'scheduled' | 'published' | 'archived';
  displayOrder: number;
  downloadAllowed: boolean;
  externalAvailability: ExternalAvailabilityStatus;
  lastAvailabilityCheckAt?: string;
  availabilityMessage?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  views: number;
}

export interface ResolvedSocialUrlResult {
  ok: boolean;
  platform: SocialMediaPlatform;
  contentType: SocialMediaContentType;
  aspectRatio: MediaAspectRatio;
  normalizedUrl: string;
  embedUrl?: string;
  suggestedTitle?: string;
  suggestedDescription?: string;
  suggestedPreviewImage?: string;
  suggestedAuthor?: string;
  resolvedMetadata: boolean;
  allowManual: boolean;
  downloadAllowed: boolean;
  embedRestricted?: boolean;
  reason?: string;
}

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
  'instagr.am',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.watch',
  'fb.com',
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
]);

const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|m4v|mov)(\?.*)?$/i;
const DIRECT_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i;

function isPrivateOrForbiddenHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  ) {
    return true;
  }
  return false;
}

export function extractYouTubeVideoId(urlObj: URL): string | null {
  const host = urlObj.hostname.toLowerCase();
  const pathname = urlObj.pathname;

  if (host === 'youtu.be') {
    const id = pathname.replace(/^\/+/, '').split('/')[0];
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  const vParam = urlObj.searchParams.get('v');
  if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;

  const shortsMatch = pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
  if (shortsMatch) return shortsMatch[1];

  const embedMatch = pathname.match(/^\/(?:embed|live|v)\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];

  return null;
}

export function extractTikTokVideoId(urlObj: URL): string | null {
  const match = urlObj.pathname.match(/\/(?:video|photo)\/(\d{6,24})/i);
  return match ? match[1] : null;
}

export function inferDefaultAspectRatio(
  platform: SocialMediaPlatform,
  contentType: SocialMediaContentType
): MediaAspectRatio {
  if (contentType === 'short' || contentType === 'reel' || platform === 'tiktok') {
    return '9:16';
  }
  if (contentType === 'photo' || contentType === 'carousel' || (platform === 'instagram' && contentType === 'post')) {
    return '1:1';
  }
  return '16:9';
}

export function detectSocialUrlStatic(rawUrl: string): {
  valid: boolean;
  error?: string;
  platform: SocialMediaPlatform;
  contentType: SocialMediaContentType;
  aspectRatio: MediaAspectRatio;
  normalizedUrl: string;
  embedUrl?: string;
  youtubeVideoId?: string;
  youtubePlaylistId?: string;
  tiktokVideoId?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Havola (URL) kiritilishi shart.',
      platform: 'direct',
      contentType: 'post',
      aspectRatio: '16:9',
      normalizedUrl: '',
    };
  }

  // Allow ASAKA ZIYO internal persistent media URLs directly
  if (trimmed.startsWith('/api/editorial/media-stream/') || trimmed.startsWith('/uploads/')) {
    const isVideo = DIRECT_VIDEO_EXT_RE.test(trimmed) || !DIRECT_IMAGE_EXT_RE.test(trimmed);
    const ct: SocialMediaContentType = isVideo ? 'video' : 'photo';
    return {
      valid: true,
      platform: 'direct',
      contentType: ct,
      aspectRatio: ct === 'video' ? '16:9' : '1:1',
      normalizedUrl: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Notoʻgʻri URL formati. Toʻliq https:// havolasini kiriting.',
      platform: 'direct',
      contentType: 'post',
      aspectRatio: '16:9',
      normalizedUrl: trimmed,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'Faqat https:// yoki http:// havolalar qabul qilinadi.',
      platform: 'direct',
      contentType: 'post',
      aspectRatio: '16:9',
      normalizedUrl: trimmed,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrForbiddenHost(host)) {
    return {
      valid: false,
      error: 'Xavfsizlik: ichki yoki mahalliy tarmoq manzillariga ruxsat berilmaydi.',
      platform: 'direct',
      contentType: 'post',
      aspectRatio: '16:9',
      normalizedUrl: trimmed,
    };
  }

  const normalizedUrl = parsed.toString();
  const pathLower = parsed.pathname.toLowerCase();

  // Direct external MP4/WebM/Ogg video or image URL (from persistent CDN / GCS / Firebase Storage)
  if (!ALLOWED_EXTERNAL_HOSTS.has(host)) {
    if (DIRECT_VIDEO_EXT_RE.test(parsed.pathname) || host.includes('firebasestorage.googleapis.com') || host.includes('storage.googleapis.com')) {
      if (DIRECT_IMAGE_EXT_RE.test(parsed.pathname)) {
        return {
          valid: true,
          platform: 'direct',
          contentType: 'photo',
          aspectRatio: '1:1',
          normalizedUrl,
        };
      }
      if (DIRECT_VIDEO_EXT_RE.test(parsed.pathname)) {
        return {
          valid: true,
          platform: 'direct',
          contentType: 'video',
          aspectRatio: '16:9',
          normalizedUrl,
        };
      }
    }
    if (DIRECT_IMAGE_EXT_RE.test(parsed.pathname)) {
      return {
        valid: true,
        platform: 'direct',
        contentType: 'photo',
        aspectRatio: '1:1',
        normalizedUrl,
      };
    }

    return {
      valid: false,
      error:
        'Qoʻllab-quvvatlanmaydigan havola. YouTube, Facebook, Instagram, TikTok yoki toʻgʻridan-toʻgʻri MP4/rasm havolasini kiriting.',
      platform: 'direct',
      contentType: 'post',
      aspectRatio: '16:9',
      normalizedUrl: trimmed,
    };
  }

  // 1. YouTube (Video, Shorts, Playlist, Embed, Live)
  if (host.includes('youtube') || host === 'youtu.be') {
    const videoId = extractYouTubeVideoId(parsed);
    const playlistId = parsed.searchParams.get('list') || undefined;
    const ytQuery = 'rel=0&modestbranding=1&playsinline=1';

    if (pathLower.startsWith('/shorts/') && videoId) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'short',
        aspectRatio: '9:16',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?${ytQuery}`,
        youtubeVideoId: videoId,
      };
    }
    if (videoId) {
      const playlistSuffix = playlistId ? `&list=${encodeURIComponent(playlistId)}` : '';
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'video',
        aspectRatio: '16:9',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?${ytQuery}${playlistSuffix}`,
        youtubeVideoId: videoId,
        youtubePlaylistId: playlistId,
      };
    }
    if ((pathLower.startsWith('/playlist') || pathLower.startsWith('/embed/videoseries')) && playlistId) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'playlist',
        aspectRatio: '16:9',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}&${ytQuery}`,
        youtubePlaylistId: playlistId,
      };
    }
    if (pathLower.startsWith('/@') || pathLower.startsWith('/channel/') || pathLower.startsWith('/c/')) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'channel',
        aspectRatio: '16:9',
        normalizedUrl,
      };
    }
    return {
      valid: false,
      error: 'YouTube video ID yoki playlist ID aniqlanmadi. Toʻliq video, Shorts yoki playlist havolasini kiriting.',
      platform: 'youtube',
      contentType: 'video',
      aspectRatio: '16:9',
      normalizedUrl,
    };
  }

  // 2. Instagram (Post, Reels, Video / TV)
  if (host.includes('instagram') || host === 'instagr.am') {
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const reelMatch = cleanPath.match(/^\/(?:reel|reels)\/([a-zA-Z0-9_-]+)/i);
    if (reelMatch) {
      const canonical = `https://www.instagram.com/reel/${reelMatch[1]}/`;
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'reel',
        aspectRatio: '9:16',
        normalizedUrl: canonical,
        embedUrl: `https://www.instagram.com/reel/${reelMatch[1]}/embed/captioned/`,
      };
    }
    const postMatch = cleanPath.match(/^\/p\/([a-zA-Z0-9_-]+)/i);
    if (postMatch) {
      const canonical = `https://www.instagram.com/p/${postMatch[1]}/`;
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'post',
        aspectRatio: '1:1',
        normalizedUrl: canonical,
        embedUrl: `https://www.instagram.com/p/${postMatch[1]}/embed/captioned/`,
      };
    }
    const tvMatch = cleanPath.match(/^\/tv\/([a-zA-Z0-9_-]+)/i);
    if (tvMatch) {
      const canonical = `https://www.instagram.com/tv/${tvMatch[1]}/`;
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'video',
        aspectRatio: '9:16',
        normalizedUrl: canonical,
        embedUrl: `https://www.instagram.com/tv/${tvMatch[1]}/embed/`,
      };
    }
    return {
      valid: false,
      error: 'Instagram post (/p/...), Reels (/reel/...) yoki video (/tv/...) havolasi kiritilishi kerak.',
      platform: 'instagram',
      contentType: 'post',
      aspectRatio: '1:1',
      normalizedUrl,
    };
  }

  // 3. TikTok
  if (host.includes('tiktok.com')) {
    const videoId = extractTikTokVideoId(parsed);
    return {
      valid: true,
      platform: 'tiktok',
      contentType: 'reel',
      aspectRatio: '9:16',
      normalizedUrl,
      embedUrl: videoId ? `https://www.tiktok.com/embed/v2/${videoId}` : undefined,
      tiktokVideoId: videoId || undefined,
    };
  }

  // 4. Facebook (Video, Reels, Watch, Share links, Public Posts)
  const isFbReel =
    pathLower.includes('/reel/') ||
    pathLower.includes('/reels/') ||
    pathLower.startsWith('/share/r/');
  const isFbVideo =
    host === 'fb.watch' ||
    pathLower.includes('/videos/') ||
    pathLower.includes('/watch') ||
    pathLower.startsWith('/share/v/') ||
    isFbReel;
  const isFbPhoto = pathLower.includes('/photo') || pathLower.includes('/photos/');
  const fbContentType: SocialMediaContentType = isFbReel
    ? 'reel'
    : isFbVideo
    ? 'video'
    : isFbPhoto
    ? 'photo'
    : 'post';

  const fbPlugin = isFbVideo
    ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(normalizedUrl)}&show_text=false&width=560`
    : `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(normalizedUrl)}&show_text=true&width=500`;

  return {
    valid: true,
    platform: 'facebook',
    contentType: fbContentType,
    aspectRatio: isFbReel ? '9:16' : isFbVideo ? '16:9' : '1:1',
    normalizedUrl,
    embedUrl: fbPlugin,
  };
}

export function computeDownloadAllowed(post: {
  platform: SocialMediaPlatform;
  mediaAssetId?: string;
  mediaUrl?: string;
}): boolean {
  // STRICT LEGAL POLICY: Only direct admin-uploaded media stored on ASAKA ZIYO storage is downloadable.
  if (post.platform !== 'direct') return false;
  return Boolean(
    post.mediaAssetId ||
      (post.mediaUrl &&
        (post.mediaUrl.startsWith('/api/editorial/media-stream/') ||
          post.mediaUrl.startsWith('/uploads/')))
  );
}

/**
 * Server-side resolver with official per-platform oEmbed integration:
 * - YouTube official oEmbed
 * - TikTok official oEmbed
 * - Facebook / Instagram official Meta Graph oEmbed (when META_OEMBED_TOKEN is configured server-side)
 * - Direct MP4/Image verification
 */
export async function resolveSocialPostUrl(rawUrl: string): Promise<ResolvedSocialUrlResult> {
  const detected = detectSocialUrlStatic(rawUrl);
  if (!detected.valid) {
    return {
      ok: false,
      platform: detected.platform,
      contentType: detected.contentType,
      aspectRatio: detected.aspectRatio,
      normalizedUrl: rawUrl,
      resolvedMetadata: false,
      allowManual: true,
      downloadAllowed: false,
      reason: detected.error || 'Havolani aniqlab boʻlmadi.',
    };
  }

  // Direct MP4 / Image URLs
  if (detected.platform === 'direct') {
    const isImage = detected.contentType === 'photo';
    return {
      ok: true,
      platform: 'direct',
      contentType: detected.contentType,
      aspectRatio: detected.aspectRatio,
      normalizedUrl: detected.normalizedUrl,
      embedUrl: undefined,
      suggestedPreviewImage: isImage ? detected.normalizedUrl : undefined,
      resolvedMetadata: true,
      allowManual: true,
      downloadAllowed: computeDownloadAllowed({
        platform: 'direct',
        mediaUrl: detected.normalizedUrl,
      }),
      reason: isImage
        ? 'Toʻgʻridan-toʻgʻri rasm havolasi aniqlandi.'
        : 'Toʻgʻridan-toʻgʻri HTML5 video havolasi aniqlandi.',
    };
  }

  // 1. YouTube official oEmbed
  if (detected.platform === 'youtube') {
    const fallbackThumb = detected.youtubeVideoId
      ? `https://i.ytimg.com/vi/${detected.youtubeVideoId}/hqdefault.jpg`
      : undefined;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(detected.normalizedUrl)}&format=json`;
      const resp = await fetch(oembedUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);

      if (resp.ok) {
        const json: any = await resp.json();
        return {
          ok: true,
          platform: 'youtube',
          contentType: detected.contentType,
          aspectRatio: detected.aspectRatio,
          normalizedUrl: detected.normalizedUrl,
          embedUrl: detected.embedUrl,
          suggestedTitle: String(json.title || '').trim() || undefined,
          suggestedAuthor: String(json.author_name || '').trim() || undefined,
          suggestedPreviewImage: String(json.thumbnail_url || fallbackThumb || '').trim() || undefined,
          resolvedMetadata: true,
          allowManual: true,
          downloadAllowed: false,
          embedRestricted: false,
        };
      }
      const isRestricted = resp.status === 401 || resp.status === 403 || resp.status === 404;
      return {
        ok: true,
        platform: 'youtube',
        contentType: detected.contentType,
        aspectRatio: detected.aspectRatio,
        normalizedUrl: detected.normalizedUrl,
        embedUrl: detected.embedUrl,
        suggestedPreviewImage: fallbackThumb,
        resolvedMetadata: false,
        allowManual: true,
        downloadAllowed: false,
        embedRestricted: isRestricted,
        reason: isRestricted
          ? `Diqqat: Ushbu YouTube video maxfiy (private), oʻchirilgan yoki embed qilish taqiqlangan (HTTP ${resp.status}). Nashr qilishdan oldin preview'ni tekshiring.`
          : `YouTube oEmbed metadata bermadi (HTTP ${resp.status}). Sarlavhani qoʻlda kiritishingiz mumkin.`,
      };
    } catch {
      return {
        ok: true,
        platform: 'youtube',
        contentType: detected.contentType,
        aspectRatio: detected.aspectRatio,
        normalizedUrl: detected.normalizedUrl,
        embedUrl: detected.embedUrl,
        suggestedPreviewImage: fallbackThumb,
        resolvedMetadata: Boolean(fallbackThumb),
        allowManual: true,
        downloadAllowed: false,
        reason: 'YouTube oEmbed vaqtincha javob bermadi. Embed player tayyorlandi — preview orqali tekshiring.',
      };
    }
  }

  // 2. TikTok official oEmbed
  if (detected.platform === 'tiktok') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(detected.normalizedUrl)}`,
        { signal: controller.signal, headers: { Accept: 'application/json' } }
      );
      clearTimeout(timer);
      if (resp.ok) {
        const json: any = await resp.json();
        const extractedId =
          detected.tiktokVideoId ||
          String(json.embed_product_id || '').replace(/\D/g, '') ||
          undefined;
        return {
          ok: true,
          platform: 'tiktok',
          contentType: 'reel',
          aspectRatio: '9:16',
          normalizedUrl: detected.normalizedUrl,
          embedUrl: extractedId ? `https://www.tiktok.com/embed/v2/${extractedId}` : detected.embedUrl,
          suggestedTitle: String(json.title || '').trim() || undefined,
          suggestedAuthor: String(json.author_name || '').trim() || undefined,
          suggestedPreviewImage: String(json.thumbnail_url || '').trim() || undefined,
          resolvedMetadata: true,
          allowManual: true,
          downloadAllowed: false,
        };
      }
    } catch {
      // fall through gracefully
    }
    return {
      ok: true,
      platform: 'tiktok',
      contentType: 'reel',
      aspectRatio: '9:16',
      normalizedUrl: detected.normalizedUrl,
      embedUrl: detected.embedUrl,
      resolvedMetadata: false,
      allowManual: true,
      downloadAllowed: false,
      reason: detected.embedUrl
        ? 'TikTok embed tayyorlandi. Sarlavha va tavsifni qoʻlda kiritishingiz mumkin.'
        : 'Qisqa TikTok havolasi uchun toʻliq tiktok.com/@user/video/ID havolasini kiriting yoki asl havola orqali ochiladi.',
    };
  }

  // 3. Facebook & Instagram: Try official Meta Graph oEmbed strictly server-side if configured via env
  const metaToken =
    typeof process !== 'undefined'
      ? String(process.env.META_OEMBED_TOKEN || process.env.FACEBOOK_APP_TOKEN || '').trim()
      : '';

  if (metaToken) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const graphEndpoint =
        detected.platform === 'instagram'
          ? 'https://graph.facebook.com/v19.0/instagram_oembed'
          : detected.contentType === 'video' || detected.contentType === 'reel'
          ? 'https://graph.facebook.com/v19.0/oembed_video'
          : 'https://graph.facebook.com/v19.0/oembed_post';

      const resp = await fetch(
        `${graphEndpoint}?url=${encodeURIComponent(detected.normalizedUrl)}&omitscript=true&access_token=${encodeURIComponent(metaToken)}`,
        { signal: controller.signal, headers: { Accept: 'application/json' } }
      );
      clearTimeout(timer);
      if (resp.ok) {
        const json: any = await resp.json();
        return {
          ok: true,
          platform: detected.platform,
          contentType: detected.contentType,
          aspectRatio: detected.aspectRatio,
          normalizedUrl: detected.normalizedUrl,
          embedUrl: detected.embedUrl,
          suggestedTitle: String(json.title || '').trim() || undefined,
          suggestedAuthor: String(json.author_name || '').trim() || undefined,
          suggestedPreviewImage: String(json.thumbnail_url || '').trim() || undefined,
          resolvedMetadata: true,
          allowManual: true,
          downloadAllowed: false,
        };
      }
    } catch {
      // fall through cleanly to official embed plugin without leaking token
    }
  }

  const platformName = detected.platform === 'instagram' ? 'Instagram' : 'Facebook';
  return {
    ok: true,
    platform: detected.platform,
    contentType: detected.contentType,
    aspectRatio: detected.aspectRatio,
    normalizedUrl: detected.normalizedUrl,
    embedUrl: detected.embedUrl,
    resolvedMetadata: false,
    allowManual: true,
    downloadAllowed: false,
    reason: `${platformName} rasmiy embed tayyorlandi. Faqat ochiq (Public) post/video/Reels sahifada bevosita koʻrinadi; yopiq (Private) akkauntlar uchun foydalanuvchiga asl platformaga oʻtish tugmasi koʻrsatiladi.`,
  };
}

export async function checkExternalPostAvailability(post: {
  platform: SocialMediaPlatform;
  originalUrl: string;
}): Promise<{
  status: ExternalAvailabilityStatus;
  message: string;
  checkedAt: string;
}> {
  const checkedAt = new Date().toISOString();
  if (post.platform === 'direct') {
    return { status: 'active', message: 'Ichki saqlash tizimidagi yoki toʻgʻridan-toʻgʻri fayl.', checkedAt };
  }

  const detected = detectSocialUrlStatic(post.originalUrl);
  if (!detected.valid) {
    return {
      status: 'unavailable_or_private',
      message: detected.error || 'Havola formati yaroqsiz yoki qoʻllab-quvvatlanmaydi.',
      checkedAt,
    };
  }

  if (detected.platform === 'youtube') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const resp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(detected.normalizedUrl)}&format=json`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (resp.ok) {
        return { status: 'active', message: 'YouTube kontenti ochiq va embed uchun tayyor.', checkedAt };
      }
      if (resp.status === 401 || resp.status === 403 || resp.status === 404) {
        return {
          status: 'unavailable_or_private',
          message: 'Ushbu YouTube video oʻchirilgan, maxfiy (private) yoki embed qilish oʻchirilgan.',
          checkedAt,
        };
      }
    } catch {
      return {
        status: 'unchecked',
        message: 'YouTube bilan ulanish vaqtincha cheklangan.',
        checkedAt,
      };
    }
  }

  if (detected.platform === 'tiktok') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const resp = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(detected.normalizedUrl)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (resp.ok) {
        return { status: 'active', message: 'TikTok videosi ochiq va mavjud.', checkedAt };
      }
      if (resp.status === 401 || resp.status === 403 || resp.status === 404) {
        return {
          status: 'unavailable_or_private',
          message: 'Ushbu TikTok videosi topilmadi yoki maxfiy (private).',
          checkedAt,
        };
      }
    } catch {
      return { status: 'unchecked', message: 'TikTok bilan ulanish vaqtincha cheklangan.', checkedAt };
    }
  }

  return {
    status: 'unchecked',
    message:
      'Facebook/Instagram kontenti rasmiy embed orqali ochiladi (private yoki cheklangan boʻlsa asl platforma havolasi ishlaydi).',
    checkedAt,
  };
}
