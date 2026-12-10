/**
 * ASAKA ZIYO — Phase 4 Digital Life Super App Shared Types
 * Covers Priority Tier-1 Services (Booking, Languages, Mahalla, Volunteer, Kids, Finance, Vault),
 * Cross-Platform Activity Sync, QR Trust Verification, Accessibility, and Admin Controls.
 */

export type ZiyoPriorityModuleId =
  | 'booking'
  | 'languages'
  | 'mahalla'
  | 'volunteer'
  | 'kids'
  | 'finance'
  | 'vault';

export type ZiyoRoadmapModuleId =
  | 'meros'
  | 'mehr'
  | 'hamdardlik'
  | 'wellness'
  | 'creator_studio'
  | 'navbat'
  | 'nasab'
  | 'services_portal'
  | 'intelligence'
  | 'automation'
  | 'geo'
  | 'cloud'
  | 'trust';

export type ZiyoSubRoute =
  | { view: 'hub' }
  | { view: ZiyoPriorityModuleId };

export interface ZiyoModuleToggleConfig {
  id: ZiyoPriorityModuleId;
  enabled: boolean;
  maintenanceNote?: string;
  updatedAt: string;
  updatedBy?: string;
}

// 1. ZIYO Booking
export type BookingCategory = 'imam_consultation' | 'nikah_ceremony' | 'tajwid_lesson' | 'family_counseling' | 'mosque_hall';
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';

export interface ZiyoBookingServiceOffering {
  id: string;
  category: BookingCategory;
  titleUz: string;
  titleRu: string;
  titleEn: string;
  specialistName: string;
  location: string;
  durationMinutes: number;
  availableSlots: string[];
  active: boolean;
}

