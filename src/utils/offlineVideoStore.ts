// ============================================================================
// ASAKA ZIYO — Offline Direct Video Library (PWA CacheStorage + Metadata Index)
// ============================================================================
// STRICT LEGAL POLICY:
// Only direct admin-uploaded videos (downloadAllowed === true) may be cached
// or downloaded to the device. External Facebook, Instagram, and YouTube links
// are strictly prohibited from unauthorized downloading.
// ============================================================================

export interface OfflineSavedVideo {
  postId: string;
  slug: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  mediaUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  savedAt: string;
  authorName?: string;
}

export interface StorageQuotaInfo {
  usageBytes: number;
  quotaBytes: number;
  supported: boolean;
}

const CACHE_NAME = 'asaka-ziyo-offline-direct-videos-v1';
const INDEX_KEY = 'asaka_ziyo_offline_videos_v1';

function readIndex(): OfflineSavedVideo[] {
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndex(items: OfflineSavedVideo[]): void {
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors on metadata write
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function listOfflineVideos(): OfflineSavedVideo[] {
  return readIndex().sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
}

export function isVideoSavedOffline(postId: string): boolean {
  return readIndex().some((item) => item.postId === postId);
}

export async function getStorageQuotaInfo(): Promise<StorageQuotaInfo> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: Number(est.usage || 0),
        quotaBytes: Number(est.quota || 0),
        supported: true,
      };
    }
  } catch {
    // ignore
  }
  return { usageBytes: 0, quotaBytes: 0, supported: false };
}

export async function saveDirectVideoOffline(
  item: {
    postId: string;
    slug: string;
    title: string;
    description?: string;
    thumbnailUrl?: string;
    mediaUrl: string;
    authorName?: string;
    downloadAllowed: boolean;
  },
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void
): Promise<OfflineSavedVideo> {
  if (!item.downloadAllowed) {
    throw new Error('Faqat ASAKA ZIYO serveriga yuklangan rasmiy videolar offline saqlanishi mumkin.');
  }
  if (!item.mediaUrl) {
    throw new Error('Video fayl manzili topilmadi.');
  }
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Brauzeringiz offline video kutubxonasini (CacheStorage) qoʻllab-quvvatlamaydi.');
  }

  const res = await fetch(item.mediaUrl, { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`Video faylni yuklab olishda xatolik (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get('content-type') || 'video/mp4';
  const totalBytes = Number(res.headers.get('content-length') || 0);

  let blob: Blob;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        const pct = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 50;
        onProgress?.(pct, loaded, totalBytes || loaded);
      }
    }

    blob = new Blob(chunks as BlobPart[], { type: contentType });
  } else {
    blob = await res.blob();
    onProgress?.(95, blob.size, blob.size);
  }

  const cache = await caches.open(CACHE_NAME);
  const cacheReq = new Request(item.mediaUrl, { method: 'GET' });
  const cacheRes = new Response(blob, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(blob.size),
      'X-Asaka-Offline-Post-Id': item.postId,
    },
  });
  await cache.put(cacheReq, cacheRes);

  const saved: OfflineSavedVideo = {
    postId: item.postId,
    slug: item.slug,
    title: item.title,
    description: item.description,
    thumbnailUrl: item.thumbnailUrl,
    mediaUrl: item.mediaUrl,
    mimeType: contentType,
    fileSizeBytes: blob.size,
    savedAt: new Date().toISOString(),
    authorName: item.authorName,
  };

  const next = [saved, ...readIndex().filter((v) => v.postId !== item.postId)];
  writeIndex(next);
  onProgress?.(100, blob.size, blob.size);

  return saved;
}

export async function getOfflineVideoObjectUrl(mediaUrl: string): Promise<string | null> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    const cache = await caches.open(CACHE_NAME);
    const matched = await cache.match(mediaUrl);
    if (!matched) return null;
    const blob = await matched.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeOfflineVideo(postId: string): Promise<void> {
  const existing = readIndex();
  const target = existing.find((v) => v.postId === postId);
  if (target && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(target.mediaUrl);
    } catch {
      // ignore
    }
  }
  writeIndex(existing.filter((v) => v.postId !== postId));
}

export async function triggerDirectVideoDeviceDownload(
  mediaUrl: string,
  title: string,
  downloadAllowed: boolean,
  onProgress?: (percent: number) => void
): Promise<void> {
  if (!downloadAllowed) {
    throw new Error('Tashqi platformalardagi videolarni ruxsatsiz yuklab olish taqiqlangan.');
  }
  const safeName =
    (title || 'asaka-ziyo-video')
      .toLowerCase()
      .replace(/[^a-z0-9\u0400-\u04FF_-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'asaka-ziyo-video';

  // Prefer offline cached blob if already saved; otherwise stream fetch
  let blob: Blob | null = null;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(mediaUrl);
      if (cached) {
        blob = await cached.blob();
        onProgress?.(100);
      }
    } catch {
      // fall through
    }
  }

  if (!blob) {
    const res = await fetch(mediaUrl, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`Yuklab olishda xatolik (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length') || 0);
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          if (total > 0) onProgress?.(Math.min(99, Math.round((loaded / total) * 100)));
        }
      }
      blob = new Blob(chunks as BlobPart[], { type: res.headers.get('content-type') || 'video/mp4' });
      onProgress?.(100);
    } else {
      blob = await res.blob();
      onProgress?.(100);
    }
  }

  const ext = blob.type.includes('webm') ? 'webm' : blob.type.includes('quicktime') ? 'mov' : 'mp4';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
