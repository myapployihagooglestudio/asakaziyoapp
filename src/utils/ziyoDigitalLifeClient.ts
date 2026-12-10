import { getCommunityHeaders } from './communityClient';
import { detectClientPlatform } from './ziyoLocale';
import type {
  BookingStatus,
  CrossPlatformActivityRecord,
  FinanceBudgetGoal,
  FinanceEntryType,
  FinanceSummary,
  FinanceTransaction,
  KidsAgeGroup,
  KidsParentalProfile,
  KidsStoryLesson,
  LanguageLesson,
  LanguageTrackId,
  MahallaPost,
  MahallaPostType,
  UserLanguageProgress,
  VaultCategory,
  VaultItemDecrypted,
  VaultItemMetadata,
  VolunteerCampaign,
  VolunteerCategory,
  VolunteerHoursLog,
  ZiyoAdminOverview,
  ZiyoBookingRecord,
  ZiyoBookingServiceOffering,
  ZiyoModuleToggleConfig,
  ZiyoPriorityModuleId,
  ZiyoQrVerifyResult,
} from '../types/ziyoDigitalLife';

async function ziyoFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: getCommunityHeaders({
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...((init?.headers as Record<string, string>) || {}),
    }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Server javobini oʻqib boʻlmadi' }));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const ziyoApi = {
  // Modules, Sync & QR
  getModules: () => ziyoFetch<{ ok: true; modules: ZiyoModuleToggleConfig[] }>('/api/ziyo/modules'),

  getActivities: () =>
    ziyoFetch<{ ok: true; activities: CrossPlatformActivityRecord[] }>('/api/ziyo/sync/activity'),

  recordActivity: (payload: {
    moduleId: string;
    title: string;
    resumePath: string;
    progressPercent?: number;
  }) =>
    ziyoFetch<{ ok: true; activity: CrossPlatformActivityRecord }>('/api/ziyo/sync/activity', {
      method: 'POST',
      body: JSON.stringify({ ...payload, platform: detectClientPlatform() }),
    }),

  verifyQr: (code: string) =>
    ziyoFetch<{ ok: true; verification: ZiyoQrVerifyResult }>(
      `/api/ziyo/qr/verify/${encodeURIComponent(code.trim())}`
    ),

  // 1. Booking
  getBookingData: (date?: string) =>
    ziyoFetch<{
      ok: true;
      offerings: ZiyoBookingServiceOffering[];
      myBookings: ZiyoBookingRecord[];
      bookedSlotsMap: Record<string, string[]>;
    }>(`/api/ziyo/booking${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  createBooking: (payload: {
    serviceId: string;
    date: string;
    slot: string;
    phone: string;
    notes?: string;
  }) =>
    ziyoFetch<{ ok: true; booking: ZiyoBookingRecord }>('/api/ziyo/booking', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelBooking: (bookingId: string) =>
    ziyoFetch<{ ok: true; booking: ZiyoBookingRecord }>(
      `/api/ziyo/booking/${encodeURIComponent(bookingId)}/cancel`,
      { method: 'POST' }
    ),

  // 2. Languages
  getLanguages: (track?: LanguageTrackId) =>
    ziyoFetch<{
      ok: true;
      lessons: LanguageLesson[];
      progress: UserLanguageProgress;
    }>(`/api/ziyo/languages${track ? `?track=${encodeURIComponent(track)}` : ''}`),

  submitLanguageQuiz: (lessonId: string, answers: number[]) =>
    ziyoFetch<{
      ok: true;
      scorePercent: number;
      correctCount: number;
      totalQuestions: number;
      xpAwarded: number;
      progress: UserLanguageProgress;
    }>(`/api/ziyo/languages/${encodeURIComponent(lessonId)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),

  // 3. Mahalla
  getMahallaPosts: (params?: { district?: string; type?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.district && params.district !== 'all') qs.set('district', params.district);
    if (params?.type && params.type !== 'all') qs.set('type', params.type);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const q = qs.toString();
    return ziyoFetch<{ ok: true; posts: MahallaPost[] }>(`/api/ziyo/mahalla${q ? `?${q}` : ''}`);
  },

  createMahallaPost: (payload: {
    district: string;
    type: MahallaPostType;
    title: string;
    body: string;
    contactHint?: string;
  }) =>
    ziyoFetch<{ ok: true; post: MahallaPost }>('/api/ziyo/mahalla', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleMahallaSupport: (postId: string) =>
    ziyoFetch<{ ok: true; post: MahallaPost }>(`/api/ziyo/mahalla/${encodeURIComponent(postId)}/support`, {
      method: 'POST',
    }),

  addMahallaComment: (postId: string, text: string) =>
    ziyoFetch<{ ok: true; post: MahallaPost }>(`/api/ziyo/mahalla/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  reportMahallaPost: (postId: string) =>
    ziyoFetch<{ ok: true; reportsCount: number }>(`/api/ziyo/mahalla/${encodeURIComponent(postId)}/report`, {
      method: 'POST',
    }),

  // 4. Volunteer
  getVolunteerData: () =>
    ziyoFetch<{
      ok: true;
      campaigns: VolunteerCampaign[];
      myHours: VolunteerHoursLog[];
      leaderboard: { userId: string; userName: string; totalHours: number }[];
    }>('/api/ziyo/volunteer'),

  toggleJoinVolunteer: (campaignId: string) =>
    ziyoFetch<{ ok: true; campaign: VolunteerCampaign }>(
      `/api/ziyo/volunteer/${encodeURIComponent(campaignId)}/join`,
      { method: 'POST' }
    ),

  logVolunteerHours: (payload: { campaignId: string; hours: number; summary: string }) =>
    ziyoFetch<{ ok: true; log: VolunteerHoursLog }>('/api/ziyo/volunteer/hours', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // 5. Kids
  getKidsData: () =>
    ziyoFetch<{
      ok: true;
      profile: KidsParentalProfile;
      stories: KidsStoryLesson[];
    }>('/api/ziyo/kids'),

  updateKidsParental: (payload: {
    currentPin?: string;
    newPin?: string;
    childName?: string;
    allowedAgeGroup?: KidsAgeGroup;
    dailyLimitMinutes?: number;
  }) =>
    ziyoFetch<{ ok: true; profile: KidsParentalProfile }>('/api/ziyo/kids/parental', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  completeKidsStory: (storyId: string, selectedIndex: number) =>
    ziyoFetch<{
      ok: true;
      correct: boolean;
      starsAwarded: number;
      profile: KidsParentalProfile;
    }>(`/api/ziyo/kids/stories/${encodeURIComponent(storyId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ selectedIndex }),
    }),

  // 6. Finance
  getFinanceData: (month?: string) =>
    ziyoFetch<{
      ok: true;
      transactions: FinanceTransaction[];
      budgets: FinanceBudgetGoal[];
      summary: FinanceSummary;
    }>(`/api/ziyo/finance${month ? `?month=${encodeURIComponent(month)}` : ''}`),

  addFinanceTransaction: (payload: {
    type: FinanceEntryType;
    category: string;
    amount: number;
    currency?: 'UZS' | 'USD';
    note?: string;
    date?: string;
  }) =>
    ziyoFetch<{ ok: true; transaction: FinanceTransaction }>('/api/ziyo/finance/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteFinanceTransaction: (txId: string) =>
    ziyoFetch<{ ok: true; deleted: boolean }>(`/api/ziyo/finance/transactions/${encodeURIComponent(txId)}`, {
      method: 'DELETE',
    }),

  upsertFinanceBudget: (payload: { category: string; monthlyLimit: number; currency?: 'UZS' | 'USD' }) =>
    ziyoFetch<{ ok: true; budget: FinanceBudgetGoal }>('/api/ziyo/finance/budgets', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // 7. Vault
  getVaultStatus: () =>
    ziyoFetch<{ ok: true; initialized: boolean; items: VaultItemMetadata[] }>('/api/ziyo/vault/status'),

  initVault: (passphrase: string) =>
    ziyoFetch<{ ok: true; initialized: boolean }>('/api/ziyo/vault/init', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    }),

  createVaultItem: (payload: {
    passphrase: string;
    category: VaultCategory;
    title: string;
    secretContent: string;
  }) =>
    ziyoFetch<{ ok: true; item: VaultItemMetadata }>('/api/ziyo/vault/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  decryptVaultItem: (itemId: string, passphrase: string) =>
    ziyoFetch<{ ok: true; item: VaultItemDecrypted }>(
      `/api/ziyo/vault/items/${encodeURIComponent(itemId)}/decrypt`,
      {
        method: 'POST',
        body: JSON.stringify({ passphrase }),
      }
    ),

  deleteVaultItem: (itemId: string, passphrase: string) =>
    ziyoFetch<{ ok: true; deleted: boolean }>(
      `/api/ziyo/vault/items/${encodeURIComponent(itemId)}/delete`,
      {
        method: 'POST',
        body: JSON.stringify({ passphrase }),
      }
    ),

  // Admin Control Center
  adminOverview: () => ziyoFetch<{ ok: true; overview: ZiyoAdminOverview }>('/api/ziyo/admin/overview'),

  adminToggleModule: (moduleId: ZiyoPriorityModuleId, enabled: boolean, maintenanceNote?: string) =>
    ziyoFetch<{ ok: true; module: ZiyoModuleToggleConfig }>(
      `/api/ziyo/admin/modules/${encodeURIComponent(moduleId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ enabled, maintenanceNote }),
      }
    ),

  adminUpdateBooking: (bookingId: string, status: BookingStatus, adminNote?: string) =>
    ziyoFetch<{ ok: true; booking: ZiyoBookingRecord }>(
      `/api/ziyo/admin/bookings/${encodeURIComponent(bookingId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote }),
      }
    ),

  adminModerateMahalla: (
    postId: string,
    patch: { verified?: boolean; pinned?: boolean; status?: 'active' | 'resolved' | 'hidden' }
  ) =>
    ziyoFetch<{ ok: true; post: MahallaPost }>(`/api/ziyo/admin/mahalla/${encodeURIComponent(postId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  adminCreateVolunteerCampaign: (payload: {
    titleUz: string;
    titleRu?: string;
    titleEn?: string;
    description: string;
    category: VolunteerCategory;
    location: string;
    date: string;
    targetVolunteers: number;
  }) =>
    ziyoFetch<{ ok: true; campaign: VolunteerCampaign }>('/api/ziyo/admin/volunteer/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminVerifyVolunteerHours: (logId: string, status: 'approved' | 'rejected') =>
    ziyoFetch<{ ok: true; log: VolunteerHoursLog }>(
      `/api/ziyo/admin/volunteer/hours/${encodeURIComponent(logId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),
};
