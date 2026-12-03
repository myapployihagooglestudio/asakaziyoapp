// ASAKA ZIYO Social Community Ecosystem («Hamjamiyat») Shared Types

export type CommunityRole = 'owner' | 'super_admin' | 'admin' | 'moderator' | 'member';

export type CommunityGroupType =
  | 'general'
  | 'open'
  | 'closed'
  | 'thematic'
  | 'dm'
  | 'admin_service'
  | 'announcement'
  | 'qa'
  | 'mosque'
  | 'lessons';

export type DmPrivacySetting = 'everyone' | 'followers' | 'nobody';
export type StoryPrivacySetting = 'all' | 'followers' | 'selected' | 'self';
export type ModerationStatus = 'approved' | 'warned' | 'quarantined' | 'deleted';

export interface CommunityBadge {
  id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  category: 'participation' | 'helpful' | 'staff';
  autoRule?: {
    metric: 'messages' | 'helpful_replies' | 'points' | 'days_active' | 'manual';
    threshold: number;
  };
}

export interface CommunityProfile {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  bio: string;
  city: string;
  communityRole: CommunityRole;
  isVerifiedStaff: boolean;
  badges: string[]; // badge keys
  pointsTotal: number;
  messagesCount: number;
  helpfulRepliesCount: number;
  storiesCount: number;
  eventsAttendedCount: number;
  followers: string[];
  following: string[];
  blockedUserIds: string[];
  whoCanDm: DmPrivacySetting;
  showOnlineStatus: boolean;
  hideFromLeaderboard: boolean;
  notificationPrefs: {
    mentions: boolean;
    replies: boolean;
    directMessages: boolean;
    announcements: boolean;
    events: boolean;
    stories: boolean;
    moderation: boolean;
  };
  mutedUntil?: string | null;
  muteReason?: string | null;
  banned: boolean;
  banReason?: string | null;
  banConfirmedBy?: string | null;
  lastSeenAt: string;
  joinedAt: string;
  updatedAt: string;
}

export interface CommunityGroupMember {
  userId: string;
  role: CommunityRole;
  joinedAt: string;
  mutedUntil?: string | null;
  lastReadMessageId?: string | null;
  lastReadAt?: string | null;
}

export interface CommunityGroup {
  id: string;
  slug: string;
  title: string;
  description: string;
  type: CommunityGroupType;
  avatarUrl?: string;
  isOfficial: boolean;
  isReadOnlyForMembers: boolean;
  allowAnonymousAdmin: boolean;
  aiModerationEnabled: boolean;
  rules: string[];
  pinnedMessageId?: string | null;
  dmParticipantIds?: string[];
  memberIds: string[];
  members: Record<string, CommunityGroupMember>;
  messageCount: number;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'voice' | 'document' | 'link';
  url: string;
  title?: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
}

export interface ChatMessageReplyRef {
  messageId: string;
  senderDisplayName: string;
  snippet: string;
}

export interface ChatMessageForwardRef {
  originalMessageId: string;
  originalGroupTitle: string;
  originalSenderDisplayName: string;
}

export interface ChatMessage {
  id: string;
  groupId: string;
  clientMessageId?: string;
  senderId: string; // For anonymous admin messages, public API replaces this with 'asaka_ziyo_admin'
  senderDisplayName: string;
  senderUsername?: string;
  senderAvatarUrl?: string;
  senderRole: CommunityRole | 'ai_moderator';
  senderBadge?: string;
  isAnonymousAdmin: boolean;
  isAiModerator?: boolean;
  // Server-only fields: stripped from non-admin responses, preserved in DB + audit log
  realSenderId?: string;
  realSenderName?: string;
  text: string;
  attachments: ChatAttachment[];
  replyTo?: ChatMessageReplyRef | null;
  forwardedFrom?: ChatMessageForwardRef | null;
  reactions: Record<string, string[]>; // emoji -> array of userIds
  readBy: string[];
  pinned: boolean;
  moderationStatus: ModerationStatus;
  aiFlagLevel?: 0 | 1 | 2 | 3 | 4;
  aiFlagReason?: string;
  aiFlagCategory?: string;
  createdAt: string; // UTC ISO-8601
  editedAt?: string | null; // Separate edit timestamp (UTC ISO-8601)
  deleted: boolean;
  deletedAt?: string | null;
  deletedBy?: string | null;
}

