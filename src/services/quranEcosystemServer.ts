/**
 * ASAKA ZIYO — Ultimate Qur'on Ecosystem & Persistent Qori/Audio Storage Server Engine (2026)
 *
 * Guarantees:
 * 1. Persistent server-side storage for Qorilar & 114-surah audio files under `data/uploads/quran-audio/`
 *    + JSON store `data/quran_ecosystem_store.json` + Firestore mirror (`serverWriteFirestoreDoc`) + backup/restore.
 * 2. SHA-256 content integrity & duplicate checksum detection; strict magic-byte validation for MP3/M4A/OGG/WAV.
 * 3. Publication lifecycle gating: DRAFT -> VERIFIED -> PUBLISHED; soft-delete protection for published files.
 * 4. Authentic Qur'an metadata & verified public reciters preserved; ZERO fabricated audio URLs.
 * 5. Unified cross-platform Playlists (personal + official), User Qur'on Profile, Hifz/Muroja'a,
 *    Tajweed Academy (courses, lessons, 28 Arabic Letters + Makharij, tests & certificates), and Audit Log.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { QURAN_RECITERS, SURAHS_LIST } from '../data/quranData';
import {
  AudioObjectStorageDriver,
  AudioStorageError,
  AudioStorageHealthStatus,
  FirebaseAudioStorageDriver,
  buildImmutableAudioStoragePath,
  buildImmutableAvatarStoragePath,
  parseImmutableAudioStoragePath,
} from './firebaseAudioStorage';

export const ODILJON_QORI_ID = 'odiljon_qori';

export type AudioPublishStatus = 'DRAFT' | 'VERIFIED' | 'PUBLISHED' | 'ARCHIVED';
export type AudioStorageBackendType = 'firebase_storage' | 'legacy_local_disk';

export interface QariProfileRecord {
  id: string;
  nameUz: string;
  nameAr: string;
  nameLatn?: string;
  countryUz: string;
  styleUz: string;
  bioUz: string;
  avatarUrl?: string;
  avatarStorageBackend?: AudioStorageBackendType;
  avatarStorageBucket?: string;
  avatarStoragePath?: string;
  avatarMimeType?: string;
  isActive: boolean;
  isVerified: boolean;
  isFeatured: boolean;
  isProtectedPermanent?: boolean;
  sortOrder: number;
  externalSurahBaseUrl?: string; // Only for verified canonical public CDNs (never fabricated!)
  audioSourceType?: 'firebase_storage' | 'external_cdn' | 'hybrid';
  externalCdnConfigured?: boolean;
  firebaseStorageSurahsCount?: number;
  verifiedExternalSurahsCount?: number;
  verifiedExternalSurahNumbers?: number[];
  uploadedSurahsCount: number;
  verifiedSurahsCount?: number;
  publishedSurahsCount: number;
  syncedSurahsCount?: number;
  archivedSurahsCount?: number;
  missingSurahsCount?: number;
  isCompleteReady?: boolean;
  lastIntegrityCheckAt?: string;
  lastBackupAt?: string;
  lastRestoreTestAt?: string;
  lastRestoreTestPassed?: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface QariAudioVersionEntry {
  version: number;
  fileName: string;
  storageBackend: AudioStorageBackendType;
  storageBucket?: string;
  storagePath: string;
  relativePath?: string; // Legacy compatibility field
  backupRelativePath?: string;
  mimeType?: string;
  sha256: string;
  sizeBytes: number;
  durationSec?: number;
  uploadedAt: string;
  uploadedBy: string;
  restoredFromVersion?: number;
}

export interface QariSurahAudioRecord {
  id: string; // `${qariId}_s${paddedSurah}`
  qariId: string;
  surahNumber: number;
  surahNameUz: string;
  surahNameAr: string;
  fileName: string;
  storageBackend: AudioStorageBackendType;
  storageBucket?: string;
  storagePath: string; // Canonical Firebase Storage object path (or legacy relative path)
  relativePath: string; // Legacy compatibility alias
  backupRelativePath?: string;
  backupVerified?: boolean;
  streamUrl: string; // /api/quran-ecosystem/audio-stream/:id
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  sha256: string;
  status: AudioPublishStatus;
  integrityStatus?: 'ok' | 'corrupted' | 'missing_file' | 'unchecked';
  reconciliationStatus?: 'synced' | 'pending_firestore_retry' | 'failed';
  lastIntegrityCheckAt?: string;
  version: number;
  versionHistory?: QariAudioVersionEntry[];
  previousVersions?: QariAudioVersionEntry[];
  uploadedBy: string;
  uploadedAt: string;
  verifiedAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  archivedAt?: string;
  archivedBy?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export interface FirestoreReconciliationItem {
  id: string;
  collection: string;
  docId: string;
  payload: Record<string, any>;
  attempts: number;
  lastError: string;
  lastErrorCode?: string;
  createdAt: string;
  lastAttemptAt: string;
}

export interface QuranStorageErrorEntry {
  id: string;
  operation: string;
  targetId: string;
  code: string;
  message: string;
  createdAt: string;
}

export interface LegacyAudioInventoryItem {
  source: 'quran_ecosystem_store' | 'legacy_quran_audio_overrides' | 'orphaned_disk_file';
  recordId: string;
  qariId: string;
  surahNumber: number;
  surahNameUz: string;
  legacyPath: string;
  legacyUrl?: string;
  existsOnDisk: boolean;
  validAudioBinary: boolean;
  fileSizeBytes: number;
  expectedSha256?: string;
  actualSha256?: string;
  migrationStatus: 'ready_to_migrate' | 'already_migrated' | 'missing_file' | 'corrupted_file';
  reasonUz: string;
}

export interface QuranPlaylistTrack {
  qariId: string;
  surahNumber: number;
  titleUz?: string;
  addedAt: string;
}

export interface QuranPlaylistRecord {
  id: string;
  ownerUserId: string; // 'official_admin' for official playlists
  isOfficial: boolean;
  isPublic: boolean;
  shareSlug: string;
  titleUz: string;
  descriptionUz: string;
  category: 'morning' | 'evening' | 'juz_amma' | 'ruqyah' | 'calm' | 'hifz' | 'custom';
  coverColor?: string;
  tracks: QuranPlaylistTrack[];
  offlineRecommended?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ArabicLetterRecord {
  id: string;
  order: number;
  letter: string;
  nameUz: string;
  nameAr: string;
  isolated: string;
  initial: string;
  medial: string;
  final: string;
  makhrajGroupUz: string;
  makhrajDetailUz: string;
  sifatUz: string;
  exampleWordAr: string;
  exampleReadingUz: string;
  audioUrl?: string;
}

export interface TajweedLessonRecord {
  id: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  order: number;
  titleUz: string;
  titleAr?: string;
  ruleCategoryUz: string;
  summaryUz: string;
  contentUz: string;
  examples: Array<{ arabic: string; readingUz: string; ruleNoteUz: string }>;
  teacherName?: string;
  audioUrl?: string;
  videoUrl?: string;
  durationMinutes: number;
  isPremium: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuranEducationQuizQuestion {
  id: string;
  category: 'tajweed' | 'alphabet' | 'makharij' | 'quran_knowledge' | 'audio_recognition';
  difficulty: 'oson' | 'orta' | 'murakkab';
  questionUz: string;
  arabicPrompt?: string;
  audioUrl?: string;
  optionsUz: string[];
  correctIndex: number;
  explanationUz: string;
  sourceRef: string;
  isPublished: boolean;
  createdAt: string;
}

export interface HifzRangeProgress {
  id: string;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  memorizedCount: number;
  repeatCount: number;
  masteryPercent: number;
  isDifficult: boolean;
  nextReviewDate: string; // YYYY-MM-DD
  reviewStage: number; // 0: 1d, 1: 3d, 2: 7d, 3: 16d, 4: 35d
  lastReviewedAt: string;
}

export interface UserQuranProfileRecord {
  userId: string;
  lastReadSurah: number;
  lastReadAyah: number;
  lastReadPage: number;
  lastListenedQariId?: string;
  lastListenedSurah?: number;
  lastListenedPositionSec?: number;
  dailyGoalAyahs: number;
  dailyGoalMinutes: number;
  todayAyahsRead: number;
  todayDateStr: string;
  streakDays: number;
  favoriteQariIds: string[];
  favoriteTrackKeys: string[]; // `${qariId}:${surahNumber}`
  bookmarks: Array<{
    id: string;
    surahNumber: number;
    ayahNumber: number;
    pageNumber?: number;
    note?: string;
    createdAt: string;
  }>;
  notes: Array<{
    id: string;
    surahNumber: number;
    ayahNumber: number;
    text: string;
    updatedAt: string;
  }>;
  memorizedAyahKeys: string[]; // `${surahNumber}:${ayahNumber}`
  completedLessonIds: string[];
  masteredLetterIds: string[];
  hifzRanges: HifzRangeProgress[];
  quizScores: Array<{
    id: string;
    category: string;
    score: number;
    total: number;
    percentage: number;
    completedAt: string;
  }>;
  certificates: Array<{
    id: string;
    titleUz: string;
    level: string;
    issuedAt: string;
    verificationCode: string;
  }>;
  preferredLanguage?: 'uz-Latn' | 'uz-Cyrl' | 'uz-Latn-new' | 'ru' | 'en';
  preferredTheme?: 'dark' | 'light' | 'system';
  favoriteItems?: Array<{
    id: string;
    type: string;
    title: string;
    subtitle?: string;
    snippet?: string;
    routeTab?: string;
    routeId?: string;
    timestamp: number;
  }>;
  lastPlatform?: 'web' | 'android' | 'telegram_miniapp' | 'telegram_bot';
  updatedAt: string;
}

export interface QuranAuditEntry {
  id: string;
  actor: string;
  action: string;
  targetType: 'qari' | 'audio' | 'playlist' | 'lesson' | 'quiz' | 'backup';
  targetId: string;
  summary: string;
  createdAt: string;
}

interface QuranEcosystemStore {
  schemaVersion: number;
  qaris: Record<string, QariProfileRecord>;
  audioFiles: Record<string, QariSurahAudioRecord>;
  playlists: Record<string, QuranPlaylistRecord>;
  tajweedLessons: Record<string, TajweedLessonRecord>;
  educationQuizzes: Record<string, QuranEducationQuizQuestion>;
  userProfiles: Record<string, UserQuranProfileRecord>;
  auditLogs: QuranAuditEntry[];
  updatedAt: string;
}

export interface QuranEcosystemDeps {
  dataDir: string;
  uploadsDir: string;
  audioStorage?: AudioObjectStorageDriver;
  firestoreMirror?: (
    collection: string,
    docId: string,
    data: Record<string, any>
  ) => Promise<{ success?: boolean; error?: string; code?: string } | void>;
  firestoreReadCollection?: (collection: string) => Promise<{ ok: boolean; docs: any[]; error?: string }>;
  legacyOverridesReader?: () => Record<string, any>;
  legacyOverrideUpdater?: (key: string, patch: Record<string, any>) => Promise<void> | void;
  onCatalogChange?: (event: {
    kind: 'qari' | 'audio' | 'backup';
    qariId: string;
    surahNumber?: number;
    action: string;
  }) => void | Promise<void>;
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
]);

const MAX_AUDIO_FILE_BYTES = 85 * 1024 * 1024; // 85 MB max for long surahs like Al-Baqarah

/**
 * Verifies real binary audio magic bytes (MP3 ID3/Sync, MP4/M4A ftyp, OGG OggS, WAV RIFF/WAVE, WebM EBML).
 * Blocks spoofed HTML/SVG/EXE uploads cleanly.
 */
export function validateAudioMagicBytes(buffer: Buffer): { valid: boolean; detectedExt: string; detectedMime: string } {
  if (!buffer || buffer.length < 4) {
    return { valid: false, detectedExt: '', detectedMime: '' };
  }
  // Check for ID3v2 tag ("ID3") or MPEG frame sync (0xFF 0xE0..0xFF)
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    return { valid: true, detectedExt: '.mp3', detectedMime: 'audio/mpeg' };
  }
  // Check for ISO BMFF / M4A ("ftyp" at offset 4)
  if (
    buffer.length >= 12 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    return { valid: true, detectedExt: '.m4a', detectedMime: 'audio/mp4' };
  }
  // Check for OGG ("OggS")
  if (buffer[0] === 0x4f && buffer[1] === 0x67 && buffer[2] === 0x67 && buffer[3] === 0x53) {
    return { valid: true, detectedExt: '.ogg', detectedMime: 'audio/ogg' };
  }
  // Check for WAV ("RIFF" ... "WAVE")
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x41 &&
    buffer[10] === 0x56 &&
    buffer[11] === 0x45
  ) {
    return { valid: true, detectedExt: '.wav', detectedMime: 'audio/wav' };
  }
  return { valid: false, detectedExt: '', detectedMime: '' };
}

/**
 * Verifies real binary image magic bytes (JPEG, PNG, WebP) for Qari profile avatars.
 */
export function validateImageMagicBytes(buffer: Buffer): { valid: boolean; detectedExt: string; detectedMime: string } {
  if (!buffer || buffer.length < 12) return { valid: false, detectedExt: '', detectedMime: '' };
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, detectedExt: '.jpg', detectedMime: 'image/jpeg' };
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { valid: true, detectedExt: '.png', detectedMime: 'image/png' };
  }
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, detectedExt: '.webp', detectedMime: 'image/webp' };
  }
  return { valid: false, detectedExt: '', detectedMime: '' };
}

/**
 * Pure Node.js ZIP entry extractor supporting STORE (0) and DEFLATE (8).
 * Enforces strict path traversal protection & uncompressed byte caps (ZIP bomb guard).
 */
export function extractAudioEntriesFromZipBuffer(
  zipBuffer: Buffer,
  maxEntries = 130,
  maxTotalBytes = 1024 * 1024 * 1024 // 1 GB safety cap
): Array<{ fileName: string; buffer: Buffer }> {
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('ZIP arxivi yaroqsiz (EOCD sarlavhasi topilmadi).');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const entries: Array<{ fileName: string; buffer: Buffer }> = [];

  let ptr = centralDirOffset;
  let accumulatedBytes = 0;

  for (let i = 0; i < totalEntries && entries.length < maxEntries; i++) {
    if (ptr + 46 > zipBuffer.length || zipBuffer.readUInt32LE(ptr) !== 0x02014b50) {
      break;
    }
    const compressionMethod = zipBuffer.readUInt16LE(ptr + 10);
    const compressedSize = zipBuffer.readUInt32LE(ptr + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(ptr + 24);
    const fileNameLen = zipBuffer.readUInt16LE(ptr + 28);
    const extraLen = zipBuffer.readUInt16LE(ptr + 30);
    const commentLen = zipBuffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(ptr + 42);

    const rawName = zipBuffer.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf8');
    ptr += 46 + fileNameLen + extraLen + commentLen;

    // Skip directories and macOS resource forks
    if (rawName.endsWith('/') || rawName.includes('__MACOSX') || rawName.includes('..')) {
      continue;
    }
    const baseName = path.posix.basename(rawName.replace(/\\/g, '/'));
    if (!baseName || baseName.startsWith('.')) continue;
    if (!/\.(mp3|m4a|ogg|wav)$/i.test(baseName)) continue;
    if (uncompressedSize > MAX_AUDIO_FILE_BYTES || accumulatedBytes + uncompressedSize > maxTotalBytes) {
      continue;
    }

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) continue;

    const compressedData = zipBuffer.subarray(dataStart, dataEnd);
    let outBuffer: Buffer;
    if (compressionMethod === 0) {
      outBuffer = Buffer.from(compressedData);
    } else if (compressionMethod === 8) {
      outBuffer = zlib.inflateRawSync(compressedData, { maxOutputLength: MAX_AUDIO_FILE_BYTES });
    } else {
      continue;
    }
    accumulatedBytes += outBuffer.length;
    entries.push({ fileName: baseName, buffer: outBuffer });
  }

  return entries;
}

/**
 * Strictly detects Surah number (1..114) from a filename such as "001.mp3", "surah-036.mp3", "114_Nos.mp3".
 */
export function detectSurahNumberFromFilename(fileName: string): number | null {
  const base = path.basename(fileName).replace(/\.[^.]+$/, '').trim();
  const exact = base.match(/^(\d{1,3})$/);
  if (exact) {
    const n = Number.parseInt(exact[1], 10);
    return n >= 1 && n <= 114 ? n : null;
  }
  const leading = base.match(/^(?:surah?[-_\s]*)?(\d{1,3})(?:[-_.\s]|$)/i);
  if (leading) {
    const n = Number.parseInt(leading[1], 10);
    return n >= 1 && n <= 114 ? n : null;
  }
  const anyNum = base.match(/(?:^|[^0-9])(\d{1,3})(?:[^0-9]|$)/);
  if (anyNum) {
    const n = Number.parseInt(anyNum[1], 10);
    return n >= 1 && n <= 114 ? n : null;
  }
  return null;
}

/**
 * Canonical 28 Arabic Alphabet Letters with Isolated, Initial, Medial, Final forms & Makharij (Articulation Points)
 */
