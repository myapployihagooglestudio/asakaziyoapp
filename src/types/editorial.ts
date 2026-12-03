import { SupportedLocale } from './index';

export type EditorialWorkflowStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export type EditorialContentKind =
  | 'article'
  | 'news'
  | 'audio'
  | 'reel'
  | 'photo_story'
  | 'gallery'
  | 'announcement'
  | 'event';

export type EditorialBlockType =
  | 'paragraph'
  | 'heading2'
  | 'heading3'
  | 'quote'
  | 'image'
  | 'list'
  | 'table'
  | 'video'
  | 'audio'
  | 'callout';

export interface EditorialContentBlock {
  id: string;
  type: EditorialBlockType;
  text?: string;
  attribution?: string;
  imageUrl?: string;
  caption?: string;
  credit?: string;
  altText?: string;
  items?: string[];
  ordered?: boolean;
  headers?: string[];
  rows?: string[][];
  mediaUrl?: string;
  title?: string;
  durationSec?: number;
}

export interface EditorialSourceLink {
  label: string;
  url?: string;
  reference?: string;
}

export interface EditorialSeoMeta {
  title?: string;
  description?: string;
  ogImage?: string;
  canonicalPath?: string;
  keywords?: string[];
}

export interface EditorialTranslationItem {
  title: string;
  subtitle?: string;
  excerpt?: string;
  blocks?: EditorialContentBlock[];
  seoTitle?: string;
  seoDescription?: string;
  updatedAt?: string;
}

export interface EditorialRevision {
  id: string;
  timestamp: string;
  actor: string;
  status: EditorialWorkflowStatus;
  summary: string;
  titleSnapshot: string;
  blocksCount: number;
}

export interface EditorialCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  order: number;
  translations?: Partial<Record<SupportedLocale, { name: string; description?: string }>>;
  isActive: boolean;
}

export interface EditorialAuthor {
  id: string;
  slug: string;
  name: string;
  role: string;
  bio: string;
  avatarUrl: string;
  verified: boolean;
}

export interface EditorialArticle {
  id: string;
  slug: string;
  originalLocale: SupportedLocale;
  title: string;
  subtitle: string;
  excerpt: string;
  categorySlug: string;
  sectionTag?: 'article' | 'interview' | 'lecture' | 'talk' | 'special' | 'photo_story';
  authorId: string;
  coverImage: string;
  coverCaption?: string;
  coverCredit?: string;
  blocks: EditorialContentBlock[];
  sources: EditorialSourceLink[];
  tags: string[];
  readTimeMinutes: number;
  status: EditorialWorkflowStatus;
  isFeatured?: boolean;
  isEditorsPick?: boolean;
  isRecommended?: boolean;
  publishedAt: string;
  updatedAt: string;
  scheduledAt?: string;
  viewsCount: number;
  likesCount: number;
  bookmarksCount: number;
  seo?: EditorialSeoMeta;
  translations?: Partial<Record<SupportedLocale, EditorialTranslationItem>>;
  revisions?: EditorialRevision[];
  publishedToTelegramAt?: string;
}

export interface EditorialNewsItem {
  id: string;
  slug: string;
  originalLocale: SupportedLocale;
  title: string;
  summary: string;
  bodyParagraphs: string[];
  blocks?: EditorialContentBlock[];
  categorySlug: string;
  newsType: 'breaking' | 'regional' | 'religious' | 'official' | 'community';
  sourceName: string;
  sourceUrl?: string;
  isVerifiedFact: boolean;
  authorId?: string;
  coverImage: string;
  coverCaption?: string;
  coverCredit?: string;
  tags: string[];
  status: EditorialWorkflowStatus;
  isImportant?: boolean;
  isBreaking?: boolean;
  publishedAt: string;
  updatedAt: string;
  scheduledAt?: string;
  viewsCount: number;
  likesCount: number;
  seo?: EditorialSeoMeta;
  translations?: Partial<Record<SupportedLocale, { title: string; summary: string; bodyParagraphs?: string[] }>>;
  publishedToTelegramAt?: string;
}

export type EditorialAudioCategory =
  | 'quran_tilovat'
  | 'qiroat'
  | 'maruza'
  | 'suhbat'
  | 'nasihat'
  | 'dars'
  | 'podkast'
  | 'boshqa';

export interface EditorialAudioItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: EditorialAudioCategory;
  speakerName: string;
  speakerRole?: string;
  coverImage: string;
  audioUrl: string;
  durationSec: number;
  tags: string[];
  status: EditorialWorkflowStatus;
  publishedAt: string;
  updatedAt: string;
  playsCount: number;
  likesCount: number;
  linkedQuranReciterId?: string;
  linkedSurahNumber?: number;
  translations?: Partial<Record<SupportedLocale, { title: string; description: string }>>;
}

export interface EditorialReelItem {
  id: string;
  slug: string;
  title: string;
  caption: string;
  category: string;
  authorName: string;
  coverImage: string;
  videoUrl: string;
  audioPreviewUrl?: string;
  durationSec: number;
  tags: string[];
  status: EditorialWorkflowStatus;
  publishedAt: string;
  updatedAt: string;
  playsCount: number;
  likesCount: number;
  savesCount: number;
  captionsText?: string;
  translations?: Partial<Record<SupportedLocale, { title: string; caption: string }>>;
}

