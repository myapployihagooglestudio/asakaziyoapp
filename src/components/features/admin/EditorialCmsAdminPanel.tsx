import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Newspaper,
  Headphones,
  Film,
  Images,
  Megaphone,
  CalendarDays,
  FolderTree,
  Upload,
  BarChart3,
  Plus,
  Save,
  Eye,
  Archive,
  Send,
  ArrowUp,
  ArrowDown,
  Trash2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  X,
  History,
  ShieldCheck,
  AlertTriangle,
  Database,
  HardDrive,
} from 'lucide-react';
import { SupportedLocale } from '../../../types';
import {
  EditorialAnnouncementCategory,
  EditorialAnnouncementItem,
  EditorialAnalyticsSummary,
  EditorialArticle,
  EditorialAudioCategory,
  EditorialAudioItem,
  EditorialAuthor,
  EditorialBlockType,
  EditorialCategory,
  EditorialContentBlock,
  EditorialEventItem,
  EditorialGalleryItem,
  EditorialNewsItem,
  EditorialPersistenceDiagnostics,
  EditorialReelItem,
  EditorialWorkflowStatus,
  MediaLibraryAsset,
} from '../../../types/editorial';
import { editorialApi, formatEditorialDateTime, notifyEditorialUpdated } from '../../../utils/editorialClient';
import { getActiveAdminToken, getActiveFirebaseIdToken } from '../../../utils/firebaseClient';

type CmsTab =
  | 'articles'
  | 'news'
  | 'audio'
  | 'reels'
  | 'galleries'
  | 'announcements'
  | 'events'
  | 'taxonomy'
  | 'media_library'
  | 'analytics';

const STATUS_LABELS: Record<EditorialWorkflowStatus, string> = {
  draft: 'Qoralama',
  in_review: 'Tekshiruvda',
  approved: 'Tasdiqlangan',
  scheduled: 'Rejalashtirilgan',
  published: 'Chop etilgan',
  archived: 'Arxivlangan',
};