export const CANONICAL_ARABIC_ALPHABET: ArabicLetterRecord[] = [
  { id: 'alif', order: 1, letter: 'ا', nameUz: 'Alif', nameAr: 'أَلِف', isolated: 'ا', initial: 'ا', medial: 'ـا', final: 'ـا', makhrajGroupUz: 'Al-Javf (Ogʻiz boʻshligʻi)', makhrajDetailUz: 'Boʻgʻiz va ogʻiz boʻshligʻidan erkin choʻzilib chiqadi.', sifatUz: 'Mad harfi (choʻzuvchi)', exampleWordAr: 'اللَّهُ', exampleReadingUz: 'Alloh' },
  { id: 'ba', order: 2, letter: 'ب', nameUz: 'Ba', nameAr: 'بَاء', isolated: 'ب', initial: 'بـ', medial: 'ـبـ', final: 'ـب', makhrajGroupUz: 'Ash-Shafatan (Ikki lab)', makhrajDetailUz: 'Ikki labning nam qismini yumshoq jipslashtirib talaffuz qilinadi.', sifatUz: 'Qalqala, Jahr, Shidda', exampleWordAr: 'بِسْمِ', exampleReadingUz: 'Bismi' },
  { id: 'ta', order: 3, letter: 'ت', nameUz: 'Ta', nameAr: 'تَاء', isolated: 'ت', initial: 'تـ', medial: 'ـتـ', final: 'ـت', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori old tishlarning milkiga tegib chiqadi.', sifatUz: 'Hams, Shidda, Istifol', exampleWordAr: 'تَبَّتْ', exampleReadingUz: 'Tabbat' },
  { id: 'sa', order: 4, letter: 'ث', nameUz: 'Sa (peltek)', nameAr: 'ثَاء', isolated: 'ث', initial: 'ثـ', medial: 'ـثـ', final: 'ـث', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori old tishlarning chetiga yumshoq tegadi.', sifatUz: 'Hams, Raxova', exampleWordAr: 'ثُمَّ', exampleReadingUz: 'Summa' },
  { id: 'jim', order: 5, letter: 'ج', nameUz: 'Jim', nameAr: 'جِيم', isolated: 'ج', initial: 'جـ', medial: 'ـجـ', final: 'ـج', makhrajGroupUz: 'Al-Lison (Til oʻrtasi)', makhrajDetailUz: 'Til oʻrtasi yuqori tanglayga tegib chiqadi.', sifatUz: 'Qalqala, Jahr, Shidda', exampleWordAr: 'جَنَّةٌ', exampleReadingUz: 'Jannatun' },
  { id: 'ha', order: 6, letter: 'ح', nameUz: 'Ha (halqum)', nameAr: 'حَاء', isolated: 'ح', initial: 'حـ', medial: 'ـحـ', final: 'ـح', makhrajGroupUz: 'Al-Halq (Boʻgʻiz oʻrtasi)', makhrajDetailUz: 'Boʻgʻizning oʻrta qismidan yumshoq nafas bilan chiqadi.', sifatUz: 'Hams, Raxova', exampleWordAr: 'حَمْدُ', exampleReadingUz: 'Hamdu' },
  { id: 'kho', order: 7, letter: 'خ', nameUz: 'Xo', nameAr: 'خَاء', isolated: 'خ', initial: 'خـ', medial: 'ـخـ', final: 'ـخ', makhrajGroupUz: 'Al-Halq (Boʻgʻiz yuqorisi)', makhrajDetailUz: 'Boʻgʻizning ogʻizga yaqin yuqori qismidan yoʻgʻon chiqadi.', sifatUz: 'Tafxim (yoʻgʻon), Hams', exampleWordAr: 'خَيْرٌ', exampleReadingUz: 'Xoyrun' },
  { id: 'dal', order: 8, letter: 'د', nameUz: 'Dal', nameAr: 'دَال', isolated: 'د', initial: 'د', medial: 'ـد', final: 'ـد', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori old tishlarning asosiga tegib chiqadi.', sifatUz: 'Qalqala, Jahr, Shidda', exampleWordAr: 'دِينِ', exampleReadingUz: 'Diyni' },
  { id: 'zal', order: 9, letter: 'ذ', nameUz: 'Zal (peltek)', nameAr: 'ذَال', isolated: 'ذ', initial: 'ذ', medial: 'ـذ', final: 'ـذ', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori old tishlar chetiga tegib ovozli chiqadi.', sifatUz: 'Jahr, Raxova', exampleWordAr: 'ذٰلِكَ', exampleReadingUz: 'Zalika' },
  { id: 'ro', order: 10, letter: 'ر', nameUz: 'Ro', nameAr: 'رَاء', isolated: 'ر', initial: 'ر', medial: 'ـر', final: 'ـر', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori tish milkiga yengil tegib chiqadi (titrash meʼyorda).', sifatUz: 'Takrir, Tafxim/Tarqiq', exampleWordAr: 'رَبِّ', exampleReadingUz: 'Robbi' },
  { id: 'za', order: 11, letter: 'ز', nameUz: 'Za', nameAr: 'زَاي', isolated: 'ز', initial: 'ز', medial: 'ـز', final: 'ـز', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi pastki old tishlar ichki yuzasiga yaqinlashadi.', sifatUz: 'Safir (hushtak), Jahr', exampleWordAr: 'زَكَاةً', exampleReadingUz: 'Zakatan' },
  { id: 'sin', order: 12, letter: 'س', nameUz: 'Sin', nameAr: 'سِين', isolated: 'س', initial: 'سـ', medial: 'ـسـ', final: 'ـس', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi pastki tishlar orqasida, ingichka hushtak bilan chiqadi.', sifatUz: 'Safir, Hams, Tarqiq', exampleWordAr: 'سَلَامٌ', exampleReadingUz: 'Salamun' },
  { id: 'shin', order: 13, letter: 'ش', nameUz: 'Shin', nameAr: 'شِين', isolated: 'ش', initial: 'شـ', medial: 'ـشـ', final: 'ـش', makhrajGroupUz: 'Al-Lison (Til oʻrtasi)', makhrajDetailUz: 'Til oʻrtasi yuqori tanglayga yaqinlashib havo yoyilib chiqadi.', sifatUz: 'Tafashshiy, Hams', exampleWordAr: 'شَمْسُ', exampleReadingUz: 'Shamsu' },
  { id: 'sod', order: 14, letter: 'ص', nameUz: 'Sod', nameAr: 'صَاد', isolated: 'ص', initial: 'صـ', medial: 'ـصـ', final: 'ـص', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Sin maxrajidan, lekin til orqasi koʻtarilib yoʻgʻon talaffuz qilinadi.', sifatUz: 'Istiʼlo (yoʻgʻon), Itboq, Safir', exampleWordAr: 'صِرَاطَ', exampleReadingUz: 'Siroto' },
  { id: 'dod', order: 15, letter: 'ض', nameUz: 'Dod', nameAr: 'ضَاد', isolated: 'ض', initial: 'ضـ', medial: 'ـضـ', final: 'ـض', makhrajGroupUz: 'Al-Lison (Til yon qirrasi)', makhrajDetailUz: 'Tilning oʻng yoki chap qirrasi yuqori oziq tishlarga tegadi.', sifatUz: 'Istitola, Istiʼlo, Itboq', exampleWordAr: 'ضَالِّينَ', exampleReadingUz: 'Doolliyn' },
  { id: 'to', order: 16, letter: 'ط', nameUz: 'To', nameAr: 'طَاء', isolated: 'ط', initial: 'طـ', medial: 'ـطـ', final: 'ـط', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori tishlar asosiga tegib, eng yoʻgʻon holda chiqadi.', sifatUz: 'Qalqala, Itboq, Istiʼlo', exampleWordAr: 'طَيِّبًا', exampleReadingUz: 'Toyyiban' },
  { id: 'zo', order: 17, letter: 'ظ', nameUz: 'Zo', nameAr: 'ظَاء', isolated: 'ظ', initial: 'ظـ', medial: 'ـظـ', final: 'ـظ', makhrajGroupUz: 'Al-Lison (Til uchi)', makhrajDetailUz: 'Til uchi yuqori old tishlar chetiga tegib yoʻgʻon talaffuz qilinadi.', sifatUz: 'Istiʼlo, Itboq, Jahr', exampleWordAr: 'ظُلُمَاتٍ', exampleReadingUz: 'Zulumatin' },
  { id: 'ayn', order: 18, letter: 'ع', nameUz: 'Ayn', nameAr: 'عَيْن', isolated: 'ع', initial: 'عـ', medial: 'ـعـ', final: 'ـع', makhrajGroupUz: 'Al-Halq (Boʻgʻiz oʻrtasi)', makhrajDetailUz: 'Boʻgʻiz oʻrtasidan tiniq va chuqur ovoz bilan chiqadi.', sifatUz: 'Tavasut, Jahr', exampleWordAr: 'عَالَمِينَ', exampleReadingUz: 'Alamiyn' },
  { id: 'ghayn', order: 19, letter: 'غ', nameUz: 'Gʻayn', nameAr: 'غَيْن', isolated: 'غ', initial: 'غـ', medial: 'ـغـ', final: 'ـغ', makhrajGroupUz: 'Al-Halq (Boʻgʻiz yuqorisi)', makhrajDetailUz: 'Boʻgʻiz yuqori qismidan yoʻgʻon va yumshoq chiqadi.', sifatUz: 'Istiʼlo (yoʻgʻon), Raxova', exampleWordAr: 'غَيْرِ', exampleReadingUz: 'Gʻoyri' },
  { id: 'fa', order: 20, letter: 'ف', nameUz: 'Fa', nameAr: 'فَاء', isolated: 'ف', initial: 'فـ', medial: 'ـفـ', final: 'ـف', makhrajGroupUz: 'Ash-Shafatan (Pastki lab)', makhrajDetailUz: 'Yuqori old tishlar cheti pastki labning ichki qismiga tegadi.', sifatUz: 'Hams, Raxova', exampleWordAr: 'فَلَقِ', exampleReadingUz: 'Falaqi' },
  { id: 'qof', order: 21, letter: 'ق', nameUz: 'Qof', nameAr: 'قَاف', isolated: 'ق', initial: 'قـ', medial: 'ـقـ', final: 'ـق', makhrajGroupUz: 'Al-Lison (Til tubi)', makhrajDetailUz: 'Tilning eng tubi yuqori yumshoq tanglayga tegib chiqadi.', sifatUz: 'Qalqala, Istiʼlo, Shidda', exampleWordAr: 'قُلْ', exampleReadingUz: 'Qul' },
  { id: 'kaf', order: 22, letter: 'ك', nameUz: 'Kaf', nameAr: 'كَاف', isolated: 'ك', initial: 'كـ', medial: 'ـكـ', final: 'ـك', makhrajGroupUz: 'Al-Lison (Til tubi oldi)', makhrajDetailUz: 'Qof maxrajidan biroz oldinroq, qattiq tanglayga tegib ingichka chiqadi.', sifatUz: 'Hams, Shidda, Tarqiq', exampleWordAr: 'كَوْثَرَ', exampleReadingUz: 'Kavsaro' },
  { id: 'lam', order: 23, letter: 'ل', nameUz: 'Lam', nameAr: 'لَام', isolated: 'ل', initial: 'لـ', medial: 'ـلـ', final: 'ـل', makhrajGroupUz: 'Al-Lison (Til cheti)', makhrajDetailUz: 'Tilning oldingi qirrasi yuqori tish milkiga tegadi.', sifatUz: 'Inxirof, Tavasut', exampleWordAr: 'لَيْلَةِ', exampleReadingUz: 'Laylati' },
  { id: 'mim', order: 24, letter: 'م', nameUz: 'Mim', nameAr: 'مِيم', isolated: 'م', initial: 'مـ', medial: 'ـمـ', final: 'ـم', makhrajGroupUz: 'Ash-Shafatan + Al-Xoyshum', makhrajDetailUz: 'Ikki lab yopiladi va dimogʻdan gʻunna ovozi chiqadi.', sifatUz: 'Gʻunna, Tavasut, Jahr', exampleWordAr: 'مَالِكِ', exampleReadingUz: 'Maliki' },
  { id: 'nun', order: 25, letter: 'ن', nameUz: 'Nun', nameAr: 'نُون', isolated: 'ن', initial: 'نـ', medial: 'ـنـ', final: 'ـن', makhrajGroupUz: 'Al-Lison + Al-Xoyshum', makhrajDetailUz: 'Til uchi yuqori tish milkiga tegib dimogʻdan gʻunna bilan chiqadi.', sifatUz: 'Gʻunna, Tavasut, Jahr', exampleWordAr: 'نَاسِ', exampleReadingUz: 'Nasi' },
  { id: 'ha_soft', order: 26, letter: 'ه', nameUz: 'Ha (chuqur)', nameAr: 'هَاء', isolated: 'ه', initial: 'هـ', medial: 'ـهـ', final: 'ـه', makhrajGroupUz: 'Al-Halq (Boʻgʻiz tubi)', makhrajDetailUz: 'Boʻgʻizning eng tubidan yengil nafas bilan chiqadi.', sifatUz: 'Hams, Raxova', exampleWordAr: 'هُدًى', exampleReadingUz: 'Hudan' },
  { id: 'vav', order: 27, letter: 'و', nameUz: 'Vav', nameAr: 'وَاو', isolated: 'و', initial: 'و', medial: 'ـو', final: 'ـو', makhrajGroupUz: 'Ash-Shafatan (Ikki lab)', makhrajDetailUz: 'Ikki lab oldinga choʻchaytirilib ochiq doira shaklida chiqadi.', sifatUz: 'Lin, Mad, Jahr', exampleWordAr: 'وَالْعَصْرِ', exampleReadingUz: 'Val-asr' },
  { id: 'ya', order: 28, letter: 'ي', nameUz: 'Ya', nameAr: 'يَاء', isolated: 'ي', initial: 'يـ', medial: 'ـيـ', final: 'ـي', makhrajGroupUz: 'Al-Lison (Til oʻrtasi)', makhrajDetailUz: 'Til oʻrtasi yuqori tanglayga koʻtarilib yumshoq chiqadi.', sifatUz: 'Lin, Mad, Jahr', exampleWordAr: 'يَوْمِ', exampleReadingUz: 'Yavmi' },
];

function createDefaultTajweedLessons(): Record<string, TajweedLessonRecord> {
  const now = new Date().toISOString();
  const list: TajweedLessonRecord[] = [
    {
      id: 'tajweed-01-nun-sakin',
      level: 'beginner',
      order: 1,
      titleUz: 'Sokin Nun va Tanvin qoidalari (Izhor, Idgʻom, Iqlob, Ixfo)',
      titleAr: 'أحكام النون الساكنة والتنوين',
      ruleCategoryUz: 'Sokin Nun va Tanvin',
      summaryUz: 'Qurʼon tilovatining eng muhim 4 ta asosiy qoidasi: Izhor, Idgʻom, Iqlob va Ixfo.',
      contentUz:
        'Sokin nun (نْ) yoki tanvindan (ً ٍ ٌ) keyin keladigan harfga qarab 4 xil hukm qoʻllanadi:\n' +
        '1. Izhor (Aniq oʻqish): 6 ta halqum harfi (ء ه ع ح غ خ) kelganda nun aniq va gʻunnasiz oʻqiladi.\n' +
        '2. Idgʻom (Kiritib yuborish): ي ر م ل و ن harflarida — ي ن م و bilan gʻunnali, ل ر bilan gʻunnasiz qoʻshiladi.\n' +
        '3. Iqlob (Almashtirish): ب harfi kelganda nun tovushi yashirin mim (م) ga aylanib 2 harakat gʻunna qilinadi.\n' +
        '4. Ixfo (Yashirish): Qolgan 15 ta harfda nun tovushi izhor va idgʻom orasida 2 harakat gʻunna bilan oʻqiladi.',
      examples: [
        { arabic: 'مِنْ خَوْفٍ', readingUz: 'Min xovfin', ruleNoteUz: 'Izhor: خ halqum harfi kelgani uchun nun aniq oʻqiladi.' },
        { arabic: 'مَن يَعْمَلْ', readingUz: 'May-yaʼmal', ruleNoteUz: 'Idgʻom bi-gʻunna: nun ي harfiga dimogʻ ovozi bilan kiritiladi.' },
        { arabic: 'مِن بَعْدِ', readingUz: 'Mim-baʼdi', ruleNoteUz: 'Iqlob: ب oldidan sokin nun mim ga aylanadi.' },
        { arabic: 'مِن شَرِّ', readingUz: 'Min sharri (ixfo)', ruleNoteUz: 'Ixfo: ش harfi oldida nun yashirilib 2 harakat gʻunna qilinadi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 12,
      isPremium: false,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tajweed-02-qalqala',
      level: 'beginner',
      order: 2,
      titleUz: 'Qalqala harflari va darajalari (ق ط ب ج د)',
      titleAr: 'أحكام القلقلة',
      ruleCategoryUz: 'Qalqala',
      summaryUz: 'Qutbu Jaddin (ق ط ب ج د) harflari sokin boʻlganda tovushning tebranib chiqish qoidasi.',
      contentUz:
        'Qalqala harflari 5 ta: ق، ط، ب، ج، د ("Qutbu Jaddin" jumlasida jamlangan).\n' +
        'Ular sokin (sukunli) holatda kelganda maxrajda tovush tiqilib qolmasligi uchun yengil aks-sado (tebranish) bilan oʻqiladi.\n' +
        '• Qalqalai Sugʻro (Kichik): Soʻz oʻrtasida kelganda (masalan: يَجْعَلُونَ).\n' +
        '• Qalqalai Kubro (Katta): Oyat oxirida vaqf qilinganda (masalan: قُلْ هُوَ اللَّهُ أَحَدٌ).',
      examples: [
        { arabic: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ', readingUz: 'Al-Falaq', ruleNoteUz: 'Oyat oxirida ق harfida Qalqalai Kubro qilinadi.' },
        { arabic: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', readingUz: 'Yalid · Yulad', ruleNoteUz: 'د harfida aniq tebranish bilan toʻxtaladi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 9,
      isPremium: false,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tajweed-03-mim-sakin',
      level: 'beginner',
      order: 3,
      titleUz: 'Sokin Mim qoidalari (Ixfo Shafaviy, Idgʻom Mislayn, Izhor Shafaviy)',
      titleAr: 'أحكام الميم الساكنة',
      ruleCategoryUz: 'Sokin Mim',
      summaryUz: 'Sokin mim (مْ) dan keyin ب, م yoki boshqa harflar kelgandagi talaffuz tartibi.',
      contentUz:
        'Sokin mim (مْ) uch holatda oʻqiladi:\n' +
        '1. Idgʻom Mislayn (Shafaviy): Sokin mimdan keyin harakatli م kelsa, ikki mim birlashtirilib 2 harakat gʻunna qilinadi.\n' +
        '2. Ixfo Shafaviy: Sokin mimdan keyin ب kelsa, lablar yengil tegib 2 harakat gʻunna bilan oʻqiladi.\n' +
        '3. Izhor Shafaviy: Qolgan 26 harfda mim aniq va choʻzmasdan oʻqiladi (ayniqsa و va ف oldidan ehtiyot boʻlinadi).',
      examples: [
        { arabic: 'تَرْمِيهِم بِحِجَارَةٍ', readingUz: 'Tarmiyhim bi-hijarotin', ruleNoteUz: 'Ixfo Shafaviy: مْ dan keyin ب keldi.' },
        { arabic: 'لَهُم مَّغْفِرَةٌ', readingUz: 'Lahum-magʻfirotun', ruleNoteUz: 'Idgʻom Mislayn: ikki mim gʻunna bilan qoʻshildi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 10,
      isPremium: false,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tajweed-04-madd',
      level: 'intermediate',
      order: 4,
      titleUz: 'Mad (Choʻzish) turlari: Tabiiy, Muttasil, Munfasil va Lozim',
      titleAr: 'أحكام المدود',
      ruleCategoryUz: 'Mad qoidalari',
      summaryUz: '2, 4, 5 va 6 harakat choʻziladigan mad turlarini aniq ajratish.',
      contentUz:
        'Mad harflari 3 ta: sokin ا (oldi fatha), sokin و (oldi zamma), sokin ي (oldi kasra).\n' +
        '• Mad Tabiiy: 2 harakat choʻziladi.\n' +
        '• Mad Muttasil (Vojib): Mad harfi va hamza bitta soʻzda kelsa 4–5 harakat choʻziladi.\n' +
        '• Mad Munfasil (Joiz): Mad harfi soʻz oxirida, hamza keyingi soʻz boshida kelsa 4–5 harakat choʻziladi.\n' +
        '• Mad Lozim: Mad harfidan keyin asliy sukun yoki tashdid kelsa 6 harakat choʻziladi (masalan: وَلَا الضَّالِّينَ).',
      examples: [
        { arabic: 'إِذَا جَاءَ نَصْرُ اللَّهِ', readingUz: 'Jaaaaʼa', ruleNoteUz: 'Mad Muttasil: 4–5 harakat choʻziladi.' },
        { arabic: 'وَلَا الضَّالِّينَ', readingUz: 'Valad-doollliiyn', ruleNoteUz: 'Mad Lozim Kalimi Musaqqal: 6 harakat choʻziladi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 15,
      isPremium: true,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tajweed-05-ro-lam-tafxim',
      level: 'intermediate',
      order: 5,
      titleUz: 'Ro (ر) va Lafzi Jalola (اللَّه) harflarida Tafxim va Tarqiq',
      titleAr: 'أحكام الراء ولام لفظ الجلالة',
      ruleCategoryUz: 'Tafxim va Tarqiq',
      summaryUz: 'Qachon yoʻgʻon (tafxim) va qachon ingichka (tarqiq) oʻqish qoidalari.',
      contentUz:
        'Lafzi Jalola (اللَّه) dan oldingi harf fatha yoki zamma boʻlsa yoʻgʻon (Alloh), kasra boʻlsa ingichka (Bismillahi) oʻqiladi.\n' +
        'Ro (ر) harfi fatha/zamma bilan yoʻgʻon, kasra bilan ingichka oʻqiladi; sokin boʻlganda oldingi harakatga qaraladi.',
      examples: [
        { arabic: 'بِسْمِ اللَّهِ', readingUz: 'Bismillahi', ruleNoteUz: 'Kasradan keyin kelgani uchun ingichka oʻqiladi.' },
        { arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ', readingUz: 'Huval-lohu', ruleNoteUz: 'Fathadan keyin kelgani uchun yoʻgʻon oʻqiladi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 14,
      isPremium: true,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tajweed-06-waqf-ibtida',
      level: 'advanced',
      order: 6,
      titleUz: 'Vaqf va Ibtido belgilari (م، لا، ج، صلى، قلى)',
      titleAr: 'أحكام الوقف والابتداء',
      ruleCategoryUz: 'Vaqf qoidalari',
      summaryUz: 'Madina Mushafidagi toʻxtash (vaqf) belgilarining maʼnosi va toʻgʻri nafas olish madaniyati.',
      contentUz:
        '• م (Vaqfi Lozim): Toʻxtash shart, aks holda maʼno buzilishi mumkin.\n' +
        '• لا (Toʻxtash mumkin emas): Oyat oʻrtasida maʼno uzilib qoladi.\n' +
        '• ج (Vaqfi Joiz): Toʻxtash ham, davom etish ham teng joiz.\n' +
        '• قلى (Toʻxtash afzal) · صلى (Davom etish afzal) · ۛ ۛ (Muonaqa — faqat bittasida toʻxtaladi).',
      examples: [
        { arabic: 'ذَٰلِكَ الْكِتَابُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ', readingUz: 'Baqara 2-oyat', ruleNoteUz: 'Muonaqa belgisi: faqat ikkitadan bittasida toʻxtaladi.' },
      ],
      teacherName: 'ASAKA ZIYO Tajvid Ustozlari',
      durationMinutes: 16,
      isPremium: true,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const map: Record<string, TajweedLessonRecord> = {};
  for (const l of list) map[l.id] = l;
  return map;
}

function createDefaultEducationQuizzes(): Record<string, QuranEducationQuizQuestion> {
  const now = new Date().toISOString();
  const list: QuranEducationQuizQuestion[] = [
    {
      id: 'eq-01',
      category: 'tajweed',
      difficulty: 'oson',
      questionUz: 'Qalqala harflari qaysi qatorda toʻliq va toʻgʻri koʻrsatilgan?',
      optionsUz: ['ق ط ب ج د', 'ي ر م ل و ن', 'ء ه ع ح غ خ', 'ص ض ط ظ'],
      correctIndex: 0,
      explanationUz: 'Qalqala harflari 5 ta boʻlib, "Qutbu Jaddin" (ق ط ب ج د) iborasida jamlangan.',
      sourceRef: 'Tuhfatul Atfol / Tajvid asoslari',
      isPublished: true,
      createdAt: now,
    },
    {
      id: 'eq-02',
      category: 'tajweed',
      difficulty: 'oson',
      questionUz: '«مِن بَعْدِ» soʻzida sokin nundan keyin «ب» harfi kelgan. Bu qaysi tajvid qoidasi?',
      arabicPrompt: 'مِن بَعْدِ',
      optionsUz: ['Izhor', 'Iqlob', 'Idgʻom bi-gʻunna', 'Qalqala'],
      correctIndex: 1,
      explanationUz: 'Sokin nun yoki tanvindan keyin ب harfi kelsa Iqlob qoidasi qoʻllanadi va nun mim tovushiga aylanadi.',
      sourceRef: 'Tajvid asoslari — Sokin Nun hukmlari',
      isPublished: true,
      createdAt: now,
    },
    {
      id: 'eq-03',
      category: 'makharij',
      difficulty: 'orta',
      questionUz: '«ع» (Ayn) va «ح» (Ha) harflari qaysi maxrajdan chiqadi?',
      arabicPrompt: 'ع · ح',
      optionsUz: ['Ikki labdan (Ash-Shafatan)', 'Boʻgʻiz oʻrtasidan (Vasatul Halq)', 'Til uchidan', 'Dimogʻdan (Al-Xoyshum)'],
      correctIndex: 1,
      explanationUz: 'ع va ح harflari boʻgʻizning oʻrta qismidan (Vasatul Halq) talaffuz qilinadi.',
      sourceRef: 'Muqaddimatul Jazariyya — Maxorijul Huruf',
      isPublished: true,
      createdAt: now,
    },
    {
      id: 'eq-04',
      category: 'alphabet',
      difficulty: 'oson',
      questionUz: 'Arab alifbosida oʻzidan keyingi harfga qoʻshilmaydigan (faqat oʻngdan ulanadigan) harflar qaysilar?',
      optionsUz: ['ا د ذ ر ز و', 'ب ت ث ن ي', 'س ش ص ض', 'ك ل م ه'],
      correctIndex: 0,
      explanationUz: '6 ta harf (ا د ذ ر ز و) oʻzidan keyingi harfga ulanmaydi.',
      sourceRef: 'Muallimi Soniy',
      isPublished: true,
      createdAt: now,
    },
    {
      id: 'eq-05',
      category: 'tajweed',
      difficulty: 'orta',
      questionUz: 'Fotiha surasidagi «وَلَا الضَّالِّينَ» soʻzidagi Mad Lozim necha harakat choʻziladi?',
      arabicPrompt: 'وَلَا الضَّالِّينَ',
      optionsUz: ['2 harakat', '3 harakat', '4 harakat', '6 harakat'],
      correctIndex: 3,
      explanationUz: 'Mad Lozim Kalimi Musaqqal barcha qiroat ulamolari ittifoqi bilan 6 harakat choʻziladi.',
      sourceRef: 'Tajvid — Mad hukmlari',
      isPublished: true,
      createdAt: now,
    },
    {
      id: 'eq-06',
      category: 'quran_knowledge',
      difficulty: 'oson',
      questionUz: 'Qurʼoni Karim jami nechta sura va nechta juzdan iborat?',
      optionsUz: ['114 sura, 30 juz', '110 sura, 28 juz', '120 sura, 30 juz', '114 sura, 60 juz'],
      correctIndex: 0,
      explanationUz: 'Qurʼoni Karim 114 sura, 30 juz va Madina Mushafida 604 sahifadan iborat.',
      sourceRef: 'Ulumul Qurʼon',
      isPublished: true,
      createdAt: now,
    },
  ];
  const map: Record<string, QuranEducationQuizQuestion> = {};
  for (const q of list) map[q.id] = q;
  return map;
}

function createOfficialPlaylists(): Record<string, QuranPlaylistRecord> {
  const now = new Date().toISOString();
  const list: QuranPlaylistRecord[] = [
    {
      id: 'official-juz-amma',
      ownerUserId: 'official_admin',
      isOfficial: true,
      isPublic: true,
      shareSlug: 'juz-amma-30',
      titleUz: '30-Juz (Amma) — Qisqa suralar toʻplami',
      descriptionUz: 'Namoz va kundalik yodlash uchun 30-juzning mashhur suralari.',
      category: 'juz_amma',
      coverColor: '#064E3B',
      offlineRecommended: true,
      tracks: [78, 87, 93, 94, 97, 103, 108, 112, 113, 114].map((surahNumber) => ({
        qariId: 'mishary',
        surahNumber,
        addedAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'official-morning-evening',
      ownerUserId: 'official_admin',
      isOfficial: true,
      isPublic: true,
      shareSlug: 'tonggi-kechki-suralar',
      titleUz: 'Tonggi va kechki fazilatli suralar',
      descriptionUz: 'Fotiha, Yosin, Voqea, Mulk va Muavvizatayn suralari.',
      category: 'morning',
      coverColor: '#1E3A2F',
      offlineRecommended: true,
      tracks: [1, 36, 56, 67, 112, 113, 114].map((surahNumber) => ({
        qariId: 'husary',
        surahNumber,
        addedAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'official-friday-kahf',
      ownerUserId: 'official_admin',
      isOfficial: true,
      isPublic: true,
      shareSlug: 'juma-suralari',
      titleUz: 'Juma kuni tilovatlari (Kahf, Duxon, Juma)',
      descriptionUz: 'Juma kuni oʻqish va tinglash sunnat boʻlgan muborak suralar.',
      category: 'calm',
      coverColor: '#0F2E26',
      offlineRecommended: true,
      tracks: [18, 44, 62, 87, 88].map((surahNumber) => ({
        qariId: 'minshawi',
        surahNumber,
        addedAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    },
  ];
  const map: Record<string, QuranPlaylistRecord> = {};
  for (const p of list) map[p.id] = p;
  return map;
}

export class QuranEcosystemService {
  private readonly storePath: string;
  private readonly reconciliationQueuePath: string;
  private readonly uploadsRootDir: string;
  private readonly audioRootDir: string;
  private readonly avatarRootDir: string;
  private readonly chunkTempDir: string;
  private readonly backupsDir: string;
  private readonly permanentAudioBackupDir: string;
  private readonly audioStorage: AudioObjectStorageDriver;
  private readonly firestoreMirror?: QuranEcosystemDeps['firestoreMirror'];
  private readonly firestoreReadCollection?: QuranEcosystemDeps['firestoreReadCollection'];
  private readonly legacyOverridesReader?: QuranEcosystemDeps['legacyOverridesReader'];
  private readonly legacyOverrideUpdater?: QuranEcosystemDeps['legacyOverrideUpdater'];
  private readonly onCatalogChange?: QuranEcosystemDeps['onCatalogChange'];
  private readonly uploadLocks = new Map<string, Promise<void>>();
  private reconciliationQueue: FirestoreReconciliationItem[] = [];
  private errorLogs: QuranStorageErrorEntry[] = [];
  private lastHydratedFromFirestoreAt: string | null = null;
  private store: QuranEcosystemStore;

  constructor(deps: QuranEcosystemDeps) {
    this.storePath = path.join(deps.dataDir, 'quran_ecosystem_store.json');
    this.reconciliationQueuePath = path.join(deps.dataDir, 'quran_reconciliation_queue.json');
    this.uploadsRootDir = deps.uploadsDir;
    this.audioRootDir = path.join(deps.uploadsDir, 'quran-audio');
    this.avatarRootDir = path.join(deps.uploadsDir, 'qari-avatars');
    this.chunkTempDir = path.join(deps.uploadsDir, '.tmp-audio-chunks');
    this.backupsDir = path.join(deps.dataDir, 'backups');
    this.permanentAudioBackupDir = path.join(deps.dataDir, 'backups', 'permanent-audio');
    this.audioStorage = deps.audioStorage || new FirebaseAudioStorageDriver();
    this.firestoreMirror = deps.firestoreMirror;
    this.firestoreReadCollection = deps.firestoreReadCollection;
    this.legacyOverridesReader = deps.legacyOverridesReader;
    this.legacyOverrideUpdater = deps.legacyOverrideUpdater;
    this.onCatalogChange = deps.onCatalogChange;

    fs.mkdirSync(deps.dataDir, { recursive: true });
    fs.mkdirSync(this.audioRootDir, { recursive: true });
    fs.mkdirSync(this.avatarRootDir, { recursive: true });
    fs.mkdirSync(this.chunkTempDir, { recursive: true });
    fs.mkdirSync(this.backupsDir, { recursive: true });
    fs.mkdirSync(this.permanentAudioBackupDir, { recursive: true });

    this.reconciliationQueue = this.loadReconciliationQueue();
    this.store = this.loadOrInitStore();
  }

  public getAudioStorageDriver(): AudioObjectStorageDriver {
    return this.audioStorage;
  }

  private loadReconciliationQueue(): FirestoreReconciliationItem[] {
    try {
      if (fs.existsSync(this.reconciliationQueuePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.reconciliationQueuePath, 'utf-8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.error('[QuranEcosystem] Failed reading reconciliation queue:', err);
    }
    return [];
  }

  private persistReconciliationQueue(): void {
    try {
      const tmp = `${this.reconciliationQueuePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.reconciliationQueue.slice(0, 500), null, 2), 'utf-8');
      fs.renameSync(tmp, this.reconciliationQueuePath);
    } catch (err) {
      console.error('[QuranEcosystem] Failed persisting reconciliation queue:', err);
    }
  }

  private recordErrorLog(operation: string, targetId: string, code: string, message: string): void {
    const entry: QuranStorageErrorEntry = {
      id: `qerr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      operation,
      targetId,
      code,
      message,
      createdAt: new Date().toISOString(),
    };
    this.errorLogs.unshift(entry);
    if (this.errorLogs.length > 200) {
      this.errorLogs = this.errorLogs.slice(0, 200);
    }
    console.error(`[QuranEcosystem Error] [${operation}] (${targetId}) ${code}: ${message}`);
  }

  /**
   * Serializes concurrent uploads/restores per `(qariId, surahNumber)` key so two simultaneous
   * admin operations cannot corrupt version numbers or Firestore pointers.
   */
  private async withSurahLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
    const prev = this.uploadLocks.get(lockKey) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => gate);
    this.uploadLocks.set(lockKey, chained);
    await prev;
    try {
      return await task();
    } finally {
      release();
      if (this.uploadLocks.get(lockKey) === chained) {
        this.uploadLocks.delete(lockKey);
      }
    }
  }

  /**
   * Mirrors metadata to Firestore WITHOUT EVER swallowing errors!
   * On failure, logs the error and enqueues into the persistent reconciliation retry queue
   * so already-uploaded Firebase Storage binaries are never orphaned or deleted.
   */
  private async writeFirestoreMetadataVerified(
    collection: string,
    docId: string,
    payload: Record<string, any>,
    operationLabel: string
  ): Promise<{ ok: boolean; error?: string; code?: string }> {
    if (!this.firestoreMirror) {
      return { ok: true };
    }
    try {
      const res = await this.firestoreMirror(collection, docId, payload);
      if (
        res &&
        typeof res === 'object' &&
        (('success' in res && res.success === false) || ('ok' in res && (res as any).ok === false))
      ) {
        const errMsg = res.error || `Firestore write returned success=false (${collection}/${docId})`;
        const errCode = res.code || 'firestore_write_failed';
        this.enqueueReconciliation(collection, docId, payload, errMsg, errCode);
        this.recordErrorLog(operationLabel, `${collection}/${docId}`, errCode, errMsg);
        return { ok: false, error: errMsg, code: errCode };
      }
      // Remove from retry queue if a previous attempt had failed
      const idx = this.reconciliationQueue.findIndex((i) => i.collection === collection && i.docId === docId);
      if (idx >= 0) {
        this.reconciliationQueue.splice(idx, 1);
        this.persistReconciliationQueue();
      }
      return { ok: true };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const errCode = String(err?.code || 'firestore_exception');
      this.enqueueReconciliation(collection, docId, payload, errMsg, errCode);
      this.recordErrorLog(operationLabel, `${collection}/${docId}`, errCode, errMsg);
      return { ok: false, error: errMsg, code: errCode };
    }
  }

  private enqueueReconciliation(
    collection: string,
    docId: string,
    payload: Record<string, any>,
    lastError: string,
    lastErrorCode?: string
  ): void {
    const now = new Date().toISOString();
    const existing = this.reconciliationQueue.find((i) => i.collection === collection && i.docId === docId);
    if (existing) {
      existing.payload = payload;
      existing.attempts += 1;
      existing.lastError = lastError;
      existing.lastErrorCode = lastErrorCode;
      existing.lastAttemptAt = now;
    } else {
      this.reconciliationQueue.unshift({
        id: `rec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        collection,
        docId,
        payload,
        attempts: 1,
        lastError,
        lastErrorCode,
        createdAt: now,
        lastAttemptAt: now,
      });
    }
    this.persistReconciliationQueue();
  }

  /**
   * Persists a lightweight durable reconciliation state summary into Firestore (`config/quran_reconciliation_state`)
   * whenever Firestore is reachable, so Cloud Run restarts do not depend solely on ephemeral local JSON files.
   */
  private async persistDurableReconciliationSummaryToFirestore(extra?: {
    lastOrphanScanAt?: string;
    lastOrphanRecoveredCount?: number;
    actor?: string;
  }): Promise<void> {
    if (!this.firestoreMirror) return;
    try {
      await this.firestoreMirror('config', 'quran_reconciliation_state', {
        id: 'quran_reconciliation_state',
        pendingCount: this.reconciliationQueue.length,
        pendingTargets: this.reconciliationQueue.slice(0, 100).map((item) => ({
          id: item.id,
          collection: item.collection,
          docId: item.docId,
          attempts: item.attempts,
          lastErrorCode: item.lastErrorCode || null,
          lastAttemptAt: item.lastAttemptAt,
        })),
        lastOrphanScanAt: extra?.lastOrphanScanAt || null,
        lastOrphanRecoveredCount: extra?.lastOrphanRecoveredCount ?? 0,
        updatedAt: new Date().toISOString(),
        updatedBy: extra?.actor || 'system_reconciler',
      });
    } catch {
      // Non-fatal: Firestore may currently be unreachable; Storage object inventory remains the durable fallback
    }
  }

  /**
   * Restart-safe Storage-to-Firestore Orphan Inventory & Recovery:
   * Scans immutable audio objects in Firebase Storage (`quran-audio/{qariId}/surah-{001..114}/v{N}-{sha12}.{ext}`),
   * detects any valid uploaded binary whose Firestore metadata write failed before a Cloud Run restart,
   * verifies magic bytes + SHA-256 directly from Storage, and idempotently reconstructs & writes Firestore metadata.
   * NEVER deletes valid Firebase Storage objects!
   */
  public async reconcileOrphanedStorageObjects(
    actor = 'system_reconciler',
    firebaseIdToken?: string
  ): Promise<{
    ok: boolean;
    scannedObjects: number;
    alreadyTrackedCount: number;
    recoveredCount: number;
    corruptedCount: number;
    firestoreWriteFailures: number;
    recoveredIds: string[];
    errors: Array<{ objectPath: string; error: string }>;
  }> {
    const errors: Array<{ objectPath: string; error: string }> = [];
    const recoveredIds: string[] = [];
    let scannedObjects = 0;
    let alreadyTrackedCount = 0;
    let recoveredCount = 0;
    let corruptedCount = 0;
    let firestoreWriteFailures = 0;

    let objects;
    try {
      objects = await this.audioStorage.listObjects('quran-audio/', firebaseIdToken);
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.recordErrorLog('reconcile_storage_orphans', 'quran-audio/', err?.code || 'STORAGE_LIST_FAILED', msg);
      return {
        ok: false,
        scannedObjects: 0,
        alreadyTrackedCount: 0,
        recoveredCount: 0,
        corruptedCount: 0,
        firestoreWriteFailures: 0,
        recoveredIds: [],
        errors: [{ objectPath: 'quran-audio/', error: msg }],
      };
    }

    // Group valid canonical paths by audioId and process ascending by version for idempotent history rebuild
    const grouped = new Map<
      string,
      Array<{
        meta: (typeof objects)[number];
        parsed: NonNullable<ReturnType<typeof parseImmutableAudioStoragePath>>;
      }>
    >();

    for (const meta of objects) {
      scannedObjects += 1;
      const parsed = parseImmutableAudioStoragePath(meta.objectPath);
      if (!parsed) continue;
      const audioId = `${parsed.qariId}_s${String(parsed.surahNumber).padStart(3, '0')}`;
      const list = grouped.get(audioId) || [];
      list.push({ meta, parsed });
      grouped.set(audioId, list);
    }

    const touchedQariIds = new Set<string>();
    const now = new Date().toISOString();

    for (const [audioId, entries] of grouped.entries()) {
      entries.sort((a, b) => a.parsed.version - b.parsed.version);
      const qariId = entries[0].parsed.qariId;
      const surahNum = entries[0].parsed.surahNumber;
      const surahInfo = SURAHS_LIST.find((s) => s.number === surahNum);
      if (!surahInfo) continue;

      // Ensure Qari profile exists (if orphaned after cold start before qariProfiles doc synced)
      if (!this.store.qaris[qariId]) {
        this.store.qaris[qariId] = {
          id: qariId,
          nameUz: qariId === ODILJON_QORI_ID ? 'Odiljon qori' : qariId,
          nameAr: qariId === ODILJON_QORI_ID ? 'عادل جان قارئ' : qariId,
          nameLatn: qariId === ODILJON_QORI_ID ? 'Odiljon qori' : qariId,
          countryUz: 'Oʻzbekiston',
          styleUz: 'Murattal · Firebase Storageʼdan tiklangan',
          bioUz: 'Firebase Storage obyektlari inventarizatsiyasi orqali tiklangan qori profili.',
          isActive: true,
          isVerified: true,
          isFeatured: qariId === ODILJON_QORI_ID,
          isProtectedPermanent: qariId === ODILJON_QORI_ID,
          sortOrder: 50,
          uploadedSurahsCount: 0,
          verifiedSurahsCount: 0,
          publishedSurahsCount: 0,
          syncedSurahsCount: 0,
          archivedSurahsCount: 0,
          missingSurahsCount: 114,
          isCompleteReady: false,
          createdAt: now,
          updatedAt: now,
          updatedBy: actor,
        };
      }

      for (const { meta, parsed } of entries) {
        const existing = this.store.audioFiles[audioId];
        const alreadyInHistory = Boolean(
          existing &&
            (existing.storagePath === meta.objectPath ||
              existing.versionHistory?.some((v) => v.storagePath === meta.objectPath))
        );
        if (alreadyInHistory && existing?.reconciliationStatus === 'synced') {
          alreadyTrackedCount += 1;
          continue;
        }

        // Download object bytes from Firebase Storage to verify magic bytes & compute authoritative SHA-256
        let buf: Buffer;
        try {
          buf = await this.audioStorage.downloadObjectBuffer(meta.objectPath, firebaseIdToken);
        } catch (err: any) {
          errors.push({ objectPath: meta.objectPath, error: err?.message || 'Storage read failed' });
          continue;
        }

        const actualSha256 = crypto.createHash('sha256').update(buf).digest('hex');
        const magic = validateAudioMagicBytes(buf);
        const hashMatchesPath = actualSha256.startsWith(parsed.shaPrefix);
        const expectedMetaSha = meta.customMetadata?.sha256?.toLowerCase();
        const hashMatchesMeta = !expectedMetaSha || expectedMetaSha === actualSha256;
        const isIntegrityOk = magic.valid && hashMatchesPath && hashMatchesMeta;

        if (!isIntegrityOk) {
          corruptedCount += 1;
          errors.push({
            objectPath: meta.objectPath,
            error: !magic.valid
              ? 'Storage obyekti haqiqiy audio formatida emas'
              : `Storage SHA-256 nazorati mos kelmadi (obyekt oʻchirilmadi, tekshiruv talab etiladi)`,
          });
        }

        const fileName = path.basename(meta.objectPath);
        const detectedMime = magic.valid ? magic.detectedMime : meta.contentType || 'audio/mpeg';
        const durationSec = Math.max(1, Math.round(buf.length / 16000));
        const uploadedAt = meta.updatedAt || now;
        const uploadedBy = meta.customMetadata?.uploadedBy || actor;

        const versionEntry: QariAudioVersionEntry = {
          version: parsed.version,
          fileName,
          storageBackend: 'firebase_storage',
          storageBucket: meta.bucket || this.audioStorage.bucketName,
          storagePath: meta.objectPath,
          relativePath: meta.objectPath,
          mimeType: detectedMime,
          sha256: actualSha256,
          sizeBytes: buf.length,
          durationSec,
          uploadedAt,
          uploadedBy,
        };

        const prevHistory = Array.isArray(existing?.versionHistory) ? [...existing.versionHistory] : [];
        if (!prevHistory.some((v) => v.storagePath === meta.objectPath)) {
          prevHistory.push(versionEntry);
          prevHistory.sort((a, b) => a.version - b.version);
        }

        const shouldPromoteActive = !existing || parsed.version >= existing.version;
        const desiredStatus: AudioPublishStatus = !isIntegrityOk
          ? 'DRAFT'
          : meta.customMetadata?.autoPublish === 'true' || existing?.status === 'PUBLISHED'
            ? 'PUBLISHED'
            : 'VERIFIED';

        const updatedRecord: QariSurahAudioRecord = shouldPromoteActive
          ? {
              id: audioId,
              qariId,
              surahNumber: surahNum,
              surahNameUz: surahInfo.nameUz,
              surahNameAr: surahInfo.nameAr,
              fileName,
              storageBackend: 'firebase_storage',
              storageBucket: meta.bucket || this.audioStorage.bucketName,
              storagePath: meta.objectPath,
              relativePath: meta.objectPath,
              backupVerified: isIntegrityOk,
              streamUrl: `/api/quran-ecosystem/audio-stream/${encodeURIComponent(audioId)}`,
              mimeType: detectedMime,
              sizeBytes: buf.length,
              durationSec,
              sha256: actualSha256,
              status: desiredStatus,
              integrityStatus: isIntegrityOk ? 'ok' : 'corrupted',
              reconciliationStatus: 'synced',
              lastIntegrityCheckAt: now,
              version: parsed.version,
              versionHistory: prevHistory.slice(-30),
              previousVersions: prevHistory.filter((v) => v.version !== parsed.version).slice(-29),
              uploadedBy,
              uploadedAt,
              verifiedAt: isIntegrityOk ? now : undefined,
              publishedAt: desiredStatus === 'PUBLISHED' ? existing?.publishedAt || now : existing?.publishedAt,
              publishedBy: desiredStatus === 'PUBLISHED' ? existing?.publishedBy || actor : existing?.publishedBy,
              isDeleted: false,
            }
          : {
              ...existing!,
              versionHistory: prevHistory.slice(-30),
              previousVersions: prevHistory.filter((v) => v.version !== existing!.version).slice(-29),
            };

        this.store.audioFiles[audioId] = updatedRecord;
        touchedQariIds.add(qariId);

        const fsRes = await this.writeFirestoreMetadataVerified(
          'quranAudioFiles',
          audioId,
          updatedRecord,
          'reconcile_storage_orphan'
        );
        if (!fsRes.ok) {
          updatedRecord.reconciliationStatus = 'pending_firestore_retry';
          this.store.audioFiles[audioId] = updatedRecord;
          firestoreWriteFailures += 1;
          errors.push({ objectPath: meta.objectPath, error: fsRes.error || 'Firestore write failed' });
        } else {
          recoveredCount += 1;
          if (!recoveredIds.includes(audioId)) recoveredIds.push(audioId);
        }
      }
    }

    this.recomputeQariCounters(this.store);
    for (const qariId of touchedQariIds) {
      if (this.store.qaris[qariId]) {
        await this.writeFirestoreMetadataVerified(
          'qariProfiles',
          qariId,
          this.store.qaris[qariId],
          'reconcile_storage_orphan_qari'
        );
      }
    }

    if (recoveredCount > 0 || touchedQariIds.size > 0) {
      this.recordAudit(
        actor,
        'STORAGE_ORPHAN_RECONCILIATION_RUN',
        'backup',
        'firebase_storage_inventory',
        `Firebase Storage inventarizatsiya: ${scannedObjects} obyekt tekshirildi, ${recoveredCount} ta yetim audio metadata tiklandi, ${alreadyTrackedCount} ta allaqachon sinxronlangan`
      );
      this.persistStore();
    }

    await this.persistDurableReconciliationSummaryToFirestore({
      lastOrphanScanAt: now,
      lastOrphanRecoveredCount: recoveredCount,
      actor,
    });

    return {
      ok: errors.length === 0 && firestoreWriteFailures === 0,
      scannedObjects,
      alreadyTrackedCount,
      recoveredCount,
      corruptedCount,
      firestoreWriteFailures,
      recoveredIds,
      errors,
    };
  }

  /**
   * Retries all pending Firestore metadata writes in the reconciliation queue,
   * and optionally performs restart-safe Firebase Storage orphan inventory recovery.
   */
  public async reconcilePendingFirestoreWrites(
    actor = 'system_reconciler',
    options?: { scanStorageOrphans?: boolean; firebaseIdToken?: string }
  ): Promise<{
    totalPendingBefore: number;
    reconciledCount: number;
    stillPendingCount: number;
    errors: Array<{ target: string; error: string }>;
    orphanRecovery?: Awaited<ReturnType<QuranEcosystemService['reconcileOrphanedStorageObjects']>>;
  }> {
    const items = [...this.reconciliationQueue];
    const totalPendingBefore = items.length;
    let reconciledCount = 0;
    const errors: Array<{ target: string; error: string }> = [];

    for (const item of items) {
      const res = await this.writeFirestoreMetadataVerified(
        item.collection,
        item.docId,
        item.payload,
        'reconcile_firestore'
      );
      if (res.ok) {
        reconciledCount += 1;
        if (item.collection === 'quranAudioFiles' && this.store.audioFiles[item.docId]) {
          this.store.audioFiles[item.docId].reconciliationStatus = 'synced';
        }
      } else {
        errors.push({ target: `${item.collection}/${item.docId}`, error: res.error || 'Unknown error' });
      }
    }

    let orphanRecovery:
      | Awaited<ReturnType<QuranEcosystemService['reconcileOrphanedStorageObjects']>>
      | undefined;
    if (options?.scanStorageOrphans) {
      orphanRecovery = await this.reconcileOrphanedStorageObjects(actor, options.firebaseIdToken);
    }

    if (reconciledCount > 0) {
      this.recomputeQariCounters(this.store);
      this.recordAudit(
        actor,
        'FIRESTORE_RECONCILIATION_RUN',
        'backup',
        'reconciliation_queue',
        `Firestore qayta sinxronlash: ${reconciledCount}/${totalPendingBefore} hujjat tiklandi`
      );
      this.persistStore();
    }

    await this.persistDurableReconciliationSummaryToFirestore({
      lastOrphanScanAt: orphanRecovery ? new Date().toISOString() : undefined,
      lastOrphanRecoveredCount: orphanRecovery?.recoveredCount,
      actor,
    });

    return {
      totalPendingBefore,
      reconciledCount,
      stillPendingCount: this.reconciliationQueue.length,
      errors,
      orphanRecovery,
    };
  }

  /**
   * Non-destructive startup hydration from Firestore (`qariProfiles`, `quranAudioFiles`,
   * `quranPlaylists`, `userQuranProfiles`). Ensures a fresh Cloud Run instance immediately
   * recovers all Qaris and Firebase Storage audio metadata from Firestore without relying on local disk!
   * Empty or failed Firestore reads NEVER wipe valid existing records.
   */
  public async hydrateFromFirestore(): Promise<{
    ok: boolean;
    qarisHydrated: number;
    audioFilesHydrated: number;
    playlistsHydrated: number;
    userProfilesHydrated: number;
    errors: string[];
  }> {
    if (!this.firestoreReadCollection) {
      return {
        ok: false,
        qarisHydrated: 0,
        audioFilesHydrated: 0,
        playlistsHydrated: 0,
        userProfilesHydrated: 0,
        errors: ['firestoreReadCollection not provided'],
      };
    }

    const errors: string[] = [];
    let qarisHydrated = 0;
    let audioFilesHydrated = 0;
    let playlistsHydrated = 0;
    let userProfilesHydrated = 0;

    const isRemoteNewerOrEqual = (remoteTs?: string, localTs?: string): boolean => {
      if (!localTs) return true;
      if (!remoteTs) return false;
      return remoteTs >= localTs;
    };

    try {
      const qRes = await this.firestoreReadCollection('qariProfiles');
      if (!qRes.ok) {
        errors.push(`qariProfiles: ${qRes.error || 'read failed'}`);
      } else if (qRes.docs.length > 0) {
        for (const docItem of qRes.docs) {
          if (!docItem?.id) continue;
          const existing = this.store.qaris[docItem.id];
          if (!existing || isRemoteNewerOrEqual(docItem.updatedAt || docItem._serverSyncedAt, existing.updatedAt)) {
            this.store.qaris[docItem.id] = {
              ...(existing || {}),
              ...docItem,
              isProtectedPermanent: docItem.id === ODILJON_QORI_ID ? true : Boolean(docItem.isProtectedPermanent),
            };
            qarisHydrated += 1;
          }
        }
      }

      const aRes = await this.firestoreReadCollection('quranAudioFiles');
      if (!aRes.ok) {
        errors.push(`quranAudioFiles: ${aRes.error || 'read failed'}`);
      } else if (aRes.docs.length > 0) {
        for (const docItem of aRes.docs) {
          if (!docItem?.id) continue;
          const existing = this.store.audioFiles[docItem.id];
          const remoteTs = docItem.publishedAt || docItem.uploadedAt || docItem._serverSyncedAt;
          const localTs = existing?.publishedAt || existing?.uploadedAt;
          if (!existing || isRemoteNewerOrEqual(remoteTs, localTs)) {
            const normalized: QariSurahAudioRecord = {
              ...(existing || {}),
              ...docItem,
              storageBackend:
                docItem.storageBackend === 'firebase_storage'
                  ? 'firebase_storage'
                  : docItem.storageBackend || 'legacy_local_disk',
              storagePath: docItem.storagePath || docItem.relativePath || '',
              relativePath: docItem.relativePath || docItem.storagePath || '',
              versionHistory: Array.isArray(docItem.versionHistory)
                ? docItem.versionHistory
                : Array.isArray(docItem.previousVersions)
                  ? docItem.previousVersions
                  : existing?.versionHistory || [],
              previousVersions: Array.isArray(docItem.previousVersions)
                ? docItem.previousVersions
                : Array.isArray(docItem.versionHistory)
                  ? docItem.versionHistory
                  : existing?.previousVersions || [],
              reconciliationStatus: 'synced',
            };
            this.store.audioFiles[docItem.id] = normalized;
            audioFilesHydrated += 1;
          }
        }
      }

      const pRes = await this.firestoreReadCollection('quranPlaylists');
      if (pRes.ok && pRes.docs.length > 0) {
        for (const docItem of pRes.docs) {
          if (!docItem?.id) continue;
          const existing = this.store.playlists[docItem.id];
          if (!existing || isRemoteNewerOrEqual(docItem.updatedAt, existing.updatedAt)) {
            this.store.playlists[docItem.id] = { ...(existing || {}), ...docItem };
            playlistsHydrated += 1;
          }
        }
      }

      const uRes = await this.firestoreReadCollection('userQuranProfiles');
      if (uRes.ok && uRes.docs.length > 0) {
        for (const docItem of uRes.docs) {
          const uid = docItem?.userId || docItem?.id;
          if (!uid) continue;
          const existing = this.store.userProfiles[uid];
          if (!existing || isRemoteNewerOrEqual(docItem.updatedAt, existing.updatedAt)) {
            this.store.userProfiles[uid] = { ...(existing || {}), ...docItem, userId: uid };
            userProfilesHydrated += 1;
          }
        }
      }

      this.recomputeQariCounters(this.store);
      this.persistStore();
      this.lastHydratedFromFirestoreAt = new Date().toISOString();
    } catch (err: any) {
      errors.push(err?.message || String(err));
      this.recordErrorLog('hydrate_from_firestore', 'quranEcosystem', 'hydration_error', err?.message || String(err));
    }

    return {
      ok: errors.length === 0,
      qarisHydrated,
      audioFilesHydrated,
      playlistsHydrated,
      userProfilesHydrated,
      errors,
    };
  }

  private emitCatalogChange(event: {
    kind: 'qari' | 'audio' | 'backup';
    qariId: string;
    surahNumber?: number;
    action: string;
  }): void {
    if (!this.onCatalogChange) return;
    try {
      const maybePromise = this.onCatalogChange(event);
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
        (maybePromise as Promise<void>).catch((err) => {
          this.recordErrorLog('onCatalogChange', event.qariId, 'catalog_sync_error', err?.message || String(err));
        });
      }
    } catch (err: any) {
      this.recordErrorLog('onCatalogChange', event.qariId, 'catalog_sync_error', err?.message || String(err));
    }
  }

  private loadOrInitStore(): QuranEcosystemStore {
    const now = new Date().toISOString();
    let parsed: Partial<QuranEcosystemStore> | null = null;
    try {
      if (fs.existsSync(this.storePath)) {
        parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8'));
      }
    } catch {
      parsed = null;
    }

    const qaris: Record<string, QariProfileRecord> = parsed?.qaris || {};

    // Seed dedicated permanent Odiljon qori profile (114-surah managed ecosystem) without overwriting admin edits
    if (!qaris[ODILJON_QORI_ID]) {
      qaris[ODILJON_QORI_ID] = {
        id: ODILJON_QORI_ID,
        nameUz: 'Odiljon qori',
        nameAr: 'عادل جان قارئ',
        nameLatn: 'Odiljon qori',
        countryUz: 'Oʻzbekiston',
        styleUz: 'Murattal · 114 Sura Doimiy Arxiv',
        bioUz:
          'Oʻzbekistonlik qori Odiljon qori tilovatlari — 114 ta sura doimiy xavfsiz xotirada, SHA-256 nazorati va mustaqil zaxira nusxa bilan Web, Android v7, Telegram Mini App va Telegram Bot boʻylab yagona sinxronlanadi.',
        avatarUrl: '/images/quran_illumination_art_1793634658336.jpg',
        isActive: true,
        isVerified: true,
        isFeatured: true,
        isProtectedPermanent: true,
        sortOrder: 2,
        externalSurahBaseUrl: undefined,
        uploadedSurahsCount: 0,
        verifiedSurahsCount: 0,
        publishedSurahsCount: 0,
        syncedSurahsCount: 0,
        archivedSurahsCount: 0,
        missingSurahsCount: 114,
        isCompleteReady: false,
        createdAt: now,
        updatedAt: now,
        updatedBy: 'system_seed_v7',
      };
    } else {
      // Enforce permanent deletion protection on Odiljon qori
      qaris[ODILJON_QORI_ID].isProtectedPermanent = true;
    }

    // Seed canonical verified reciters from quranData.ts without overwriting admin edits
    QURAN_RECITERS.forEach((rec, idx) => {
      if (!qaris[rec.id]) {
        const countryLabel = rec.country || 'Xalqaro';
        const styleLabel = rec.style || 'Murattal';
        qaris[rec.id] = {
          id: rec.id,
          nameUz: rec.name,
          nameAr: rec.nameAr || rec.name,
          nameLatn: rec.name,
          countryUz: countryLabel,
          styleUz: styleLabel,
          bioUz: rec.biographyUz || `${rec.name} (${countryLabel}) — ${styleLabel} uslubidagi mashhur Qurʼon qorisi.`,
          avatarUrl: rec.profileImageUrl || '/images/quran_illumination_art_1793634658336.jpg',
          isActive: rec.isActive !== false,
          isVerified: true,
          isFeatured: idx < 4,
          sortOrder: idx === 0 ? 1 : idx + 3,
          externalSurahBaseUrl: rec.surahServerBaseUrl || undefined,
          audioSourceType: rec.surahServerBaseUrl ? 'external_cdn' : 'firebase_storage',
          externalCdnConfigured: Boolean(rec.surahServerBaseUrl),
          firebaseStorageSurahsCount: 0,
          verifiedExternalSurahsCount: 0,
          verifiedExternalSurahNumbers: [],
          uploadedSurahsCount: 0,
          verifiedSurahsCount: 0,
          publishedSurahsCount: 0,
          syncedSurahsCount: 0,
          archivedSurahsCount: 0,
          missingSurahsCount: 114,
          isCompleteReady: false,
          createdAt: now,
          updatedAt: now,
          updatedBy: 'system_seed',
        };
      }
    });

    const store: QuranEcosystemStore = {
      schemaVersion: 2,
      qaris,
      audioFiles: parsed?.audioFiles || {},
      playlists: parsed?.playlists && Object.keys(parsed.playlists).length > 0 ? parsed.playlists : createOfficialPlaylists(),
      tajweedLessons:
        parsed?.tajweedLessons && Object.keys(parsed.tajweedLessons).length > 0
          ? parsed.tajweedLessons
          : createDefaultTajweedLessons(),
      educationQuizzes:
        parsed?.educationQuizzes && Object.keys(parsed.educationQuizzes).length > 0
          ? parsed.educationQuizzes
          : createDefaultEducationQuizzes(),
      userProfiles: parsed?.userProfiles || {},
      auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
      updatedAt: parsed?.updatedAt || now,
    };

    this.recomputeQariCounters(store);
    this.persistStore(store);
    return store;
  }

  private recomputeQariCounters(store: QuranEcosystemStore): void {
    const counts: Record<
      string,
      {
        uploaded: number;
        firebaseStorageHealthy: number;
        verified: number;
        published: number;
        synced: number;
        archived: number;
        healthySurahNumbers: Set<number>;
      }
    > = {};
    for (const audio of Object.values(store.audioFiles)) {
      if (!counts[audio.qariId]) {
        counts[audio.qariId] = {
          uploaded: 0,
          firebaseStorageHealthy: 0,
          verified: 0,
          published: 0,
          synced: 0,
          archived: 0,
          healthySurahNumbers: new Set<number>(),
        };
      }
      if (audio.isDeleted || audio.status === 'ARCHIVED') {
        counts[audio.qariId].archived += 1;
        continue;
      }
      const isHealthy =
        audio.integrityStatus !== 'corrupted' && audio.integrityStatus !== 'missing_file';
      const isFirestoreSynced = audio.reconciliationStatus !== 'pending_firestore_retry' &&
        audio.reconciliationStatus !== 'failed';

      if (isHealthy) {
        counts[audio.qariId].uploaded += 1;
        counts[audio.qariId].healthySurahNumbers.add(audio.surahNumber);
        if (audio.storageBackend === 'firebase_storage') {
          counts[audio.qariId].firebaseStorageHealthy += 1;
        }
        if (audio.status === 'VERIFIED' || audio.status === 'PUBLISHED') {
          counts[audio.qariId].verified += 1;
        }
        if (audio.status === 'PUBLISHED') {
          counts[audio.qariId].published += 1;
          if (isFirestoreSynced) {
            counts[audio.qariId].synced += 1;
          }
        }
      }
    }

    for (const qari of Object.values(store.qaris)) {
      const c = counts[qari.id] || {
        uploaded: 0,
        firebaseStorageHealthy: 0,
        verified: 0,
        published: 0,
        synced: 0,
        archived: 0,
        healthySurahNumbers: new Set<number>(),
      };
      const hasExternalCdn = Boolean(qari.externalSurahBaseUrl && qari.externalSurahBaseUrl.trim());
      // Only count explicitly verified external CDN surahs (NEVER blindly assume 114 without verification!)
      const verifiedExternalSet = new Set<number>(
        Array.isArray(qari.verifiedExternalSurahNumbers)
          ? qari.verifiedExternalSurahNumbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)
          : []
      );
      const verifiedCoverage = new Set<number>([...c.healthySurahNumbers, ...verifiedExternalSet]);
      const combinedSyncedSurahs = new Set<number>();
      for (const n of verifiedExternalSet) combinedSyncedSurahs.add(n);
      for (const audio of Object.values(store.audioFiles)) {
        if (
          audio.qariId === qari.id &&
          !audio.isDeleted &&
          audio.status === 'PUBLISHED' &&
          audio.integrityStatus !== 'corrupted' &&
          audio.integrityStatus !== 'missing_file' &&
          audio.reconciliationStatus !== 'pending_firestore_retry' &&
          audio.reconciliationStatus !== 'failed'
        ) {
          combinedSyncedSurahs.add(audio.surahNumber);
        }
      }

      qari.audioSourceType =
        hasExternalCdn && c.firebaseStorageHealthy > 0
          ? 'hybrid'
          : hasExternalCdn
            ? 'external_cdn'
            : 'firebase_storage';
      qari.externalCdnConfigured = hasExternalCdn;
      qari.firebaseStorageSurahsCount = c.firebaseStorageHealthy;
      qari.verifiedExternalSurahsCount = verifiedExternalSet.size;
      // STRICT HONESTY RULES:
      // - External CDN URLs are NEVER counted as uploadedSurahsCount or firebaseStorageSurahsCount.
      // - publishedSurahsCount ONLY includes genuinely published, healthy (non-corrupted, non-missing) records.
      // - syncedSurahsCount NEVER blindly equals 114 unless all 114 are genuinely verified & synced.
      qari.uploadedSurahsCount = c.uploaded;
      qari.verifiedSurahsCount = c.verified;
      qari.publishedSurahsCount = c.published;
      qari.syncedSurahsCount = combinedSyncedSurahs.size;
      qari.archivedSurahsCount = c.archived;
      qari.missingSurahsCount = Math.max(0, 114 - verifiedCoverage.size);
      qari.isCompleteReady =
        combinedSyncedSurahs.size === 114 &&
        (hasExternalCdn
          ? verifiedExternalSet.size + c.firebaseStorageHealthy >= 114
          : c.published === 114 && c.firebaseStorageHealthy === 114);
    }
  }

  private persistStore(nextStore: QuranEcosystemStore = this.store): void {
    nextStore.updatedAt = new Date().toISOString();
    const tmp = `${this.storePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(nextStore, null, 2), 'utf-8');
    fs.renameSync(tmp, this.storePath);
    this.store = nextStore;
  }

  private recordAudit(
    actor: string,
    action: string,
    targetType: QuranAuditEntry['targetType'],
    targetId: string,
    summary: string
  ): void {
    const entry: QuranAuditEntry = {
      id: `qaud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      actor,
      action,
      targetType,
      targetId,
      summary,
      createdAt: new Date().toISOString(),
    };
    this.store.auditLogs.unshift(entry);
    if (this.store.auditLogs.length > 500) {
      this.store.auditLogs = this.store.auditLogs.slice(0, 500);
    }
  }

  private safeSlug(raw: string): string {
    return raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 64);
  }

  // =========================================================================
  // 1. QORILAR & PERSISTENT 114-SURAH AUDIO STORAGE
  // =========================================================================

  public listQaris(includeInactive = false): QariProfileRecord[] {
    return Object.values(this.store.qaris)
      .filter((q) => includeInactive || q.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.nameUz.localeCompare(b.nameUz));
  }

  public getQari(qariId: string): QariProfileRecord | null {
    return this.store.qaris[qariId] || null;
  }

  public async upsertQari(
    input: Partial<QariProfileRecord> & { nameUz: string },
    actor: string
  ): Promise<QariProfileRecord> {
    const now = new Date().toISOString();
    const id = this.safeSlug(input.id || input.nameUz) || `qari_${Date.now()}`;
    const existing = this.store.qaris[id];

    const record: QariProfileRecord = {
      id,
      nameUz: input.nameUz.trim().slice(0, 140),
      nameAr: (input.nameAr || existing?.nameAr || input.nameUz).trim().slice(0, 140),
      nameLatn: (input.nameLatn || existing?.nameLatn || input.nameUz).trim().slice(0, 140),
      countryUz: (input.countryUz || existing?.countryUz || 'Oʻzbekiston').trim().slice(0, 80),
      styleUz: (input.styleUz || existing?.styleUz || 'Murattal').trim().slice(0, 80),
      bioUz: (input.bioUz || existing?.bioUz || '').trim().slice(0, 800),
      avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : existing?.avatarUrl,
      avatarStorageBackend: existing?.avatarStorageBackend,
      avatarStorageBucket: existing?.avatarStorageBucket,
      avatarStoragePath: existing?.avatarStoragePath,
      avatarMimeType: existing?.avatarMimeType,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing ? existing.isActive : true,
      isVerified: input.isVerified !== undefined ? Boolean(input.isVerified) : existing ? existing.isVerified : true,
      isFeatured: input.isFeatured !== undefined ? Boolean(input.isFeatured) : existing ? existing.isFeatured : false,
      isProtectedPermanent:
        id === ODILJON_QORI_ID
          ? true
          : input.isProtectedPermanent !== undefined
            ? Boolean(input.isProtectedPermanent)
            : Boolean(existing?.isProtectedPermanent),
      sortOrder:
        typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
          ? Math.max(0, Math.min(9999, Math.round(input.sortOrder)))
          : existing?.sortOrder ?? Object.keys(this.store.qaris).length + 1,
      externalSurahBaseUrl:
        input.externalSurahBaseUrl !== undefined
          ? input.externalSurahBaseUrl.trim() || undefined
          : existing?.externalSurahBaseUrl,
      uploadedSurahsCount: existing?.uploadedSurahsCount || 0,
      verifiedSurahsCount: existing?.verifiedSurahsCount || 0,
      publishedSurahsCount: existing?.publishedSurahsCount || 0,
      syncedSurahsCount: existing?.syncedSurahsCount || 0,
      archivedSurahsCount: existing?.archivedSurahsCount || 0,
      missingSurahsCount: existing?.missingSurahsCount ?? 114,
      isCompleteReady: existing?.isCompleteReady ?? false,
      lastIntegrityCheckAt: existing?.lastIntegrityCheckAt,
      lastBackupAt: existing?.lastBackupAt,
      lastRestoreTestAt: existing?.lastRestoreTestAt,
      lastRestoreTestPassed: existing?.lastRestoreTestPassed,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: actor,
    };

    this.store.qaris[id] = record;
    this.recomputeQariCounters(this.store);
    this.recordAudit(actor, existing ? 'QARI_UPDATED' : 'QARI_CREATED', 'qari', id, `Qori: ${record.nameUz}`);
    this.persistStore();

    await this.writeFirestoreMetadataVerified('qariProfiles', id, record, 'upsert_qari');
    this.emitCatalogChange({ kind: 'qari', qariId: id, action: existing ? 'updated' : 'created' });
    return record;
  }

  /**
   * Uploads Qari profile avatar to permanent Firebase Storage.
   * ZERO silent fallback to Cloud Run ephemeral local disk.
   */
  public async uploadQariAvatar(
    qariId: string,
    buffer: Buffer,
    actor: string,
    firebaseIdToken?: string
  ): Promise<{
    ok: boolean;
    avatarUrl?: string;
    qari?: QariProfileRecord;
    errorCode?: string;
    httpStatus?: number;
    error?: string;
  }> {
    const qari = this.store.qaris[qariId];
    if (!qari) return { ok: false, httpStatus: 404, error: 'Qori topilmadi.' };
    if (!buffer || buffer.length < 32) return { ok: false, httpStatus: 400, error: 'Rasm fayli boʻsh.' };
    if (buffer.length > 5 * 1024 * 1024) {
      return { ok: false, httpStatus: 400, error: 'Profil rasmi 5 MB dan oshmasligi kerak.' };
    }

    const magic = validateImageMagicBytes(buffer);
    if (!magic.valid) {
      return { ok: false, httpStatus: 400, error: 'Faqat haqiqiy JPEG, PNG yoki WebP rasm fayllari qabul qilinadi.' };
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const storagePath = buildImmutableAvatarStoragePath({
      qariId: this.safeSlug(qariId),
      sha256,
      ext: magic.detectedExt,
    });

    try {
      await this.audioStorage.uploadObject({
        objectPath: storagePath,
        buffer,
        contentType: magic.detectedMime,
        customMetadata: {
          qariId: qari.id,
          sha256,
          uploadedBy: actor,
        },
        firebaseIdToken,
      });

      const meta = await this.audioStorage.getObjectMetadata(storagePath, firebaseIdToken);
      if (!meta || meta.sizeBytes !== buffer.length) {
        const msg = `Firebase Storage profil rasmi hajmi tasdiqlanmadi (kutilgan ${buffer.length}B, olingan ${meta?.sizeBytes ?? 0}B).`;
        this.recordErrorLog('upload_qari_avatar', qariId, 'STORAGE_VERIFY_FAILED', msg);
        return { ok: false, errorCode: 'STORAGE_VERIFY_FAILED', httpStatus: 502, error: msg };
      }
    } catch (err: any) {
      const code = err instanceof AudioStorageError ? err.code : 'STORAGE_UNAVAILABLE';
      const status = err instanceof AudioStorageError ? err.httpStatus : 503;
      const msg = err?.message || 'Firebase Storage profil rasmini saqlay olmadi (lokal diskka jim oʻtish bloklangan).';
      this.recordErrorLog('upload_qari_avatar', qariId, code, msg);
      return { ok: false, errorCode: code, httpStatus: status, error: msg };
    }

    const avatarUrl = `/api/quran-ecosystem/avatar/${encodeURIComponent(qari.id)}?v=${Date.now()}`;
    qari.avatarUrl = avatarUrl;
    qari.avatarStorageBackend = 'firebase_storage';
    qari.avatarStorageBucket = this.audioStorage.bucketName;
    qari.avatarStoragePath = storagePath;
    qari.avatarMimeType = magic.detectedMime;
    qari.updatedAt = new Date().toISOString();
    qari.updatedBy = actor;
    this.recordAudit(
      actor,
      'QARI_AVATAR_UPDATED',
      'qari',
      qariId,
      `Profil rasmi Firebase Storage'ga saqlandi (${storagePath}, ${buffer.length} bayt)`
    );
    this.persistStore();

    await this.writeFirestoreMetadataVerified('qariProfiles', qariId, qari, 'upload_qari_avatar');
    this.emitCatalogChange({ kind: 'qari', qariId, action: 'avatar_updated' });
    return { ok: true, avatarUrl, qari };
  }

  public async deleteQari(qariId: string, actor: string, force = false): Promise<{ ok: boolean; error?: string }> {
    const qari = this.store.qaris[qariId];
    if (!qari) return { ok: false, error: 'Qori topilmadi.' };
    if (qari.isProtectedPermanent && !force) {
      return {
        ok: false,
        error:
          'Umrbod himoyalangan qori profilini oddiy amal bilan oʻchirish taqiqlangan. Vaqtincha yashirish (isActive=false) dan foydalaning.',
      };
    }
    if (qari.publishedSurahsCount > 0 && !force) {
      return {
        ok: false,
        error: `Ushbu qorida ${qari.publishedSurahsCount} ta eʼlon qilingan sura bor. Avval tasdiqlang (force=true).`,
      };
    }
    qari.isActive = false;
    qari.updatedAt = new Date().toISOString();
    qari.updatedBy = actor;
    this.recordAudit(actor, 'QARI_DEACTIVATED', 'qari', qariId, `Qori vaqtincha yashirildi: ${qari.nameUz}`);
    this.persistStore();
    await this.writeFirestoreMetadataVerified('qariProfiles', qariId, qari, 'delete_qari');
    this.emitCatalogChange({ kind: 'qari', qariId, action: 'deactivated' });
    return { ok: true };
  }

  /**
   * Lists all 114 surah slots for a Qari with real persistent Firebase Storage status + verified external fallback URL (if any).
   */
  public getQariSurahCatalog(qariId: string, includeUnpublished = false) {
    const qari = this.store.qaris[qariId];
    if (!qari) return null;

    const missingSurahs: number[] = [];
    const errorSurahs: Array<{ surahNumber: number; nameUz: string; reason: string }> = [];

    const surahs = SURAHS_LIST.map((surah) => {
      const audioId = `${qariId}_s${String(surah.number).padStart(3, '0')}`;
      const uploaded = this.store.audioFiles[audioId];
      const isArchived = Boolean(uploaded && (uploaded.isDeleted || uploaded.status === 'ARCHIVED'));
      const hasActivePersistent = Boolean(uploaded && !isArchived);
      const isBroken = Boolean(
        hasActivePersistent && (uploaded.integrityStatus === 'corrupted' || uploaded.integrityStatus === 'missing_file')
      );
      const canServeUploaded = hasActivePersistent && !isBroken && (includeUnpublished || uploaded.status === 'PUBLISHED');

      let resolvedAudioUrl: string | null = null;
      let audioSource: 'uploaded_persistent' | 'verified_cdn' | 'unavailable' = 'unavailable';

      if (canServeUploaded) {
        resolvedAudioUrl = uploaded.streamUrl;
        audioSource = 'uploaded_persistent';
      } else if (qari.externalSurahBaseUrl) {
        const padded = String(surah.number).padStart(3, '0');
        resolvedAudioUrl = `${qari.externalSurahBaseUrl.replace(/\/$/, '')}/${padded}.mp3`;
        audioSource = 'verified_cdn';
      }

      if (!hasActivePersistent && !qari.externalSurahBaseUrl) {
        missingSurahs.push(surah.number);
      }
      if (isBroken && uploaded) {
        errorSurahs.push({
          surahNumber: surah.number,
          nameUz: surah.nameUz,
          reason:
            uploaded.integrityStatus === 'corrupted'
              ? 'SHA-256 nazorati mos kelmadi (fayl shikastlangan)'
              : uploaded.storageBackend === 'firebase_storage'
                ? 'Firebase Storage obyekti topilmadi (oldingi versiyadan tiklang yoki qayta yuklang)'
                : 'Eski lokal diskdagi fayl yoʻqolgan (Cloud Run qayta ishga tushganda oʻchgan — qayta yuklash kerak)',
        });
      }

      return {
        surahNumber: surah.number,
        nameUz: surah.nameUz,
        nameAr: surah.nameAr,
        meaningUz: surah.meaningUz,
        numberOfAyahs: surah.numberOfAyahs,
        revelationType: surah.revelationType,
        pageNumber: surah.pageNumber,
        juzNumber: surah.juzNumber || 1,
        audioId,
        audioSource,
        audioUrl: resolvedAudioUrl,
        isArchived,
        uploadedRecord: uploaded
          ? {
              id: uploaded.id,
              status: uploaded.status,
              mimeType: uploaded.mimeType,
              fileName: uploaded.fileName,
              storageBackend: uploaded.storageBackend || 'legacy_local_disk',
              storageBucket: uploaded.storageBucket || null,
              storagePath: uploaded.storagePath || uploaded.relativePath,
              sizeBytes: uploaded.sizeBytes,
              durationSec: uploaded.durationSec,
              sha256: uploaded.sha256,
              version: uploaded.version,
              backupVerified: Boolean(uploaded.backupVerified),
              backupRelativePath: uploaded.backupRelativePath,
              integrityStatus: uploaded.integrityStatus || 'ok',
              reconciliationStatus: uploaded.reconciliationStatus || 'synced',
              lastIntegrityCheckAt: uploaded.lastIntegrityCheckAt,
              uploadedAt: uploaded.uploadedAt,
              verifiedAt: uploaded.verifiedAt,
              publishedAt: uploaded.publishedAt,
              archivedAt: uploaded.archivedAt,
              isDeleted: Boolean(uploaded.isDeleted),
              versionCount: uploaded.versionHistory?.length || 1,
              versionHistory: uploaded.versionHistory || [],
              previousVersions: uploaded.previousVersions || [],
            }
          : null,
      };
    });

    const uploadedCount = surahs.filter(
      (s) =>
        s.uploadedRecord !== null &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted'
    ).length;
    const verifiedCount = surahs.filter(
      (s) =>
        s.uploadedRecord &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted' &&
        (s.uploadedRecord.status === 'VERIFIED' || s.uploadedRecord.status === 'PUBLISHED')
    ).length;
    const publishedCount = surahs.filter(
      (s) =>
        s.uploadedRecord &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted' &&
        s.uploadedRecord.status === 'PUBLISHED'
    ).length;
    const syncedUploadedCount = surahs.filter(
      (s) =>
        s.uploadedRecord &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted' &&
        s.uploadedRecord.status === 'PUBLISHED' &&
        s.uploadedRecord.reconciliationStatus !== 'pending_firestore_retry' &&
        s.uploadedRecord.reconciliationStatus !== 'failed'
    ).length;
    const archivedCount = surahs.filter((s) => s.isArchived).length;
    const cloudStoredCount = surahs.filter(
      (s) =>
        s.uploadedRecord &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted' &&
        s.uploadedRecord.storageBackend === 'firebase_storage'
    ).length;
    const legacyDiskCount = surahs.filter(
      (s) => s.uploadedRecord && !s.isArchived && s.uploadedRecord.storageBackend !== 'firebase_storage'
    ).length;
    const backedUpCount = surahs.filter(
      (s) =>
        s.uploadedRecord &&
        !s.isArchived &&
        s.uploadedRecord.integrityStatus !== 'missing_file' &&
        s.uploadedRecord.integrityStatus !== 'corrupted' &&
        (s.uploadedRecord.storageBackend === 'firebase_storage' || s.uploadedRecord.backupVerified)
    ).length;
    const externalCdnAvailableCount = surahs.filter((s) => s.audioSource === 'verified_cdn').length;
    const verifiedExternalCount = Array.isArray(qari.verifiedExternalSurahNumbers)
      ? qari.verifiedExternalSurahNumbers.length
      : 0;
    const syncedCount = Math.min(114, syncedUploadedCount + verifiedExternalCount);
    const playableCount = surahs.filter((s) => Boolean(s.audioUrl)).length;
    const isCompleteReady = Boolean(
      qari.isCompleteReady && syncedCount === 114 && errorSurahs.length === 0 && legacyDiskCount === 0
    );

    return {
      qari,
      surahs,
      totalSurahs: 114,
      uploadedCount,
      verifiedCount,
      publishedCount,
      syncedCount,
      externalCdnAvailableCount,
      verifiedExternalCount,
      archivedCount,
      backedUpCount,
      cloudStoredCount,
      legacyDiskCount,
      missingCount: qari.missingSurahsCount ?? missingSurahs.length,
      errorCount: errorSurahs.length,
      missingSurahs,
      errorSurahs,
      playableCount,
      isCompleteReady,
      readinessLabelUz: isCompleteReady
        ? 'Toʻliq tayyor (114/114 sura tasdiqlangan va sinxronlangan)'
        : qari.externalSurahBaseUrl
          ? `Tashqi CDN sozlangan (${externalCdnAvailableCount} sura eshittirishga ochiq · ${cloudStoredCount} ta Firebase Storageʼda · ${verifiedExternalCount}/114 tekshirilgan)`
          : `Toʻliq emas (${publishedCount}/114 sura tayyor, ${missingSurahs.length} ta yetishmayapti${errorSurahs.length > 0 ? `, ${errorSurahs.length} ta xatolik` : ''})`,
      storageSummary: {
        provider: this.audioStorage.provider,
        bucketName: this.audioStorage.bucketName,
        primaryVaultPath: `gs://${this.audioStorage.bucketName}/quran-audio/${qari.id}/`,
        independentBackupPath: `gs://${this.audioStorage.bucketName}/quran-audio/${qari.id}/ (immutable versioned objects)`,
        cloudStoredCount,
        legacyDiskCount,
        externalCdnAvailableCount,
        pendingReconciliationCount: this.reconciliationQueue.length,
        permanentDeleteProtected: Boolean(qari.isProtectedPermanent),
        firestoreStoresOnlyMetadata: true,
        localDiskFallbackEnabled: false,
        lastHydratedFromFirestoreAt: this.lastHydratedFromFirestoreAt,
        lastIntegrityCheckAt: qari.lastIntegrityCheckAt || null,
        lastBackupAt: qari.lastBackupAt || null,
        lastRestoreTestAt: qari.lastRestoreTestAt || null,
        lastRestoreTestPassed: qari.lastRestoreTestPassed ?? null,
      },
      platformSync: {
        webApp: { synced: true, availableSurahs: playableCount, endpoint: `/api/quran-ecosystem/qaris/${qari.id}/surahs` },
        telegramMiniApp: { synced: true, availableSurahs: playableCount, endpoint: `/api/quran-ecosystem/qaris/${qari.id}/surahs` },
        androidV7: { synced: true, availableSurahs: playableCount, endpoint: `/api/quran-ecosystem/qaris/${qari.id}/surahs` },
        telegramBot: { synced: true, availableSurahs: playableCount, source: 'CentralContent + QuranEcosystem + FirebaseStorage' },
      },
    };
  }

  /**
   * Safe 10-step persistent audio upload pipeline:
   * 1. Validate size & MIME type.
   * 2. Validate real binary audio magic bytes (MP3, M4A, OGG, WAV).
   * 3. Compute SHA-256 checksum & detect accidental duplicates.
   * 4. Acquire per-(qariId, surahNumber) concurrency lock.
   * 5. Upload immutable versioned object to Firebase Cloud Storage (ZERO silent local disk fallback!).
   * 6. Re-verify uploaded Storage object metadata & exact byte size.
   * 7. Read back uploaded Storage object & verify byte-for-byte SHA-256 checksum.
   * 8. Preserve existing working version inside `previousVersions` & `versionHistory`.
   * 9. Write ONLY metadata (NO Base64 binaries) to Firestore with verified error handling
   *    (if Firestore fails, NEVER delete uploaded Storage object — enqueue in reconciliation retry queue!).
   * 10. Emit catalog update for Web, Android, PWA, Telegram Mini App & Telegram Bot.
   */
  public async uploadQariSurahAudio(params: {
    qariId: string;
    surahNumber: number;
    buffer: Buffer;
    mimeType?: string;
    originalFilename?: string;
    durationSec?: number;
    autoPublish?: boolean;
    allowDuplicateChecksum?: boolean;
    actor: string;
    firebaseIdToken?: string;
  }): Promise<{
    ok: boolean;
    record?: QariSurahAudioRecord;
    duplicateOf?: string;
    firestoreSynced?: boolean;
    firestoreError?: string;
    errorCode?: string;
    httpStatus?: number;
    error?: string;
  }> {
    const qari = this.store.qaris[params.qariId];
    if (!qari) return { ok: false, httpStatus: 404, error: 'Qori topilmadi.' };

    const surahNum = Math.floor(Number(params.surahNumber));
    const surahInfo = SURAHS_LIST.find((s) => s.number === surahNum);
    if (!surahInfo) return { ok: false, httpStatus: 400, error: 'Sura raqami 1 dan 114 gacha boʻlishi shart.' };

    // Step 1: Size & MIME check
    if (!params.buffer || params.buffer.length < 32) {
      return { ok: false, httpStatus: 400, error: 'Audio fayl boʻsh yoki juda kichik.' };
    }
    if (params.buffer.length > MAX_AUDIO_FILE_BYTES) {
      return { ok: false, httpStatus: 413, error: 'Audio fayl hajmi 85 MB limitidan oshib ketdi.' };
    }
    if (params.mimeType && !ALLOWED_AUDIO_MIME_TYPES.has(params.mimeType.toLowerCase())) {
      return { ok: false, httpStatus: 400, error: `Ruxsat etilmagan fayl turi: ${params.mimeType}` };
    }

    // Step 2: Real binary magic-byte validation
    const magic = validateAudioMagicBytes(params.buffer);
    if (!magic.valid) {
      return {
        ok: false,
        httpStatus: 400,
        error: 'Fayl haqiqiy audio (MP3/M4A/OGG/WAV) formatida emas. Soxta yoki notoʻgʻri fayl rad etildi.',
      };
    }

    // Step 3: SHA-256 & duplicate check
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const audioId = `${qari.id}_s${String(surahNum).padStart(3, '0')}`;

    return this.withSurahLock(`${qari.id}:${surahNum}`, async () => {
      if (!params.allowDuplicateChecksum) {
        const dup = Object.values(this.store.audioFiles).find(
          (f) => !f.isDeleted && f.status !== 'ARCHIVED' && f.qariId === qari.id && f.id !== audioId && f.sha256 === sha256
        );
        if (dup) {
          return {
            ok: false,
            httpStatus: 409,
            duplicateOf: dup.id,
            error: `Ushbu audio fayl allaqachon ${dup.surahNumber}-sura (${dup.surahNameUz}) sifatida yuklangan (SHA-256 mos keldi).`,
          };
        }
      }

      const existing = this.store.audioFiles[audioId];
      const nextVersion = (existing?.version || 0) + 1;
      const padded = String(surahNum).padStart(3, '0');
      const versionedFileName = `surah-${padded}-v${nextVersion}-${sha256.slice(0, 12)}${magic.detectedExt}`;
      const storagePath = buildImmutableAudioStoragePath({
        qariId: qari.id,
        surahNumber: surahNum,
        version: nextVersion,
        sha256,
        ext: magic.detectedExt,
      });

      // Step 5: Upload immutable versioned object to Firebase Storage — ZERO silent local fallback!
      let uploadedMeta: { bucket: string; objectPath: string; sizeBytes: number; contentType: string };
      try {
        uploadedMeta = await this.audioStorage.uploadObject({
          objectPath: storagePath,
          buffer: params.buffer,
          contentType: magic.detectedMime,
          customMetadata: {
            qariId: qari.id,
            surahNumber: String(surahNum),
            version: String(nextVersion),
            sha256,
            originalFilename: (params.originalFilename || versionedFileName).slice(0, 180),
            uploadedBy: params.actor,
          },
          firebaseIdToken: params.firebaseIdToken,
        });
      } catch (err: any) {
        const code = err instanceof AudioStorageError ? err.code : 'STORAGE_UNAVAILABLE';
        const httpStatus = code === 'STORAGE_IMMUTABLE_CONFLICT' ? 409 : 503;
        const msg =
          err?.message ||
          `Firebase Storage (${this.audioStorage.bucketName}) ga audio yuklab boʻlmadi. Cloud Run lokal diskiga jim oʻtish bloklandi.`;
        this.recordErrorLog('upload_surah_audio', audioId, code, msg);
        return { ok: false, errorCode: code, httpStatus, error: msg };
      }

      // Step 6: Re-verify Storage object metadata & size
      try {
        const verifiedMeta = await this.audioStorage.getObjectMetadata(storagePath, params.firebaseIdToken);
        if (!verifiedMeta || verifiedMeta.sizeBytes !== params.buffer.length) {
          const msg = `Firebase Storage obyekt hajmi tekshiruvdan oʻtmadi (kutilgan ${params.buffer.length}B, saqlangan ${verifiedMeta?.sizeBytes ?? 0}B).`;
          this.recordErrorLog('verify_uploaded_metadata', audioId, 'STORAGE_SIZE_MISMATCH', msg);
          return { ok: false, errorCode: 'STORAGE_SIZE_MISMATCH', httpStatus: 502, error: msg };
        }
      } catch (err: any) {
        const code = err instanceof AudioStorageError ? err.code : 'STORAGE_VERIFY_FAILED';
        const httpStatus = err instanceof AudioStorageError ? err.httpStatus : 502;
        const msg = `Yuklangan audio metamaʼlumoti Firebase Storageʼdan qayta tekshirilmadi: ${err?.message || String(err)}`;
        this.recordErrorLog('verify_uploaded_metadata', audioId, code, msg);
        return { ok: false, errorCode: code, httpStatus, error: msg };
      }

      // Step 7: Read back from Firebase Storage & verify byte-for-byte SHA-256 checksum
      try {
        const readBackBuffer = await this.audioStorage.downloadObjectBuffer(storagePath, params.firebaseIdToken);
        const readBackSha = crypto.createHash('sha256').update(readBackBuffer).digest('hex');
        if (readBackBuffer.length !== params.buffer.length || readBackSha !== sha256) {
          const msg = `Firebase Storage qayta oʻqish SHA-256 nazorati mos kelmadi (kutilgan ${sha256.slice(0, 16)}, olingan ${readBackSha.slice(0, 16)}).`;
          this.recordErrorLog('verify_readback_sha256', audioId, 'SHA256_MISMATCH', msg);
          return { ok: false, errorCode: 'SHA256_MISMATCH', httpStatus: 502, error: msg };
        }
      } catch (err: any) {
        const code = err instanceof AudioStorageError ? err.code : 'STORAGE_READBACK_FAILED';
        const httpStatus = err instanceof AudioStorageError ? err.httpStatus : 502;
        const msg = `Firebase Storage qayta oʻqish nazorati muvaffaqiyatsiz tugadi: ${err?.message || String(err)}`;
        this.recordErrorLog('verify_readback_sha256', audioId, code, msg);
        return { ok: false, errorCode: code, httpStatus, error: msg };
      }

      // Step 8: Preserve previous active version immutably before moving active pointer
      const now = new Date().toISOString();
      const status: AudioPublishStatus = params.autoPublish ? 'PUBLISHED' : 'VERIFIED';

      const prevHistory: QariAudioVersionEntry[] = Array.isArray(existing?.versionHistory)
        ? existing.versionHistory.map((v) => ({
            ...v,
            storageBackend: v.storageBackend || existing?.storageBackend || 'legacy_local_disk',
            storagePath: v.storagePath || v.relativePath || '',
          }))
        : [];

      // If existing record had an active version not yet in prevHistory, snapshot it too
      if (existing && !prevHistory.some((v) => v.version === existing.version)) {
        prevHistory.push({
          version: existing.version,
          fileName: existing.fileName,
          storageBackend: existing.storageBackend || 'legacy_local_disk',
          storageBucket: existing.storageBucket,
          storagePath: existing.storagePath || existing.relativePath,
          relativePath: existing.relativePath,
          backupRelativePath: existing.backupRelativePath,
          mimeType: existing.mimeType,
          sha256: existing.sha256,
          sizeBytes: existing.sizeBytes,
          durationSec: existing.durationSec,
          uploadedAt: existing.uploadedAt,
          uploadedBy: existing.uploadedBy,
        });
      }

      const newVersionEntry: QariAudioVersionEntry = {
        version: nextVersion,
        fileName: versionedFileName,
        storageBackend: 'firebase_storage',
        storageBucket: uploadedMeta.bucket,
        storagePath,
        relativePath: storagePath,
        mimeType: magic.detectedMime,
        sha256,
        sizeBytes: params.buffer.length,
        durationSec:
          typeof params.durationSec === 'number' && params.durationSec > 0
            ? Math.round(params.durationSec)
            : Math.max(1, Math.round(params.buffer.length / 16000)),
        uploadedAt: now,
        uploadedBy: params.actor,
      };

      const fullHistory = [...prevHistory, newVersionEntry].slice(-30);
      const previousVersions = prevHistory.slice(-29);

      const record: QariSurahAudioRecord = {
        id: audioId,
        qariId: qari.id,
        surahNumber: surahNum,
        surahNameUz: surahInfo.nameUz,
        surahNameAr: surahInfo.nameAr,
        fileName: versionedFileName,
        storageBackend: 'firebase_storage',
        storageBucket: uploadedMeta.bucket,
        storagePath,
        relativePath: storagePath,
        backupVerified: true,
        streamUrl: `/api/quran-ecosystem/audio-stream/${encodeURIComponent(audioId)}`,
        mimeType: magic.detectedMime,
        sizeBytes: params.buffer.length,
        durationSec: newVersionEntry.durationSec || Math.max(1, Math.round(params.buffer.length / 16000)),
        sha256,
        status,
        integrityStatus: 'ok',
        reconciliationStatus: 'synced',
        lastIntegrityCheckAt: now,
        version: nextVersion,
        versionHistory: fullHistory,
        previousVersions,
        uploadedBy: params.actor,
        uploadedAt: now,
        verifiedAt: now,
        publishedAt: status === 'PUBLISHED' ? now : existing?.publishedAt,
        publishedBy: status === 'PUBLISHED' ? params.actor : existing?.publishedBy,
        archivedAt: undefined,
        archivedBy: undefined,
        isDeleted: false,
      };

      this.store.audioFiles[audioId] = record;
      qari.lastBackupAt = now;
      qari.updatedAt = now;
      this.recomputeQariCounters(this.store);
      this.recordAudit(
        params.actor,
        status === 'PUBLISHED' ? 'AUDIO_UPLOADED_AND_PUBLISHED' : 'AUDIO_UPLOADED_VERIFIED',
        'audio',
        audioId,
        `${qari.nameUz} · ${surahNum}-sura (${surahInfo.nameUz}) v${nextVersion} · ${params.buffer.length} bayt · Firebase Storage (${uploadedMeta.bucket}/${storagePath}) · SHA-256 readback OK`
      );

      // Step 9: Verified Firestore metadata write (ONLY metadata, ZERO Base64 binaries!)
      // If Firestore write fails, NEVER delete the uploaded Storage object — keep in reconciliation queue.
      const fsAudioRes = await this.writeFirestoreMetadataVerified(
        'quranAudioFiles',
        audioId,
        record,
        'upload_surah_audio'
      );
      const fsQariRes = await this.writeFirestoreMetadataVerified(
        'qariProfiles',
        qari.id,
        this.store.qaris[qari.id],
        'upload_surah_audio_qari'
      );

      const firestoreSynced = fsAudioRes.ok && fsQariRes.ok;
      if (!firestoreSynced) {
        record.reconciliationStatus = 'pending_firestore_retry';
        this.store.audioFiles[audioId] = record;
        this.recomputeQariCounters(this.store);
      }
      this.persistStore();

      // Step 10: Notify cross-platform catalog listeners
      this.emitCatalogChange({ kind: 'audio', qariId: qari.id, surahNumber: surahNum, action: 'uploaded' });

      return {
        ok: true,
        record,
        firestoreSynced,
        firestoreError: firestoreSynced ? undefined : fsAudioRes.error || fsQariRes.error,
      };
    });
  }

  /**
   * Resumable chunked upload — stores chunks temporarily during assembly before uploading final verified binary to Firebase Storage.
   */
  public appendAudioUploadChunk(params: {
    uploadId: string;
    chunkIndex: number;
    totalChunks: number;
    chunkBuffer: Buffer;
  }): { ok: boolean; receivedChunks: number; totalChunks: number; error?: string } {
    const safeId = this.safeSlug(params.uploadId);
    if (!safeId) return { ok: false, receivedChunks: 0, totalChunks: 0, error: 'Yaroqsiz uploadId.' };
    if (!Number.isInteger(params.chunkIndex) || params.chunkIndex < 0 || params.chunkIndex >= params.totalChunks) {
      return { ok: false, receivedChunks: 0, totalChunks: params.totalChunks, error: 'Yaroqsiz chunkIndex.' };
    }
    if (params.totalChunks > 256) {
      return { ok: false, receivedChunks: 0, totalChunks: params.totalChunks, error: 'Chunklar soni limitdan oshdi.' };
    }
    const dir = path.resolve(this.chunkTempDir, safeId);
    if (!dir.startsWith(path.resolve(this.chunkTempDir) + path.sep)) {
      return { ok: false, receivedChunks: 0, totalChunks: params.totalChunks, error: 'Xavfsizlik xatosi.' };
    }
    fs.mkdirSync(dir, { recursive: true });
    const chunkPath = path.join(dir, `chunk_${String(params.chunkIndex).padStart(5, '0')}.part`);
    fs.writeFileSync(chunkPath, params.chunkBuffer);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.part'));
    return { ok: true, receivedChunks: files.length, totalChunks: params.totalChunks };
  }

  public async completeChunkedAudioUpload(params: {
    uploadId: string;
    totalChunks: number;
    qariId: string;
    surahNumber: number;
    mimeType?: string;
    originalFilename?: string;
    durationSec?: number;
    autoPublish?: boolean;
    allowDuplicateChecksum?: boolean;
    actor: string;
    firebaseIdToken?: string;
  }): Promise<{
    ok: boolean;
    record?: QariSurahAudioRecord;
    duplicateOf?: string;
    firestoreSynced?: boolean;
    firestoreError?: string;
    errorCode?: string;
    httpStatus?: number;
    error?: string;
  }> {
    const safeId = this.safeSlug(params.uploadId);
    const dir = path.resolve(this.chunkTempDir, safeId);
    if (!dir.startsWith(path.resolve(this.chunkTempDir) + path.sep) || !fs.existsSync(dir)) {
      return { ok: false, httpStatus: 404, error: 'Yuklash sessiyasi topilmadi.' };
    }
    try {
      const parts: Buffer[] = [];
      let totalBytes = 0;
      for (let i = 0; i < params.totalChunks; i++) {
        const p = path.join(dir, `chunk_${String(i).padStart(5, '0')}.part`);
        if (!fs.existsSync(p)) {
          return { ok: false, httpStatus: 400, error: `${i + 1}-boʻlak yetishmayapti — qayta yuklang (resumable).` };
        }
        const buf = fs.readFileSync(p);
        totalBytes += buf.length;
        if (totalBytes > MAX_AUDIO_FILE_BYTES) {
          return { ok: false, httpStatus: 413, error: 'Umumiy fayl hajmi 85 MB limitidan oshdi.' };
        }
        parts.push(buf);
      }
      const merged = Buffer.concat(parts);
      const res = await this.uploadQariSurahAudio({
        qariId: params.qariId,
        surahNumber: params.surahNumber,
        buffer: merged,
        mimeType: params.mimeType,
        originalFilename: params.originalFilename,
        durationSec: params.durationSec,
        autoPublish: params.autoPublish,
        allowDuplicateChecksum: params.allowDuplicateChecksum,
        actor: params.actor,
        firebaseIdToken: params.firebaseIdToken,
      });
      if (res.ok) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      return res;
    } catch (err: any) {
      return { ok: false, httpStatus: 500, error: err?.message || 'Boʻlaklarni birlashtirishda xatolik.' };
    }
  }

  /**
   * Batch imports up to 114 surah audio files from a ZIP archive directly into permanent Firebase Storage.
   */
  public async importQariZipArchive(params: {
    qariId: string;
    zipBuffer: Buffer;
    autoPublish?: boolean;
    allowDuplicateChecksum?: boolean;
    actor: string;
    firebaseIdToken?: string;
  }): Promise<{
    ok: boolean;
    importedCount: number;
    failedCount: number;
    imported: Array<{ surahNumber: number; fileName: string; sha256: string; version: number; storagePath: string }>;
    errors: Array<{ fileName: string; error: string; errorCode?: string }>;
    errorCode?: string;
    httpStatus?: number;
    error?: string;
  }> {
    const qari = this.store.qaris[params.qariId];
    if (!qari) {
      return { ok: false, importedCount: 0, failedCount: 0, imported: [], errors: [], httpStatus: 404, error: 'Qori topilmadi.' };
    }

    let entries: Array<{ fileName: string; buffer: Buffer }>;
    try {
      entries = extractAudioEntriesFromZipBuffer(params.zipBuffer);
    } catch (err: any) {
      return {
        ok: false,
        importedCount: 0,
        failedCount: 0,
        imported: [],
        errors: [],
        httpStatus: 400,
        error: err?.message || 'ZIP faylni ochib boʻlmadi.',
      };
    }

    if (entries.length === 0) {
      return {
        ok: false,
        importedCount: 0,
        failedCount: 0,
        imported: [],
        errors: [],
        httpStatus: 400,
        error: 'ZIP arxiv ichida qoʻllab-quvvatlanadigan audio fayllar (.mp3/.m4a/.ogg/.wav) topilmadi.',
      };
    }

    const imported: Array<{ surahNumber: number; fileName: string; sha256: string; version: number; storagePath: string }> = [];
    const errors: Array<{ fileName: string; error: string; errorCode?: string }> = [];
    let storageFatalCode: string | undefined;
    let storageFatalStatus: number | undefined;

    for (const entry of entries) {
      const surahNum = detectSurahNumberFromFilename(entry.fileName);
      if (!surahNum) {
        errors.push({ fileName: entry.fileName, error: 'Fayl nomidan 1–114 sura raqami aniqlanmadi.' });
        continue;
      }
      const res = await this.uploadQariSurahAudio({
        qariId: params.qariId,
        surahNumber: surahNum,
        buffer: entry.buffer,
        originalFilename: entry.fileName,
        autoPublish: params.autoPublish,
        allowDuplicateChecksum: params.allowDuplicateChecksum,
        actor: params.actor,
        firebaseIdToken: params.firebaseIdToken,
      });
      if (res.ok && res.record) {
        imported.push({
          surahNumber: surahNum,
          fileName: entry.fileName,
          sha256: res.record.sha256,
          version: res.record.version,
          storagePath: res.record.storagePath,
        });
      } else {
        errors.push({ fileName: entry.fileName, error: res.error || 'Yuklash xatosi', errorCode: res.errorCode });
        if (res.errorCode === 'STORAGE_BUCKET_NOT_FOUND' || res.errorCode === 'STORAGE_PERMISSION_DENIED') {
          storageFatalCode = res.errorCode;
          storageFatalStatus = res.httpStatus || 503;
          break;
        }
      }
    }

    this.recordAudit(
      params.actor,
      'AUDIO_ZIP_BATCH_IMPORTED',
      'qari',
      params.qariId,
      `ZIP import (Firebase Storage): ${imported.length} ta muvaffaqiyatli, ${errors.length} ta xatolik`
    );
    this.persistStore();

    return {
      ok: imported.length > 0 && !storageFatalCode,
      importedCount: imported.length,
      failedCount: errors.length,
      imported,
      errors,
      errorCode: storageFatalCode,
      httpStatus: storageFatalStatus,
      error: storageFatalCode ? errors[errors.length - 1]?.error : undefined,
    };
  }

  /**
   * Verifies that an audio record's binary exists in Firebase Storage (or legacy disk for unmigrated records)
   * and matches its SHA-256 checksum byte-for-byte.
   */
  private async verifyRecordBinaryIntegrity(
    rec: QariSurahAudioRecord,
    firebaseIdToken?: string
  ): Promise<{ ok: boolean; status: 'ok' | 'corrupted' | 'missing_file'; actualSize?: number; reason?: string }> {
    if (rec.storageBackend === 'firebase_storage') {
      try {
        const objPath = rec.storagePath || rec.relativePath;
        const buf = await this.audioStorage.downloadObjectBuffer(objPath, firebaseIdToken);
        const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
        if (actualSha !== rec.sha256 || buf.length !== rec.sizeBytes) {
          return {
            ok: false,
            status: 'corrupted',
            actualSize: buf.length,
            reason: `Firebase Storage SHA-256 yoki hajm mos kelmadi (kutilgan ${rec.sizeBytes}B, haqiqiy ${buf.length}B)`,
          };
        }
        return { ok: true, status: 'ok', actualSize: buf.length };
      } catch (err: any) {
        if (err instanceof AudioStorageError && err.code === 'STORAGE_OBJECT_NOT_FOUND') {
          return { ok: false, status: 'missing_file', reason: `Firebase Storage obyekti topilmadi: ${rec.storagePath}` };
        }
        return { ok: false, status: 'missing_file', reason: err?.message || 'Firebase Storage oʻqish xatosi' };
      }
    }

    // Legacy local disk record (read-only verification)
    const absPath = this.resolveLegacyLocalAudioFilePath(rec.relativePath);
    if (!absPath || !fs.existsSync(absPath)) {
      return {
        ok: false,
        status: 'missing_file',
        reason: 'Eski lokal diskdagi fayl topilmadi (Cloud Run lokal diski tozalangan).',
      };
    }
    const buf = fs.readFileSync(absPath);
    const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
    if (actualSha !== rec.sha256 || buf.length !== rec.sizeBytes) {
      return {
        ok: false,
        status: 'corrupted',
        actualSize: buf.length,
        reason: `Lokal fayl SHA-256 yoki hajm mos kelmadi (kutilgan ${rec.sizeBytes}B, haqiqiy ${buf.length}B)`,
      };
    }
    return { ok: true, status: 'ok', actualSize: buf.length };
  }

  public async setAudioStatus(
    audioId: string,
    status: AudioPublishStatus,
    actor: string,
    firebaseIdToken?: string
  ): Promise<{ ok: boolean; record?: QariSurahAudioRecord; error?: string }> {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return { ok: false, error: 'Audio yozuv topilmadi.' };

    if (status === 'PUBLISHED' || status === 'VERIFIED') {
      const check = await this.verifyRecordBinaryIntegrity(rec, firebaseIdToken);
      if (!check.ok) {
        rec.integrityStatus = check.status;
        rec.lastIntegrityCheckAt = new Date().toISOString();
        this.persistStore();
        await this.writeFirestoreMetadataVerified('quranAudioFiles', audioId, rec, 'set_audio_status_failed_verify');
        return { ok: false, error: check.reason || 'Audio fayl tekshiruvdan oʻtmadi — eʼlon qilish bloklandi.' };
      }
      rec.isDeleted = false;
      rec.integrityStatus = 'ok';
      rec.lastIntegrityCheckAt = new Date().toISOString();
    }

    const now = new Date().toISOString();
    rec.status = status;
    if (status === 'VERIFIED') {
      rec.verifiedAt = now;
    }
    if (status === 'PUBLISHED') {
      rec.verifiedAt = rec.verifiedAt || now;
      rec.publishedAt = now;
      rec.publishedBy = actor;
    }
    if (status === 'ARCHIVED') {
      rec.archivedAt = now;
      rec.archivedBy = actor;
    }

    this.recomputeQariCounters(this.store);
    this.recordAudit(actor, `AUDIO_STATUS_${status}`, 'audio', audioId, `${rec.qariId} · ${rec.surahNumber}-sura -> ${status}`);
    this.persistStore();

    const fsRes = await this.writeFirestoreMetadataVerified('quranAudioFiles', audioId, rec, 'set_audio_status');
    await this.writeFirestoreMetadataVerified('qariProfiles', rec.qariId, this.store.qaris[rec.qariId], 'set_audio_status_qari');
    if (!fsRes.ok) {
      rec.reconciliationStatus = 'pending_firestore_retry';
      this.persistStore();
    }

    this.emitCatalogChange({ kind: 'audio', qariId: rec.qariId, surahNumber: rec.surahNumber, action: `status_${status}` });
    return { ok: true, record: rec };
  }

  public async publishAllVerifiedForQari(
    qariId: string,
    actor: string,
    firebaseIdToken?: string
  ): Promise<{ ok: boolean; publishedCount: number; failedCount: number }> {
    let count = 0;
    let failedCount = 0;
    const now = new Date().toISOString();
    for (const rec of Object.values(this.store.audioFiles)) {
      if (rec.qariId === qariId && !rec.isDeleted && (rec.status === 'VERIFIED' || rec.status === 'DRAFT')) {
        const check = await this.verifyRecordBinaryIntegrity(rec, firebaseIdToken);
        if (check.ok) {
          rec.status = 'PUBLISHED';
          rec.integrityStatus = 'ok';
          rec.lastIntegrityCheckAt = now;
          rec.publishedAt = now;
          rec.publishedBy = actor;
          await this.writeFirestoreMetadataVerified('quranAudioFiles', rec.id, rec, 'publish_all_verified');
          count += 1;
        } else {
          rec.integrityStatus = check.status;
          failedCount += 1;
        }
      }
    }
    this.recomputeQariCounters(this.store);
    if (this.store.qaris[qariId]) {
      await this.writeFirestoreMetadataVerified('qariProfiles', qariId, this.store.qaris[qariId], 'publish_all_verified_qari');
    }
    this.recordAudit(
      actor,
      'AUDIO_BULK_PUBLISHED',
      'qari',
      qariId,
      `${count} ta sura ommaviy eʼlon qilindi (${failedCount} ta tekshiruvdan oʻtmadi)`
    );
    this.persistStore();
    if (count > 0) {
      this.emitCatalogChange({ kind: 'audio', qariId, action: 'bulk_published' });
    }
    return { ok: true, publishedCount: count, failedCount };
  }

  /**
   * Archives/hides a surah audio WITHOUT ever deleting immutable objects from Firebase Storage.
   */
  public async deleteAudio(
    audioId: string,
    actor: string,
    confirmDeletePublished = false
  ): Promise<{ ok: boolean; archivedOnly?: boolean; error?: string }> {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return { ok: false, error: 'Audio topilmadi.' };
    const qari = this.store.qaris[rec.qariId];

    if (rec.status === 'PUBLISHED' && !confirmDeletePublished) {
      return {
        ok: false,
        error: 'Eʼlon qilingan audio faylni arxivlash uchun tasdiqlash (confirmDeletePublished=true) talab qilinadi.',
      };
    }

    const now = new Date().toISOString();
    rec.status = 'ARCHIVED';
    rec.archivedAt = now;
    rec.archivedBy = actor;
    if (!qari?.isProtectedPermanent) {
      rec.isDeleted = true;
      rec.deletedAt = now;
      rec.deletedBy = actor;
    }

    this.recomputeQariCounters(this.store);
    this.recordAudit(
      actor,
      'AUDIO_ARCHIVED_SAFE',
      'audio',
      audioId,
      `${rec.qariId} · ${rec.surahNumber}-sura xavfsiz arxivlandi (Firebase Storage obyekti oʻchirilmadi)`
    );
    this.persistStore();

    await this.writeFirestoreMetadataVerified('quranAudioFiles', audioId, rec, 'archive_audio');
    if (qari) {
      await this.writeFirestoreMetadataVerified('qariProfiles', qari.id, qari, 'archive_audio_qari');
    }
    this.emitCatalogChange({ kind: 'audio', qariId: rec.qariId, surahNumber: rec.surahNumber, action: 'archived' });
    return { ok: true, archivedOnly: true };
  }

  /**
   * Restores an archived surah audio back to VERIFIED or PUBLISHED after verifying SHA-256 integrity in Storage.
   */
  public async restoreArchivedAudio(
    audioId: string,
    actor: string,
    publishImmediately = true,
    firebaseIdToken?: string
  ): Promise<{ ok: boolean; record?: QariSurahAudioRecord; restoredFromBackup?: boolean; error?: string }> {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return { ok: false, error: 'Audio yozuv topilmadi.' };

    const check = await this.verifyRecordBinaryIntegrity(rec, firebaseIdToken);
    if (!check.ok) {
      return { ok: false, error: check.reason || 'Audio fayl Storageʼda topilmadi yoki SHA-256 mos kelmadi.' };
    }

    const now = new Date().toISOString();
    rec.isDeleted = false;
    rec.archivedAt = undefined;
    rec.archivedBy = undefined;
    rec.status = publishImmediately ? 'PUBLISHED' : 'VERIFIED';
    rec.integrityStatus = 'ok';
    rec.lastIntegrityCheckAt = now;
    if (publishImmediately) {
      rec.publishedAt = now;
      rec.publishedBy = actor;
    }

    this.recomputeQariCounters(this.store);
    this.recordAudit(actor, 'AUDIO_RESTORED_FROM_ARCHIVE', 'audio', audioId, `${rec.qariId} · ${rec.surahNumber}-sura arxivdan tiklandi`);
    this.persistStore();

    await this.writeFirestoreMetadataVerified('quranAudioFiles', audioId, rec, 'restore_archived_audio');
    if (this.store.qaris[rec.qariId]) {
      await this.writeFirestoreMetadataVerified('qariProfiles', rec.qariId, this.store.qaris[rec.qariId], 'restore_archived_qari');
    }
    this.emitCatalogChange({ kind: 'audio', qariId: rec.qariId, surahNumber: rec.surahNumber, action: 'restored' });
    return { ok: true, record: rec, restoredFromBackup: false };
  }

  /**
   * Restores a specific previous immutable version (e.g. v1 after v2 was uploaded) from Firebase Storage.
   * Verifies target object exists & matches SHA-256 byte-for-byte BEFORE updating active Firestore pointer.
   * Preserves the current version inside `previousVersions` so rollback is always reversible!
   */
  public async restoreAudioVersion(
    audioId: string,
    targetVersion: number,
    actor: string,
    firebaseIdToken?: string
  ): Promise<{ ok: boolean; record?: QariSurahAudioRecord; restoredFromVersion?: number; error?: string }> {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return { ok: false, error: 'Audio yozuv topilmadi.' };

    return this.withSurahLock(`${rec.qariId}:${rec.surahNumber}`, async () => {
      const current = this.store.audioFiles[audioId];
      if (!current) return { ok: false, error: 'Audio yozuv topilmadi.' };

      const history = Array.isArray(current.versionHistory) ? current.versionHistory : [];
      const targetEntry = history.find((v) => v.version === Number(targetVersion));
      if (!targetEntry) {
        return { ok: false, error: `v${targetVersion} versiya tarixda topilmadi.` };
      }

      const targetBackend: AudioStorageBackendType = targetEntry.storageBackend || current.storageBackend || 'legacy_local_disk';
      const targetPath = targetEntry.storagePath || targetEntry.relativePath || '';

      // Read & verify target version byte-for-byte BEFORE touching active pointer
      let verifiedBytes = 0;
      if (targetBackend === 'firebase_storage') {
        try {
          const buf = await this.audioStorage.downloadObjectBuffer(targetPath, firebaseIdToken);
          const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
          if (actualSha !== targetEntry.sha256 || buf.length !== targetEntry.sizeBytes) {
            return {
              ok: false,
              error: `v${targetVersion} Firebase Storage SHA-256 nazorati mos kelmadi — tiklash bloklandi.`,
            };
          }
          verifiedBytes = buf.length;
        } catch (err: any) {
          return {
            ok: false,
            error: `v${targetVersion} obyektini Firebase Storageʼdan oʻqib boʻlmadi: ${err?.message || String(err)}`,
          };
        }
      } else {
        const abs = this.resolveLegacyLocalAudioFilePath(targetPath);
        if (!abs || !fs.existsSync(abs)) {
          return { ok: false, error: `v${targetVersion} eski lokal disk fayli topilmadi.` };
        }
        const buf = fs.readFileSync(abs);
        const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
        if (actualSha !== targetEntry.sha256) {
          return { ok: false, error: `v${targetVersion} lokal fayl SHA-256 mos kelmadi.` };
        }
        verifiedBytes = buf.length;
      }

      const now = new Date().toISOString();
      const newVersionNumber = (current.version || 0) + 1;

      const restoredHistoryEntry: QariAudioVersionEntry = {
        version: newVersionNumber,
        fileName: targetEntry.fileName,
        storageBackend: targetBackend,
        storageBucket: targetEntry.storageBucket || current.storageBucket,
        storagePath: targetPath,
        relativePath: targetPath,
        mimeType: targetEntry.mimeType || current.mimeType,
        sha256: targetEntry.sha256,
        sizeBytes: verifiedBytes,
        durationSec: targetEntry.durationSec || current.durationSec,
        uploadedAt: now,
        uploadedBy: actor,
        restoredFromVersion: targetEntry.version,
      };

      const nextHistory = [...history, restoredHistoryEntry].slice(-30);
      current.fileName = targetEntry.fileName;
      current.storageBackend = targetBackend;
      current.storageBucket = targetEntry.storageBucket || current.storageBucket;
      current.storagePath = targetPath;
      current.relativePath = targetPath;
      current.mimeType = targetEntry.mimeType || current.mimeType;
      current.sha256 = targetEntry.sha256;
      current.sizeBytes = verifiedBytes;
      current.durationSec = targetEntry.durationSec || current.durationSec;
      current.version = newVersionNumber;
      current.versionHistory = nextHistory;
      current.previousVersions = history.slice(-29);
      current.integrityStatus = 'ok';
      current.lastIntegrityCheckAt = now;
      current.isDeleted = false;
      current.archivedAt = undefined;
      current.archivedBy = undefined;
      if (current.status === 'ARCHIVED') {
        current.status = 'PUBLISHED';
        current.publishedAt = now;
        current.publishedBy = actor;
      }

      this.recomputeQariCounters(this.store);
      this.recordAudit(
        actor,
        'AUDIO_VERSION_RESTORED',
        'audio',
        audioId,
        `${current.qariId} · ${current.surahNumber}-sura v${targetEntry.version} dan tiklandi -> aktiv v${newVersionNumber} (SHA-256 OK)`
      );

      const fsRes = await this.writeFirestoreMetadataVerified('quranAudioFiles', audioId, current, 'restore_audio_version');
      if (!fsRes.ok) {
        current.reconciliationStatus = 'pending_firestore_retry';
      } else {
        current.reconciliationStatus = 'synced';
      }
      this.persistStore();

      this.emitCatalogChange({ kind: 'audio', qariId: current.qariId, surahNumber: current.surahNumber, action: 'version_restored' });
      return { ok: true, record: current, restoredFromVersion: targetEntry.version };
    });
  }

  /**
   * Performs a live byte-for-byte SHA-256 integrity verification across all active surahs for a Qari
   * directly against Firebase Cloud Storage (and honestly flags vanished legacy disk files as `missing_file`).
   */
  public async verifyQariAudioIntegrity(qariId: string, actor: string, firebaseIdToken?: string) {
    const qari = this.store.qaris[qariId];
    if (!qari) return null;
    const now = new Date().toISOString();

    const records = Object.values(this.store.audioFiles).filter(
      (r) => r.qariId === qariId && !r.isDeleted && r.status !== 'ARCHIVED'
    );

    let verifiedOk = 0;
    let cloudStoredCount = 0;
    const corrupted: Array<{ surahNumber: number; audioId: string; storageBackend: string; reason: string }> = [];
    const legacyDiskSurahs: number[] = [];

    for (const rec of records) {
      if (rec.storageBackend === 'firebase_storage') {
        cloudStoredCount += 1;
      } else {
        legacyDiskSurahs.push(rec.surahNumber);
      }

      const check = await this.verifyRecordBinaryIntegrity(rec, firebaseIdToken);
      rec.integrityStatus = check.status;
      rec.lastIntegrityCheckAt = now;
      if (check.ok) {
        rec.backupVerified = rec.storageBackend === 'firebase_storage';
        verifiedOk += 1;
      } else {
        rec.backupVerified = false;
        corrupted.push({
          surahNumber: rec.surahNumber,
          audioId: rec.id,
          storageBackend: rec.storageBackend || 'legacy_local_disk',
          reason: check.reason || 'Audio fayl tekshiruvdan oʻtmadi',
        });
      }
      await this.writeFirestoreMetadataVerified('quranAudioFiles', rec.id, rec, 'verify_qari_integrity');
    }

    qari.lastIntegrityCheckAt = now;
    this.recomputeQariCounters(this.store);
    this.recordAudit(
      actor,
      'QARI_INTEGRITY_VERIFIED',
      'qari',
      qariId,
      `SHA-256 tekshiruvi: ${verifiedOk}/${records.length} sogʻlom, Firebase Storage: ${cloudStoredCount}/${records.length}, xato: ${corrupted.length}`
    );
    this.persistStore();
    await this.writeFirestoreMetadataVerified('qariProfiles', qariId, qari, 'verify_qari_integrity_profile');

    return {
      qariId,
      checkedAt: now,
      totalChecked: records.length,
      verifiedOkCount: verifiedOk,
      backupVerifiedCount: cloudStoredCount,
      cloudStoredCount,
      legacyDiskCount: legacyDiskSurahs.length,
      corruptedCount: corrupted.length,
      missingBackupCount: legacyDiskSurahs.length,
      corrupted,
      missingBackups: legacyDiskSurahs,
      passed: corrupted.length === 0 && legacyDiskSurahs.length === 0,
    };
  }

  /**
   * Executes a real non-destructive Firebase Storage read-back & restore verification test across all active surahs.
   */
  public async runQariBackupAndRestoreTest(qariId: string, actor: string, firebaseIdToken?: string) {
    const qari = this.store.qaris[qariId];
    if (!qari) return null;
    const now = new Date().toISOString();

    const records = Object.values(this.store.audioFiles).filter(
      (r) => r.qariId === qariId && !r.isDeleted && r.status !== 'ARCHIVED'
    );

    let backedUpCount = 0;
    let restoreVerifiedCount = 0;
    const failures: Array<{ surahNumber: number; reason: string }> = [];

    for (const rec of records) {
      if (rec.storageBackend !== 'firebase_storage') {
        failures.push({
          surahNumber: rec.surahNumber,
          reason: 'Audio hali Firebase Storageʼga koʻchirilmagan (legacy_local_disk). Migratsiyani ishga tushiring.',
        });
        continue;
      }

      try {
        const meta = await this.audioStorage.getObjectMetadata(rec.storagePath, firebaseIdToken);
        if (!meta || meta.sizeBytes !== rec.sizeBytes) {
          failures.push({
            surahNumber: rec.surahNumber,
            reason: `Firebase Storage hajmi mos kelmadi (kutilgan ${rec.sizeBytes}B, topilgan ${meta?.sizeBytes ?? 0}B)`,
          });
          continue;
        }
        const buf = await this.audioStorage.downloadObjectBuffer(rec.storagePath, firebaseIdToken);
        const sha = crypto.createHash('sha256').update(buf).digest('hex');
        const magic = validateAudioMagicBytes(buf);
        if (sha !== rec.sha256 || !magic.valid) {
          failures.push({
            surahNumber: rec.surahNumber,
            reason: 'Firebase Storage obyekti SHA-256 yoki binary imzo tekshiruvidan oʻtmadi',
          });
          continue;
        }
        rec.backupVerified = true;
        rec.integrityStatus = 'ok';
        rec.lastIntegrityCheckAt = now;
        backedUpCount += 1;
        restoreVerifiedCount += 1;
      } catch (err: any) {
        failures.push({
          surahNumber: rec.surahNumber,
          reason: err?.message || 'Firebase Storage oʻqib tekshirishda xato',
        });
      }
    }

    const metaBackup = this.createMetadataBackup(actor);
    const passed = failures.length === 0;
    qari.lastBackupAt = now;
    qari.lastRestoreTestAt = now;
    qari.lastRestoreTestPassed = passed;
    this.recomputeQariCounters(this.store);
    this.recordAudit(
      actor,
      'QARI_BACKUP_RESTORE_TEST',
      'backup',
      qariId,
      `Firebase Storage Readback & Restore sinovi: ${restoreVerifiedCount}/${records.length} tasdiqlandi, xato: ${failures.length}`
    );
    this.persistStore();
    await this.writeFirestoreMetadataVerified('qariProfiles', qariId, qari, 'backup_restore_test');
    this.emitCatalogChange({ kind: 'backup', qariId, action: 'backup_restore_tested' });

    return {
      qariId,
      testedAt: now,
      totalActiveSurahs: records.length,
      backedUpCount,
      restoreVerifiedCount,
      autoHealedCount: 0,
      failures,
      passed,
      metadataBackupFile: metaBackup.filename,
      backupDirectory: `gs://${this.audioStorage.bucketName}/quran-audio/${qariId}/`,
    };
  }

  public getAudioRecord(audioId: string, includeArchived = false): QariSurahAudioRecord | null {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return null;
    if (!includeArchived && (rec.isDeleted || rec.status === 'ARCHIVED')) return null;
    return rec;
  }

  private resolveLegacyLocalAudioFilePath(relativePath: string): string | null {
    if (!relativePath) return null;
    const resolvedRoot = path.resolve(this.audioRootDir);
    const resolvedTarget = path.resolve(resolvedRoot, relativePath);
    if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) return null;
    return resolvedTarget;
  }

  public resolveAudioFilePath(audioId: string, includeArchived = false): string | null {
    const rec = this.store.audioFiles[audioId];
    if (!rec) return null;
    if (!includeArchived && (rec.isDeleted || rec.status === 'ARCHIVED')) return null;
    if (rec.storageBackend === 'firebase_storage') return null;
    return this.resolveLegacyLocalAudioFilePath(rec.relativePath);
  }

  /**
   * Canonical audio reader for HTTP streaming (`GET /api/quran-ecosystem/audio-stream/:audioId`)
   * with HTTP Range support. Reads directly from Firebase Storage (or read-only legacy local disk
   * ONLY for unmigrated legacy records).
   */
  public async readAudioRangeForStream(
    audioId: string,
    options: {
      start?: number;
      end?: number;
      includeUnpublished?: boolean;
      firebaseIdToken?: string;
    } = {}
  ): Promise<
    | {
        ok: true;
        record: QariSurahAudioRecord;
        chunk: Buffer;
        totalSize: number;
        start: number;
        end: number;
        isPartial: boolean;
        mimeType: string;
        storageBackend: AudioStorageBackendType;
      }
    | { ok: false; httpStatus: number; errorCode: string; error: string }
  > {
    const rec = this.getAudioRecord(audioId, Boolean(options.includeUnpublished));
    if (!rec) {
      return { ok: false, httpStatus: 404, errorCode: 'AUDIO_NOT_FOUND', error: 'Audio fayl topilmadi.' };
    }
    if (!options.includeUnpublished && rec.status !== 'PUBLISHED') {
      return {
        ok: false,
        httpStatus: 403,
        errorCode: 'AUDIO_NOT_PUBLISHED',
        error: 'Audio fayl hali ommaga eʼlon qilinmagan.',
      };
    }

    if (rec.storageBackend === 'firebase_storage') {
      try {
        const objPath = rec.storagePath || rec.relativePath;
        const isPartial = options.start !== undefined || options.end !== undefined;
        if (isPartial) {
          const totalExpected = rec.sizeBytes > 0 ? rec.sizeBytes : (await this.audioStorage.getObjectMetadata(objPath, options.firebaseIdToken))?.sizeBytes || 0;
          const start = options.start !== undefined ? Math.max(0, options.start) : 0;
          const end =
            options.end !== undefined
              ? options.end
              : totalExpected > 0
                ? totalExpected - 1
                : start + 1024 * 1024 - 1;
          const rangeRes = await this.audioStorage.downloadObjectRange(
            objPath,
            start,
            end,
            options.firebaseIdToken
          );
          return {
            ok: true,
            record: rec,
            chunk: rangeRes.buffer,
            totalSize: rangeRes.totalSize,
            start: rangeRes.start,
            end: rangeRes.end,
            isPartial: true,
            mimeType: rec.mimeType || rangeRes.contentType || 'audio/mpeg',
            storageBackend: 'firebase_storage',
          };
        }
        const fullBuf = await this.audioStorage.downloadObjectBuffer(objPath, options.firebaseIdToken);
        return {
          ok: true,
          record: rec,
          chunk: fullBuf,
          totalSize: fullBuf.length,
          start: 0,
          end: Math.max(0, fullBuf.length - 1),
          isPartial: false,
          mimeType: rec.mimeType || 'audio/mpeg',
          storageBackend: 'firebase_storage',
        };
      } catch (err: any) {
        const code = err instanceof AudioStorageError ? err.code : 'STORAGE_STREAM_ERROR';
        const httpStatus = err instanceof AudioStorageError ? err.httpStatus : 503;
        return {
          ok: false,
          httpStatus,
          errorCode: code,
          error: err?.message || 'Firebase Storageʼdan audio oqimini oʻqib boʻlmadi.',
        };
      }
    }

    // Legacy read-only local disk fallback ONLY for unmigrated legacy records
    const absPath = this.resolveLegacyLocalAudioFilePath(rec.relativePath);
    if (!absPath || !fs.existsSync(absPath)) {
      return {
        ok: false,
        httpStatus: 404,
        errorCode: 'LEGACY_AUDIO_FILE_MISSING',
        error: 'Eski lokal diskdagi audio fayl mavjud emas (Cloud Run qayta ishga tushganda yoʻqolgan).',
      };
    }
    const stat = fs.statSync(absPath);
    const totalSize = stat.size;
    const isPartial = options.start !== undefined || options.end !== undefined;
    const start = options.start !== undefined ? Math.max(0, options.start) : 0;
    const end = options.end !== undefined ? Math.min(totalSize - 1, options.end) : Math.max(0, totalSize - 1);
    if (start >= totalSize || start > end) {
      return { ok: false, httpStatus: 416, errorCode: 'RANGE_NOT_SATISFIABLE', error: 'Range chegarasi notoʻgʻri.' };
    }
    const len = end - start + 1;
    const chunk = Buffer.alloc(len);
    const fd = fs.openSync(absPath, 'r');
    try {
      fs.readSync(fd, chunk, 0, len, start);
    } finally {
      fs.closeSync(fd);
    }
    return {
      ok: true,
      record: rec,
      chunk,
      totalSize,
      start,
      end,
      isPartial,
      mimeType: rec.mimeType || 'audio/mpeg',
      storageBackend: 'legacy_local_disk',
    };
  }

  /**
   * Streams Qari avatar image from Firebase Storage (with read-only legacy disk fallback for old avatars).
   */
  public async readAvatarForStream(
    qariId: string,
    firebaseIdToken?: string
  ): Promise<{ ok: true; buffer: Buffer; mimeType: string } | { ok: false; httpStatus: number; error: string }> {
    const qari = this.store.qaris[qariId];
    if (!qari) return { ok: false, httpStatus: 404, error: 'Qori topilmadi.' };

    if (qari.avatarStorageBackend === 'firebase_storage' && qari.avatarStoragePath) {
      try {
        const buffer = await this.audioStorage.downloadObjectBuffer(qari.avatarStoragePath, firebaseIdToken);
        return { ok: true, buffer, mimeType: qari.avatarMimeType || 'image/jpeg' };
      } catch (err: any) {
        return {
          ok: false,
          httpStatus: err instanceof AudioStorageError ? err.httpStatus : 503,
          error: err?.message || 'Avatar rasmini Storageʼdan yuklab boʻlmadi.',
        };
      }
    }

    // Legacy disk avatar read-only fallback
    if (qari.avatarUrl && qari.avatarUrl.startsWith('/uploads/qari-avatars/')) {
      const cleanName = path.basename(qari.avatarUrl.split('?')[0]);
      const targetAbs = path.resolve(this.avatarRootDir, cleanName);
      if (targetAbs.startsWith(path.resolve(this.avatarRootDir) + path.sep) && fs.existsSync(targetAbs)) {
        const ext = path.extname(cleanName).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        return { ok: true, buffer: fs.readFileSync(targetAbs), mimeType };
      }
    }

    return { ok: false, httpStatus: 404, error: 'Qori profil rasmi topilmadi.' };
  }

  /**
   * Full non-destructive inventory of all legacy audio records & local files across:
   * 1. `quran_ecosystem_store.json` (`legacy_local_disk` entries)
   * 2. Legacy `quranAudioOverrides` (from `asaka_ziyo_db.json` / Firestore)
   * 3. Any surviving local files inside `data/uploads/quran-audio/` or `data/uploads/quran-reciter-audio/`
   * NEVER fakes URLs, NEVER deletes old metadata. Honestly flags vanished ephemeral files as `missing_file`.
   */
  public inventoryLegacyAudio(): {
    scannedAt: string;
    totalItems: number;
    readyToMigrateCount: number;
    alreadyMigratedCount: number;
    missingFileCount: number;
    corruptedFileCount: number;
    items: LegacyAudioInventoryItem[];
  } {
    const items: LegacyAudioInventoryItem[] = [];
    const seenPaths = new Set<string>();

    // 1. Scan QuranEcosystem store records
    for (const rec of Object.values(this.store.audioFiles)) {
      const surahNameUz = SURAHS_LIST.find((s) => s.number === rec.surahNumber)?.nameUz || rec.surahNameUz || `Sura ${rec.surahNumber}`;
      if (rec.storageBackend === 'firebase_storage') {
        items.push({
          source: 'quran_ecosystem_store',
          recordId: rec.id,
          qariId: rec.qariId,
          surahNumber: rec.surahNumber,
          surahNameUz,
          legacyPath: rec.storagePath,
          legacyUrl: rec.streamUrl,
          existsOnDisk: false,
          validAudioBinary: true,
          fileSizeBytes: rec.sizeBytes,
          expectedSha256: rec.sha256,
          actualSha256: rec.sha256,
          migrationStatus: 'already_migrated',
          reasonUz: `Firebase Storageʼda (${rec.storageBucket || this.audioStorage.bucketName})`,
        });
        continue;
      }

      const absPath = this.resolveLegacyLocalAudioFilePath(rec.relativePath);
      if (absPath) seenPaths.add(absPath);
      const existsOnDisk = Boolean(absPath && fs.existsSync(absPath));
      if (!existsOnDisk) {
        items.push({
          source: 'quran_ecosystem_store',
          recordId: rec.id,
          qariId: rec.qariId,
          surahNumber: rec.surahNumber,
          surahNameUz,
          legacyPath: rec.relativePath,
          legacyUrl: rec.streamUrl,
          existsOnDisk: false,
          validAudioBinary: false,
          fileSizeBytes: rec.sizeBytes,
          expectedSha256: rec.sha256,
          migrationStatus: 'missing_file',
          reasonUz: 'Eski lokal fayl Cloud Run diskida topilmadi (qayta yuklash kerak).',
        });
        continue;
      }

      const buf = fs.readFileSync(absPath!);
      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      const magic = validateAudioMagicBytes(buf);
      const corrupted = !magic.valid || (rec.sha256 && actualSha !== rec.sha256);
      items.push({
        source: 'quran_ecosystem_store',
        recordId: rec.id,
        qariId: rec.qariId,
        surahNumber: rec.surahNumber,
        surahNameUz,
        legacyPath: rec.relativePath,
        legacyUrl: rec.streamUrl,
        existsOnDisk: true,
        validAudioBinary: magic.valid,
        fileSizeBytes: buf.length,
        expectedSha256: rec.sha256,
        actualSha256: actualSha,
        migrationStatus: corrupted ? 'corrupted_file' : 'ready_to_migrate',
        reasonUz: corrupted
          ? 'Lokal fayl shikastlangan yoki SHA-256 mos kelmaydi.'
          : 'Lokal diskda mavjud — Firebase Storageʼga xavfsiz koʻchirishga tayyor.',
      });
    }

    // 2. Scan legacy `quranAudioOverrides` (e.g. reciter-1794216702087_1, reciter-1794216702087_114)
    if (this.legacyOverridesReader) {
      const legacyOverrides = this.legacyOverridesReader() || {};
      for (const [overrideKey, ov] of Object.entries(legacyOverrides)) {
        if (!ov || typeof ov !== 'object') continue;
        const reciterId = String(ov.reciterId || overrideKey.split('_')[0] || 'unknown');
        const surahNumber = Number(ov.surahNumber || overrideKey.split('_')[1] || 0);
        const surahNameUz = SURAHS_LIST.find((s) => s.number === surahNumber)?.nameUz || `Sura ${surahNumber}`;
        const audioUrl = String(ov.audioUrl || '');

        if (ov.storageBackend === 'firebase_storage' && ov.storagePath) {
          items.push({
            source: 'legacy_quran_audio_overrides',
            recordId: overrideKey,
            qariId: reciterId,
            surahNumber,
            surahNameUz,
            legacyPath: String(ov.storagePath),
            legacyUrl: audioUrl,
            existsOnDisk: false,
            validAudioBinary: true,
            fileSizeBytes: Number(ov.fileSizeBytes || 0),
            expectedSha256: ov.sha256Hash ? String(ov.sha256Hash) : undefined,
            actualSha256: ov.sha256Hash ? String(ov.sha256Hash) : undefined,
            migrationStatus: 'already_migrated',
            reasonUz: 'Firebase Storageʼga koʻchirilgan.',
          });
          continue;
        }

        // Resolve legacy disk path from relativePath or `/uploads/...` URL
        let candidateAbs: string | null = null;
        if (audioUrl.startsWith('/uploads/')) {
          const relFromUploads = audioUrl.replace(/^\/uploads\//, '');
          const resolvedUploads = path.resolve(this.uploadsRootDir);
          const candidate = path.resolve(resolvedUploads, relFromUploads);
          if (candidate.startsWith(resolvedUploads + path.sep)) {
            candidateAbs = candidate;
          }
        }
        if (!candidateAbs && typeof ov.relativePath === 'string' && ov.relativePath) {
          candidateAbs = this.resolveLegacyLocalAudioFilePath(ov.relativePath);
        }

        if (candidateAbs) seenPaths.add(candidateAbs);
        const existsOnDisk = Boolean(candidateAbs && fs.existsSync(candidateAbs));

        if (!existsOnDisk) {
          items.push({
            source: 'legacy_quran_audio_overrides',
            recordId: overrideKey,
            qariId: reciterId,
            surahNumber,
            surahNameUz,
            legacyPath: candidateAbs ? path.relative(this.uploadsRootDir, candidateAbs) : audioUrl,
            legacyUrl: audioUrl,
            existsOnDisk: false,
            validAudioBinary: false,
            fileSizeBytes: Number(ov.fileSizeBytes || 0),
            expectedSha256: ov.sha256Hash ? String(ov.sha256Hash) : undefined,
            migrationStatus: 'missing_file',
            reasonUz: 'Eski yuklangan fayl Cloud Run lokal diskidan yoʻqolgan (metadata saqlab qolindi, faylni qayta yuklash zarur).',
          });
          continue;
        }

        const buf = fs.readFileSync(candidateAbs!);
        const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
        const magic = validateAudioMagicBytes(buf);
        const corrupted = !magic.valid || (ov.sha256Hash && actualSha !== ov.sha256Hash);
        items.push({
          source: 'legacy_quran_audio_overrides',
          recordId: overrideKey,
          qariId: reciterId,
          surahNumber,
          surahNameUz,
          legacyPath: path.relative(this.uploadsRootDir, candidateAbs!),
          legacyUrl: audioUrl,
          existsOnDisk: true,
          validAudioBinary: magic.valid,
          fileSizeBytes: buf.length,
          expectedSha256: ov.sha256Hash ? String(ov.sha256Hash) : undefined,
          actualSha256: actualSha,
          migrationStatus: corrupted ? 'corrupted_file' : 'ready_to_migrate',
          reasonUz: corrupted
            ? 'Eski lokal fayl shikastlangan yoki SHA-256 mos kelmadi.'
            : 'Eski lokal fayl topildi — Firebase Storageʼga xavfsiz koʻchirishga tayyor.',
        });
      }
    }

    return {
      scannedAt: new Date().toISOString(),
      totalItems: items.length,
      readyToMigrateCount: items.filter((i) => i.migrationStatus === 'ready_to_migrate').length,
      alreadyMigratedCount: items.filter((i) => i.migrationStatus === 'already_migrated').length,
      missingFileCount: items.filter((i) => i.migrationStatus === 'missing_file').length,
      corruptedFileCount: items.filter((i) => i.migrationStatus === 'corrupted_file').length,
      items,
    };
  }

  /**
   * Non-destructive migration of surviving legacy local audio files to Firebase Storage:
   * - Validates binary & SHA-256
   * - Uploads to Firebase Storage & verifies read-back SHA-256
   * - Switches active metadata pointer ONLY AFTER Storage read-back passes
   * - Marks vanished ephemeral local files honestly as `missing_file` (NEVER fakes URLs, NEVER deletes legacy records!)
   */
  public async migrateLegacyAudioToStorage(
    actor: string,
    firebaseIdToken?: string
  ): Promise<{
    ok: boolean;
    migratedCount: number;
    missingMarkedCount: number;
    skippedCount: number;
    failedCount: number;
    results: Array<{ recordId: string; status: string; storagePath?: string; error?: string }>;
  }> {
    const inventory = this.inventoryLegacyAudio();
    const results: Array<{ recordId: string; status: string; storagePath?: string; error?: string }> = [];
    let migratedCount = 0;
    let missingMarkedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const item of inventory.items) {
      if (item.migrationStatus === 'already_migrated') {
        skippedCount += 1;
        results.push({ recordId: item.recordId, status: 'already_migrated', storagePath: item.legacyPath });
        continue;
      }

      if (item.migrationStatus === 'missing_file') {
        missingMarkedCount += 1;
        if (item.source === 'quran_ecosystem_store' && this.store.audioFiles[item.recordId]) {
          this.store.audioFiles[item.recordId].integrityStatus = 'missing_file';
          this.store.audioFiles[item.recordId].lastIntegrityCheckAt = new Date().toISOString();
          await this.writeFirestoreMetadataVerified(
            'quranAudioFiles',
            item.recordId,
            this.store.audioFiles[item.recordId],
            'migrate_mark_missing'
          );
        } else if (item.source === 'legacy_quran_audio_overrides' && this.legacyOverrideUpdater) {
          await this.legacyOverrideUpdater(item.recordId, {
            integrityStatus: 'missing_file',
            migrationStatus: 'missing_file',
            migrationCheckedAt: new Date().toISOString(),
          });
        }
        results.push({ recordId: item.recordId, status: 'missing_file', error: item.reasonUz });
        continue;
      }

      if (item.migrationStatus === 'corrupted_file') {
        failedCount += 1;
        results.push({ recordId: item.recordId, status: 'corrupted_file', error: item.reasonUz });
        continue;
      }

      // Ready to migrate! Read binary, upload to Firebase Storage, verify read-back, then update pointer
      const absPath =
        item.source === 'quran_ecosystem_store'
          ? this.resolveLegacyLocalAudioFilePath(item.legacyPath)
          : path.resolve(this.uploadsRootDir, item.legacyPath);
      if (!absPath || !fs.existsSync(absPath)) {
        missingMarkedCount += 1;
        results.push({ recordId: item.recordId, status: 'missing_file', error: 'Migratsiya paytida fayl topilmadi.' });
        continue;
      }

      const buffer = fs.readFileSync(absPath);
      const magic = validateAudioMagicBytes(buffer);
      if (!magic.valid) {
        failedCount += 1;
        results.push({ recordId: item.recordId, status: 'corrupted_file', error: 'Audio magic-byte tekshiruvidan oʻtmadi.' });
        continue;
      }
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      if (item.source === 'quran_ecosystem_store' && this.store.audioFiles[item.recordId]) {
        const rec = this.store.audioFiles[item.recordId];
        const storagePath = buildImmutableAudioStoragePath({
          qariId: rec.qariId,
          surahNumber: rec.surahNumber,
          version: rec.version || 1,
          sha256,
          ext: magic.detectedExt,
        });
        try {
          const uploaded = await this.audioStorage.uploadObject({
            objectPath: storagePath,
            buffer,
            contentType: magic.detectedMime,
            customMetadata: { migratedFromLegacyPath: item.legacyPath, qariId: rec.qariId, surahNumber: String(rec.surahNumber), sha256 },
            firebaseIdToken,
          });
          const readBack = await this.audioStorage.downloadObjectBuffer(storagePath, firebaseIdToken);
          const readBackSha = crypto.createHash('sha256').update(readBack).digest('hex');
          if (readBackSha !== sha256 || readBack.length !== buffer.length) {
            throw new Error('Firebase Storage read-back SHA-256 mos kelmadi');
          }

          const now = new Date().toISOString();
          rec.storageBackend = 'firebase_storage';
          rec.storageBucket = uploaded.bucket;
          rec.storagePath = storagePath;
          rec.relativePath = storagePath;
          rec.sha256 = sha256;
          rec.sizeBytes = buffer.length;
          rec.integrityStatus = 'ok';
          rec.backupVerified = true;
          rec.lastIntegrityCheckAt = now;
          const prevHist = Array.isArray(rec.versionHistory) ? rec.versionHistory : [];
          const migratedEntry: QariAudioVersionEntry = {
            version: rec.version || 1,
            fileName: rec.fileName,
            storageBackend: 'firebase_storage',
            storageBucket: uploaded.bucket,
            storagePath,
            relativePath: storagePath,
            mimeType: magic.detectedMime,
            sha256,
            sizeBytes: buffer.length,
            durationSec: rec.durationSec,
            uploadedAt: now,
            uploadedBy: `${actor} (migrated)`,
          };
          rec.versionHistory = [...prevHist, migratedEntry].slice(-30);

          const fsRes = await this.writeFirestoreMetadataVerified('quranAudioFiles', rec.id, rec, 'migrate_legacy_audio');
          rec.reconciliationStatus = fsRes.ok ? 'synced' : 'pending_firestore_retry';
          migratedCount += 1;
          results.push({ recordId: item.recordId, status: 'migrated', storagePath });
        } catch (err: any) {
          failedCount += 1;
          results.push({ recordId: item.recordId, status: 'failed', error: err?.message || String(err) });
        }
      } else if (item.source === 'legacy_quran_audio_overrides' && this.legacyOverrideUpdater) {
        const storagePath = buildImmutableAudioStoragePath({
          qariId: item.qariId,
          surahNumber: item.surahNumber || 1,
          version: 1,
          sha256,
          ext: magic.detectedExt,
        });
        try {
          const uploaded = await this.audioStorage.uploadObject({
            objectPath: storagePath,
            buffer,
            contentType: magic.detectedMime,
            customMetadata: { migratedFromLegacyOverride: item.recordId, sha256 },
            firebaseIdToken,
          });
          const readBack = await this.audioStorage.downloadObjectBuffer(storagePath, firebaseIdToken);
          if (crypto.createHash('sha256').update(readBack).digest('hex') !== sha256) {
            throw new Error('Firebase Storage read-back SHA-256 mos kelmadi');
          }
          await this.legacyOverrideUpdater(item.recordId, {
            storageBackend: 'firebase_storage',
            storageBucket: uploaded.bucket,
            storagePath,
            sha256Hash: sha256,
            fileSizeBytes: buffer.length,
            integrityStatus: 'ok',
            migrationStatus: 'migrated',
            migratedAt: new Date().toISOString(),
            migratedBy: actor,
          });
          migratedCount += 1;
          results.push({ recordId: item.recordId, status: 'migrated', storagePath });
        } catch (err: any) {
          failedCount += 1;
          results.push({ recordId: item.recordId, status: 'failed', error: err?.message || String(err) });
        }
      }
    }

    this.recomputeQariCounters(this.store);
    this.recordAudit(
      actor,
      'LEGACY_AUDIO_MIGRATION_RUN',
      'backup',
      'legacy_migration',
      `Migratsiya: ${migratedCount} ta koʻchirildi, ${missingMarkedCount} ta yoʻqolgan deb belgilandi, ${failedCount} ta xato`
    );
    this.persistStore();

    return {
      ok: failedCount === 0,
      migratedCount,
      missingMarkedCount,
      skippedCount,
      failedCount,
      results,
    };
  }

  /**
   * Returns live Firebase Storage bucket health, Firestore reconciliation queue, error logs,
   * and legacy audio migration summary for Admin Panel observability.
   */
  public async getStorageAndSyncDiagnostics(firebaseIdToken?: string): Promise<{
    storageHealth: AudioStorageHealthStatus;
    firestoreHydratedAt: string | null;
    reconciliationQueueCount: number;
    reconciliationQueue: Array<Omit<FirestoreReconciliationItem, 'payload'>>;
    recentErrors: QuranStorageErrorEntry[];
    legacyInventorySummary: {
      totalItems: number;
      readyToMigrateCount: number;
      alreadyMigratedCount: number;
      missingFileCount: number;
      corruptedFileCount: number;
    };
    systemStats: ReturnType<QuranEcosystemService['getSystemStorageStats']>;
  }> {
    const storageHealth = await this.audioStorage.getHealthStatus({ forceProbe: true, firebaseIdToken });
    const inv = this.inventoryLegacyAudio();
    return {
      storageHealth,
      firestoreHydratedAt: this.lastHydratedFromFirestoreAt,
      reconciliationQueueCount: this.reconciliationQueue.length,
      reconciliationQueue: this.reconciliationQueue.slice(0, 50).map(({ payload: _omit, ...rest }) => rest),
      recentErrors: this.errorLogs.slice(0, 50),
      legacyInventorySummary: {
        totalItems: inv.totalItems,
        readyToMigrateCount: inv.readyToMigrateCount,
        alreadyMigratedCount: inv.alreadyMigratedCount,
        missingFileCount: inv.missingFileCount,
        corruptedFileCount: inv.corruptedFileCount,
      },
      systemStats: this.getSystemStorageStats(),
    };
  }

  public createMetadataBackup(actor: string): { filename: string; path: string; createdAt: string; stats: any } {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `quran_ecosystem_backup_${ts}.json`;
    const target = path.join(this.backupsDir, filename);
    fs.writeFileSync(target, JSON.stringify(this.store, null, 2), 'utf-8');
    this.recordAudit(actor, 'QURAN_BACKUP_CREATED', 'backup', filename, 'Qurʼon va audio metadata zaxira nusxasi yaratildi');
    this.persistStore();
    return {
      filename,
      path: `data/backups/${filename}`,
      createdAt: new Date().toISOString(),
      stats: {
        qaris: Object.keys(this.store.qaris).length,
        audioFiles: Object.values(this.store.audioFiles).filter((a) => !a.isDeleted).length,
        playlists: Object.keys(this.store.playlists).length,
        lessons: Object.keys(this.store.tajweedLessons).length,
      },
    };
  }

  // =========================================================================
  // 2. PLAYLISTS (OFFICIAL ADMIN + PERSONAL USER)
  // =========================================================================

  public listPlaylists(userId?: string): { official: QuranPlaylistRecord[]; personal: QuranPlaylistRecord[] } {
    const all = Object.values(this.store.playlists);
    const official = all
      .filter((p) => p.isOfficial)
      .sort((a, b) => a.titleUz.localeCompare(b.titleUz));
    const personal = userId
      ? all
          .filter((p) => !p.isOfficial && p.ownerUserId === userId)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
    return { official, personal };
  }

  public getPlaylistBySlug(slug: string): QuranPlaylistRecord | null {
    return Object.values(this.store.playlists).find((p) => p.shareSlug === slug || p.id === slug) || null;
  }

  public async upsertPlaylist(params: {
    id?: string;
    ownerUserId: string;
    isOfficial: boolean;
    titleUz: string;
    descriptionUz?: string;
    category?: QuranPlaylistRecord['category'];
    isPublic?: boolean;
    offlineRecommended?: boolean;
    tracks: Array<{ qariId: string; surahNumber: number; titleUz?: string }>;
  }): Promise<QuranPlaylistRecord> {
    const now = new Date().toISOString();
    const id = params.id && this.store.playlists[params.id]
      ? params.id
      : `pl_${params.isOfficial ? 'off' : 'usr'}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const existing = this.store.playlists[id];

    // Ownership guard for non-official playlists
    if (existing && !params.isOfficial && existing.ownerUserId !== params.ownerUserId) {
      throw new Error('Ushbu playlistni tahrirlash huquqiga ega emassiz.');
    }

    const cleanTracks: QuranPlaylistTrack[] = (Array.isArray(params.tracks) ? params.tracks : [])
      .filter((t) => t && typeof t.qariId === 'string' && Number(t.surahNumber) >= 1 && Number(t.surahNumber) <= 114)
      .slice(0, 114)
      .map((t) => ({
        qariId: t.qariId,
        surahNumber: Math.floor(Number(t.surahNumber)),
        titleUz: t.titleUz?.slice(0, 120),
        addedAt: now,
      }));

    const record: QuranPlaylistRecord = {
      id,
      ownerUserId: params.isOfficial ? 'official_admin' : params.ownerUserId,
      isOfficial: params.isOfficial,
      isPublic: params.isOfficial ? true : Boolean(params.isPublic ?? true),
      shareSlug: existing?.shareSlug || `${this.safeSlug(params.titleUz) || 'playlist'}-${crypto.randomBytes(2).toString('hex')}`,
      titleUz: params.titleUz.trim().slice(0, 140),
      descriptionUz: (params.descriptionUz || '').trim().slice(0, 500),
      category: params.category || existing?.category || 'custom',
      coverColor: existing?.coverColor || '#064E3B',
      offlineRecommended: Boolean(params.offlineRecommended ?? existing?.offlineRecommended),
      tracks: cleanTracks,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    this.store.playlists[id] = record;
    this.persistStore();
    await this.writeFirestoreMetadataVerified('quranPlaylists', id, record, 'upsert_playlist');
    return record;
  }

  public deletePlaylist(playlistId: string, ownerUserId: string, isAdmin = false): { ok: boolean; error?: string } {
    const existing = this.store.playlists[playlistId];
    if (!existing) return { ok: false, error: 'Playlist topilmadi.' };
    if (!isAdmin && (existing.isOfficial || existing.ownerUserId !== ownerUserId)) {
      return { ok: false, error: 'Bu playlistni oʻchirishga ruxsat yoʻq.' };
    }
    delete this.store.playlists[playlistId];
    this.persistStore();
    return { ok: true };
  }

  // =========================================================================
  // 3. TAJWEED ACADEMY, 28 ARABIC LETTERS & QUIZ BANK
  // =========================================================================

  public getEducationCatalog(includeUnpublished = false) {
    const lessons = Object.values(this.store.tajweedLessons)
      .filter((l) => includeUnpublished || l.isPublished)
      .sort((a, b) => a.order - b.order);
    const quizzes = Object.values(this.store.educationQuizzes).filter((q) => includeUnpublished || q.isPublished);
    return {
      alphabet: CANONICAL_ARABIC_ALPHABET,
      lessons,
      quizzes,
    };
  }

  public async upsertTajweedLesson(input: Partial<TajweedLessonRecord> & { titleUz: string }, actor: string): Promise<TajweedLessonRecord> {
    const now = new Date().toISOString();
    const id = input.id && input.id.trim() ? this.safeSlug(input.id) : `tajweed_${Date.now()}`;
    const existing = this.store.tajweedLessons[id];
    const record: TajweedLessonRecord = {
      id,
      level: input.level || existing?.level || 'beginner',
      order: typeof input.order === 'number' ? input.order : existing?.order ?? Object.keys(this.store.tajweedLessons).length + 1,
      titleUz: input.titleUz.trim().slice(0, 200),
      titleAr: input.titleAr !== undefined ? input.titleAr.trim().slice(0, 200) : existing?.titleAr,
      ruleCategoryUz: (input.ruleCategoryUz || existing?.ruleCategoryUz || 'Tajvid').trim().slice(0, 100),
      summaryUz: (input.summaryUz || existing?.summaryUz || '').trim().slice(0, 400),
      contentUz: (input.contentUz || existing?.contentUz || '').trim().slice(0, 6000),
      examples: Array.isArray(input.examples) ? input.examples.slice(0, 20) : existing?.examples || [],
      teacherName: input.teacherName || existing?.teacherName || 'ASAKA ZIYO Ustozlari',
      audioUrl: input.audioUrl !== undefined ? input.audioUrl : existing?.audioUrl,
      videoUrl: input.videoUrl !== undefined ? input.videoUrl : existing?.videoUrl,
      durationMinutes: typeof input.durationMinutes === 'number' ? Math.max(1, input.durationMinutes) : existing?.durationMinutes || 10,
      isPremium: Boolean(input.isPremium ?? existing?.isPremium ?? false),
      isPublished: Boolean(input.isPublished ?? existing?.isPublished ?? true),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    this.store.tajweedLessons[id] = record;
    this.recordAudit(actor, existing ? 'LESSON_UPDATED' : 'LESSON_CREATED', 'lesson', id, record.titleUz);
    this.persistStore();
    return record;
  }

  public async upsertEducationQuiz(
    input: Partial<QuranEducationQuizQuestion> & { questionUz: string; optionsUz: string[]; correctIndex: number },
    actor: string
  ): Promise<QuranEducationQuizQuestion> {
    const now = new Date().toISOString();
    const id = input.id && input.id.trim() ? this.safeSlug(input.id) : `eq_${Date.now()}`;
    const existing = this.store.educationQuizzes[id];
    const record: QuranEducationQuizQuestion = {
      id,
      category: input.category || existing?.category || 'tajweed',
      difficulty: input.difficulty || existing?.difficulty || 'oson',
      questionUz: input.questionUz.trim().slice(0, 500),
      arabicPrompt: input.arabicPrompt !== undefined ? input.arabicPrompt.trim().slice(0, 300) : existing?.arabicPrompt,
      audioUrl: input.audioUrl !== undefined ? input.audioUrl : existing?.audioUrl,
      optionsUz: input.optionsUz.slice(0, 4).map((o) => String(o).trim().slice(0, 200)),
      correctIndex: Math.max(0, Math.min(3, Math.floor(Number(input.correctIndex) || 0))),
      explanationUz: (input.explanationUz || existing?.explanationUz || '').trim().slice(0, 1000),
      sourceRef: (input.sourceRef || existing?.sourceRef || 'ASAKA ZIYO Tajvid Akademiyasi').trim().slice(0, 180),
      isPublished: Boolean(input.isPublished ?? existing?.isPublished ?? true),
      createdAt: existing?.createdAt || now,
    };
    this.store.educationQuizzes[id] = record;
    this.recordAudit(actor, existing ? 'QUIZ_UPDATED' : 'QUIZ_CREATED', 'quiz', id, record.questionUz.slice(0, 80));
    this.persistStore();
    return record;
  }

  // =========================================================================
  // 4. UNIFIED CROSS-PLATFORM USER QUR'ON PROFILE (Mushaf, Hifz, Tajweed, Quizzes)
  // =========================================================================

  public getUserProfile(userId: string): UserQuranProfileRecord {
    const existing = this.store.userProfiles[userId];
    if (existing) return existing;
    const today = new Date().toISOString().slice(0, 10);
    return {
      userId,
      lastReadSurah: 1,
      lastReadAyah: 1,
      lastReadPage: 1,
      dailyGoalAyahs: 10,
      dailyGoalMinutes: 15,
      todayAyahsRead: 0,
      todayDateStr: today,
      streakDays: 0,
      favoriteQariIds: ['mishary'],
      favoriteTrackKeys: [],
      bookmarks: [],
      notes: [],
      memorizedAyahKeys: [],
      completedLessonIds: [],
      masteredLetterIds: [],
      hifzRanges: [],
      quizScores: [],
      certificates: [],
      updatedAt: new Date().toISOString(),
    };
  }

  public async updateUserProfile(
    userId: string,
    patch: Partial<UserQuranProfileRecord>
  ): Promise<UserQuranProfileRecord> {
    const current = this.getUserProfile(userId);
    const merged: UserQuranProfileRecord = {
      ...current,
      ...patch,
      userId,
      updatedAt: new Date().toISOString(),
    };

    // Auto-issue certificate if user completed all beginner Tajweed lessons
    const beginnerLessonIds = Object.values(this.store.tajweedLessons)
      .filter((l) => l.level === 'beginner' && l.isPublished)
      .map((l) => l.id);
    const hasBeginnerCert = merged.certificates.some((c) => c.level === 'beginner');
    if (
      beginnerLessonIds.length > 0 &&
      !hasBeginnerCert &&
      beginnerLessonIds.every((id) => merged.completedLessonIds.includes(id))
    ) {
      merged.certificates.push({
        id: `cert_beg_${Date.now()}`,
        titleUz: 'ASAKA ZIYO — Tajvid Boshlangʻich Bosqich Sertifikati',
        level: 'beginner',
        issuedAt: new Date().toISOString(),
        verificationCode: `AZ-TAJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      });
    }

    this.store.userProfiles[userId] = merged;
    this.persistStore();

    await this.writeFirestoreMetadataVerified(
      'userQuranProfiles',
      userId.replace(/[^a-zA-Z0-9_.:-]/g, '_'),
      merged,
      'update_user_quran_profile'
    );
    return merged;
  }

  public async mergeUserSyncState(
    userId: string,
    payload: {
      language?: string;
      theme?: string;
      platform?: string;
      mergeMode?: 'merge' | 'replace';
      favorites?: Array<{
        id: string;
        type?: string;
        title?: string;
        subtitle?: string;
        snippet?: string;
        routeTab?: string;
        routeId?: string;
        timestamp?: number;
      }>;
      removeFavoriteIds?: string[];
      readingProgress?: {
        lastReadSurah?: number;
        lastReadAyah?: number;
        lastReadPage?: number;
        todayAyahsRead?: number;
        dailyGoalAyahs?: number;
        dailyGoalMinutes?: number;
        streakDays?: number;
      };
      bookmarks?: UserQuranProfileRecord['bookmarks'];
      hifzRanges?: HifzRangeProgress[];
    }
  ): Promise<UserQuranProfileRecord> {
    const current = this.getUserProfile(userId);
    const validLocales = new Set(['uz-Latn', 'uz-Cyrl', 'uz-Latn-new', 'ru', 'en']);
    const validThemes = new Set(['dark', 'light', 'system']);
    const validPlatforms = new Set(['web', 'android', 'telegram_miniapp', 'telegram_bot']);

    const nextLanguage =
      payload.language && validLocales.has(payload.language)
        ? (payload.language as UserQuranProfileRecord['preferredLanguage'])
        : current.preferredLanguage;
    const nextTheme =
      payload.theme && validThemes.has(payload.theme)
        ? (payload.theme as UserQuranProfileRecord['preferredTheme'])
        : current.preferredTheme;
    const nextPlatform =
      payload.platform && validPlatforms.has(payload.platform)
        ? (payload.platform as UserQuranProfileRecord['lastPlatform'])
        : current.lastPlatform;

    let nextFavorites = Array.isArray(current.favoriteItems) ? [...current.favoriteItems] : [];
    const removeSet = new Set(
      Array.isArray(payload.removeFavoriteIds)
        ? payload.removeFavoriteIds.map((id) => String(id || '').trim()).filter(Boolean)
        : []
    );
    if (removeSet.size > 0) {
      nextFavorites = nextFavorites.filter((f) => !removeSet.has(f.id));
    }

    if (Array.isArray(payload.favorites)) {
      const sanitizedIncoming = payload.favorites
        .filter((f) => f && typeof f.id === 'string' && f.id.trim().length > 0)
        .slice(0, 200)
        .map((f) => ({
          id: String(f.id).trim().slice(0, 140),
          type: String(f.type || 'article').trim().slice(0, 40),
          title: String(f.title || f.id).trim().slice(0, 200),
          subtitle: f.subtitle ? String(f.subtitle).trim().slice(0, 240) : '',
          snippet: f.snippet ? String(f.snippet).trim().slice(0, 400) : '',
          routeTab: f.routeTab ? String(f.routeTab).trim().slice(0, 48) : undefined,
          routeId: f.routeId ? String(f.routeId).trim().slice(0, 120) : undefined,
          timestamp: Number.isFinite(Number(f.timestamp)) ? Number(f.timestamp) : Date.now(),
        }));

      if (payload.mergeMode === 'replace') {
        nextFavorites = sanitizedIncoming;
      } else {
        const byId = new Map(nextFavorites.map((item) => [item.id, item]));
        for (const inc of sanitizedIncoming) {
          if (removeSet.has(inc.id)) continue;
          const prev = byId.get(inc.id);
          if (!prev || inc.timestamp >= prev.timestamp) {
            byId.set(inc.id, inc);
          }
        }
        nextFavorites = Array.from(byId.values())
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
          .slice(0, 200);
      }
    }

    let nextBookmarks = Array.isArray(current.bookmarks) ? [...current.bookmarks] : [];
    if (Array.isArray(payload.bookmarks)) {
      const byBm = new Map(nextBookmarks.map((b) => [`${b.surahNumber}:${b.ayahNumber}`, b]));
      for (const b of payload.bookmarks.slice(0, 200)) {
        const sNum = Number(b.surahNumber);
        const aNum = Number(b.ayahNumber);
        if (!Number.isFinite(sNum) || sNum < 1 || sNum > 114 || !Number.isFinite(aNum) || aNum < 1) continue;
        byBm.set(`${sNum}:${aNum}`, {
          id: String(b.id || `${sNum}:${aNum}`).slice(0, 64),
          surahNumber: sNum,
          ayahNumber: aNum,
          pageNumber: Number.isFinite(Number(b.pageNumber)) ? Number(b.pageNumber) : undefined,
          note: b.note ? String(b.note).slice(0, 300) : '',
          createdAt: String(b.createdAt || new Date().toISOString()),
        });
      }
      nextBookmarks = Array.from(byBm.values()).slice(0, 200);
    }

    let nextHifz = Array.isArray(current.hifzRanges) ? [...current.hifzRanges] : [];
    if (Array.isArray(payload.hifzRanges)) {
      const byHifz = new Map(nextHifz.map((h) => [h.id || `${h.surahNumber}:${h.startAyah}-${h.endAyah}`, h]));
      for (const h of payload.hifzRanges.slice(0, 150)) {
        const key = String(h.id || `${h.surahNumber}:${h.startAyah}-${h.endAyah}`).slice(0, 80);
        const prev = byHifz.get(key);
        if (!prev || String(h.lastReviewedAt || '') >= String(prev.lastReviewedAt || '')) {
          byHifz.set(key, {
            id: key,
            surahNumber: Math.max(1, Math.min(114, Number(h.surahNumber) || 1)),
            startAyah: Math.max(1, Number(h.startAyah) || 1),
            endAyah: Math.max(1, Number(h.endAyah) || 1),
            memorizedCount: Math.max(0, Number(h.memorizedCount) || 0),
            repeatCount: Math.max(0, Number(h.repeatCount) || 0),
            masteryPercent: Math.max(0, Math.min(100, Number(h.masteryPercent) || 0)),
            isDifficult: Boolean(h.isDifficult),
            nextReviewDate: String(h.nextReviewDate || new Date().toISOString().slice(0, 10)).slice(0, 32),
            reviewStage: Math.max(0, Math.min(10, Number(h.reviewStage) || 0)),
            lastReviewedAt: String(h.lastReviewedAt || new Date().toISOString()),
          });
        }
      }
      nextHifz = Array.from(byHifz.values()).slice(0, 150);
    }

    const rp = payload.readingProgress;
    const patch: Partial<UserQuranProfileRecord> = {
      preferredLanguage: nextLanguage,
      preferredTheme: nextTheme,
      favoriteItems: nextFavorites,
      bookmarks: nextBookmarks,
      hifzRanges: nextHifz,
      lastPlatform: nextPlatform,
    };
    if (rp) {
      if (Number.isFinite(Number(rp.lastReadSurah)) && Number(rp.lastReadSurah) >= 1 && Number(rp.lastReadSurah) <= 114) {
        patch.lastReadSurah = Number(rp.lastReadSurah);
      }
      if (Number.isFinite(Number(rp.lastReadAyah)) && Number(rp.lastReadAyah) >= 1) {
        patch.lastReadAyah = Number(rp.lastReadAyah);
      }
      if (Number.isFinite(Number(rp.lastReadPage)) && Number(rp.lastReadPage) >= 1 && Number(rp.lastReadPage) <= 604) {
        patch.lastReadPage = Number(rp.lastReadPage);
      }
      if (Number.isFinite(Number(rp.todayAyahsRead)) && Number(rp.todayAyahsRead) >= 0) {
        patch.todayAyahsRead = Math.max(current.todayAyahsRead || 0, Number(rp.todayAyahsRead));
      }
      if (Number.isFinite(Number(rp.dailyGoalAyahs)) && Number(rp.dailyGoalAyahs) >= 1) {
        patch.dailyGoalAyahs = Number(rp.dailyGoalAyahs);
      }
      if (Number.isFinite(Number(rp.dailyGoalMinutes)) && Number(rp.dailyGoalMinutes) >= 1) {
        patch.dailyGoalMinutes = Number(rp.dailyGoalMinutes);
      }
      if (Number.isFinite(Number(rp.streakDays)) && Number(rp.streakDays) >= 0) {
        patch.streakDays = Math.max(current.streakDays || 0, Number(rp.streakDays));
      }
    }

    return this.updateUserProfile(userId, patch);
  }

  public getAuditLogs(limit = 100): QuranAuditEntry[] {
    return this.store.auditLogs.slice(0, Math.min(300, Math.max(1, limit)));
  }

  public getSystemStorageStats() {
    const activeFiles = Object.values(this.store.audioFiles).filter((f) => !f.isDeleted);
    const totalBytes = activeFiles.reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
    const firebaseStorageAudioCount = activeFiles.filter((f) => f.storageBackend === 'firebase_storage').length;
    const legacyLocalDiskAudioCount = activeFiles.filter((f) => f.storageBackend !== 'firebase_storage').length;
    return {
      storageProvider: this.audioStorage.provider,
      storageBucket: this.audioStorage.bucketName,
      totalQaris: Object.keys(this.store.qaris).length,
      activeQaris: Object.values(this.store.qaris).filter((q) => q.isActive).length,
      uploadedAudioCount: activeFiles.length,
      publishedAudioCount: activeFiles.filter((f) => f.status === 'PUBLISHED').length,
      firebaseStorageAudioCount,
      legacyLocalDiskAudioCount,
      pendingReconciliationCount: this.reconciliationQueue.length,
      totalAudioBytes: totalBytes,
      totalPlaylists: Object.keys(this.store.playlists).length,
      totalLessons: Object.keys(this.store.tajweedLessons).length,
      totalEducationQuizzes: Object.keys(this.store.educationQuizzes).length,
      activeUserProfiles: Object.keys(this.store.userProfiles).length,
    };
  }
}
