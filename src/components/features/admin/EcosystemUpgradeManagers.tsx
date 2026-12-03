import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Film,
  HardDrive,
  KeyRound,
  Link2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { getActiveAdminToken } from '../../../utils/firebaseClient';
import {
  BrandIntroClientConfig,
  getStoredUnifiedAuth,
  triggerReplayBrandIntro,
} from '../../../utils/unifiedAuthClient';
import {
  detectSocialUrlStatic,
  MediaAspectRatio,
  SocialMediaContentType,
  SocialMediaPlatform,
  SocialMediaPost,
} from '../../../services/socialMediaPostsHelper';
import { UniversalMediaEmbed } from '../../ui/UniversalMediaEmbed';

function getAdminAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getActiveAdminToken() || getStoredUnifiedAuth()?.accessToken || '';
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

function formatBytes(bytes?: number): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ============================================================================
// 1. ADMIN MEDIA POSTS MANAGER (Facebook, Instagram, YouTube & Direct Uploads)
// ============================================================================
export const AdminMediaPostsManager: React.FC<{ onStatus?: (msg: string) => void }> = ({ onStatus }) => {
  const [posts, setPosts] = useState<SocialMediaPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeDeleted, setIncludeDeleted] = useState(false);

  // Composer form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [resolvingUrl, setResolvingUrl] = useState(false);
  const [resolveNote, setResolveNote] = useState<string | null>(null);
  const [platform, setPlatform] = useState<SocialMediaPlatform>('youtube');
  const [contentType, setContentType] = useState<SocialMediaContentType>('video');
  const [aspectRatio, setAspectRatio] = useState<MediaAspectRatio>('auto');
  const [embedUrl, setEmbedUrl] = useState('');
  const [urlInvalidWarning, setUrlInvalidWarning] = useState<string | null>(null);
  const [externalAvailability, setExternalAvailability] = useState<'active' | 'unavailable_or_private' | 'unchecked'>('active');
  const [availabilityMessage, setAvailabilityMessage] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [previewImage, setPreviewImage] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAssetId, setMediaAssetId] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [authorName, setAuthorName] = useState('ASAKA ZIYO');
  const [categorySlug, setCategorySlug] = useState('media');
  const [tagsText, setTagsText] = useState('');
  const [status, setStatus] = useState<'draft' | 'scheduled' | 'published' | 'archived'>('published');
  const [displayOrder, setDisplayOrder] = useState<number>(0);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/editorial/admin/posts?includeDeleted=${includeDeleted ? '1' : '0'}`,
        { headers: getAdminAuthHeaders(), cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Postlarni yuklab boʻlmadi');
      setPosts(Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      setError(err?.message || 'Yuklashda xatolik');
    } finally {
      setLoading(false);
    }
  }, [includeDeleted]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const resetForm = () => {
    setEditingId(null);
    setUrlInput('');
    setResolveNote(null);
    setUrlInvalidWarning(null);
    setExternalAvailability('active');
    setAvailabilityMessage('');
    setPlatform('youtube');
    setContentType('video');
    setAspectRatio('auto');
    setEmbedUrl('');
    setTitle('');
    setDescription('');
    setPreviewImage('');
    setMediaUrl('');
    setMediaAssetId('');
    setMimeType('');
    setFileSizeBytes(0);
    setAuthorName('ASAKA ZIYO');
    setCategorySlug('media');
    setTagsText('');
    setStatus('published');
    setDisplayOrder(0);
  };

  const handleResolveUrl = async () => {
    if (!urlInput.trim()) return;
    setResolvingUrl(true);
    setResolveNote(null);
    setUrlInvalidWarning(null);
    setError(null);

    const staticCheck = detectSocialUrlStatic(urlInput.trim());
    if (!staticCheck.valid) {
      setUrlInvalidWarning(
        staticCheck.error ||
          'Havola qoʻllab-quvvatlanmaydi. YouTube, Facebook, Instagram, TikTok yoki toʻgʻridan-toʻgʻri MP4/rasm havolasini kiriting.'
      );
      setResolvingUrl(false);
      return;
    }

    try {
      const res = await fetch('/api/editorial/admin/posts/resolve-url', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setUrlInvalidWarning(data?.reason || data?.error || 'Havolani aniqlab boʻlmadi.');
        return;
      }
      setPlatform(data.platform);
      setContentType(data.contentType);
      setAspectRatio(data.aspectRatio || staticCheck.aspectRatio || 'auto');
      setUrlInput(data.normalizedUrl || urlInput.trim());
      setEmbedUrl(data.embedUrl || '');
      if (data.suggestedTitle) setTitle(data.suggestedTitle);
      if (data.suggestedDescription) setDescription(data.suggestedDescription);
      if (data.suggestedPreviewImage) setPreviewImage(data.suggestedPreviewImage);
      if (data.suggestedAuthor) setAuthorName(data.suggestedAuthor);
      if (data.platform === 'direct') {
        setMediaUrl(data.normalizedUrl || urlInput.trim());
      } else {
        setMediaUrl('');
      }
      setMediaAssetId('');

      if (data.embedRestricted) {
        setExternalAvailability('unavailable_or_private');
        setAvailabilityMessage(
          data.reason ||
            'Bu post yopiq (private), oʻchirilgan yoki platforma tomonidan embed cheklangan.'
        );
        setResolveNote(
          data.reason ||
            'Diqqat: ushbu video/post private yoki embed cheklangan. Muqobil yechim: ommaviy (public) havola kiriting yoki MP4 faylni toʻgʻridan-toʻgʻri yuklang.'
        );
      } else if (data.resolvedMetadata) {
        setExternalAvailability('active');
        setAvailabilityMessage('');
        setResolveNote(
          `Muvaffaqiyatli aniqlandi: ${String(data.platform).toUpperCase()} (${data.contentType}). Quyidagi jonli preview orqali tekshiring!`
        );
      } else {
        setExternalAvailability('active');
        setAvailabilityMessage('');
        setResolveNote(
          data.reason ||
            'Platforma aniqlandi. Quyidagi jonli preview orqali koʻrinishini tekshirib, sarlavhani kiriting.'
        );
      }
    } catch (err: any) {
      setResolveNote(err?.message || 'Havolani tekshirishda tarmoq xatoligi.');
    } finally {
      setResolvingUrl(false);
    }
  };

  const handleDirectUpload = async (file: File, target: 'media' | 'cover') => {
    setUploadingFile(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Faylni oʻqib boʻlmadi'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/editorial/admin/media/upload', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          dataUrl,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          title: title || file.name,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok || !json?.asset?.url) {
        throw new Error(json?.error || 'Faylni saqlashda xatolik');
      }
      const asset = json.asset;
      if (target === 'cover') {
        setPreviewImage(asset.url);
      } else {
        setPlatform('direct');
        setContentType((file.type || '').startsWith('video/') ? 'video' : 'photo');
        setMediaUrl(asset.url);
        setMediaAssetId(asset.id);
        setMimeType(asset.mimeType || file.type);
        setFileSizeBytes(asset.sizeBytes || file.size);
        setUrlInput(asset.url);
        if (!previewImage && !(file.type || '').startsWith('video/')) {
          setPreviewImage(asset.url);
        }
        if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      onStatus?.(`Fayl persistent storage'ga saqlandi (${formatBytes(asset.sizeBytes || file.size)})`);
    } catch (err: any) {
      setError(err?.message || 'Yuklashda xatolik');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Sarlavha kiritilishi shart.');
      return;
    }
    const candidateUrl = urlInput.trim() || mediaUrl.trim();
    if (platform !== 'direct' && candidateUrl) {
      const check = detectSocialUrlStatic(candidateUrl);
      if (!check.valid) {
        setError(check.error || 'Havola notoʻgʻri yoki qoʻllab-quvvatlanmaydi.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        id: editingId || undefined,
        platform,
        originalUrl: candidateUrl,
        embedUrl: embedUrl.trim() || undefined,
        contentType,
        aspectRatio,
        title: title.trim(),
        description: description.trim(),
        previewImage: previewImage.trim(),
        mediaAssetId: mediaAssetId || undefined,
        mediaUrl: mediaUrl || undefined,
        mimeType: mimeType || undefined,
        fileSizeBytes: fileSizeBytes || undefined,
        authorName: authorName.trim() || 'ASAKA ZIYO',
        categorySlug: categorySlug.trim() || 'media',
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        status,
        displayOrder: Number(displayOrder) || 0,
        externalAvailability,
        availabilityMessage: availabilityMessage || undefined,
      };

      const res = await fetch('/api/editorial/admin/posts', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Postni saqlab boʻlmadi');
      }
      resetForm();
      await loadPosts();
      onStatus?.('Post muvaffaqiyatli saqlandi va Firestore bazasiga tasdiqlangan holda yozildi!');
    } catch (err: any) {
      setError(err?.message || 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckAvailability = async (id: string) => {
    setCheckingId(id);
    try {
      const res = await fetch(`/api/editorial/admin/posts/${encodeURIComponent(id)}/check-availability`, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        await loadPosts();
        onStatus?.(`Holat tekshirildi: ${json.item?.externalAvailability}`);
      }
    } finally {
      setCheckingId(null);
    }
  };

  const handleSoftDelete = async (id: string) => {
    const res = await fetch(`/api/editorial/admin/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAdminAuthHeaders(),
    });
    if (res.ok) {
      await loadPosts();
      onStatus?.('Post savatga (soft-delete) oʻtkazildi.');
    }
  };

  const handleRestore = async (id: string) => {
    const res = await fetch(`/api/editorial/admin/posts/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
    });
    if (res.ok) {
      await loadPosts();
      onStatus?.('Post muvaffaqiyatli tiklandi.');
    }
  };

  const startEdit = (post: SocialMediaPost) => {
    setEditingId(post.id);
    setPlatform(post.platform);
    setContentType(post.contentType);
    setAspectRatio(post.aspectRatio || 'auto');
    setUrlInput(post.originalUrl || '');
    setEmbedUrl(post.embedUrl || '');
    setExternalAvailability(post.externalAvailability || 'active');
    setAvailabilityMessage(post.availabilityMessage || '');
    setTitle(post.title);
    setDescription(post.description || '');
    setPreviewImage(post.previewImage || '');
    setMediaUrl(post.mediaUrl || '');
    setMediaAssetId(post.mediaAssetId || '');
    setMimeType(post.mimeType || '');
    setFileSizeBytes(post.fileSizeBytes || 0);
    setAuthorName(post.authorName || 'ASAKA ZIYO');
    setCategorySlug(post.categorySlug || 'media');
    setTagsText((post.tags || []).join(', '));
    setStatus(post.status);
    setDisplayOrder(post.displayOrder || 0);
    setResolveNote(null);
    setUrlInvalidWarning(null);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#081612] text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#064E3B] dark:focus:border-[#C8A85E]';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Link2 className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>{editingId ? 'Postni tahrirlash' : 'Yangi Post qoʻshish (YouTube / Facebook / Instagram / TikTok / MP4)'}</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Havolani joylashtiring — tizim platformani avtomatik aniqlaydi va nashr qilishdan oldin jonli preview koʻrsatadi.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
            >
              Yangi post yaratish
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* URL Auto-Detect Row */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
            1. YouTube, Facebook, Instagram, TikTok yoki toʻgʻridan-toʻgʻri MP4/Rasm havolasi
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setUrlInvalidWarning(null);
              }}
              placeholder="https://youtube.com/watch?v=... | https://youtu.be/... | https://instagram.com/reel/... | https://facebook.com/... | https://tiktok.com/..."
              className={inputCls}
            />
            <button
              type="button"
              disabled={resolvingUrl || !urlInput.trim()}
              onClick={() => void handleResolveUrl()}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {resolvingUrl ? 'Tekshirilmoqda...' : 'Aniqlash va Preview'}
            </button>
          </div>
          {urlInvalidWarning && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{urlInvalidWarning}</span>
            </p>
          )}
          {resolveNote && (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
              {resolveNote}
            </p>
          )}
        </div>

        {/* Live Playable Preview Before Publishing */}
        {(urlInput.trim() || mediaUrl.trim() || embedUrl.trim()) && !urlInvalidWarning && (
          <div className="rounded-2xl border border-[#064E3B]/20 dark:border-[#C8A85E]/25 bg-stone-50 dark:bg-[#071510] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#064E3B] dark:text-[#C8A85E]">
                <Play className="w-4 h-4" />
                <span>Nashrdan oldingi jonli Preview ({platform.toUpperCase()} · {contentType})</span>
              </div>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                Format: {aspectRatio === 'auto' ? 'Avtomatik' : aspectRatio}
              </span>
            </div>
            <UniversalMediaEmbed
              platform={platform}
              contentType={contentType}
              aspectRatio={aspectRatio}
              originalUrl={urlInput.trim() || mediaUrl.trim()}
              embedUrl={embedUrl.trim() || undefined}
              mediaUrl={mediaUrl.trim() || undefined}
              previewImage={previewImage.trim() || undefined}
              title={title.trim() || 'ASAKA ZIYO Media Preview'}
              externalAvailability={externalAvailability}
              availabilityMessage={availabilityMessage || undefined}
              compact
            />
          </div>
        )}

        {/* Direct Upload Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10">
          <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
            <span className="font-semibold text-stone-700 dark:text-stone-200 flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>Toʻgʻridan-toʻgʻri Video/Rasm yuklash (Offline ruxsatli)</span>
            </span>
            <input
              type="file"
              accept="video/*,image/*"
              disabled={uploadingFile}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleDirectUpload(f, 'media');
              }}
              className="text-xs max-w-[160px]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
            <span className="font-semibold text-stone-700 dark:text-stone-200 flex items-center gap-2">
              <Film className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>Qoʻlda Preview (Muqova) rasmi yuklash</span>
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingFile}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleDirectUpload(f, 'cover');
              }}
              className="text-xs max-w-[160px]"
            />
          </label>
        </div>

        <form onSubmit={handleSavePost} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-500">Platforma</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value as SocialMediaPlatform)} className={inputCls}>
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="tiktok">TikTok</option>
                <option value="direct">ASAKA ZIYO (Direct MP4/Rasm)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Kontent turi</label>
              <select value={contentType} onChange={(e) => setContentType(e.target.value as SocialMediaContentType)} className={inputCls}>
                <option value="video">Video</option>
                <option value="reel">Reels</option>
                <option value="short">Shorts</option>
                <option value="photo">Rasm</option>
                <option value="post">Post</option>
                <option value="carousel">Karusel</option>
                <option value="playlist">YouTube Playlist</option>
                <option value="channel">YouTube Kanal</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Video nisbati (Aspect)</label>
              <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as MediaAspectRatio)} className={inputCls}>
                <option value="auto">Avtomatik</option>
                <option value="16:9">16:9 (Gorizontal)</option>
                <option value="9:16">9:16 (Shorts / Reels)</option>
                <option value="1:1">1:1 (Kvadrat)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Nashr holati</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as any)} className={inputCls}>
                <option value="published">Nashr qilingan</option>
                <option value="draft">Qoralama</option>
                <option value="scheduled">Rejalashtirilgan</option>
                <option value="archived">Arxivlangan</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Tartib raqami</label>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-500">Sarlavha *</label>
              <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Muallif / Kanal nomi</label>
              <input type="text" value={authorName} onChange={(e) => setAuthorName(e.target.value)} className={inputCls} />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-500">Tavsif</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-500">Preview rasmi URL</label>
              <input type="text" value={previewImage} onChange={(e) => setPreviewImage(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Kategoriya slug</label>
              <input type="text" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Teglar (vergul bilan)</label>
              <input type="text" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="quron, juma, video" className={inputCls} />
            </div>
          </div>

          {previewImage && (
            <div className="flex items-center gap-4 p-3 rounded-xl border border-stone-200 dark:border-white/10">
              <img src={previewImage} alt="Preview" className="w-28 h-16 rounded-lg object-cover bg-black" />
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-stone-900 dark:text-white">{title || 'Sarlavhasiz post'}</p>
                <p className="text-stone-500">
                  Platforma: <strong>{platform.toUpperCase()}</strong> · Offline Yuklab olish:{' '}
                  <strong>{platform === 'direct' && mediaUrl ? 'Ruxsat etilgan (Direct)' : 'Taqiqlangan (Asl platformada ochiladi)'}</strong>
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving || uploadingFile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saqlanmoqda...' : editingId ? 'Oʻzgarishlarni saqlash' : 'Postni joylash'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Posts Table */}
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-stone-900 dark:text-white">
            Barcha Media Postlar ({posts.length})
          </h3>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => setIncludeDeleted(e.target.checked)}
              />
              <span>Oʻchirilganlarni koʻrsatish</span>
            </label>
            <button
              type="button"
              onClick={() => void loadPosts()}
              className="p-2 rounded-lg border border-stone-300 dark:border-white/15 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-stone-500 py-6 text-center">Yuklanmoqda...</p>
        ) : posts.length === 0 ? (
          <p className="text-xs text-stone-500 py-8 text-center">Hozircha postlar qoʻshilmagan.</p>
        ) : (
          <div className="space-y-2.5">
            {posts.map((post) => (
              <div
                key={post.id}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  post.isDeleted
                    ? 'border-red-300/60 dark:border-red-500/30 opacity-70'
                    : 'border-stone-200 dark:border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {post.previewImage ? (
                    <img src={post.previewImage} alt={post.title} className="w-16 h-12 rounded-lg object-cover shrink-0 bg-black" />
                  ) : (
                    <div className="w-16 h-12 rounded-lg bg-[#064E3B]/15 flex items-center justify-center shrink-0">
                      <Video className="w-5 h-5 text-[#064E3B]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-[#064E3B] text-white font-bold uppercase">
                        {post.platform}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-white/10 font-semibold">
                        {post.contentType}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                        {post.status}
                      </span>
                      {post.externalAvailability === 'unavailable_or_private' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold">
                          Cheklangan/Oʻchirilgan
                        </span>
                      )}
                      {post.isDeleted && (
                        <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-600 font-semibold">
                          Soft-deleted
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-stone-900 dark:text-white truncate mt-0.5">{post.title}</p>
                    <p className="text-[11px] text-stone-500 truncate">{post.originalUrl}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {post.platform !== 'direct' && (
                    <button
                      type="button"
                      disabled={checkingId === post.id}
                      onClick={() => void handleCheckAvailability(post.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-[11px] font-semibold cursor-pointer"
                    >
                      {checkingId === post.id ? '...' : 'Holatni tekshirish'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(post)}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-[11px] font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  {post.isDeleted ? (
                    <button
                      type="button"
                      onClick={() => void handleRestore(post.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Tiklash
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSoftDelete(post.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-400/50 text-red-600 dark:text-red-300 text-[11px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Savatga
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. ADMIN MEDIA STORAGE MANAGER (Persistence, SHA-256, Soft/Hard Delete)
// ============================================================================
export const AdminMediaStorageManager: React.FC<{ onStatus?: (msg: string) => void }> = ({ onStatus }) => {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/editorial/admin/storage-manager', {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Storage maʼlumotlarini yuklab boʻlmadi');
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Yuklashda xatolik');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleSoftDelete = async (id: string) => {
    const res = await fetch(`/api/editorial/admin/media/${encodeURIComponent(id)}/soft-delete`, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
    });
    if (res.ok) {
      await loadReport();
      onStatus?.('Media fayl soft-delete qilindi (tiklash mumkin).');
    }
  };

  const handleRestore = async (id: string) => {
    const res = await fetch(`/api/editorial/admin/media/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
    });
    if (res.ok) {
      await loadReport();
      onStatus?.('Media fayl tiklandi.');
    }
  };

  const handlePermanentDelete = async (id: string) => {
    const res = await fetch(`/api/editorial/admin/media/${encodeURIComponent(id)}/permanent-delete`, {
      method: 'DELETE',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ confirmation: 'CONFIRM_DELETE' }),
    });
    setConfirmPermanentId(null);
    if (res.ok) {
      await loadReport();
      onStatus?.('Media fayl butunlay oʻchirildi.');
    }
  };

  const items: any[] = report?.assets || report?.items || [];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>Media Storage Manager (Persistent Storage & Integrity)</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Barcha yuklangan fayllar SHA-256 nazorati, saqlash muhiti (Firebase Storage / Firestore / Disk) va soft-delete himoyasi bilan boshqariladi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Yangilash
          </button>
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-300">{error}</p>}

        {report && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Jami fayllar', val: report.totalAssets ?? items.length },
              { label: 'Faol fayllar', val: report.activeAssets ?? 0 },
              { label: 'Soft-deleted', val: report.softDeletedAssets ?? 0 },
              { label: 'Jami hajm', val: formatBytes(report.totalSizeBytes ?? 0) },
              { label: 'Orphan fayllar', val: report.orphanUrlsCount ?? 0 },
            ].map((stat) => (
              <div key={stat.label} className="p-3 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10">
                <p className="text-[11px] text-stone-500">{stat.label}</p>
                <p className="text-lg font-bold font-mono-numbers text-stone-900 dark:text-white mt-0.5">{stat.val}</p>
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <p className="text-xs text-stone-500 py-8 text-center">Yuklanmoqda...</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-stone-500 py-8 text-center">Hozircha yuklangan media fayllar yoʻq.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-white/10 text-stone-500">
                  <th className="py-2 pr-3">Fayl</th>
                  <th className="py-2 pr-3">Backend & Path</th>
                  <th className="py-2 pr-3">Hajm</th>
                  <th className="py-2 pr-3">SHA-256 / Holat</th>
                  <th className="py-2 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/[0.06]">
                {items.map((a) => (
                  <tr key={a.id} className={a.isDeleted ? 'opacity-60' : ''}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-stone-900 dark:text-white truncate max-w-[200px]">{a.fileName || a.id}</p>
                      <p className="text-[11px] text-stone-500">{a.mimeType}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        {a.storageBackend || 'unknown'}
                      </span>
                      <p className="text-stone-500 truncate max-w-[220px] mt-0.5">{a.storagePath || a.url}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-numbers">{formatBytes(a.sizeBytes)}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">
                      <p className="truncate max-w-[120px]">{a.sha256 ? `${a.sha256.slice(0, 12)}...` : '—'}</p>
                      <span className={a.isDeleted ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}>
                        {a.isDeleted ? 'Soft-deleted' : a.integrityOk === false ? 'Tekshirish kerak' : 'Sogʻlom'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {a.url && (
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-2 py-1 rounded border border-stone-300 dark:border-white/15"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {a.isDeleted ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRestore(a.id)}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Tiklash
                          </button>
                          {confirmPermanentId === a.id ? (
                            <button
                              type="button"
                              onClick={() => void handlePermanentDelete(a.id)}
                              className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                            >
                              Tasdiqlash (Butunlay)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmPermanentId(a.id)}
                              className="px-2.5 py-1 rounded border border-red-400 text-red-600 dark:text-red-300 font-semibold cursor-pointer"
                            >
                              Butunlay oʻchirish
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(a.id)}
                          className="px-2.5 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                        >
                          Savatga
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. ADMIN BRAND LOGO VIDEO INTRO MANAGER
// ============================================================================
export const AdminBrandIntroManager: React.FC<{ onStatus?: (msg: string) => void }> = ({ onStatus }) => {
  const [config, setConfig] = useState<BrandIntroClientConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/intro/config', { cache: 'no-store' });
      const data = await res.json();
      if (data?.ok && data?.config) setConfig(data.config);
    } catch {
      setError('Intro konfiguratsiyasini yuklab boʻlmadi');
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleUploadIntroVideo = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Video faylni oʻqib boʻlmadi'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/editorial/admin/media/upload', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          dataUrl,
          fileName: file.name,
          mimeType: file.type || 'video/mp4',
          title: 'ASAKA ZIYO Brand Intro Video',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok || !json?.asset?.url) {
        throw new Error(json?.error || 'Videoni yuklab boʻlmadi');
      }
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              videoUrl: json.asset.url,
              mimeType: json.asset.mimeType || 'video/mp4',
              sizeBytes: json.asset.sizeBytes || file.size,
            }
          : prev
      );
      onStatus?.('Yangi intro video yuklandi. «Saqlash» tugmasini bosing.');
    } catch (err: any) {
      setError(err?.message || 'Yuklashda xatolik');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/intro/config', {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          active: config.active,
          videoUrl: config.videoUrl,
          fallbackLogoUrl: config.fallbackLogoUrl,
          showMode: config.showMode,
          titleUz: config.titleUz,
          subtitleUz: config.subtitleUz,
          aspectRatio: config.aspectRatio,
          durationSec: config.durationSec,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Saqlashda xatolik');
      setConfig(data.config);
      onStatus?.(`Brand Video Intro saqlandi (Versiya v${data.config.version}).`);
    } catch (err: any) {
      setError(err?.message || 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  };

  if (!config) return <p className="text-xs text-stone-500 py-8 text-center">Yuklanmoqda...</p>;

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#081612] text-sm text-stone-900 dark:text-stone-100';

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
            <span>ASAKA ZIYO Logo Video Intro Boshqaruvi (v{config.version})</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Ilova ochilishidagi rasmiy video intro sozlamalari barcha Web App, PWA va Telegram Mini App foydalanuvchilarida sinxron ishlaydi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => triggerReplayBrandIntro()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C8A85E]/50 text-xs font-bold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" /> Jonli koʻrish (Preview)
        </button>
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-300">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl overflow-hidden bg-[#04120E] border border-white/10 flex flex-col items-center justify-center p-3">
          <video
            key={config.videoUrl}
            src={config.videoUrl}
            controls
            muted
            playsInline
            className="max-h-[340px] rounded-xl bg-black"
          />
          <p className="text-[11px] text-stone-400 mt-2 truncate max-w-full">{config.videoUrl}</p>
        </div>

        <form onSubmit={handleSave} className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-500">Holati</label>
              <select
                value={config.active ? 'active' : 'inactive'}
                onChange={(e) => setConfig({ ...config, active: e.target.value === 'active' })}
                className={inputCls}
              >
                <option value="active">Faol</option>
                <option value="inactive">Oʻchirilgan</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Koʻrsatish tartibi</label>
              <select
                value={config.showMode}
                onChange={(e) => setConfig({ ...config, showMode: e.target.value as any })}
                className={inputCls}
              >
                <option value="first_visit">Birinchi kirishda (Tavsiya etiladi)</option>
                <option value="always">Har safar</option>
                <option value="disabled">Koʻrsatilmasin</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Nisbat (Aspect Ratio)</label>
              <select
                value={config.aspectRatio}
                onChange={(e) => setConfig({ ...config, aspectRatio: e.target.value as any })}
                className={inputCls}
              >
                <option value="9:16">9:16 (Vertikal)</option>
                <option value="16:9">16:9 (Gorizontal)</option>
                <option value="1:1">1:1 (Kvadrat)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-500">Sarlavha</label>
              <input
                type="text"
                value={config.titleUz}
                onChange={(e) => setConfig({ ...config, titleUz: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-500">Qisqa shior</label>
              <input
                type="text"
                value={config.subtitleUz}
                onChange={(e) => setConfig({ ...config, subtitleUz: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-500">Video URL</label>
            <input
              type="text"
              value={config.videoUrl}
              onChange={(e) => setConfig({ ...config, videoUrl: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              Yangi MP4/WebM intro video yuklash (Persistent Storage):
            </span>
            <input
              type="file"
              accept="video/mp4,video/webm"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadIntroVideo(f);
              }}
              className="text-xs"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saqlanmoqda...' : 'Intro sozlamalarini saqlash'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// 4. ADMIN EMPLOYEES, TELEGRAM USERS, ACTIVE SESSIONS & AUTH AUDIT MANAGER
// ============================================================================
export const AdminAuthRbacManager: React.FC<{ onStatus?: (msg: string) => void }> = ({ onStatus }) => {
  const [subTab, setSubTab] = useState<'employees' | 'users' | 'sessions' | 'audit'>('employees');
  const [employees, setEmployees] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New employee form
  const [newLoginId, setNewLoginId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'ADMIN' | 'EDITOR' | 'MEDIA_MANAGER' | 'MODERATOR' | 'OPERATOR' | 'SUPER_ADMIN'>('EDITOR');
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = getAdminAuthHeaders();
      const [eRes, uRes, sRes, aRes] = await Promise.all([
        fetch('/api/admin/employees', { headers, cache: 'no-store' }),
        fetch('/api/admin/users', { headers, cache: 'no-store' }),
        fetch('/api/admin/auth/sessions', { headers, cache: 'no-store' }),
        fetch('/api/admin/auth/audit-logs?limit=100', { headers, cache: 'no-store' }),
      ]);
      const [eJson, uJson, sJson, aJson] = await Promise.all([
        eRes.json().catch(() => ({})),
        uRes.json().catch(() => ({})),
        sRes.json().catch(() => ({})),
        aRes.json().catch(() => ({})),
      ]);
      if (eRes.ok && eJson.ok) setEmployees(eJson.employees || []);
      if (uRes.ok && uJson.ok) setUsers(uJson.users || []);
      if (sRes.ok && sJson.ok) setSessions(sJson.sessions || []);
      if (aRes.ok && aJson.ok) setAuditLogs(aJson.logs || []);
      if (!eRes.ok && eRes.status === 403) {
        setError('Sizning rolingiz xodimlar va RBAC boshqaruviga ruxsat bermaydi (403 Forbidden).');
      }
    } catch (err: any) {
      setError(err?.message || 'Yuklashda xatolik');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          loginId: newLoginId.trim(),
          fullName: newFullName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Xodim yaratib boʻlmadi');
      setNewLoginId('');
      setNewFullName('');
      setNewEmail('');
      setNewPassword('');
      await loadAll();
      onStatus?.(`Yangi xodim yaratildi: ${data.employee?.fullName} (${data.employee?.role})`);
    } catch (err: any) {
      setError(err?.message || 'Xatolik');
    } finally {
      setCreating(false);
    }
  };

  const handleChangeEmployeeRole = async (id: string, role: string) => {
    setError(null);
    const res = await fetch(`/api/admin/employees/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      setError(data?.error || 'Rolni oʻzgartirish rad etildi');
      return;
    }
    await loadAll();
    onStatus?.('Xodim roli yangilandi.');
  };

  const handleToggleEmployeeStatus = async (id: string, current: string) => {
    const next = current === 'active' ? 'suspended' : 'active';
    const res = await fetch(`/api/admin/employees/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      await loadAll();
      onStatus?.(`Xodim holati: ${next}`);
    }
  };

  const handleToggleUserStatus = async (id: string, current: string) => {
    const next = current === 'active' ? 'suspended' : 'active';
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      await loadAll();
      onStatus?.(`Foydalanuvchi holati: ${next}`);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const res = await fetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
    });
    if (res.ok) {
      await loadAll();
      onStatus?.('Sessiya yopildi.');
    }
  };

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#081612] text-xs text-stone-900 dark:text-stone-100';

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>Dual Auth, Xodimlar RBAC, Telegram Profillar & Audit</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Super Admin himoyasi (anti-escalation), PBKDF2-SHA512 parol xeshlash, doimiy Telegram profillar va real sessiyalar nazorati.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Yangilash
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'employees', label: `Xodimlar (${employees.length})` },
            { id: 'users', label: `Telegram Foydalanuvchilar (${users.length})` },
            { id: 'sessions', label: `Faol Sessiyalar (${sessions.length})` },
            { id: 'audit', label: `Auth Audit (${auditLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                  : 'border border-stone-300 dark:border-white/15 text-stone-700 dark:text-stone-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <p className="text-xs text-stone-500 py-6 text-center">Yuklanmoqda...</p>
        ) : subTab === 'employees' ? (
          <div className="space-y-5">
            <form onSubmit={handleCreateEmployee} className="p-4 rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-3">
              <p className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Yangi xodim qoʻshish
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <input required value={newLoginId} onChange={(e) => setNewLoginId(e.target.value)} placeholder="Login ID (masalan: editor1)" className={inputCls} />
                <input required value={newFullName} onChange={(e) => setNewFullName(e.target.value)} placeholder="Toʻliq ism" className={inputCls} />
                <input required type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email" className={inputCls} />
                <input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Parol (kamida 8 belgi)" className={inputCls} />
                <select value={newRole} onChange={(e) => setNewRole(e.target.value as any)} className={inputCls}>
                  <option value="EDITOR">EDITOR</option>
                  <option value="MEDIA_MANAGER">MEDIA_MANAGER</option>
                  <option value="MODERATOR">MODERATOR</option>
                  <option value="OPERATOR">OPERATOR</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Yaratilmoqda...' : 'Xodim yaratish'}
              </button>
            </form>

            <div className="space-y-2.5">
              {employees.map((emp) => (
                <div key={emp.employeeId} className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-stone-900 dark:text-white">
                      {emp.fullName} <span className="font-mono text-xs text-stone-500">(@{emp.loginId})</span>
                    </p>
                    <p className="text-xs text-stone-500">{emp.email} · Holat: <strong>{emp.status}</strong></p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={emp.role}
                      onChange={(e) => void handleChangeEmployeeRole(emp.employeeId, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#081612] text-xs font-semibold"
                    >
                      {['SUPER_ADMIN', 'ADMIN', 'EDITOR', 'MEDIA_MANAGER', 'MODERATOR', 'OPERATOR'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleToggleEmployeeStatus(emp.employeeId, emp.status)}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                    >
                      {emp.status === 'active' ? 'Muzlatish' : 'Faollashtirish'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : subTab === 'users' ? (
          <div className="space-y-2.5">
            {users.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">Hozircha Telegram orqali kirgan foydalanuvchilar yoʻq.</p>
            ) : (
              users.map((u) => (
                <div key={u.internalUserId} className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-stone-900 dark:text-white">
                      {u.firstName} {u.lastName || ''}{' '}
                      {u.telegramUsername && <span className="text-xs text-stone-500">@{u.telegramUsername}</span>}
                    </p>
                    <p className="text-xs text-stone-500 font-mono-numbers">
                      ID: {u.internalUserId} · Provider: {u.authProvider} · Holat: <strong>{u.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleUserStatus(u.internalUserId, u.status)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    {u.status === 'active' ? 'Bloklash' : 'Faollashtirish'}
                  </button>
                </div>
              ))
            )}
          </div>
        ) : subTab === 'sessions' ? (
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div key={s.sessionId} className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-stone-900 dark:text-white">
                    {s.subjectType.toUpperCase()} · {s.subjectId} ({s.role})
                  </p>
                  <p className="text-stone-500">
                    Platforma: {s.platform} · Qurilma: {s.deviceLabel || 'Nomaʼlum'} · Tugash: {new Date(s.expiresAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevokeSession(s.sessionId)}
                  className="px-3 py-1.5 rounded-lg border border-red-400/50 text-red-600 dark:text-red-300 font-semibold cursor-pointer"
                >
                  Sessiyani yopish
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl border border-stone-200 dark:border-white/10 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#064E3B] dark:text-[#C8A85E]">{log.action}</span>
                  <span className="text-stone-500"> · Actor: {log.actorId}</span>
                  {log.targetId && <span className="text-stone-500"> → {log.targetId}</span>}
                  {log.detail && <p className="text-stone-600 dark:text-stone-300 mt-0.5">{log.detail}</p>}
                </div>
                <span className="text-[11px] font-mono-numbers text-stone-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