export interface ZiyoBookingRecord {
  id: string;
  ticketCode: string; // HMAC-signed QR verification code e.g. AZB-...
  serviceId: string;
  serviceTitle: string;
  category: BookingCategory;
  specialistName: string;
  location: string;
  userId: string;
  userName: string;
  phone: string;
  date: string; // YYYY-MM-DD
  slot: string; // HH:mm
  notes: string;
  status: BookingStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

// 2. ZIYO Languages
export type LanguageTrackId = 'arabic_basics' | 'quran_vocab' | 'english_daily' | 'russian_daily' | 'new_uzbek_script';

export interface LanguageFlashcard {
  id: string;
  term: string;
  transliteration: string;
  meaningUz: string;
  meaningRu: string;
  meaningEn: string;
  example: string;
}

export interface LanguageQuizQuestion {
  id: string;
  promptUz: string;
  promptRu: string;
  promptEn: string;
  options: string[];
  correctIndex: number;
}

export interface LanguageLesson {
  id: string;
  trackId: LanguageTrackId;
  level: 'beginner' | 'intermediate' | 'advanced';
  titleUz: string;
  titleRu: string;
  titleEn: string;
  durationMinutes: number;
  xpReward: number;
  cards: LanguageFlashcard[];
  quiz: LanguageQuizQuestion[];
}

export interface UserLanguageProgress {
  userId: string;
  totalXp: number;
  streakDays: number;
  completedLessonIds: string[];
  quizScores: Record<string, number>;
  lastStudiedAt: string;
  lastLessonId?: string;
}

// 3. ZIYO Mahalla
export type MahallaPostType = 'announcement' | 'help_request' | 'hashar' | 'lost_found';

export interface MahallaComment {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface MahallaPost {
  id: string;
  district: string; // e.g., "Asaka markaz", "Niyozbotir", "Qadim", "Fayzobod"
  type: MahallaPostType;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  contactHint?: string;
  verified: boolean;
  pinned: boolean;
  status: 'active' | 'resolved' | 'hidden';
  supporterIds: string[];
  comments: MahallaComment[];
  reportsCount: number;
  createdAt: string;
  updatedAt: string;
}

// 4. ZIYO Volunteer
export type VolunteerCategory = 'mosque_hashar' | 'elderly_care' | 'food_drive' | 'education_tutor' | 'eco_clean';

export interface VolunteerHoursLog {
  id: string;
  campaignId: string;
  userId: string;
  userName: string;
  hours: number;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  verifiedBy?: string;
  certificateCode?: string; // AZV-...
  createdAt: string;
}

export interface VolunteerCampaign {
  id: string;
  titleUz: string;
  titleRu: string;
  titleEn: string;
  description: string;
  category: VolunteerCategory;
  location: string;
  date: string;
  targetVolunteers: number;
  organizerName: string;
  verified: boolean;
  status: 'open' | 'completed' | 'closed';
  participantIds: string[];
  createdAt: string;
}

// 5. ZIYO Kids
export type KidsAgeGroup = '4-6' | '7-9' | '10-12';

export interface KidsStoryLesson {
  id: string;
  ageGroup: KidsAgeGroup;
  topic: 'odab' | 'prophets' | 'quran_values' | 'science_nature';
  titleUz: string;
  titleRu: string;
  titleEn: string;
  moralUz: string;
  moralRu: string;
  moralEn: string;
  bodyUz: string;
  bodyRu: string;
  bodyEn: string;
  quizQuestionUz: string;
  quizOptionsUz: string[];
  correctOptionIndex: number;
  starsReward: number;
  published: boolean;
}

export interface KidsParentalProfile {
  userId: string;
  childName: string;
  allowedAgeGroup: KidsAgeGroup;
  dailyLimitMinutes: number;
  hasPin: boolean;
  completedStoryIds: string[];
  totalStars: number;
  minutesUsedToday: number;
  updatedAt: string;
}

// 6. ZIYO Finance (strictly user-isolated)
export type FinanceEntryType = 'income' | 'expense' | 'sadaqa' | 'savings';

export interface FinanceTransaction {
  id: string;
  userId: string;
  type: FinanceEntryType;
  category: string;
  amount: number; // UZS
  currency: 'UZS' | 'USD';
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface FinanceBudgetGoal {
  id: string;
  userId: string;
  category: string;
  monthlyLimit: number;
  currency: 'UZS' | 'USD';
  updatedAt: string;
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  totalSadaqa: number;
  totalSavings: number;
  netBalance: number;
  estimatedZakatDue: number; // 2.5% when savings >= nisab
  nisabThresholdUzs: number;
  categoryBreakdown: Record<string, number>;
}

// 7. ZIYO Vault (AES-256-GCM encrypted personal records — zero plaintext on disk)
export type VaultCategory = 'document' | 'wasiyat' | 'financial_note' | 'family_record' | 'emergency';

export interface VaultItemMetadata {
  id: string;
  category: VaultCategory;
  title: string; // short label visible in owner's locked list
  createdAt: string;
  updatedAt: string;
  sizeBytes: number;
  encryptionAlgorithm: 'aes-256-gcm';
}

export interface VaultItemDecrypted extends VaultItemMetadata {
  secretContent: string;
}

// Cross-platform activity sync & QR verification
export type ClientPlatformKind = 'web' | 'pwa' | 'telegram_miniapp' | 'android';

export interface CrossPlatformActivityRecord {
  id: string;
  userId: string;
  platform: ClientPlatformKind;
  moduleId: string;
  title: string;
  resumePath: string;
  progressPercent?: number;
  meta?: Record<string, string | number>;
  updatedAt: string;
}

export interface ZiyoAuditEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  module: string;
  targetId?: string;
  details: string;
  createdAt: string;
}

export interface ZiyoQrVerifyResult {
  valid: boolean;
  kind?: 'booking_ticket' | 'volunteer_certificate';
  code: string;
  holderName?: string;
  title?: string;
  date?: string;
  status?: string;
  issuedAt?: string;
  reason?: string;
}

export interface ZiyoAdminOverview {
  modules: ZiyoModuleToggleConfig[];
  stats: {
    totalBookings: number;
    pendingBookings: number;
    totalMahallaPosts: number;
    totalVolunteerCampaigns: number;
    pendingVolunteerHours: number;
    totalLanguageLearners: number;
    totalKidsStories: number;
    encryptedVaultRecordsCount: number; // anonymized count only — never contents
    activeFinanceUsersCount: number; // anonymized count only — never transactions
  };
  bookings: ZiyoBookingRecord[];
  mahallaPosts: MahallaPost[];
  volunteerCampaigns: VolunteerCampaign[];
  volunteerHours: VolunteerHoursLog[];
  kidsStories: KidsStoryLesson[];
  auditLogs: ZiyoAuditEntry[];
}
