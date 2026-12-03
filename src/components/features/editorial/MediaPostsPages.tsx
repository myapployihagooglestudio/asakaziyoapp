import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Film,
  HardDrive,
  Image as ImageIcon,
  Play,
  Share2,
  Trash2,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { NavigationTab, SupportedLocale } from '../../../types';
import { SocialMediaPost } from '../../../services/socialMediaPostsHelper';
import { EditorialBreadcrumbs, EditorialImage, EditorialLoadingSkeleton, localizeUi } from './EditorialShared';
import {
  OfflineSavedVideo,
  StorageQuotaInfo,
  formatBytes,
  getOfflineVideoObjectUrl,
  getStorageQuotaInfo,
  isVideoSavedOffline,
  listOfflineVideos,
  removeOfflineVideo,
  saveDirectVideoOffline,
  triggerDirectVideoDeviceDownload,
} from '../../../utils/offlineVideoStore';

export type PostsTabKey =
  | 'all'
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'reels'
  | 'shorts'
  | 'photos'
  | 'videos';

const POST_TABS: Array<{ key: PostsTabKey; label: string }> = [
  { key: 'all', label: 'Barchasi' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'reels', label: 'Reels' },
  { key: 'shorts', label: 'Shorts' },
  { key: 'photos', label: 'Rasmlar' },
  { key: 'videos', label: 'Videolar' },
];