const STATUS_STYLES: Record<EditorialWorkflowStatus, string> = {
  draft: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  in_review: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  approved: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  scheduled: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  published: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  archived: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

const BLOCK_TYPE_LABELS: Record<EditorialBlockType, string> = {
  paragraph: 'Matn (Paragraf)',
  heading2: 'Sarlavha H2',
  heading3: 'Ichki sarlavha H3',
  quote: 'Iqtibos',
  list: 'Roʻyxat',
  table: 'Jadval',
  image: 'Rasm bloki',
  audio: 'Audio blok',
  video: 'Video blok',
  callout: 'Muhim eslatma',
};

function makeBlock(type: EditorialBlockType): EditorialContentBlock {
  const id = `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'list') return { id, type, items: ['1-band', '2-band'], ordered: false };
  if (type === 'table') return { id, type, headers: ['Ustun 1', 'Ustun 2'], rows: [['Qiymat 1', 'Qiymat 2']] };
  if (type === 'image') return { id, type, imageUrl: '', caption: '', credit: '', altText: '' };
  if (type === 'audio' || type === 'video') return { id, type, title: '', mediaUrl: '' };
  if (type === 'quote') return { id, type, text: '', attribution: '' };
  return { id, type, text: '' };
}

export const EditorialCmsAdminPanel: React.FC<{ onRecordAudit?: (msg: string) => void }> = ({
  onRecordAudit,
}) => {
  const [subTab, setSubTab] = useState<CmsTab>('articles');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [articles, setArticles] = useState<EditorialArticle[]>([]);
  const [newsList, setNewsList] = useState<EditorialNewsItem[]>([]);
  const [audioList, setAudioList] = useState<EditorialAudioItem[]>([]);
  const [reelsList, setReelsList] = useState<EditorialReelItem[]>([]);
  const [galleries, setGalleries] = useState<EditorialGalleryItem[]>([]);
  const [announcements, setAnnouncements] = useState<EditorialAnnouncementItem[]>([]);
  const [events, setEvents] = useState<EditorialEventItem[]>([]);
  const [categories, setCategories] = useState<EditorialCategory[]>([]);
  const [authors, setAuthors] = useState<EditorialAuthor[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<MediaLibraryAsset[]>([]);
  const [analytics, setAnalytics] = useState<EditorialAnalyticsSummary | null>(null);
  const [diagnostics, setDiagnostics] = useState<EditorialPersistenceDiagnostics | null>(null);
  const [reconciling, setReconciling] = useState(false);

  // Article Editor State
  const [editingArticle, setEditingArticle] = useState<Partial<EditorialArticle> | null>(null);
  const [articleTelegramPush, setArticleTelegramPush] = useState(false);
  const [articlePreviewOpen, setArticlePreviewOpen] = useState(false);
  const [articleTranslationLang, setArticleTranslationLang] = useState<SupportedLocale>('uz-Cyrl');
  const [articleStatusFilter, setArticleStatusFilter] = useState<'all' | EditorialWorkflowStatus>('all');

  // News Editor State
  const [editingNews, setEditingNews] = useState<Partial<EditorialNewsItem> | null>(null);
  const [newsTelegramPush, setNewsTelegramPush] = useState(false);

  // Audio / Reel / Gallery / Announcement / Event Editors
  const [editingAudio, setEditingAudio] = useState<Partial<EditorialAudioItem> | null>(null);
  const [editingReel, setEditingReel] = useState<Partial<EditorialReelItem> | null>(null);
  const [editingGallery, setEditingGallery] = useState<Partial<EditorialGalleryItem> | null>(null);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Partial<EditorialAnnouncementItem> | null>(null);
  const [editingEvent, setEditingEvent] = useState<Partial<EditorialEventItem> | null>(null);

  // Category & Author Forms
  const [newCategory, setNewCategory] = useState({ name: '', slug: '', description: '', order: 15 });
  const [newAuthor, setNewAuthor] = useState({ name: '', role: '', bio: '', avatarUrl: '' });

  // Media Library Upload
  const [mediaMeta, setMediaMeta] = useState({ altText: '', caption: '', credit: '' });
  const [autoPublishOnUpload, setAutoPublishOnUpload] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [mediaSearch, setMediaSearch] = useState('');
  const [copiedAssetId, setCopiedAssetId] = useState<string | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 5000);
  };

  const loadOverview = useCallback(async () => {
    const token = getActiveAdminToken();
    if (!token) {
      setLoading(false);
      flash('err', 'Admin sessiya tokeni topilmadi. Qayta kiring.');
      return;
    }
    setLoading(true);
    try {
      const fbToken = await getActiveFirebaseIdToken().catch(() => null);
      const [data, diagRes] = await Promise.all([
        editorialApi.adminOverview(token),
        editorialApi.adminDiagnostics(token, fbToken || undefined).catch(() => null),
      ]);
      setArticles(data.articles || []);
      setNewsList(data.news || []);
      setAudioList(data.audio || []);
      setReelsList(data.reels || []);
      setGalleries(data.galleries || []);
      setAnnouncements(data.announcements || []);
      setEvents(data.events || []);
      setCategories(data.categories || []);
      setAuthors(data.authors || []);
      setMediaLibrary(data.mediaLibrary || []);
      setAnalytics(data.analytics || null);
      if (diagRes?.diagnostics) setDiagnostics(diagRes.diagnostics);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'CMS maʼlumotlarini yuklab boʻlmadi.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleReconcileEditorial = async () => {
    const token = getActiveAdminToken();
    if (!token) return flash('err', 'Admin sessiya tokeni topilmadi.');
    setReconciling(true);
    try {
      const res = await editorialApi.adminReconcile(token);
      if (res.diagnostics) setDiagnostics(res.diagnostics);
      if (res.remaining > 0 || res.backfill.failed > 0) {
        flash(
          'err',
          `Sinxronlash qisman bajarildi: ${res.reconciled + res.backfill.synced} yozildi, ${res.remaining + res.backfill.failed} xato qoldi.`
        );
      } else {
        flash('ok', `Firestore bilan toʻliq sinxronlandi (${res.reconciled + res.backfill.synced} hujjat tasdiqlandi).`);
      }
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Qayta sinxronlashda xatolik.');
    } finally {
      setReconciling(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredArticles = useMemo(() => {
    if (articleStatusFilter === 'all') return articles;
    return articles.filter((a) => a.status === articleStatusFilter);
  }, [articles, articleStatusFilter]);

  const filteredMedia = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    if (!q) return mediaLibrary;
    return mediaLibrary.filter(
      (m) =>
        m.fileName.toLowerCase().includes(q) ||
        m.altText.toLowerCase().includes(q) ||
        m.caption.toLowerCase().includes(q)
    );
  }, [mediaLibrary, mediaSearch]);

  const startNewArticle = () => {
    setEditingArticle({
      title: '',
      subtitle: '',
      excerpt: '',
      slug: '',
      originalLocale: 'uz-Latn',
      categorySlug: categories[0]?.slug || 'islomiy-ilm',
      sectionTag: 'article',
      authorId: authors[0]?.id || '',
      coverImage: '/images/editorial_manuscript_study.jpg',
      coverCaption: '',
      coverCredit: 'ASAKA ZIYO tahririyati',
      blocks: [makeBlock('paragraph')],
      sources: [],
      tags: [],
      status: 'draft',
      isFeatured: false,
      isEditorsPick: false,
      isRecommended: true,
      seo: { title: '', description: '' },
      translations: {},
    });
    setArticleTelegramPush(false);
  };

  const handleSaveArticle = async (overrideStatus?: EditorialWorkflowStatus) => {
    if (!editingArticle) return;
    const token = getActiveAdminToken();
    if (!token) return flash('err', 'Admin tokeni yoʻq.');
    if (!editingArticle.title?.trim()) return flash('err', 'Maqola sarlavhasi majburiy.');

    setSaving(true);
    try {
      const payload: Partial<EditorialArticle> & { publishToTelegram?: boolean } = {
        ...editingArticle,
        status: overrideStatus || editingArticle.status || 'draft',
        publishToTelegram: articleTelegramPush,
      };
      const res = await editorialApi.adminSaveArticle(token, payload);
      setEditingArticle(res.article);
      notifyEditorialUpdated({ kind: 'article' });
      flash('ok', `Maqola saqlandi (${STATUS_LABELS[res.article.status]}): /media/articles/${res.article.slug}`);
      onRecordAudit?.(`CMS Maqola saqlandi: ${res.article.title} (${res.article.status})`);
      await loadOverview();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Saqlashda xatolik.');
    } finally {
      setSaving(false);
    }
  };

  const handleTransitionArticle = async (
    article: EditorialArticle,
    status: EditorialWorkflowStatus,
    opts: { scheduledAt?: string; publishToTelegram?: boolean } = {}
  ) => {
    const token = getActiveAdminToken();
    if (!token) return;
    setSaving(true);
    try {
      await editorialApi.adminTransitionArticle(token, article.id, status, opts);
      flash('ok', `Holat oʻzgartirildi: ${STATUS_LABELS[status]}`);
      onRecordAudit?.(`Maqola holati: ${article.title} -> ${status}`);
      await loadOverview();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Holatni oʻzgartirishda xatolik.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNews = async () => {
    if (!editingNews) return;
    const token = getActiveAdminToken();
    if (!token) return;
    if (!editingNews.title?.trim()) return flash('err', 'Yangilik sarlavhasi majburiy.');
    if (editingNews.status === 'published' && !editingNews.sourceName?.trim()) {
      return flash('err', 'Tasdiqlangan manba nomi kiritilmasdan yangilikni chop etish taqiqlanadi!');
    }
    setSaving(true);
    try {
      const res = await editorialApi.adminSaveNews(token, {
        ...editingNews,
        publishToTelegram: newsTelegramPush,
      });
      setEditingNews(null);
      notifyEditorialUpdated({ kind: 'news' });
      flash('ok', `Yangilik saqlandi: /media/news/${res.news.slug}`);
      onRecordAudit?.(`CMS Yangilik: ${res.news.title}`);
      await loadOverview();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Yangilikni saqlashda xatolik.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (kind: string, id: string) => {
    const token = getActiveAdminToken();
    if (!token) return;
    setSaving(true);
    try {
      await editorialApi.adminArchive(token, kind, id);
      notifyEditorialUpdated({ kind });
      flash('ok', 'Material arxivlandi.');
      await loadOverview();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Arxivlashda xatolik.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = (file: File) => {
    const token = getActiveAdminToken();
    if (!token) return flash('err', 'Admin sessiyasi topilmadi. Qayta kiring.');
    if (file.size > 25 * 1024 * 1024) {
      return flash('err', 'Fayl hajmi 25MB dan oshmasligi kerak.');
    }
    setUploadProgress(5);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setSaving(true);
      setUploadProgress(20);
      try {
        const fbToken = await getActiveFirebaseIdToken().catch(() => null);
        const res = await editorialApi.adminUploadMedia(
          token,
          {
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            base64Data,
            altText: mediaMeta.altText || file.name,
            caption: mediaMeta.caption,
            credit: mediaMeta.credit || 'ASAKA ZIYO',
            autoPublish: autoPublishOnUpload,
            publishTitle: mediaMeta.altText || file.name.replace(/\.[^.]+$/, ''),
          },
          (pct) => setUploadProgress(pct),
          fbToken || undefined
        );
        setMediaMeta({ altText: '', caption: '', credit: '' });
        notifyEditorialUpdated({ kind: 'media' });
        const pubInfo = res.publishedItem
          ? ` va Medialar boʻlimiga chop etildi (/media/${res.publishedItem.kind === 'gallery' ? 'gallery' : res.publishedItem.kind === 'audio' ? 'audio' : 'reels'}/${res.publishedItem.slug})`
          : '';
        if (res.firestoreSynced === false) {
          flash('err', `Fayl Storage ga saqlandi, lekin Firestore sinxronlashda xatolik: ${res.firestoreError || 'navbatga qoʻyildi'}`);
        } else {
          flash('ok', `Doimiy bulutga yuklandi${pubInfo}: ${res.asset.url}`);
        }
        onRecordAudit?.(`Media yuklandi: ${res.asset.fileName}${pubInfo}`);
        await loadOverview();
      } catch (err) {
        flash('err', err instanceof Error ? err.message : 'Faylni yuklashda xatolik.');
      } finally {
        setSaving(false);
        setTimeout(() => setUploadProgress(null), 900);
      }
    };
    reader.onerror = () => {
      setUploadProgress(null);
      flash('err', 'Faylni oʻqishda xatolik yuz berdi.');
    };
    reader.readAsDataURL(file);
  };

  const navItems: Array<{ id: CmsTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'articles', label: 'Maqolalar', count: articles.length, icon: <FileText className="w-4 h-4" /> },
    { id: 'news', label: 'Yangiliklar', count: newsList.length, icon: <Newspaper className="w-4 h-4" /> },
    { id: 'audio', label: 'Audiolar', count: audioList.length, icon: <Headphones className="w-4 h-4" /> },
    { id: 'reels', label: 'Reels', count: reelsList.length, icon: <Film className="w-4 h-4" /> },
    { id: 'galleries', label: 'Galereya', count: galleries.length, icon: <Images className="w-4 h-4" /> },
    { id: 'announcements', label: 'Eʼlonlar', count: announcements.length, icon: <Megaphone className="w-4 h-4" /> },
    { id: 'events', label: 'Tadbirlar', count: events.length, icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'taxonomy', label: 'Kategoriyalar & Mualliflar', count: categories.length, icon: <FolderTree className="w-4 h-4" /> },
    { id: 'media_library', label: 'Media Kutubxona', count: mediaLibrary.length, icon: <Upload className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analitika & SEO', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const updateArticleBlocks = (nextBlocks: EditorialContentBlock[]) => {
    setEditingArticle((prev) => (prev ? { ...prev, blocks: nextBlocks } : prev));
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const blocks = [...(editingArticle?.blocks || [])];
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    updateArticleBlocks(blocks);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#064E3B]/15 dark:border-white/10 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#064E3B] dark:text-[#C8A85E]">
            ASAKA ZIYO · Editorial CMS & Media Boshqaruv Markazi
          </p>
          <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            Maqolalar, Yangiliklar va Medialar CMS
          </h2>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold text-[#091813] dark:text-[#F7F4EC] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Yangilash</span>
        </button>
      </div>

      {/* Live Firestore & Cloud Storage Diagnostics Strip */}
      {diagnostics && (
        <div className="rounded-2xl border border-[#064E3B]/15 dark:border-white/10 bg-white/80 dark:bg-[#0A1714] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-1.5 font-semibold">
                <Database className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
                <span>Firestore:</span>
                <span
                  className={
                    diagnostics.pendingReconciliationCount === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {diagnostics.pendingReconciliationCount > 0
                    ? `${diagnostics.pendingReconciliationCount} kutilmoqda`
                    : 'Sinxronlangan'}
                </span>
              </div>
              <span className="text-stone-400">|</span>
              <div className="inline-flex items-center gap-1.5 font-semibold">
                <HardDrive className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
                <span>Cloud Storage ({diagnostics.storageHealth?.bucketName || 'N/A'}):</span>
                <span
                  className={
                    diagnostics.storageHealth?.healthy && diagnostics.storageHealth?.writable
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {diagnostics.storageHealth?.healthy && diagnostics.storageHealth?.writable
                    ? 'TAYYOR'
                    : diagnostics.storageHealth?.statusCode === 'bucket_not_found'
                    ? 'BUCKET TOPILMADI (404)'
                    : 'XATOLIK / SOZLANMAGAN'}
                </span>
              </div>
              {diagnostics.brokenLegacyMediaCount > 0 && (
                <>
                  <span className="text-stone-400">|</span>
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{diagnostics.brokenLegacyMediaCount} ta eski /uploads/ fayl yoʻqolgan</span>
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleReconcileEditorial}
              disabled={reconciling}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
              <span>Qayta sinxronlash</span>
            </button>
          </div>

          {diagnostics.storageHealth && !(diagnostics.storageHealth.healthy && diagnostics.storageHealth.writable) && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Cloud Storage yuklash toʻxtatilgan (vaqtinchalik diskka saqlanmaydi): </span>
                <span>{diagnostics.storageHealth.messageUz}</span>
              </div>
            </div>
          )}

          {diagnostics.brokenLegacyMediaCount > 0 && (
            <details className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
              <summary className="cursor-pointer font-semibold">
                Eski vaqtinchalik diskda yoʻqolgan media havolalar ({diagnostics.brokenLegacyMediaCount} ta) — qayta yuklash tavsiya etiladi
              </summary>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {diagnostics.brokenLegacyMediaItems.slice(0, 10).map((b, i) => (
                  <li key={`${b.id}_${i}`}>
                    [{b.kind}] {b.title} — {b.missingUrl}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {notice && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="rounded-2xl bg-white dark:bg-[#0C1512] p-2 border border-[#091813]/[0.09] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(9,24,19,0.03)]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {navItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 min-h-[42px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === tab.id
                  ? 'bg-[#064E3B] text-[#F7F4EC] dark:bg-[#C8A85E] dark:text-[#071410] shadow-xs'
                  : 'text-[#334F46] dark:text-[#B5C6BF] hover:bg-[#F8F7F4] dark:hover:bg-white/[0.06]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="font-mono-numbers opacity-75">· {tab.count}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ARTICLES + RICH BLOCK EDITOR */}
      {subTab === 'articles' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'draft', 'in_review', 'approved', 'scheduled', 'published', 'archived'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setArticleStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      articleStatusFilter === st
                        ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410]'
                        : 'border border-[#064E3B]/15 dark:border-white/10 text-[#49635B] dark:text-[#A9BDB5]'
                    }`}
                  >
                    {st === 'all' ? 'Barchasi' : STATUS_LABELS[st]}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={startNewArticle}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi maqola yaratish</span>
            </button>
          </div>

          {editingArticle ? (
            <div className="rounded-2xl border border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0B1612] p-5 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#064E3B]/12 dark:border-white/10 pb-4">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
                    {editingArticle.id ? 'Maqolani tahrirlash' : 'Yangi tahririy maqola'}
                  </h3>
                  <p className="text-xs text-[#526B62]">
                    Holat: <strong>{STATUS_LABELS[editingArticle.status || 'draft']}</strong>
                    {editingArticle.slug ? ` · /media/articles/${editingArticle.slug}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setArticlePreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Jonli Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingArticle(null)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Yopish</span>
                  </button>
                </div>
              </div>

              {/* Core Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Sarlavha *</label>
                  <input
                    type="text"
                    value={editingArticle.title || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                    placeholder="Maqola sarlavhasi..."
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Sub-sarlavha (Lead)</label>
                  <input
                    type="text"
                    value={editingArticle.subtitle || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, subtitle: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Qisqa tavsif (Excerpt)</label>
                  <textarea
                    rows={2}
                    value={editingArticle.excerpt || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, excerpt: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">URL Slug (ixtiyoriy, avtomatik yaratiladi)</label>
                  <input
                    type="text"
                    value={editingArticle.slug || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, slug: e.target.value })}
                    placeholder="quron-tadabburi-odoblari"
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Kategoriya</label>
                  <select
                    value={editingArticle.categorySlug || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, categorySlug: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Muallif</label>
                  <select
                    value={editingArticle.authorId || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, authorId: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                  >
                    {authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} — {a.role}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Boʻlim turi</label>
                  <select
                    value={editingArticle.sectionTag || 'article'}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        sectionTag: e.target.value as EditorialArticle['sectionTag'],
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                  >
                    <option value="article">Maqola</option>
                    <option value="talk">Suhbat</option>
                    <option value="lecture">Maʼruza</option>
                    <option value="interview">Intervyu</option>
                    <option value="photo_story">Rasmli maqola</option>
                    <option value="special">Maxsus loyiha</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Muqova rasmi URL</label>
                  <input
                    type="text"
                    value={editingArticle.coverImage || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, coverImage: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Teglar (vergul bilan)</label>
                  <input
                    type="text"
                    value={(editingArticle.tags || []).join(', ')}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        tags: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="quron, tadabbur, tarbiya"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
              </div>

              {/* Featured Toggles */}
              <div className="flex flex-wrap items-center gap-5 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingArticle.isFeatured)}
                    onChange={(e) => setEditingArticle({ ...editingArticle, isFeatured: e.target.checked })}
                  />
                  <span>Bosh (Hero) maqola</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingArticle.isEditorsPick)}
                    onChange={(e) => setEditingArticle({ ...editingArticle, isEditorsPick: e.target.checked })}
                  />
                  <span>Tahririyat tanlovi</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingArticle.isRecommended)}
                    onChange={(e) => setEditingArticle({ ...editingArticle, isRecommended: e.target.checked })}
                  />
                  <span>Tavsiya etilgan</span>
                </label>
              </div>

              {/* Rich Block Editor */}
              <div className="space-y-3 border-t border-[#064E3B]/12 dark:border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">Kontent bloklari ({editingArticle.blocks?.length || 0})</h4>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.entries(BLOCK_TYPE_LABELS) as Array<[EditorialBlockType, string]>).map(
                      ([bType, label]) => (
                        <button
                          key={bType}
                          type="button"
                          onClick={() =>
                            updateArticleBlocks([...(editingArticle.blocks || []), makeBlock(bType)])
                          }
                          className="px-2.5 py-1 rounded-lg border border-[#064E3B]/20 dark:border-white/15 text-[11px] font-semibold hover:bg-[#064E3B]/10 cursor-pointer"
                        >
                          + {label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {(editingArticle.blocks || []).map((block, idx) => (
                    <div
                      key={block.id}
                      className="p-4 rounded-xl border border-[#064E3B]/15 dark:border-white/12 bg-[#064E3B]/[0.02] dark:bg-white/[0.02] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#064E3B] dark:text-[#C8A85E]">
                          #{idx + 1} · {BLOCK_TYPE_LABELS[block.type]}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, -1)}
                            className="p-1.5 rounded border border-[#064E3B]/15 cursor-pointer"
                            title="Yuqoriga"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(idx, 1)}
                            className="p-1.5 rounded border border-[#064E3B]/15 cursor-pointer"
                            title="Pastga"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateArticleBlocks((editingArticle.blocks || []).filter((_, i) => i !== idx))
                            }
                            className="p-1.5 rounded border border-rose-500/30 text-rose-600 cursor-pointer"
                            title="Oʻchirish"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {(block.type === 'paragraph' ||
                        block.type === 'heading2' ||
                        block.type === 'heading3' ||
                        block.type === 'callout') && (
                        <textarea
                          rows={block.type === 'paragraph' ? 3 : 2}
                          value={block.text || ''}
                          onChange={(e) => {
                            const next = [...(editingArticle.blocks || [])];
                            next[idx] = { ...block, text: e.target.value };
                            updateArticleBlocks(next);
                          }}
                          placeholder="Blok matnini kiriting..."
                          className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                        />
                      )}

                      {block.type === 'quote' && (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={block.text || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, text: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Iqtibos matni..."
                            className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                          <input
                            type="text"
                            value={block.attribution || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, attribution: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Manba / Muallif (masalan: Imom Buxoriy)"
                            className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                        </div>
                      )}

                      {block.type === 'list' && (
                        <textarea
                          rows={3}
                          value={(block.items || []).join('\n')}
                          onChange={(e) => {
                            const next = [...(editingArticle.blocks || [])];
                            next[idx] = { ...block, items: e.target.value.split('\n').filter(Boolean) };
                            updateArticleBlocks(next);
                          }}
                          placeholder="Har bir qator yangi band..."
                          className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                        />
                      )}

                      {block.type === 'image' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={block.imageUrl || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, imageUrl: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Rasm URL (/uploads/...)"
                            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                          <input
                            type="text"
                            value={block.caption || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, caption: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Rasm izohi (Caption)"
                            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                        </div>
                      )}

                      {(block.type === 'audio' || block.type === 'video') && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={block.title || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, title: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Media sarlavhasi"
                            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                          <input
                            type="text"
                            value={block.mediaUrl || ''}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = { ...block, mediaUrl: e.target.value };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Media URL (.mp3 / .mp4)"
                            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                        </div>
                      )}

                      {block.type === 'table' && (
                        <div className="space-y-2 text-xs">
                          <input
                            type="text"
                            value={(block.headers || []).join(' | ')}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = {
                                ...block,
                                headers: e.target.value.split('|').map((s) => s.trim()),
                              };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Ustunlar (| bilan ajrating)"
                            className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                          <textarea
                            rows={2}
                            value={(block.rows || []).map((r) => r.join(' | ')).join('\n')}
                            onChange={(e) => {
                              const next = [...(editingArticle.blocks || [])];
                              next[idx] = {
                                ...block,
                                rows: e.target.value
                                  .split('\n')
                                  .filter(Boolean)
                                  .map((line) => line.split('|').map((s) => s.trim())),
                              };
                              updateArticleBlocks(next);
                            }}
                            placeholder="Qatorlar (ustunlarni | bilan ajrating)"
                            className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#08120F] border border-[#064E3B]/15 dark:border-white/12"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* SEO & Translations */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-[#064E3B]/12 dark:border-white/10 pt-5">
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">SEO Metadata</h4>
                  <input
                    type="text"
                    value={editingArticle.seo?.title || ''}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        seo: { ...(editingArticle.seo || {}), title: e.target.value },
                      })
                    }
                    placeholder="SEO Title (60 belgigacha)"
                    className="w-full px-3 py-2 rounded-lg text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                  <textarea
                    rows={2}
                    value={editingArticle.seo?.description || ''}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        seo: { ...(editingArticle.seo || {}), description: e.target.value },
                      })
                    }
                    placeholder="SEO Description (155 belgigacha)"
                    className="w-full px-3 py-2 rounded-lg text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold">Tarjimalar (Haqiqiy qoʻlda tahrir)</h4>
                    <select
                      value={articleTranslationLang}
                      onChange={(e) => setArticleTranslationLang(e.target.value as SupportedLocale)}
                      className="px-2.5 py-1 rounded-lg text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                    >
                      <option value="uz-Cyrl">Oʻzbekcha (Kirill)</option>
                      <option value="ru">Русский</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={editingArticle.translations?.[articleTranslationLang]?.title || ''}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        translations: {
                          ...(editingArticle.translations || {}),
                          [articleTranslationLang]: {
                            ...(editingArticle.translations?.[articleTranslationLang] || { title: '' }),
                            title: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder={`${articleTranslationLang} sarlavha`}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                  <textarea
                    rows={2}
                    value={editingArticle.translations?.[articleTranslationLang]?.excerpt || ''}
                    onChange={(e) =>
                      setEditingArticle({
                        ...editingArticle,
                        translations: {
                          ...(editingArticle.translations || {}),
                          [articleTranslationLang]: {
                            ...(editingArticle.translations?.[articleTranslationLang] || { title: '' }),
                            excerpt: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder={`${articleTranslationLang} qisqa tavsif`}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                  />
                </div>
              </div>

              {/* 6-State Workflow & Schedule & Telegram */}
              <div className="border-t border-[#064E3B]/12 dark:border-white/10 pt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <label className="block text-[11px] text-[#526B62] mb-1">Rejalashtirilgan vaqt</label>
                    <input
                      type="datetime-local"
                      value={editingArticle.scheduledAt ? editingArticle.scheduledAt.slice(0, 16) : ''}
                      onChange={(e) =>
                        setEditingArticle({
                          ...editingArticle,
                          scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={articleTelegramPush}
                      onChange={(e) => setArticleTelegramPush(e.target.checked)}
                    />
                    <Send className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E]" />
                    <span>Telegram kanal/botga ham yuborish</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveArticle('draft')}
                    className="px-3.5 py-2 rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    Qoralama saqlash
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveArticle('in_review')}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    Tekshiruvga yuborish
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveArticle('approved')}
                    className="px-3.5 py-2 rounded-xl bg-sky-500/15 text-sky-800 dark:text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    Tasdiqlash
                  </button>
                  {editingArticle.scheduledAt && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveArticle('scheduled')}
                      className="px-3.5 py-2 rounded-xl bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Rejalashtirish
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveArticle('published')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Chop etish</span>
                  </button>
                </div>
              </div>

              {/* Revision History */}
              {editingArticle.revisions && editingArticle.revisions.length > 0 && (
                <div className="border-t border-[#064E3B]/12 dark:border-white/10 pt-4 space-y-2">
                  <p className="text-xs font-semibold inline-flex items-center gap-1.5 text-[#526B62]">
                    <History className="w-3.5 h-3.5" />
                    Reviziya tarixi ({editingArticle.revisions.length})
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {editingArticle.revisions.slice(0, 8).map((rev) => (
                      <div key={rev.id} className="flex items-center justify-between gap-2 text-[#526B62] dark:text-[#98AEA5]">
                        <span>
                          <strong>{rev.actor}</strong> · {rev.summary} ({STATUS_LABELS[rev.status]})
                        </span>
                        <span className="font-mono-numbers shrink-0">{formatEditorialDateTime(rev.timestamp)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl overflow-hidden bg-white/70 dark:bg-[#0B1612]/70">
              {filteredArticles.map((art) => (
                <div key={art.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`px-2 py-0.5 rounded font-semibold ${STATUS_STYLES[art.status]}`}>
                        {STATUS_LABELS[art.status]}
                      </span>
                      <span className="text-[#526B62] font-mono-numbers">/{art.slug}</span>
                      <span className="text-[#526B62] font-mono-numbers">· {art.viewsCount} koʻrish</span>
                    </div>
                    <h4 className="font-serif text-base font-semibold text-[#091813] dark:text-[#F7F4EC] truncate">
                      {art.title}
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingArticle(art)}
                      className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/15 text-xs font-semibold cursor-pointer"
                    >
                      Tahrirlash
                    </button>
                    {art.status !== 'published' ? (
                      <button
                        type="button"
                        onClick={() => handleTransitionArticle(art, 'published')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Chop etish
                      </button>
                    ) : (
                      <a
                        href={`/media/articles/${art.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ochish</span>
                      </a>
                    )}
                    {art.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => handleTransitionArticle(art, 'archived')}
                        className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                        title="Arxivlash"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VERIFIED NEWS */}
      {subTab === 'news' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#526B62] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />
              <span>Yangiliklarni chop etish uchun tasdiqlangan manba nomi kiritilishi shart.</span>
            </p>
            <button
              type="button"
              onClick={() =>
                setEditingNews({
                  title: '',
                  summary: '',
                  bodyParagraphs: [''],
                  newsType: 'regional',
                  sourceName: '',
                  sourceUrl: '',
                  isVerifiedFact: true,
                  coverImage: '/images/editorial_mosque_courtyard.jpg',
                  status: 'draft',
                  tags: [],
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi xabar</span>
            </button>
          </div>

          {editingNews ? (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0B1612] space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Yangilik sarlavhasi *"
                  value={editingNews.title || ''}
                  onChange={(e) => setEditingNews({ ...editingNews, title: e.target.value })}
                  className="md:col-span-2 px-3.5 py-2.5 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <textarea
                  rows={2}
                  placeholder="Qisqa mazmun (Summary)"
                  value={editingNews.summary || ''}
                  onChange={(e) => setEditingNews({ ...editingNews, summary: e.target.value })}
                  className="md:col-span-2 px-3.5 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Tasdiqlangan manba nomi * (masalan: Oʻzbekiston musulmonlari idorasi)"
                  value={editingNews.sourceName || ''}
                  onChange={(e) => setEditingNews({ ...editingNews, sourceName: e.target.value })}
                  className="px-3.5 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="url"
                  placeholder="Manba URL (https://...)"
                  value={editingNews.sourceUrl || ''}
                  onChange={(e) => setEditingNews({ ...editingNews, sourceUrl: e.target.value })}
                  className="px-3.5 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <select
                  value={editingNews.newsType || 'regional'}
                  onChange={(e) =>
                    setEditingNews({ ...editingNews, newsType: e.target.value as EditorialNewsItem['newsType'] })
                  }
                  className="px-3.5 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                >
                  <option value="breaking">Muhim</option>
                  <option value="regional">Hududiy</option>
                  <option value="religious">Diniy-maʼrifiy</option>
                  <option value="official">Rasmiy</option>
                  <option value="community">Jamiyat</option>
                </select>
                <select
                  value={editingNews.status || 'draft'}
                  onChange={(e) =>
                    setEditingNews({ ...editingNews, status: e.target.value as EditorialWorkflowStatus })
                  }
                  className="px-3.5 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                >
                  <option value="draft">Qoralama</option>
                  <option value="in_review">Tekshiruvda</option>
                  <option value="published">Chop etilgan</option>
                  <option value="archived">Arxivlangan</option>
                </select>
                <textarea
                  rows={5}
                  placeholder="Yangilik matni (har bir paragraf yangi qatordan)"
                  value={(editingNews.bodyParagraphs || []).join('\n\n')}
                  onChange={(e) =>
                    setEditingNews({
                      ...editingNews,
                      bodyParagraphs: e.target.value.split(/\n+/).filter(Boolean),
                    })
                  }
                  className="md:col-span-2 px-3.5 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsTelegramPush}
                    onChange={(e) => setNewsTelegramPush(e.target.checked)}
                  />
                  <span>Telegramga ham yuborish</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingNews(null)}
                    className="px-3.5 py-2 rounded-xl border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveNews}
                    className="px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
                  >
                    Saqlash
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl overflow-hidden">
              {newsList.map((n) => (
                <div key={n.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className={`px-2 py-0.5 rounded font-semibold ${STATUS_STYLES[n.status]}`}>
                        {STATUS_LABELS[n.status]}
                      </span>
                      <span className="text-[#526B62]">Manba: {n.sourceName || '—'}</span>
                    </div>
                    <p className="font-serif text-base font-semibold truncate mt-1">{n.title}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingNews(n)}
                      className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                    >
                      Tahrirlash
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchive('news', n.id)}
                      className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AUDIO */}
      {subTab === 'audio' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingAudio({
                  title: '',
                  description: '',
                  category: 'maruza',
                  speakerName: '',
                  coverImage: '/images/editorial_audio_studio.jpg',
                  audioUrl: '',
                  durationSec: 600,
                  status: 'published',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi audio qoʻshish</span>
            </button>
          </div>
          {editingAudio && (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Audio sarlavhasi *"
                  value={editingAudio.title || ''}
                  onChange={(e) => setEditingAudio({ ...editingAudio, title: e.target.value })}
                  className="px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Maʼruzachi / Qori *"
                  value={editingAudio.speakerName || ''}
                  onChange={(e) => setEditingAudio({ ...editingAudio, speakerName: e.target.value })}
                  className="px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <select
                  value={editingAudio.category || 'maruza'}
                  onChange={(e) =>
                    setEditingAudio({ ...editingAudio, category: e.target.value as EditorialAudioCategory })
                  }
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                >
                  <option value="quran_tilovat">Qurʼon tilovati</option>
                  <option value="qiroat">Qiroat</option>
                  <option value="maruza">Maʼruza</option>
                  <option value="suhbat">Suhbat</option>
                  <option value="nasihat">Nasihat</option>
                  <option value="dars">Dars</option>
                  <option value="podkast">Podkast</option>
                  <option value="boshqa">Boshqa</option>
                </select>
                <input
                  type="text"
                  placeholder="Audio fayl URL (.mp3)"
                  value={editingAudio.audioUrl || ''}
                  onChange={(e) => setEditingAudio({ ...editingAudio, audioUrl: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <textarea
                  rows={2}
                  placeholder="Tavsif"
                  value={editingAudio.description || ''}
                  onChange={(e) => setEditingAudio({ ...editingAudio, description: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAudio(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs cursor-pointer"
                >
                  Bekor
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const token = getActiveAdminToken();
                    if (!token) return;
                    setSaving(true);
                    try {
                      await editorialApi.adminSaveAudio(token, editingAudio);
                      setEditingAudio(null);
                      flash('ok', 'Audio saqlandi.');
                      await loadOverview();
                    } catch (e) {
                      flash('err', e instanceof Error ? e.message : 'Xatolik');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl">
            {audioList.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{a.title}</p>
                  <p className="text-xs text-[#526B62]">
                    {a.speakerName} · {a.category} · {a.playsCount} tinglangan
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingAudio(a)}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive('audio', a.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: REELS */}
      {subTab === 'reels' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingReel({
                  title: '',
                  caption: '',
                  category: 'Nasihat',
                  authorName: 'ASAKA ZIYO Studio',
                  coverImage: '/images/editorial_reels_vertical.jpg',
                  videoUrl: '',
                  durationSec: 45,
                  status: 'published',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi Reel</span>
            </button>
          </div>
          {editingReel && (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Reel sarlavhasi *"
                  value={editingReel.title || ''}
                  onChange={(e) => setEditingReel({ ...editingReel, title: e.target.value })}
                  className="px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Video URL (.mp4)"
                  value={editingReel.videoUrl || ''}
                  onChange={(e) => setEditingReel({ ...editingReel, videoUrl: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Muqova rasmi URL"
                  value={editingReel.coverImage || ''}
                  onChange={(e) => setEditingReel({ ...editingReel, coverImage: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Subtitr / Qisqa matn"
                  value={editingReel.captionsText || ''}
                  onChange={(e) => setEditingReel({ ...editingReel, captionsText: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <textarea
                  rows={2}
                  placeholder="Tavsif (Caption)"
                  value={editingReel.caption || ''}
                  onChange={(e) => setEditingReel({ ...editingReel, caption: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReel(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs cursor-pointer"
                >
                  Bekor
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const token = getActiveAdminToken();
                    if (!token) return;
                    setSaving(true);
                    try {
                      await editorialApi.adminSaveReel(token, editingReel);
                      setEditingReel(null);
                      flash('ok', 'Reel saqlandi.');
                      await loadOverview();
                    } catch (e) {
                      flash('err', e instanceof Error ? e.message : 'Xatolik');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl">
            {reelsList.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{r.title}</p>
                  <p className="text-xs text-[#526B62]">
                    {r.authorName} · {r.playsCount} koʻrish
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingReel(r)}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive('reel', r.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: GALLERIES */}
      {subTab === 'galleries' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingGallery({
                  title: '',
                  subtitle: '',
                  kind: 'gallery',
                  categorySlug: 'fotoreportajlar',
                  coverImage: '/images/editorial_mosque_courtyard.jpg',
                  photos: [
                    {
                      id: `ph_${Date.now()}`,
                      imageUrl: '/images/editorial_mosque_courtyard.jpg',
                      caption: '',
                      credit: 'ASAKA ZIYO',
                      altText: '',
                    },
                  ],
                  status: 'published',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi galereya</span>
            </button>
          </div>
          {editingGallery && (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Galereya nomi *"
                  value={editingGallery.title || ''}
                  onChange={(e) => setEditingGallery({ ...editingGallery, title: e.target.value })}
                  className="px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <select
                  value={editingGallery.kind || 'gallery'}
                  onChange={(e) =>
                    setEditingGallery({ ...editingGallery, kind: e.target.value as 'gallery' | 'photo_story' })
                  }
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                >
                  <option value="gallery">Foto galereya</option>
                  <option value="photo_story">Rasmli maqola</option>
                </select>
                <input
                  type="text"
                  placeholder="Qisqa izoh"
                  value={editingGallery.subtitle || ''}
                  onChange={(e) => setEditingGallery({ ...editingGallery, subtitle: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingGallery(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs cursor-pointer"
                >
                  Bekor
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const token = getActiveAdminToken();
                    if (!token) return;
                    setSaving(true);
                    try {
                      await editorialApi.adminSaveGallery(token, editingGallery);
                      setEditingGallery(null);
                      flash('ok', 'Galereya saqlandi.');
                      await loadOverview();
                    } catch (e) {
                      flash('err', e instanceof Error ? e.message : 'Xatolik');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl">
            {galleries.map((g) => (
              <div key={g.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{g.title}</p>
                  <p className="text-xs text-[#526B62]">
                    {g.kind} · {g.photos?.length || 0} surat
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingGallery(g)}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive('gallery', g.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: ANNOUNCEMENTS */}
      {subTab === 'announcements' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingAnnouncement({
                  title: '',
                  summary: '',
                  body: '',
                  category: 'mosque',
                  location: 'Asaka tumani',
                  status: 'published',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi eʼlon</span>
            </button>
          </div>
          {editingAnnouncement && (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Eʼlon sarlavhasi *"
                  value={editingAnnouncement.title || ''}
                  onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, title: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <select
                  value={editingAnnouncement.category || 'mosque'}
                  onChange={(e) =>
                    setEditingAnnouncement({
                      ...editingAnnouncement,
                      category: e.target.value as EditorialAnnouncementCategory,
                    })
                  }
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1A16] border border-[#064E3B]/20 dark:border-white/15"
                >
                  <option value="urgent">Shoshilinch</option>
                  <option value="mosque">Masjid</option>
                  <option value="education">Taʼlim</option>
                  <option value="community">Jamiyat</option>
                  <option value="general">Umumiy</option>
                </select>
                <input
                  type="text"
                  placeholder="Manzil / Joylashuv"
                  value={editingAnnouncement.location || ''}
                  onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, location: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Qisqa mazmun"
                  value={editingAnnouncement.summary || ''}
                  onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, summary: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <textarea
                  rows={4}
                  placeholder="Toʻliq matn"
                  value={editingAnnouncement.body || ''}
                  onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, body: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAnnouncement(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs cursor-pointer"
                >
                  Bekor
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const token = getActiveAdminToken();
                    if (!token) return;
                    setSaving(true);
                    try {
                      await editorialApi.adminSaveAnnouncement(token, editingAnnouncement);
                      setEditingAnnouncement(null);
                      flash('ok', 'Eʼlon saqlandi.');
                      await loadOverview();
                    } catch (e) {
                      flash('err', e instanceof Error ? e.message : 'Xatolik');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl">
            {announcements.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{a.title}</p>
                  <p className="text-xs text-[#526B62]">
                    {a.category} · {a.location || 'Asaka'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingAnnouncement(a)}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive('announcement', a.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: EVENTS */}
      {subTab === 'events' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingEvent({
                  title: '',
                  summary: '',
                  description: '',
                  category: 'lecture',
                  eventDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                  eventTime: '14:00',
                  location: 'Asaka markaziy jome masjidi',
                  coverImage: '/images/editorial_mosque_courtyard.jpg',
                  registrationEnabled: true,
                  capacity: 150,
                  status: 'published',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yangi tadbir</span>
            </button>
          </div>
          {editingEvent && (
            <div className="p-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/15 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Tadbir nomi *"
                  value={editingEvent.title || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-sm bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="date"
                  value={editingEvent.eventDate || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, eventDate: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="time"
                  value={editingEvent.eventTime || '14:00'}
                  onChange={(e) => setEditingEvent({ ...editingEvent, eventTime: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Joylashuv"
                  value={editingEvent.location || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <input
                  type="text"
                  placeholder="Maʼruzachi"
                  value={editingEvent.speaker || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, speaker: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
                <textarea
                  rows={3}
                  placeholder="Tadbir tavsifi"
                  value={editingEvent.description || ''}
                  onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
                  className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs cursor-pointer"
                >
                  Bekor
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const token = getActiveAdminToken();
                    if (!token) return;
                    setSaving(true);
                    try {
                      await editorialApi.adminSaveEvent(token, editingEvent);
                      setEditingEvent(null);
                      flash('ok', 'Tadbir saqlandi.');
                      await loadOverview();
                    } catch (e) {
                      flash('err', e instanceof Error ? e.message : 'Xatolik');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 border border-[#064E3B]/12 dark:border-white/10 rounded-2xl">
            {events.map((ev) => (
              <div key={ev.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{ev.title}</p>
                  <p className="text-xs text-[#526B62] font-mono-numbers">
                    {ev.eventDate} {ev.eventTime} · {ev.location} · {ev.registeredCount} ishtirokchi
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingEvent(ev)}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 text-xs font-semibold cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive('event', ev.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-600 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 8: CATEGORIES & AUTHORS */}
      {subTab === 'taxonomy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl border border-[#064E3B]/15 dark:border-white/12 space-y-4">
            <h3 className="font-serif text-lg font-semibold">Kategoriyalar ({categories.length})</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Yangi kategoriya nomi"
                value={newCategory.name}
                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                className="flex-1 px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
              <button
                type="button"
                onClick={async () => {
                  const token = getActiveAdminToken();
                  if (!token || !newCategory.name.trim()) return;
                  await editorialApi.adminSaveCategory(token, {
                    name: newCategory.name,
                    description: newCategory.description || newCategory.name,
                    order: categories.length + 1,
                    isActive: true,
                  });
                  setNewCategory({ name: '', slug: '', description: '', order: categories.length + 2 });
                  flash('ok', 'Kategoriya qoʻshildi.');
                  await loadOverview();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
              >
                Qoʻshish
              </button>
            </div>
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 max-h-80 overflow-y-auto">
              {categories.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-[#526B62] font-mono-numbers">/media/categories/{c.slug}</p>
                  </div>
                  <span className="font-mono-numbers text-[#526B62]">#{c.order}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-2xl border border-[#064E3B]/15 dark:border-white/12 space-y-4">
            <h3 className="font-serif text-lg font-semibold">Mualliflar ({authors.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="F.I.O."
                value={newAuthor.name}
                onChange={(e) => setNewAuthor({ ...newAuthor, name: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
              <input
                type="text"
                placeholder="Lavozim / Yoʻnalish"
                value={newAuthor.role}
                onChange={(e) => setNewAuthor({ ...newAuthor, role: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
              <button
                type="button"
                onClick={async () => {
                  const token = getActiveAdminToken();
                  if (!token || !newAuthor.name.trim()) return;
                  await editorialApi.adminSaveAuthor(token, {
                    name: newAuthor.name,
                    role: newAuthor.role || 'Tahririyat muallifi',
                    bio: newAuthor.bio || 'ASAKA ZIYO muallifi',
                    verified: true,
                  });
                  setNewAuthor({ name: '', role: '', bio: '', avatarUrl: '' });
                  flash('ok', 'Muallif qoʻshildi.');
                  await loadOverview();
                }}
                className="sm:col-span-2 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
              >
                Muallif qoʻshish
              </button>
            </div>
            <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 max-h-80 overflow-y-auto">
              {authors.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-[#526B62]">{a.role}</p>
                  </div>
                  {a.verified && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: MEDIA LIBRARY */}
      {subTab === 'media_library' && (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl border border-dashed border-[#064E3B]/30 dark:border-white/20 space-y-3">
            <h3 className="text-sm font-semibold">Yangi media fayl yuklash (Rasm, Audio, Video · max 25MB)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Sarlavha / Alt matn"
                value={mediaMeta.altText}
                onChange={(e) => setMediaMeta({ ...mediaMeta, altText: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
              <input
                type="text"
                placeholder="Caption / Izoh"
                value={mediaMeta.caption}
                onChange={(e) => setMediaMeta({ ...mediaMeta, caption: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
              <input
                type="text"
                placeholder="Muallif / Credit"
                value={mediaMeta.credit}
                onChange={(e) => setMediaMeta({ ...mediaMeta, credit: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#334F46] dark:text-[#B5C6BF] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoPublishOnUpload}
                onChange={(e) => setAutoPublishOnUpload(e.target.checked)}
                className="rounded border-[#064E3B]/30 accent-[#064E3B]"
              />
              <span>Yuklangandan soʻng foydalanuvchilar Media boʻlimida darhol chop etish (Galereya / Audio / Reels)</span>
            </label>
            {uploadProgress !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#064E3B] dark:text-[#C8A85E]">
                  <span>Yuklanmoqda va Firestore bazasiga saqlanmoqda...</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#064E3B]/15 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#064E3B] dark:bg-[#C8A85E] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{uploadProgress !== null ? 'Yuklanmoqda...' : 'Fayl tanlash va yuklash'}</span>
              <input
                type="file"
                accept="image/*,audio/*,video/*"
                disabled={saving}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <input
            type="search"
            value={mediaSearch}
            onChange={(e) => setMediaSearch(e.target.value)}
            placeholder="Media kutubxonadan qidirish..."
            className="w-full sm:w-80 px-3.5 py-2 rounded-xl text-xs bg-transparent border border-[#064E3B]/20 dark:border-white/15"
          />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {filteredMedia.map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl border border-[#064E3B]/12 dark:border-white/10 overflow-hidden bg-white/60 dark:bg-[#0D1A16]/60"
              >
                <div className="aspect-[16/10] bg-[#0B2E24] overflow-hidden flex items-center justify-center">
                  {asset.fileType === 'image' ? (
                    <img
                      src={asset.url}
                      alt={asset.altText || asset.fileName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs uppercase font-mono text-[#E6D5A7]">{asset.fileType}</span>
                  )}
                </div>
                <div className="p-3 space-y-1.5">
                  <p className="text-xs font-semibold truncate">{asset.fileName}</p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(asset.url).catch(() => undefined);
                      setCopiedAssetId(asset.id);
                      setTimeout(() => setCopiedAssetId(null), 1500);
                    }}
                    className="w-full py-1.5 rounded-lg border border-[#064E3B]/20 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copiedAssetId === asset.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedAssetId === asset.id ? 'Nusxalandi' : 'URL nusxalash'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 10: ANALYTICS & SEO */}
      {subTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Sahifa koʻrishlar', val: analytics.totalPageViews },
              { label: 'Maqola oʻqishlar', val: analytics.totalArticleViews },
              { label: 'Yangilik koʻrishlar', val: analytics.totalNewsViews },
              { label: 'Audio + Reels ijrolar', val: analytics.totalAudioPlays + analytics.totalReelPlays },
            ].map((m) => (
              <div key={m.label} className="p-4 rounded-2xl border border-[#064E3B]/15 dark:border-white/12">
                <p className="text-xs text-[#526B62]">{m.label}</p>
                <p className="text-2xl font-serif font-semibold font-mono-numbers mt-1">{m.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl border border-[#064E3B]/15 dark:border-white/12 space-y-3">
              <h4 className="font-serif text-base font-semibold">Eng koʻp oʻqilgan maqolalar</h4>
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10 text-xs">
                {analytics.mostReadArticles.map((a, i) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="truncate">
                      <strong className="font-mono-numbers mr-2">{i + 1}.</strong>
                      {a.title}
                    </span>
                    <span className="font-mono-numbers font-semibold shrink-0">{a.viewsCount}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 rounded-2xl border border-[#064E3B]/15 dark:border-white/12 space-y-3">
              <h4 className="font-serif text-base font-semibold">Trafik manbalari va SEO Indeks</h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(analytics.trafficSources || {}).map(([src, count]) => (
                  <div key={src} className="p-2.5 rounded-xl bg-[#064E3B]/[0.04] dark:bg-white/[0.04] flex justify-between">
                    <span className="uppercase font-mono">{src}</span>
                    <strong className="font-mono-numbers">{count}</strong>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/10 flex flex-wrap gap-2 text-xs">
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 inline-flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> sitemap.xml
                </a>
                <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 inline-flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> robots.txt
                </a>
                <a href="/rss.xml" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 inline-flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> rss.xml
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE ARTICLE PREVIEW MODAL */}
      {articlePreviewOpen && editingArticle && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm p-4 sm:p-8 overflow-y-auto">
          <div className="max-w-3xl mx-auto rounded-3xl bg-[#FAF8F4] dark:bg-[#08120F] text-[#091813] dark:text-[#F7F4EC] p-6 sm:p-10 space-y-6">
            <div className="flex items-center justify-between border-b border-[#064E3B]/12 dark:border-white/10 pb-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#064E3B] dark:text-[#C8A85E]">
                Jonli Preview · {STATUS_LABELS[editingArticle.status || 'draft']}
              </span>
              <button
                type="button"
                onClick={() => setArticlePreviewOpen(false)}
                className="p-2 rounded-lg border border-[#064E3B]/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold leading-tight">
              {editingArticle.title || 'Sarlavhasiz qoralama'}
            </h1>
            {editingArticle.subtitle && (
              <p className="text-base text-[#49635B] dark:text-[#A9BDB5]">{editingArticle.subtitle}</p>
            )}
            {editingArticle.coverImage && (
              <img
                src={editingArticle.coverImage}
                alt={editingArticle.title || 'Preview'}
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/9] object-cover rounded-2xl"
              />
            )}
            <div className="space-y-4 text-[17px] leading-[1.82]">
              {(editingArticle.blocks || []).map((b) => {
                if (b.type === 'heading2') return <h2 key={b.id} className="font-serif text-2xl font-semibold pt-2">{b.text}</h2>;
                if (b.type === 'heading3') return <h3 key={b.id} className="font-serif text-xl font-semibold pt-1">{b.text}</h3>;
                if (b.type === 'quote')
                  return (
                    <blockquote key={b.id} className="py-3 px-4 border-y border-[#064E3B]/15 italic font-serif text-lg">
                      “{b.text}” {b.attribution && <footer className="text-xs not-italic mt-1 opacity-75">— {b.attribution}</footer>}
                    </blockquote>
                  );
                if (b.type === 'list')
                  return (
                    <ul key={b.id} className="list-disc pl-6 space-y-1">
                      {(b.items || []).map((it, i) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  );
                return <p key={b.id}>{b.text}</p>;
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
