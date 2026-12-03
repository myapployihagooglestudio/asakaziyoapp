/**
 * ASAKA ZIYO — Social Media Posts URL Parser, Safe oEmbed Resolver & Legal Download Policy (2026)
 *
 * Security & Compliance:
 * 1. Strict hostname allowlist prevents SSRF attacks (blocks private IPs, localhost, file://, metadata IPs).
 * 2. Respects Facebook, Instagram, and YouTube Terms of Service:
 *    - NEVER attempts unauthorized scraping/downloading of external videos.
 *    - `downloadAllowed` is strictly `true` ONLY for direct admin-uploaded media stored in persistent storage.
 *    - When Facebook/Instagram restricts unauthenticated metadata, returns an honest, transparent status
 *      with `allowManual: true` so the admin can provide title/description/cover cleanly.
 */

export type SocialMediaPlatform = 'facebook' | 'instagram' | 'youtube' | 'direct';

export type SocialMediaContentType =
  | 'post'
  | 'photo'
  | 'video'
  | 'reel'
  | 'short'
  | 'carousel'
  | 'playlist'
  | 'channel';

export type ExternalAvailabilityStatus = 'active' | 'unavailable_or_private' | 'unchecked';

export interface SocialMediaPost {
  id: string;
  slug: string;
  platform: SocialMediaPlatform;
  originalUrl: string;
  embedUrl?: string;
  contentType: SocialMediaContentType;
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
  normalizedUrl: string;
  embedUrl?: string;
  suggestedTitle?: string;
  suggestedDescription?: string;
  suggestedPreviewImage?: string;
  suggestedAuthor?: string;
  resolvedMetadata: boolean;
  allowManual: boolean;
  downloadAllowed: boolean;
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
]);

function isPrivateOrForbiddenHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '0.0.0.0' ||
    h === '::1' ||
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

  const embedMatch = pathname.match(/^\/(?:embed|live)\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];

  return null;
}

