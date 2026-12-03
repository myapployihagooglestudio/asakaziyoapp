import { getActiveAdminToken } from './firebaseClient';
import { getStoredUnifiedAuth } from './unifiedAuthClient';
import type {
  ChatAttachment,
  ChatMessage,
  CommunityBootstrapResponse,
  CommunityEvent,
  CommunityGroup,
  CommunityNotification,
  CommunityProfile,
  CommunityRankingEntry,
  CommunityStory,
  StoryPrivacySetting,
} from '../types/community';

const LOCAL_GUEST_ID_KEY = 'asaka_ziyo_community_uid_v1';
const LOCAL_GUEST_NAME_KEY = 'asaka_ziyo_community_name_v1';
const SEEN_STORIES_KEY = 'asaka_ziyo_seen_stories_v1';

export function getOrCreateLocalCommunityIdentity(): { userId: string; displayName: string; token: string } {
  const adminToken = getActiveAdminToken();
  const unified = getStoredUnifiedAuth();

  if (unified?.accessToken) {
    const uid =
      unified.subjectType === 'employee'
        ? unified.employee?.employeeId || 'staff_user'
        : unified.user?.internalUserId || 'member_user';
    const userFullName = [unified.user?.firstName, unified.user?.lastName].filter(Boolean).join(' ').trim();
    const name =
      unified.subjectType === 'employee'
        ? unified.employee?.fullName || unified.employee?.loginId || 'Xodim'
        : userFullName || unified.user?.telegramUsername || 'Foydalanuvchi';
    return { userId: uid, displayName: name, token: unified.accessToken };
  }

  if (adminToken) {
    return { userId: 'admin-asakaziyo0', displayName: 'ASAKA ZIYO Maʼmuriyati', token: adminToken };
  }

  let guestId = 'guest_asaka';
  let guestName = 'ASAKA ZIYO Aʼzosi';
  try {
    const savedId = localStorage.getItem(LOCAL_GUEST_ID_KEY);
    if (savedId && savedId.length >= 4) {
      guestId = savedId;
    } else {
      guestId = `mbr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem(LOCAL_GUEST_ID_KEY, guestId);
    }
    const savedName = localStorage.getItem(LOCAL_GUEST_NAME_KEY);
    if (savedName && savedName.trim()) {
      guestName = savedName.trim();
    }
  } catch {
    // storage unavailable
  }

  return { userId: guestId, displayName: guestName, token: '' };
}

export function setLocalCommunityDisplayName(name: string): void {
  try {
    if (name.trim()) localStorage.setItem(LOCAL_GUEST_NAME_KEY, name.trim().slice(0, 80));
  } catch {
    // ignore
  }
}

export function getCommunityHeaders(extra?: Record<string, string>): Record<string, string> {
  const id = getOrCreateLocalCommunityIdentity();
  return {
    ...(id.token ? { Authorization: `Bearer ${id.token}` } : {}),
    'x-community-user-id': id.userId,
    'x-community-user-name': encodeURIComponent(id.displayName),
    ...(extra || {}),
  };
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export function formatTashkentTime(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatTashkentDateLabel(iso?: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' });
    const todayKey = fmt.format(new Date());
    const targetKey = fmt.format(d);
    if (todayKey === targetKey) return 'Bugun';
    const yesterday = new Date(Date.now() - 86400000);
    if (fmt.format(yesterday) === targetKey) return 'Kecha';
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

export function formatTashkentDateTime(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function getSeenStoryIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_STORIES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markStorySeenLocally(storyId: string): void {
  try {
    const set = getSeenStoryIds();
    set.add(storyId);
    localStorage.setItem(SEEN_STORIES_KEY, JSON.stringify(Array.from(set).slice(-300)));
  } catch {
    // ignore
  }
}

export function downloadEventIcs(event: CommunityEvent): void {
  const toIcsDate = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const escapeIcs = (str: string) =>
    String(str || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ASAKA ZIYO//Hamjamiyat Events//UZ',
    'BEGIN:VEVENT',
    `UID:${event.id}@asakaziyo.uz`,
    `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
    `DTSTART:${toIcsDate(event.startAt)}`,
    `DTEND:${toIcsDate(event.endAt)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    `LOCATION:${escapeIcs(event.locationOrLink)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `asaka-ziyo-${event.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function openCommunityEventStream(handlers: {
  onMessage?: (payload: { groupId: string; message: ChatMessage }) => void;
  onMessageUpdated?: (payload: { groupId: string; message: ChatMessage }) => void;
  onMessageDeleted?: (payload: { groupId: string; messageId: string }) => void;
  onTyping?: (payload: { groupId: string; userId: string; displayName: string; isTyping: boolean }) => void;
  onPresence?: (payload: { onlineUserIds: string[] }) => void;
  onStoryCreated?: (payload: { story: CommunityStory }) => void;
  onNotification?: (payload: { notification: CommunityNotification }) => void;
}): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  const id = getOrCreateLocalCommunityIdentity();
  const params = new URLSearchParams();
  if (id.token) params.set('token', id.token);
  params.set('userId', id.userId);
  params.set('displayName', id.displayName);

  const es = new EventSource(`/api/community/stream?${params.toString()}`);

  const bind = <T,>(event: string, fn?: (data: T) => void) => {
    if (!fn) return;
    es.addEventListener(event, (ev) => {
      try {
        fn(JSON.parse((ev as MessageEvent).data));
      } catch {
        // ignore malformed chunk
      }
    });
  };

  bind('message', handlers.onMessage);
  bind('message_updated', handlers.onMessageUpdated);
  bind('message_deleted', handlers.onMessageDeleted);
  bind('typing', handlers.onTyping);
  bind('presence', handlers.onPresence);
  bind('story_created', handlers.onStoryCreated);
  bind('notification', handlers.onNotification);

  return () => {
    es.close();
  };
}

export const communityApi = {
  bootstrap: () => apiJson<CommunityBootstrapResponse>('/api/community/bootstrap'),
  listGroups: () => apiJson<{ ok: boolean; items: CommunityGroup[] }>('/api/community/groups'),
  joinGroup: (groupId: string) =>
    apiJson<{ ok: boolean; group: CommunityGroup }>(`/api/community/groups/${encodeURIComponent(groupId)}/join`, {
      method: 'POST',
    }),
  leaveGroup: (groupId: string) =>
    apiJson<{ ok: boolean }>(`/api/community/groups/${encodeURIComponent(groupId)}/leave`, {
      method: 'POST',
    }),
  openDm: (targetUserId: string) =>
    apiJson<{ ok: boolean; group: CommunityGroup }>('/api/community/dm/open', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  listMessages: (groupId: string, opts?: { beforeId?: string; limit?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.beforeId) qs.set('beforeId', opts.beforeId);
    if (opts?.limit) qs.set('limit', String(opts.limit));
    if (opts?.search) qs.set('search', opts.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiJson<{ ok: boolean; items: ChatMessage[]; hasMore: boolean; pinnedMessage: ChatMessage | null }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/messages${suffix}`
    );
  },
  sendMessage: (
    groupId: string,
    payload: {
      text?: string;
      attachments?: ChatAttachment[];
      replyToMessageId?: string;
      forwardFromMessageId?: string;
      asAnonymousAdmin?: boolean;
      clientMessageId?: string;
    }
  ) =>
    apiJson<{
      ok: boolean;
      message: ChatMessage;
      aiWarning?: string;
      aiReplyMessage?: ChatMessage;
      pointsAwarded: number;
    }>(`/api/community/groups/${encodeURIComponent(groupId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  editMessage: (messageId: string, text: string) =>
    apiJson<{ ok: boolean; message: ChatMessage }>(`/api/community/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ text }),
    }),
  deleteMessage: (messageId: string) =>
    apiJson<{ ok: boolean }>(`/api/community/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    }),
  toggleReaction: (messageId: string, emoji: string) =>
    apiJson<{ ok: boolean; message: ChatMessage }>(`/api/community/messages/${encodeURIComponent(messageId)}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  togglePin: (groupId: string, messageId: string) =>
    apiJson<{ ok: boolean; pinnedMessageId: string | null }>(`/api/community/groups/${encodeURIComponent(groupId)}/pin`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    }),
  markRead: (groupId: string, lastMessageId?: string) =>
    apiJson<{ ok: boolean }>(`/api/community/groups/${encodeURIComponent(groupId)}/read`, {
      method: 'POST',
      body: JSON.stringify({ lastMessageId }),
    }),
  sendTyping: (groupId: string, isTyping: boolean) =>
    apiJson<{ ok: boolean }>(`/api/community/groups/${encodeURIComponent(groupId)}/typing`, {
      method: 'POST',
      body: JSON.stringify({ isTyping }),
    }).catch(() => ({ ok: false })),

  // Users & Profile
  updateMyProfile: (patch: Partial<CommunityProfile>) =>
    apiJson<{ ok: boolean; profile: CommunityProfile }>('/api/community/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  listUsers: (search = '') =>
    apiJson<{ ok: boolean; items: Array<CommunityProfile & { isOnline: boolean }> }>(
      `/api/community/users${search ? `?search=${encodeURIComponent(search)}` : ''}`
    ),
  toggleFollow: (userId: string) =>
    apiJson<{ ok: boolean; following: boolean; followersCount: number }>(
      `/api/community/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' }
    ),
  toggleBlock: (userId: string) =>
    apiJson<{ ok: boolean; blocked: boolean }>(`/api/community/users/${encodeURIComponent(userId)}/block`, {
      method: 'POST',
    }),

  // Stories
  listStories: () => apiJson<{ ok: boolean; active: CommunityStory[]; archived: CommunityStory[] }>('/api/community/stories'),
  createStory: (payload: {
    mediaType: 'image' | 'video' | 'text';
    mediaUrl?: string;
    text?: string;
    bgGradient?: string;
    linkUrl?: string;
    linkLabel?: string;
    privacy?: StoryPrivacySetting;
    isAdminStory?: boolean;
    durationHours?: number;
  }) =>
    apiJson<{ ok: boolean; story: CommunityStory }>('/api/community/stories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  viewStory: (storyId: string) =>
    apiJson<{ ok: boolean; story: CommunityStory }>(`/api/community/stories/${encodeURIComponent(storyId)}/view`, {
      method: 'POST',
    }),
  reactStory: (storyId: string, emoji: string) =>
    apiJson<{ ok: boolean; story: CommunityStory }>(`/api/community/stories/${encodeURIComponent(storyId)}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  replyStory: (storyId: string, text: string) =>
    apiJson<{ ok: boolean; story: CommunityStory }>(`/api/community/stories/${encodeURIComponent(storyId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  // Leaderboard, Events, Notifications, Reports
  getLeaderboard: (period: 'daily' | 'weekly' | 'monthly' | 'all_time', category: 'most_active' | 'new_users' | 'most_helpful') =>
    apiJson<{ ok: boolean; items: CommunityRankingEntry[] }>(
      `/api/community/leaderboard?period=${period}&category=${category}`
    ),
  listEvents: () => apiJson<{ ok: boolean; items: CommunityEvent[] }>('/api/community/events'),
  toggleEventRsvp: (eventId: string) =>
    apiJson<{ ok: boolean; event: CommunityEvent }>(`/api/community/events/${encodeURIComponent(eventId)}/rsvp`, {
      method: 'POST',
    }),
  listNotifications: () => apiJson<{ ok: boolean; items: CommunityNotification[] }>('/api/community/notifications'),
  markNotificationsRead: () => apiJson<{ ok: boolean }>('/api/community/notifications/read', { method: 'POST' }),
  submitReport: (payload: {
    targetType: 'message' | 'user' | 'story' | 'group';
    targetId: string;
    groupId?: string;
    reason: string;
    details?: string;
  }) =>
    apiJson<{ ok: boolean }>('/api/community/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin Community Management
  adminOverview: () => apiJson<any>('/api/community/admin/overview'),
  adminCreateGroup: (payload: any) =>
    apiJson<{ ok: boolean; group: CommunityGroup }>('/api/community/admin/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateMember: (userId: string, payload: any) =>
    apiJson<{ ok: boolean; profile: CommunityProfile }>(`/api/community/admin/members/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminResolveQuarantine: (messageId: string, decision: 'approve' | 'delete', note = '') =>
    apiJson<{ ok: boolean }>(`/api/community/admin/quarantine/${encodeURIComponent(messageId)}`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),
  adminResolveReport: (reportId: string, status: 'resolved' | 'dismissed', resolutionNote = '') =>
    apiJson<{ ok: boolean }>(`/api/community/admin/reports/${encodeURIComponent(reportId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status, resolutionNote }),
    }),
  adminUpdateAiConfig: (patch: any) =>
    apiJson<{ ok: boolean; config: any }>('/api/community/admin/ai-moderator', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  adminGenerateDailyAiReport: () =>
    apiJson<{ ok: boolean; report: any }>('/api/community/admin/ai-moderator/daily-report', {
      method: 'POST',
    }),
  adminUpdatePointsRules: (patch: any) =>
    apiJson<{ ok: boolean; rules: any }>('/api/community/admin/points-rules', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  adminCreateEvent: (payload: any) =>
    apiJson<{ ok: boolean; event: CommunityEvent }>('/api/community/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminRemoveStory: (storyId: string, reason = '') =>
    apiJson<{ ok: boolean }>(`/api/community/admin/stories/${encodeURIComponent(storyId)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),
};