function formatDateUz(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function platformBadge(platform: SocialMediaPost['platform']): { label: string; cls: string } {
  switch (platform) {
    case 'facebook':
      return { label: 'Facebook', cls: 'bg-blue-600 text-white' };
    case 'instagram':
      return { label: 'Instagram', cls: 'bg-pink-600 text-white' };
    case 'youtube':
      return { label: 'YouTube', cls: 'bg-red-600 text-white' };
    default:
      return { label: 'ASAKA ZIYO', cls: 'bg-[#064E3B] text-[#F7F4EC]' };
  }
}

function contentTypeLabel(t: SocialMediaPost['contentType']): string {
  switch (t) {
    case 'reel':
      return 'Reels';
    case 'short':
      return 'Shorts';
    case 'video':
      return 'Video';
    case 'photo':
      return 'Rasm';
    case 'carousel':
      return 'Karusel';
    case 'playlist':
      return 'Pleylist';
    case 'channel':
      return 'Kanal';
    default:
      return 'Post';
  }
}

function buildPostsQuery(tab: PostsTabKey): string {
  const p = new URLSearchParams();
  if (tab === 'facebook' || tab === 'instagram' || tab === 'youtube') {
    p.set('platform', tab);
  } else if (tab === 'reels') {
    p.set('contentType', 'reel');
  } else if (tab === 'shorts') {
    p.set('contentType', 'short');
  } else if (tab === 'photos') {
    p.set('contentType', 'photo');
  } else if (tab === 'videos') {
    p.set('contentType', 'video');
  }
  return p.toString();
}

export const MediaPostsPage: React.FC<{
  initialTab?: PostsTabKey;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
  onToggleFavorite?: (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => void;
  isFavorited?: (id: string) => boolean;
}> = ({ initialTab = 'all', locale, onNavigatePath, onToggleFavorite, isFavorited }) => {
  const [activeTab, setActiveTab] = useState<PostsTabKey>(initialTab);
  const [posts, setPosts] = useState<SocialMediaPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Offline direct video library state
  const [showOfflineDrawer, setShowOfflineDrawer] = useState(false);
  const [offlineVideos, setOfflineVideos] = useState<OfflineSavedVideo[]>(() => listOfflineVideos());
  const [quota, setQuota] = useState<StorageQuotaInfo>({ usageBytes: 0, quotaBytes: 0, supported: false });
  const [playingOffline, setPlayingOffline] = useState<{ item: OfflineSavedVideo; objectUrl: string } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadPosts = useCallback(async (tab: PostsTabKey) => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildPostsQuery(tab);
      const res = await fetch(`/api/editorial/posts${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Postlarni yuklab boʻlmadi.');
      }
      setPosts(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Postlarni yuklashda xatolik.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts(activeTab);
  }, [activeTab, loadPosts]);

  useEffect(() => {
    if (showOfflineDrawer) {
      setOfflineVideos(listOfflineVideos());
      void getStorageQuotaInfo().then(setQuota);
    }
  }, [showOfflineDrawer]);

  const handleOpenOfflineVideo = async (vid: OfflineSavedVideo) => {
    const objUrl = await getOfflineVideoObjectUrl(vid.mediaUrl);
    if (objUrl) {
      setPlayingOffline({ item: vid, objectUrl: objUrl });
    }
  };

  const handleCloseOfflinePlayer = () => {
    if (playingOffline?.objectUrl) {
      URL.revokeObjectURL(playingOffline.objectUrl);
    }
    setPlayingOffline(null);
  };

  const handleDeleteOffline = async (postId: string) => {
    await removeOfflineVideo(postId);
    setOfflineVideos(listOfflineVideos());
    void getStorageQuotaInfo().then(setQuota);
  };

  const handleShare = async (e: React.MouseEvent, post: SocialMediaPost) => {
    e.stopPropagation();
    const url = `${window.location.origin}/media/posts/${encodeURIComponent(post.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: post.description, url });
        return;
      }
    } catch {
      // fall back
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(post.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === post.id ? null : prev)), 2000);
    } catch {
      // ignore
    }
  };

  const totalOfflineBytes = offlineVideos.reduce((acc, v) => acc + (v.fileSizeBytes || 0), 0);

  return (
    <div className="space-y-6">
      <EditorialBreadcrumbs
        items={[
          { label: localizeUi('Bosh sahifa', locale), path: '/' },
          { label: localizeUi('Media Markaz', locale), path: '/media' },
          { label: localizeUi('Postlar', locale) },
        ]}
        onNavigatePath={onNavigatePath}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#064E3B]/10 dark:border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
            {localizeUi('Facebook · Instagram · YouTube · ASAKA ZIYO', locale)}
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Postlar Markazi', locale)}
          </h1>
          <p className="text-sm text-[#4A635A] dark:text-[#9BB2A9] max-w-2xl">
            {localizeUi(
              'Rasmiy ijtimoiy tarmoq postlari, YouTube video va Shorts, Instagram Reels hamda ASAKA ZIYO serveriga yuklangan media materiallar.',
              locale
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowOfflineDrawer(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0D1E18] text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] hover:border-[#064E3B] dark:hover:border-[#C8A85E] cursor-pointer shrink-0"
        >
          <HardDrive className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
          <span>{localizeUi(`Offline videolar (${offlineVideos.length})`, locale)}</span>
        </button>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {POST_TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410]'
                  : 'bg-white dark:bg-[#0E1F19] text-[#334F46] dark:text-[#B5C6BF] border border-[#064E3B]/12 dark:border-white/10 hover:border-[#064E3B]/35'
              }`}
            >
              {localizeUi(tab.label, locale)}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadPosts(activeTab)}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
          >
            {localizeUi('Qayta urinish', locale)}
          </button>
        </div>
      )}

      {/* Grid */}
      {loading ? (
        <EditorialLoadingSkeleton rows={6} />
      ) : posts.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-[#064E3B]/10 dark:border-white/[0.08] bg-white dark:bg-[#0C1C16] space-y-2.5">
          <Video className="w-8 h-8 mx-auto text-[#526B62] dark:text-[#8FA69D] opacity-75" />
          <p className="font-serif text-lg font-semibold text-[#091813] dark:text-[#F7F4EC]">
            {localizeUi('Bu kategoriyada hozircha postlar yoʻq', locale)}
          </p>
          <p className="text-xs text-[#526B62] dark:text-[#8FA69D] max-w-md mx-auto">
            {localizeUi('Admin paneldagi «Postlar» boʻlimidan Facebook, Instagram, YouTube havolalari yoki toʻgʻridan-toʻgʻri video/rasm qoʻshishingiz mumkin.', locale)}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => {
            const pBadge = platformBadge(post.platform);
            const isVertical = post.contentType === 'reel' || post.contentType === 'short';
            const savedOffline = post.downloadAllowed && isVideoSavedOffline(post.id);
            const fav = isFavorited ? isFavorited(`post:${post.id}`) : false;

            return (
              <article
                key={post.id}
                onClick={() => onNavigatePath(`/media/posts/${encodeURIComponent(post.slug)}`)}
                className="group flex flex-col rounded-2xl overflow-hidden border border-[#064E3B]/12 dark:border-white/[0.08] bg-white dark:bg-[#0D1E18] hover:border-[#064E3B]/35 dark:hover:border-[#C8A85E]/40 transition-colors cursor-pointer"
              >
                <div className={`relative w-full overflow-hidden bg-[#071813] ${isVertical ? 'aspect-[9/16] max-h-[420px]' : 'aspect-[16/10]'}`}>
                  <EditorialImage
                    src={post.previewImage}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${pBadge.cls}`}>
                      {pBadge.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-medium">
                      {contentTypeLabel(post.contentType)}
                    </span>
                    {savedOffline && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold">
                        Offline
                      </span>
                    )}
                  </div>

                  {(post.contentType === 'video' || post.contentType === 'reel' || post.contentType === 'short') && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-12 h-12 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-xs">
                        <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                      </div>
                    </div>
                  )}

                  {post.externalAvailability === 'unavailable_or_private' && (
                    <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-lg bg-amber-950/90 text-amber-200 text-[11px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{localizeUi('Asl platformada cheklangan yoki oʻchirilgan', locale)}</span>
                    </div>
                  )}
                </div>

                <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                  <div className="space-y-1.5">
                    <h2 className="font-serif text-base font-semibold leading-snug text-[#091813] dark:text-[#F7F4EC] line-clamp-2 group-hover:text-[#064E3B] dark:group-hover:text-[#C8A85E]">
                      {post.title}
                    </h2>
                    {post.description && (
                      <p className="text-xs text-[#4A635A] dark:text-[#9AB0A7] line-clamp-2 leading-relaxed">
                        {post.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[#064E3B]/8 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px] text-[#526B62] dark:text-[#8FA69D]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate font-medium">{post.authorName}</span>
                      <span>·</span>
                      <span className="shrink-0">{formatDateUz(post.publishedAt)}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onToggleFavorite && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite({
                              id: `post:${post.id}`,
                              type: 'article',
                              title: post.title,
                              subtitle: `${pBadge.label} · ${post.authorName}`,
                              snippet: post.description,
                              routeTab: 'media_center',
                              routeId: `/media/posts/${encodeURIComponent(post.slug)}`,
                            });
                          }}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            fav
                              ? 'text-[#064E3B] dark:text-[#C8A85E] bg-[#064E3B]/10 dark:bg-[#C8A85E]/15'
                              : 'hover:bg-[#064E3B]/10 dark:hover:bg-white/10'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => void handleShare(e, post)}
                        className="p-1.5 rounded-lg hover:bg-[#064E3B]/10 dark:hover:bg-white/10 cursor-pointer"
                      >
                        {copiedId === post.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Offline Direct Video Library Modal */}
      {showOfflineDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0B1B15] border border-[#064E3B]/15 dark:border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#091813] dark:text-[#F7F4EC]">
                  {localizeUi('Offline Video Kutubxonasi', locale)}
                </h2>
                <p className="text-xs text-[#526B62] dark:text-[#8FA69D] mt-0.5">
                  {localizeUi('Faqat ASAKA ZIYO serveriga yuklangan videolar internet boʻlmaganda ham ochiladi.', locale)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfflineDrawer(false)}
                className="p-2 rounded-lg hover:bg-[#064E3B]/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F3EB] dark:bg-white/[0.04] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#091813] dark:text-[#F7F4EC]">
                {localizeUi(`Saqlangan videolar hajmi: ${formatBytes(totalOfflineBytes)}`, locale)}
              </span>
              {quota.supported && quota.quotaBytes > 0 && (
                <span className="text-[#526B62] dark:text-[#8FA69D] font-mono-numbers">
                  {localizeUi(`Qurilma xotirasi: ${formatBytes(quota.usageBytes)} / ${formatBytes(quota.quotaBytes)}`, locale)}
                </span>
              )}
            </div>

            {offlineVideos.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-sm text-[#526B62] dark:text-[#8FA69D]">
                <WifiOff className="w-7 h-7 mx-auto opacity-70" />
                <p>{localizeUi('Hozircha offline saqlangan videolar yoʻq.', locale)}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {offlineVideos.map((vid) => (
                  <div
                    key={vid.postId}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#064E3B]/12 dark:border-white/10"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#091813] dark:text-[#F7F4EC] truncate">{vid.title}</p>
                      <p className="text-xs text-[#526B62] dark:text-[#8FA69D] mt-0.5">
                        {formatBytes(vid.fileSizeBytes)} · {formatDateUz(vid.savedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleOpenOfflineVideo(vid)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{localizeUi('Koʻrish', locale)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteOffline(vid.postId)}
                        className="p-2 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        title={localizeUi('Oʻchirish', locale)}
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
      )}

      {/* Offline Video Player Modal */}
      {playingOffline && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl overflow-hidden bg-[#071410] border border-white/15">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-white">
              <p className="text-sm font-semibold truncate">{playingOffline.item.title}</p>
              <button type="button" onClick={handleCloseOfflinePlayer} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <video src={playingOffline.objectUrl} controls autoPlay playsInline className="w-full max-h-[75vh] bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};

export const MediaPostDetailPage: React.FC<{
  slug: string;
  locale: SupportedLocale;
  onNavigatePath: (path: string) => void;
  onToggleFavorite?: (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => void;
  isFavorited?: (id: string) => boolean;
}> = ({ slug, locale, onNavigatePath, onToggleFavorite, isFavorited }) => {
  const [post, setPost] = useState<SocialMediaPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlineBlobUrl, setOfflineBlobUrl] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [savingPct, setSavingPct] = useState<number | null>(null);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    let createdBlob: string | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/editorial/posts/${encodeURIComponent(slug)}`, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.item) {
          throw new Error(data?.error || 'Post topilmadi.');
        }
        if (!active) return;
        const item = data.item as SocialMediaPost;
        setPost(item);

        if (item.downloadAllowed && item.mediaUrl) {
          const isSaved = isVideoSavedOffline(item.id);
          setSavedOffline(isSaved);
          if (isSaved) {
            const objUrl = await getOfflineVideoObjectUrl(item.mediaUrl);
            if (active && objUrl) {
              createdBlob = objUrl;
              setOfflineBlobUrl(objUrl);
            }
          }
        }
      } catch (err) {
        if (!active) return;
        // Fallback: check if offline library has this slug!
        const offlineMatch = listOfflineVideos().find((v) => v.slug === slug || v.postId === slug);
        if (offlineMatch) {
          const objUrl = await getOfflineVideoObjectUrl(offlineMatch.mediaUrl);
          if (active && objUrl) {
            createdBlob = objUrl;
            setOfflineBlobUrl(objUrl);
            setSavedOffline(true);
            setPost({
              id: offlineMatch.postId,
              slug: offlineMatch.slug,
              platform: 'direct',
              originalUrl: offlineMatch.mediaUrl,
              contentType: 'video',
              title: offlineMatch.title,
              description: offlineMatch.description || '',
              previewImage: offlineMatch.thumbnailUrl || '',
              mediaUrl: offlineMatch.mediaUrl,
              mimeType: offlineMatch.mimeType,
              fileSizeBytes: offlineMatch.fileSizeBytes,
              authorName: offlineMatch.authorName || 'ASAKA ZIYO',
              categorySlug: 'videos',
              tags: [],
              publishedAt: offlineMatch.savedAt,
              adminId: 'offline',
              createdAt: offlineMatch.savedAt,
              updatedAt: offlineMatch.savedAt,
              status: 'published',
              displayOrder: 0,
              downloadAllowed: true,
              externalAvailability: 'active',
              views: 0,
            });
            setLoading(false);
            return;
          }
        }
        setError(err instanceof Error ? err.message : 'Postni yuklab boʻlmadi.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [slug]);

  if (loading) return <EditorialLoadingSkeleton rows={2} />;

  if (error || !post) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="font-serif text-2xl font-bold text-[#091813] dark:text-[#F7F4EC]">
          {localizeUi('Post topilmadi', locale)}
        </h1>
        <p className="text-sm text-[#526B62] dark:text-[#8FA69D]">{error}</p>
        <button
          type="button"
          onClick={() => onNavigatePath('/media/posts')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{localizeUi('Postlarga qaytish', locale)}</span>
        </button>
      </div>
    );
  }

  const pBadge = platformBadge(post.platform);
  const isDirectVideo =
    post.platform === 'direct' &&
    Boolean(post.mediaUrl) &&
    (post.contentType === 'video' || post.contentType === 'reel' || post.contentType === 'short' || (post.mimeType || '').startsWith('video/'));
  const isDirectPhoto =
    post.platform === 'direct' &&
    Boolean(post.mediaUrl) &&
    !isDirectVideo;
  const isVertical = post.contentType === 'reel' || post.contentType === 'short';
  const fav = isFavorited ? isFavorited(`post:${post.id}`) : false;

  const handleSaveOffline = async () => {
    if (!post.downloadAllowed || !post.mediaUrl) return;
    setActionMessage(null);
    setSavingPct(1);
    try {
      const saved = await saveDirectVideoOffline(
        {
          postId: post.id,
          slug: post.slug,
          title: post.title,
          description: post.description,
          thumbnailUrl: post.previewImage,
          mediaUrl: post.mediaUrl,
          authorName: post.authorName,
          downloadAllowed: post.downloadAllowed,
        },
        (pct) => setSavingPct(pct)
      );
      setSavedOffline(true);
      const objUrl = await getOfflineVideoObjectUrl(saved.mediaUrl);
      if (objUrl) setOfflineBlobUrl(objUrl);
      setActionMessage(`Offline kutubxonaga saqlandi (${formatBytes(saved.fileSizeBytes)}).`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Offline saqlashda xatolik.');
    } finally {
      setSavingPct(null);
    }
  };

  const handleRemoveOffline = async () => {
    await removeOfflineVideo(post.id);
    setSavedOffline(false);
    if (offlineBlobUrl) {
      URL.revokeObjectURL(offlineBlobUrl);
      setOfflineBlobUrl(null);
    }
    setActionMessage('Offline kutubxonadan oʻchirildi.');
  };

  const handleDeviceDownload = async () => {
    if (!post.downloadAllowed || !post.mediaUrl) return;
    setActionMessage(null);
    setDownloadPct(5);
    try {
      await triggerDirectVideoDeviceDownload(post.mediaUrl, post.title, post.downloadAllowed, (pct) => setDownloadPct(pct));
      setActionMessage('Qurilmaga yuklab olish boshlandi.');
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Yuklab olishda xatolik.');
    } finally {
      setDownloadPct(null);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: post.description, url });
        return;
      }
    } catch {
      // fall back
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <EditorialBreadcrumbs
        items={[
          { label: localizeUi('Bosh sahifa', locale), path: '/' },
          { label: localizeUi('Media Markaz', locale), path: '/media' },
          { label: localizeUi('Postlar', locale), path: '/media/posts' },
          { label: post.title },
        ]}
        onNavigatePath={onNavigatePath}
      />

      {/* Unavailable / private external notice */}
      {post.externalAvailability === 'unavailable_or_private' && (
        <div className="p-4 rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="font-semibold">{localizeUi('Asl platformadagi post cheklangan yoki oʻchirilgan', locale)}</p>
            <p className="text-xs opacity-90">
              {post.availabilityMessage ||
                localizeUi('Ushbu tashqi havola asl platformada yopiq (private) qilingan yoki oʻchirilgan boʻlishi mumkin.', locale)}
            </p>
          </div>
        </div>
      )}

      {/* Media Stage */}
      <div className="rounded-2xl overflow-hidden border border-[#064E3B]/15 dark:border-white/10 bg-[#071510]">
        {isDirectVideo ? (
          <video
            src={offlineBlobUrl || post.mediaUrl}
            poster={post.previewImage || undefined}
            controls
            playsInline
            className={`w-full bg-black ${isVertical ? 'max-h-[75vh] mx-auto' : 'aspect-video'}`}
          />
        ) : isDirectPhoto ? (
          <EditorialImage src={post.mediaUrl || post.previewImage} alt={post.title} className="w-full max-h-[72vh] object-contain bg-black" eager />
        ) : post.embedUrl ? (
          <div className={`w-full ${isVertical ? 'max-w-md mx-auto aspect-[9/16]' : 'aspect-video'}`}>
            <iframe
              src={post.embedUrl}
              title={post.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
            />
          </div>
        ) : (
          <div className="relative">
            <EditorialImage src={post.previewImage} alt={post.title} className="w-full max-h-[520px] object-cover" eager />
          </div>
        )}
      </div>

      {/* Metadata & Actions */}
      <div className="rounded-2xl border border-[#064E3B]/12 dark:border-white/[0.08] bg-white dark:bg-[#0D1E18] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${pBadge.cls}`}>{pBadge.label}</span>
          <span className="px-2.5 py-1 rounded-md bg-[#064E3B]/8 dark:bg-white/[0.07] text-xs font-medium text-[#091813] dark:text-[#EAE6DB]">
            {contentTypeLabel(post.contentType)}
          </span>
          {savedOffline && (
            <span className="px-2.5 py-1 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              {localizeUi('Offline tayyor', locale)}
            </span>
          )}
        </div>

        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#091813] dark:text-[#F7F4EC] leading-tight">
          {post.title}
        </h1>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#526B62] dark:text-[#8FA69D]">
          <span className="font-semibold text-[#091813] dark:text-[#EAE6DB]">{post.authorName}</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {formatDateUz(post.publishedAt)}
          </span>
          <span className="inline-flex items-center gap-1 font-mono-numbers">
            <Eye className="w-3.5 h-3.5" />
            {post.views}
          </span>
          {post.fileSizeBytes ? (
            <span className="font-mono-numbers">{formatBytes(post.fileSizeBytes)}</span>
          ) : null}
        </div>

        {post.description && (
          <p className="text-sm sm:text-base text-[#233931] dark:text-[#C8D6D0] leading-relaxed whitespace-pre-line">
            {post.description}
          </p>
        )}

        {/* Legal Action Row */}
        <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/[0.08] flex flex-wrap items-center gap-2.5">
          {/* STRICT LEGAL SEPARATION:
              Only direct admin-uploaded media (downloadAllowed === true) shows download & offline buttons.
              External FB/IG/YT posts NEVER show unauthorized download buttons — only official original platform link! */}
          {post.downloadAllowed && post.mediaUrl ? (
            <>
              <button
                type="button"
                disabled={downloadPct !== null}
                onClick={() => void handleDeviceDownload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer hover:opacity-95 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>
                  {downloadPct !== null
                    ? localizeUi(`Yuklanmoqda ${downloadPct}%`, locale)
                    : localizeUi('Qurilmaga yuklab olish', locale)}
                </span>
              </button>

              {isDirectVideo && (
                savedOffline ? (
                  <button
                    type="button"
                    onClick={() => void handleRemoveOffline()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{localizeUi('Offline kutubxonadan oʻchirish', locale)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingPct !== null}
                    onClick={() => void handleSaveOffline()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/25 dark:border-[#C8A85E]/40 text-[#064E3B] dark:text-[#C8A85E] text-xs font-semibold cursor-pointer hover:bg-[#064E3B]/5 dark:hover:bg-[#C8A85E]/10 disabled:opacity-60"
                  >
                    <HardDrive className="w-4 h-4" />
                    <span>
                      {savingPct !== null
                        ? localizeUi(`Saqlanmoqda ${savingPct}%`, locale)
                        : localizeUi('Offline koʻrish uchun saqlash', locale)}
                    </span>
                  </button>
                )
              )}
            </>
          ) : (
            post.originalUrl && (
              <a
                href={post.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold hover:opacity-95"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{localizeUi('Asl platformada koʻrish', locale)}</span>
              </a>
            )
          )}

          {onToggleFavorite && (
            <button
              type="button"
              onClick={() =>
                onToggleFavorite({
                  id: `post:${post.id}`,
                  type: 'article',
                  title: post.title,
                  subtitle: `${pBadge.label} · ${post.authorName}`,
                  snippet: post.description,
                  routeTab: 'media_center',
                  routeId: `/media/posts/${encodeURIComponent(post.slug)}`,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer"
            >
              <Bookmark className="w-4 h-4" fill={fav ? 'currentColor' : 'none'} />
              <span>{fav ? localizeUi('Saqlangan', locale) : localizeUi('Sevimlilarga', locale)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
            <span>{copied ? localizeUi('Havola nusxalandi', locale) : localizeUi('Ulashish', locale)}</span>
          </button>
        </div>

        {actionMessage && (
          <p className="text-xs font-medium text-[#064E3B] dark:text-[#C8A85E]">{actionMessage}</p>
        )}

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 rounded-md bg-[#F5F2EA] dark:bg-white/[0.06] text-[11px] text-[#334F46] dark:text-[#B5C6BF]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