export function detectSocialUrlStatic(rawUrl: string): {
  valid: boolean;
  error?: string;
  platform: SocialMediaPlatform;
  contentType: SocialMediaContentType;
  normalizedUrl: string;
  embedUrl?: string;
  youtubeVideoId?: string;
  youtubePlaylistId?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Havola (URL) kiritilishi shart.',
      platform: 'direct',
      contentType: 'post',
      normalizedUrl: '',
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
      normalizedUrl: trimmed,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'Faqat https:// yoki http:// havolalar qabul qilinadi.',
      platform: 'direct',
      contentType: 'post',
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
      normalizedUrl: trimmed,
    };
  }

  if (!ALLOWED_EXTERNAL_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'Faqat rasmiy Facebook, Instagram yoki YouTube havolalari qoʻllab-quvvatlanadi.',
      platform: 'direct',
      contentType: 'post',
      normalizedUrl: trimmed,
    };
  }

  const normalizedUrl = parsed.toString();
  const pathLower = parsed.pathname.toLowerCase();

  // 1. YouTube
  if (host.includes('youtube') || host === 'youtu.be') {
    const videoId = extractYouTubeVideoId(parsed);
    const playlistId = parsed.searchParams.get('list') || undefined;

    if (pathLower.startsWith('/shorts/') && videoId) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'short',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        youtubeVideoId: videoId,
      };
    }
    if (videoId) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'video',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        youtubeVideoId: videoId,
        youtubePlaylistId: playlistId,
      };
    }
    if (pathLower.startsWith('/playlist') && playlistId) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'playlist',
        normalizedUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}`,
        youtubePlaylistId: playlistId,
      };
    }
    if (pathLower.startsWith('/@') || pathLower.startsWith('/channel/') || pathLower.startsWith('/c/')) {
      return {
        valid: true,
        platform: 'youtube',
        contentType: 'channel',
        normalizedUrl,
      };
    }
    return {
      valid: true,
      platform: 'youtube',
      contentType: 'video',
      normalizedUrl,
    };
  }

  // 2. Instagram
  if (host.includes('instagram') || host === 'instagr.am') {
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const reelMatch = cleanPath.match(/^\/(?:reel|reels)\/([a-zA-Z0-9_-]+)/i);
    if (reelMatch) {
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'reel',
        normalizedUrl,
        embedUrl: `https://www.instagram.com/reel/${reelMatch[1]}/embed/captioned/`,
      };
    }
    const postMatch = cleanPath.match(/^\/p\/([a-zA-Z0-9_-]+)/i);
    if (postMatch) {
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'post',
        normalizedUrl,
        embedUrl: `https://www.instagram.com/p/${postMatch[1]}/embed/captioned/`,
      };
    }
    const tvMatch = cleanPath.match(/^\/tv\/([a-zA-Z0-9_-]+)/i);
    if (tvMatch) {
      return {
        valid: true,
        platform: 'instagram',
        contentType: 'video',
        normalizedUrl,
        embedUrl: `https://www.instagram.com/tv/${tvMatch[1]}/embed/`,
      };
    }
    return {
      valid: true,
      platform: 'instagram',
      contentType: 'post',
      normalizedUrl,
    };
  }

  // 3. Facebook
  const isFbReel = pathLower.includes('/reel/') || pathLower.includes('/reels/');
  const isFbVideo =
    host === 'fb.watch' ||
    pathLower.includes('/videos/') ||
    pathLower.includes('/watch') ||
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
    ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(normalizedUrl)}&show_text=true`
    : `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(normalizedUrl)}&show_text=true`;

  return {
    valid: true,
    platform: 'facebook',
    contentType: fbContentType,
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
  return Boolean(post.mediaAssetId || (post.mediaUrl && post.mediaUrl.startsWith('/api/editorial/media-stream/')));
}

export async function resolveSocialPostUrl(rawUrl: string): Promise<ResolvedSocialUrlResult> {
  const detected = detectSocialUrlStatic(rawUrl);
  if (!detected.valid) {
    return {
      ok: false,
      platform: 'direct',
      contentType: 'post',
      normalizedUrl: rawUrl,
      resolvedMetadata: false,
      allowManual: true,
      downloadAllowed: false,
      reason: detected.error || 'Havolani aniqlab boʻlmadi.',
    };
  }

  // YouTube official oEmbed (public, allowed, zero scraping)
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
          normalizedUrl: detected.normalizedUrl,
          embedUrl: detected.embedUrl,
          suggestedTitle: String(json.title || '').trim() || undefined,
          suggestedAuthor: String(json.author_name || '').trim() || undefined,
          suggestedPreviewImage: String(json.thumbnail_url || fallbackThumb || '').trim() || undefined,
          resolvedMetadata: true,
          allowManual: true,
          downloadAllowed: false,
        };
      }
      return {
        ok: true,
        platform: 'youtube',
        contentType: detected.contentType,
        normalizedUrl: detected.normalizedUrl,
        embedUrl: detected.embedUrl,
        suggestedPreviewImage: fallbackThumb,
        resolvedMetadata: false,
        allowManual: true,
        downloadAllowed: false,
        reason: `YouTube oEmbed metadata bermadi (HTTP ${resp.status}). Video maxfiy (private) boʻlishi mumkin; sarlavha va rasmni qoʻlda kiritishingiz mumkin.`,
      };
    } catch {
      return {
        ok: true,
        platform: 'youtube',
        contentType: detected.contentType,
        normalizedUrl: detected.normalizedUrl,
        embedUrl: detected.embedUrl,
        suggestedPreviewImage: fallbackThumb,
        resolvedMetadata: Boolean(fallbackThumb),
        allowManual: true,
        downloadAllowed: false,
        reason: 'YouTube oEmbed vaqtincha javob bermadi. Preview rasmi avtomatik aniqlandi, sarlavhani qoʻlda toʻldiring.',
      };
    }
  }

  // Instagram & Facebook: Meta requires an approved App Access Token for Graph oEmbed API.
  // Be 100% honest and never fake metadata or scrape private endpoints!
  const platformName = detected.platform === 'instagram' ? 'Instagram' : 'Facebook';
  return {
    ok: true,
    platform: detected.platform,
    contentType: detected.contentType,
    normalizedUrl: detected.normalizedUrl,
    embedUrl: detected.embedUrl,
    resolvedMetadata: false,
    allowManual: true,
    downloadAllowed: false,
    reason: `${platformName} maxfiylik va API siyosati sababli autentifikatsiyasiz avtomatik sarlavha/rasm olish cheklangan. Rasmiy embed player tayyorlandi — sarlavha, tavsif va preview rasmini qoʻlda toʻldirishingiz mumkin.`,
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
    return { status: 'active', message: 'Ichki saqlash tizimidagi fayl.', checkedAt };
  }

  const detected = detectSocialUrlStatic(post.originalUrl);
  if (!detected.valid) {
    return {
      status: 'unavailable_or_private',
      message: 'Havola formati yaroqsiz yoki qoʻllab-quvvatlanmaydi.',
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
        return { status: 'active', message: 'YouTube kontenti ochiq va mavjud.', checkedAt };
      }
      if (resp.status === 401 || resp.status === 403 || resp.status === 404) {
        return {
          status: 'unavailable_or_private',
          message: 'Ushbu YouTube video oʻchirilgan yoki yopiq (private) holatda.',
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

  return {
    status: 'unchecked',
    message: 'Facebook/Instagram kontenti rasmiy embed orqali ochiladi (private/oʻchirilgan boʻlsa asl platforma xabar beradi).',
    checkedAt,
  };
}