export interface StoryReaction {
  userId: string;
  displayName: string;
  emoji: string;
  createdAt: string;
}

export interface StoryReply {
  id: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
}

export interface StoryViewRecord {
  userId: string;
  displayName: string;
  viewedAt: string;
}

export interface CommunityStory {
  id: string;
  authorId: string;
  authorDisplayName: string;
  authorAvatarUrl?: string;
  isAdminStory: boolean;
  officialLabel?: string;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl?: string;
  text?: string;
  bgGradient?: string;
  linkUrl?: string;
  linkLabel?: string;
  privacy: StoryPrivacySetting;
  allowedUserIds?: string[];
  createdAt: string;
  expiresAt: string;
  archived: boolean;
  archivedAt?: string | null;
  views: StoryViewRecord[];
  reactions: StoryReaction[];
  replies: StoryReply[];
  removed?: boolean;
  removedReason?: string;
}

export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  category: 'lecture' | 'quran' | 'charity' | 'youth' | 'mahalla' | 'online_qa';
  mode: 'online' | 'offline';
  locationOrLink: string;
  startAt: string;
  endAt: string;
  speakerName?: string;
  coverImage?: string;
  maxParticipants?: number;
  rsvpUserIds: string[];
  reminderUserIds: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  status: 'upcoming' | 'live' | 'completed' | 'cancelled';
}

export interface PointsRuleConfig {
  messagePoints: number;
  helpfulReplyPoints: number;
  reactionReceivedPoints: number;
  storyPoints: number;
  eventRsvpPoints: number;
  dailyMessageCap: number;
  dailyTotalCap: number;
  minMessageLength: number;
  cooldownSeconds: number;
}

export interface PointsLedgerEntry {
  id: string;
  userId: string;
  displayName: string;
  action: 'message' | 'helpful_reply' | 'reaction_received' | 'story' | 'event_rsvp' | 'admin_adjust';
  points: number;
  reason: string;
  referenceId?: string;
  createdAt: string;
}

export interface CommunityRankingEntry {
  rank: number;
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  badges: string[];
  communityRole: CommunityRole;
  isVerifiedStaff: boolean;
  points: number;
  messagesCount: number;
  helpfulRepliesCount: number;
  joinedAt: string;
}

export interface CommunityReport {
  id: string;
  targetType: 'message' | 'user' | 'story' | 'group';
  targetId: string;
  groupId?: string;
  targetPreview: string;
  targetAuthorId?: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details?: string;
  source: 'user' | 'ai_moderator';
  aiLevel?: 1 | 2 | 3 | 4;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityNotification {
  id: string;
  userId: string;
  type: 'mention' | 'reply' | 'dm' | 'announcement' | 'event' | 'story' | 'moderation' | 'badge' | 'system';
  title: string;
  body: string;
  linkGroupId?: string;
  linkEventId?: string;
  linkStoryId?: string;
  read: boolean;
  createdAt: string;
}

export interface AiModeratorConfig {
  enabled: boolean;
  displayName: string;
  sensitivity: 'standard' | 'strict' | 'relaxed';
  autoQuarantineLevel3: boolean;
  allowAutoAnswerQuestions: boolean;
  customBlockedKeywords: string[];
  dailyReports: Array<{
    id: string;
    dateKey: string;
    summary: string;
    flaggedCount: number;
    quarantinedCount: number;
    warningsCount: number;
    recommendedActions: string[];
    generatedAt: string;
  }>;
}

export interface CommunityAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, any>;
  createdAt: string;
}

export interface CommunityBootstrapResponse {
  ok: boolean;
  me: CommunityProfile;
  isStaffAdmin: boolean;
  groups: CommunityGroup[];
  stories: CommunityStory[];
  archivedStories: CommunityStory[];
  badges: CommunityBadge[];
  unreadNotificationsCount: number;
  onlineUserIds: string[];
  aiModerator: {
    enabled: boolean;
    displayName: string;
    allowAutoAnswerQuestions: boolean;
  };
}