export interface EditorialGalleryPhoto {
  id: string;
  imageUrl: string;
  caption: string;
  credit: string;
  altText: string;
}

export interface EditorialGalleryItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  kind: 'photo_story' | 'gallery';
  categorySlug: string;
  authorId?: string;
  coverImage: string;
  photos: EditorialGalleryPhoto[];
  tags: string[];
  status: EditorialWorkflowStatus;
  publishedAt: string;
  updatedAt: string;
  viewsCount: number;
  likesCount: number;
  translations?: Partial<Record<SupportedLocale, { title: string; subtitle: string }>>;
}

export type EditorialAnnouncementCategory =
  | 'urgent'
  | 'general'
  | 'mosque'
  | 'education'
  | 'community';

export interface EditorialAnnouncementItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: EditorialAnnouncementCategory;
  isUrgent?: boolean;
  isPinned?: boolean;
  location?: string;
  organizer?: string;
  contactInfo?: string;
  coverImage?: string;
  status: EditorialWorkflowStatus;
  publishedAt: string;
  updatedAt: string;
  expiresAt?: string;
  viewsCount: number;
  translations?: Partial<Record<SupportedLocale, { title: string; summary: string; body: string }>>;
}

export interface EditorialEventItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  category: 'lecture' | 'quran_class' | 'community' | 'conference' | 'charity';
  eventDate: string; // YYYY-MM-DD
  eventTime: string; // HH:mm
  endTime?: string;
  location: string;
  address?: string;
  speaker?: string;
  coverImage: string;
  registrationEnabled: boolean;
  capacity?: number;
  registeredCount: number;
  registeredIds?: string[];
  status: EditorialWorkflowStatus;
  publishedAt: string;
  updatedAt: string;
  viewsCount: number;
  translations?: Partial<Record<SupportedLocale, { title: string; summary: string; description: string }>>;
}

export interface MediaLibraryAsset {
  id: string;
  fileName: string;
  url: string;
  storagePath: string;
  storageBackend?: 'firebase_storage' | 'legacy_local_disk';
  storageBucket?: string;
  sha256?: string;
  integrityStatus?: 'ok' | 'missing_file' | 'corrupted' | 'unchecked';
  reconciliationStatus?: 'synced' | 'pending_firestore_retry' | 'failed';
  mimeType: string;
  fileType: 'image' | 'audio' | 'video' | 'document';
  sizeBytes: number;
  altText: string;
  caption: string;
  credit: string;
  uploadedBy: string;
  uploadedAt: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export type LentaFilterKey =
  | 'all'
  | 'latest'
  | 'videos'
  | 'photos'
  | 'reels'
  | 'audio'
  | 'articles'
  | 'announcements';

export interface LentaFeedItem {
  feedKey: string;
  id: string;
  slug: string;
  sourceKind:
    | 'social_post'
    | 'article'
    | 'news'
    | 'audio'
    | 'reel'
    | 'gallery'
    | 'announcement'
    | 'event';
  filterBucket: Exclude<LentaFilterKey, 'all' | 'latest'>;
  platform?: 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'direct' | 'asaka_ziyo';
  contentType?: string;
  title: string;
  summary: string;
  coverImage?: string;
  mediaUrl?: string;
  originalUrl?: string;
  embedUrl?: string;
  authorName: string;
  categoryLabel: string;
  publishedAt: string;
  routePath: string;
  downloadAllowed?: boolean;
  externalAvailability?: 'active' | 'unavailable_or_private' | 'unchecked';
  viewsCount: number;
  aspectHint?: '16:9' | '9:16' | '4:3' | '1:1';
}

export interface EditorialPersistenceDiagnostics {
  firestoreHydratedAt: string | null;
  pendingReconciliationCount: number;
  pendingReconciliations: Array<{
    collection: string;
    docId: string;
    attempts: number;
    lastError: string;
    lastAttemptAt: string;
  }>;
  recentErrors: Array<{
    id: string;
    operation: string;
    targetId: string;
    code: string;
    message: string;
    createdAt: string;
  }>;
  storageHealth: {
    provider: string;
    bucketName: string;
    projectId: string;
    authMode: string;
    healthy: boolean;
    writable: boolean;
    statusCode: string;
    messageUz: string;
    httpStatus?: number;
    checkedAt: string;
  } | null;
  brokenLegacyMediaCount: number;
  brokenLegacyMediaItems: Array<{
    kind: string;
    id: string;
    title: string;
    missingUrl: string;
  }>;
  counts: {
    articles: number;
    news: number;
    audio: number;
    reels: number;
    galleries: number;
    announcements: number;
    events: number;
    mediaLibrary: number;
  };
}

export interface EditorialSearchQueryStat {
  query: string;
  count: number;
  lastSearchedAt: string;
}

export interface EditorialAnalyticsSummary {
  totalPageViews: number;
  totalArticleViews: number;
  totalNewsViews: number;
  totalAudioPlays: number;
  totalReelPlays: number;
  totalLikes: number;
  totalBookmarks: number;
  mostReadArticles: Array<{ id: string; slug: string; title: string; viewsCount: number; categorySlug: string }>;
  popularCategories: Array<{ slug: string; name: string; count: number; totalViews: number }>;
  topSearchQueries: EditorialSearchQueryStat[];
  trafficSources: Record<string, number>;
}
