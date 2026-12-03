import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Response } from 'express';
import type {
  AiModeratorConfig,
  ChatAttachment,
  ChatMessage,
  CommunityAuditLog,
  CommunityBadge,
  CommunityEvent,
  CommunityGroup,
  CommunityGroupType,
  CommunityNotification,
  CommunityProfile,
  CommunityRankingEntry,
  CommunityReport,
  CommunityRole,
  CommunityStory,
  DmPrivacySetting,
  PointsLedgerEntry,
  PointsRuleConfig,
  StoryPrivacySetting,
} from '../src/types/community';
import {
  answerCommunityQuestionWithAI,
  evaluateCommunityMessageWithAI,
  generateDailyAiModeratorReport,
} from './aiModeratorService';

export interface CommunityIdentity {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  isStaffAdmin: boolean;
  staffRole?: string;
}

export interface CommunityStoreData {
  version: number;
  profiles: Record<string, CommunityProfile>;
  groups: CommunityGroup[];
  messages: ChatMessage[];
  stories: CommunityStory[];
  events: CommunityEvent[];
  badges: CommunityBadge[];
  pointsRules: PointsRuleConfig;
  pointsLedger: PointsLedgerEntry[];
  reports: CommunityReport[];
  notifications: CommunityNotification[];
  aiModerator: AiModeratorConfig;
  auditLogs: CommunityAuditLog[];
  updatedAt: string;
}

export interface CommunityServiceDeps {
  dataDir?: string;
  writeFirestoreDoc?: (collectionName: string, docId: string, data: Record<string, any>) => Promise<{ success: boolean; error?: string }>;
}

const DEFAULT_BADGES: CommunityBadge[] = [
  {
    id: 'badge-new',
    key: 'yangi_azo',
    title: 'Yangi aʼzo',
    description: 'ASAKA ZIYO hamjamiyatiga qoʻshilgan yangi ishtirokchi',
    icon: 'sparkles',
    color: '#10B981',
    category: 'participation',
    autoRule: { metric: 'days_active', threshold: 0 },
  },
  {
    id: 'badge-active',
    key: 'faol_ishtirokchi',
    title: 'Faol ishtirokchi',
    description: 'Hamjamiyat suhbatlarida faol va madaniyatli qatnashuvchi',
    icon: 'flame',
    color: '#059669',
    category: 'participation',
    autoRule: { metric: 'messages', threshold: 10 },
  },
  {
    id: 'badge-helper',
    key: 'yordamchi',
    title: 'Yordamchi',
    description: 'Boshqa aʼzolarning savollariga foydali javob beruvchi',
    icon: 'heart-handshake',
    color: '#0284C7',
    category: 'helpful',
    autoRule: { metric: 'helpful_replies', threshold: 5 },
  },
  {
    id: 'badge-sharer',
    key: 'bilim_ulashuvchi',
    title: 'Bilim ulashuvchi',
    description: 'Foydali maʼlumot va tadbirlar bilan faol oʻrtoqlashuvchi',
    icon: 'book-open',
    color: '#7C3AED',
    category: 'helpful',
    autoRule: { metric: 'points', threshold: 120 },
  },
  {
    id: 'badge-leader',
    key: 'hamjamiyat_faoli',
    title: 'Hamjamiyat faoli',
    description: 'Hamjamiyat hayotiga doimiy hissa qoʻshib kelayotgan faol aʼzo',
    icon: 'award',
    color: '#C8A85E',
    category: 'participation',
    autoRule: { metric: 'points', threshold: 300 },
  },
  {
    id: 'badge-mod',
    key: 'moderator',
    title: 'Moderator',
    description: 'Hamjamiyat tartib va odobini nazorat qiluvchi vakolatli moderator',
    icon: 'shield',
    color: '#D97706',
    category: 'staff',
    autoRule: { metric: 'manual', threshold: 0 },
  },
  {
    id: 'badge-staff',
    key: 'tasdiqlangan_xodim',
    title: 'Tasdiqlangan xodim',
    description: 'ASAKA ZIYO rasmiy maʼmuriyat va tahririyat xodimi',
    icon: 'badge-check',
    color: '#064E3B',
    category: 'staff',
    autoRule: { metric: 'manual', threshold: 0 },
  },
];

const DEFAULT_POINTS_RULES: PointsRuleConfig = {
  messagePoints: 3,
  helpfulReplyPoints: 8,
  reactionReceivedPoints: 2,
  storyPoints: 5,
  eventRsvpPoints: 10,
  dailyMessageCap: 45,
  dailyTotalCap: 150,
  minMessageLength: 8,
  cooldownSeconds: 20,
};

const DEFAULT_AI_CONFIG: AiModeratorConfig = {
  enabled: true,
  displayName: 'ASAKA ZIYO AI Moderator',
  sensitivity: 'standard',
  autoQuarantineLevel3: true,
  allowAutoAnswerQuestions: true,
  customBlockedKeywords: [],
  dailyReports: [],
};

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getTashkentDateKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const shifted = new Date(d.getTime() + 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function sanitizeText(raw: unknown, maxLen = 2500): string {
  return String(raw ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

function mapStaffRoleToCommunityRole(staffRole?: string): CommunityRole {
  const up = String(staffRole || '').toUpperCase();
  if (up === 'SUPER_ADMIN' || up === 'OWNER') return 'super_admin';
  if (up === 'ADMIN' || up === 'CONTENT_ADMIN' || up === 'MEDIA_MANAGER' || up === 'EDITOR') return 'admin';
  if (up === 'MODERATOR' || up === 'OPERATOR' || up === 'NOTIFICATION_ADMIN' || up === 'BOT_ADMIN') return 'moderator';
  return 'member';
}

interface SseClient {
  id: string;
  userId: string;
  isStaffAdmin: boolean;
  res: Response;
  connectedAt: number;
}

export class CommunityService {
  private readonly storePath: string;
  private store: CommunityStoreData;
  private readonly writeFirestoreDoc?: CommunityServiceDeps['writeFirestoreDoc'];
  private readonly sseClients = new Map<string, SseClient>();
  private readonly onlineHeartbeat = new Map<string, number>();
  private readonly lastPointsActionAt = new Map<string, number>();

  constructor(deps: CommunityServiceDeps = {}) {
    const dataDir = deps.dataDir || path.join(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    this.storePath = path.join(dataDir, 'community_db.json');
    this.writeFirestoreDoc = deps.writeFirestoreDoc;
    this.store = this.loadStore();
    this.ensureSeedData();
  }

  private loadStore(): CommunityStoreData {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            version: Number(parsed.version || 1),
            profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            stories: Array.isArray(parsed.stories) ? parsed.stories : [],
            events: Array.isArray(parsed.events) ? parsed.events : [],
            badges: Array.isArray(parsed.badges) && parsed.badges.length > 0 ? parsed.badges : [...DEFAULT_BADGES],
            pointsRules: { ...DEFAULT_POINTS_RULES, ...(parsed.pointsRules || {}) },
            pointsLedger: Array.isArray(parsed.pointsLedger) ? parsed.pointsLedger : [],
            reports: Array.isArray(parsed.reports) ? parsed.reports : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            aiModerator: { ...DEFAULT_AI_CONFIG, ...(parsed.aiModerator || {}) },
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            updatedAt: parsed.updatedAt || nowIso(),
          };
        }
      }
    } catch (err) {
      console.error('[CommunityService] Failed loading store, initializing fresh structure:', err);
    }

    return {
      version: 1,
      profiles: {},
      groups: [],
      messages: [],
      stories: [],
      events: [],
      badges: [...DEFAULT_BADGES],
      pointsRules: { ...DEFAULT_POINTS_RULES },
      pointsLedger: [],
      reports: [],
      notifications: [],
      aiModerator: { ...DEFAULT_AI_CONFIG },
      auditLogs: [],
      updatedAt: nowIso(),
    };
  }

  private persist(): void {
    this.store.updatedAt = nowIso();
    try {
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
      fs.renameSync(tmp, this.storePath);
    } catch (err) {
      console.error('[CommunityService] Persist error:', err);
    }
  }

  private async mirrorToFirestore(collection: string, docId: string, data: Record<string, any>): Promise<void> {
    if (!this.writeFirestoreDoc) return;
    try {
      await this.writeFirestoreDoc(collection, docId, {
        ...data,
        syncedAt: nowIso(),
      });
    } catch {
      // Never crash community interaction if Firestore is temporarily unreachable
    }
  }

  private ensureSeedData(): void {
    const t = nowIso();
    let changed = false;

    // Seed official ASAKA ZIYO Ma'muriyati system profile
    if (!this.store.profiles['asaka_ziyo_admin']) {
      this.store.profiles['asaka_ziyo_admin'] = {
        userId: 'asaka_ziyo_admin',
        displayName: 'ASAKA ZIYO Maʼmuriyati',
        username: 'asaka_ziyo_official',
        avatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
        bio: 'ASAKA ZIYO maʼrifiy va ijtimoiy ekotizimi rasmiy boshqaruv jamoasi.',
        city: 'Asaka, Andijon',
        communityRole: 'owner',
        isVerifiedStaff: true,
        badges: ['tasdiqlangan_xodim', 'moderator', 'hamjamiyat_faoli'],
        pointsTotal: 0,
        messagesCount: 0,
        helpfulRepliesCount: 0,
        storiesCount: 1,
        eventsAttendedCount: 0,
        followers: [],
        following: [],
        blockedUserIds: [],
        whoCanDm: 'everyone',
        showOnlineStatus: true,
        hideFromLeaderboard: true,
        notificationPrefs: {
          mentions: true,
          replies: true,
          directMessages: true,
          announcements: true,
          events: true,
          stories: true,
          moderation: true,
        },
        banned: false,
        lastSeenAt: t,
        joinedAt: t,
        updatedAt: t,
      };
      changed = true;
    }

    if (this.store.groups.length === 0) {
      const seedGroups: Array<{
        id: string;
        slug: string;
        title: string;
        description: string;
        type: CommunityGroupType;
        isReadOnlyForMembers: boolean;
        welcomeText: string;
      }> = [
        {
          id: 'grp_umumiy',
          slug: 'umumiy-hamjamiyat',
          title: 'ASAKA ZIYO Umumiy Hamjamiyat',
          description: 'Barcha aʼzolar uchun ochiq, samimiy va madaniyatli muloqot guruhi.',
          type: 'general',
          isReadOnlyForMembers: false,
          welcomeText:
            'Assalomu alaykum! ASAKA ZIYO Umumiy Hamjamiyat guruhiga xush kelibsiz. Oʻzaro hurmat, manfaatli bilim va samimiy muloqot qoidalariga amal qilaylik. Savol boʻlsa @AI orqali yordamchidan ham soʻrashingiz mumkin.',
        },
        {
          id: 'grp_elonlar',
          slug: 'rasmiy-elonlar',
          title: 'Rasmiy Eʼlonlar va Yangiliklar',
          description: 'ASAKA ZIYO maʼmuriyati, masjidlar va tuman tadbirlari boʻyicha rasmiy xabarnomalar.',
          type: 'announcement',
          isReadOnlyForMembers: true,
          welcomeText:
            'Ushbu kanalda ASAKA ZIYO loyihasining rasmiy eʼlonlari, juma maʼruzalari va muhim yangiliklar joylab boriladi.',
        },
        {
          id: 'grp_savol_javob',
          slug: 'savol-javob-maslahat',
          title: 'Savol-Javob va Maslahat',
          description: 'Foydali tavsiyalar, hamjamiyat yordami va kundalik savollar muhokamasi. Rasmiy fatvolar uchun «Imomdan soʻrash» boʻlimidan foydalaning.',
          type: 'qa',
          isReadOnlyForMembers: false,
          welcomeText:
            'Savolingizni aniq va chiroyli yozing — hamjamiyat aʼzolari yoki moderatorlar yordam berishadi.',
        },
        {
          id: 'grp_masjid_mahalla',
          slug: 'masjid-va-mahalla',
          title: 'Masjid va Mahalla Hayoti',
          description: 'Asaka tumanidagi masjidlar, hashar, xayriya va mahalla tashabbuslari guruhi.',
          type: 'mosque',
          isReadOnlyForMembers: false,
          welcomeText: 'Asaka tumanidagi xayrli tashabbuslar va mahalla yangiliklarini shu yerda ulashing.',
        },
        {
          id: 'grp_ilm_darslar',
          slug: 'ilm-va-darslar',
          title: 'Ilm, Qurʼon va Darslar',
          description: 'Tajvid, Hifz, kitob mutolaasi va foydali maʼrifiy darslar boʻyicha hamfikrlar guruhi.',
          type: 'lessons',
          isReadOnlyForMembers: false,
          welcomeText: 'Kitobxonlik, Hifz rejasi va foydali darslar boʻyicha oʻz tajribangizni ulashing.',
        },
      ];

      for (const sg of seedGroups) {
        const welcomeMsgId = uid('msg');
        this.store.groups.push({
          id: sg.id,
          slug: sg.slug,
          title: sg.title,
          description: sg.description,
          type: sg.type,
          isOfficial: true,
          isReadOnlyForMembers: sg.isReadOnlyForMembers,
          allowAnonymousAdmin: true,
          aiModerationEnabled: true,
          rules: [
            'Oʻzaro hurmat va chiroyli odob-axloqqa rioya qiling.',
            'Spam, ruxsatsiz reklama va shubhali havolalar taqiqlanadi.',
            'Shaxsiy maʼlumotlarni (karta, parol) hech qachon ochiq guruhga yubormang.',
          ],
          pinnedMessageId: welcomeMsgId,
          memberIds: ['asaka_ziyo_admin'],
          members: {
            asaka_ziyo_admin: {
              userId: 'asaka_ziyo_admin',
              role: 'owner',
              joinedAt: t,
            },
          },
          messageCount: 1,
          lastMessagePreview: sg.welcomeText.slice(0, 120),
          lastMessageAt: t,
          createdBy: 'asaka_ziyo_admin',
          createdAt: t,
          updatedAt: t,
        });

        this.store.messages.push({
          id: welcomeMsgId,
          groupId: sg.id,
          senderId: 'asaka_ziyo_admin',
          senderDisplayName: 'ASAKA ZIYO Maʼmuriyati',
          senderUsername: 'asaka_ziyo_official',
          senderAvatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
          senderRole: 'owner',
          senderBadge: 'Rasmiy',
          isAnonymousAdmin: true,
          realSenderId: 'asaka_ziyo_admin',
          realSenderName: 'ASAKA ZIYO Maʼmuriyati',
          text: sg.welcomeText,
          attachments: [],
          reactions: { '🤲': ['asaka_ziyo_admin'] },
          readBy: ['asaka_ziyo_admin'],
          pinned: true,
          moderationStatus: 'approved',
          createdAt: t,
          deleted: false,
        });
      }
      changed = true;
    }

    if (this.store.stories.length === 0) {
      const expires = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
      this.store.stories.push({
        id: 'story_welcome_official',
        authorId: 'asaka_ziyo_admin',
        authorDisplayName: 'ASAKA ZIYO Maʼmuriyati',
        authorAvatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
        isAdminStory: true,
        officialLabel: 'Rasmiy',
        mediaType: 'text',
        text: 'Assalomu alaykum! ASAKA ZIYO Hamjamiyati ishga tushdi. Guruhlarda muloqot qiling, tadbirlarga yoziling va foydali bilimlarni ulashing!',
        bgGradient: 'linear-gradient(135deg, #064E3B 0%, #0D3A2D 55%, #8A6A2C 100%)',
        linkUrl: '/community',
        linkLabel: 'Hamjamiyatga oʻtish',
        privacy: 'all',
        createdAt: t,
        expiresAt: expires,
        archived: false,
        views: [],
        reactions: [],
        replies: [],
      });
      changed = true;
    }

    if (this.store.events.length === 0) {
      const start = new Date(Date.now() + 48 * 60 * 60 * 1000);
      start.setMinutes(0, 0, 0);
      const end = new Date(start.getTime() + 90 * 60 * 1000);
      this.store.events.push({
        id: 'evt_welcome_suhbat',
        title: 'ASAKA ZIYO — Ilm va Maʼrifat Onlayn Suhbat',
        description: 'Hifz rejasi, kundalik odob-axloq va hamjamiyat savollariga bagʻishlangan jonli uchrashuv.',
        category: 'online_qa',
        mode: 'online',
        locationOrLink: 'ASAKA ZIYO Hamjamiyat jonli efiri',
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        speakerName: 'ASAKA ZIYO Tahririyati',
        rsvpUserIds: [],
        reminderUserIds: [],
        createdBy: 'asaka_ziyo_admin',
        createdByName: 'ASAKA ZIYO Maʼmuriyati',
        createdAt: t,
        updatedAt: t,
        status: 'upcoming',
      });
      changed = true;
    }

    if (changed) {
      this.persist();
    }
  }

  // ---------------------------------------------------------------------------
  // SSE REAL-TIME STREAMING & PRESENCE
  // ---------------------------------------------------------------------------
  public registerSseClient(identity: CommunityIdentity, res: Response): string {
    const clientId = uid('sse');
    this.ensureProfile(identity);
    this.touchPresence(identity.userId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.sseClients.set(clientId, {
      id: clientId,
      userId: identity.userId,
      isStaffAdmin: identity.isStaffAdmin,
      res,
      connectedAt: Date.now(),
    });

    this.sendSseRaw(res, 'connected', {
      clientId,
      onlineUserIds: this.getOnlineUserIds(),
      serverTimeUtc: nowIso(),
    });

    this.broadcast('presence', {
      userId: identity.userId,
      online: true,
      onlineUserIds: this.getOnlineUserIds(),
    });

    const keepAlive = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    res.on('close', () => {
      clearInterval(keepAlive);
      this.sseClients.delete(clientId);
      this.broadcast('presence', {
        userId: identity.userId,
        online: this.isUserOnline(identity.userId),
        onlineUserIds: this.getOnlineUserIds(),
      });
    });

    return clientId;
  }

  private sendSseRaw(res: Response, event: string, payload: unknown): void {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // ignore closed socket
    }
  }

  private broadcast(
    event: string,
    payload: unknown,
    filter?: (client: SseClient) => boolean
  ): void {
    for (const client of this.sseClients.values()) {
      if (filter && !filter(client)) continue;
      this.sendSseRaw(client.res, event, payload);
    }
  }

  public touchPresence(userId: string): void {
    this.onlineHeartbeat.set(userId, Date.now());
    const p = this.store.profiles[userId];
    if (p) {
      p.lastSeenAt = nowIso();
    }
  }

  public isUserOnline(userId: string): boolean {
    const profile = this.store.profiles[userId];
    if (profile && !profile.showOnlineStatus) return false;
    for (const c of this.sseClients.values()) {
      if (c.userId === userId) return true;
    }
    const last = this.onlineHeartbeat.get(userId) || 0;
    return Date.now() - last < 90_000;
  }

  public getOnlineUserIds(): string[] {
    const active = new Set<string>();
    for (const c of this.sseClients.values()) {
      const p = this.store.profiles[c.userId];
      if (!p || p.showOnlineStatus) active.add(c.userId);
    }
    const cutoff = Date.now() - 90_000;
    for (const [userId, ts] of this.onlineHeartbeat.entries()) {
      if (ts >= cutoff) {
        const p = this.store.profiles[userId];
        if (!p || p.showOnlineStatus) active.add(userId);
      }
    }
    return Array.from(active);
  }

  // ---------------------------------------------------------------------------
  // PROFILES, PRIVACY, FOLLOW, BLOCK
  // ---------------------------------------------------------------------------
  public ensureProfile(identity: CommunityIdentity): CommunityProfile {
    const t = nowIso();
    const existing = this.store.profiles[identity.userId];
    const staffRole = identity.isStaffAdmin ? mapStaffRoleToCommunityRole(identity.staffRole) : 'member';

    if (existing) {
      let updated = false;
      if (identity.displayName && identity.displayName !== 'Mehmon' && existing.displayName !== identity.displayName) {
        existing.displayName = sanitizeText(identity.displayName, 80);
        updated = true;
      }
      if (identity.avatarUrl && !existing.avatarUrl) {
        existing.avatarUrl = identity.avatarUrl;
        updated = true;
      }
      if (identity.isStaffAdmin && !existing.isVerifiedStaff) {
        existing.isVerifiedStaff = true;
        if (existing.communityRole === 'member') existing.communityRole = staffRole;
        if (!existing.badges.includes('tasdiqlangan_xodim')) existing.badges.push('tasdiqlangan_xodim');
        updated = true;
      }
      existing.lastSeenAt = t;
      if (updated) {
        existing.updatedAt = t;
        this.persist();
      }
      return existing;
    }

    const baseBadges = ['yangi_azo'];
    if (identity.isStaffAdmin) {
      baseBadges.push('tasdiqlangan_xodim');
      if (staffRole === 'moderator' || staffRole === 'admin' || staffRole === 'super_admin') {
        baseBadges.push('moderator');
      }
    }

    const profile: CommunityProfile = {
      userId: identity.userId,
      displayName: sanitizeText(identity.displayName || 'ASAKA ZIYO Aʼzosi', 80),
      username: sanitizeText(identity.username || identity.userId.slice(0, 20), 40).replace(/[^a-zA-Z0-9_.-]/g, '_'),
      avatarUrl: identity.avatarUrl,
      bio: '',
      city: 'Asaka',
      communityRole: staffRole,
      isVerifiedStaff: Boolean(identity.isStaffAdmin),
      badges: baseBadges,
      pointsTotal: 0,
      messagesCount: 0,
      helpfulRepliesCount: 0,
      storiesCount: 0,
      eventsAttendedCount: 0,
      followers: [],
      following: [],
      blockedUserIds: [],
      whoCanDm: 'everyone',
      showOnlineStatus: true,
      hideFromLeaderboard: false,
      notificationPrefs: {
        mentions: true,
        replies: true,
        directMessages: true,
        announcements: true,
        events: true,
        stories: true,
        moderation: true,
      },
      banned: false,
      lastSeenAt: t,
      joinedAt: t,
      updatedAt: t,
    };

    this.store.profiles[identity.userId] = profile;

    // Auto-join general public groups for seamless onboarding
    for (const grp of this.store.groups) {
      if ((grp.type === 'general' || grp.type === 'announcement') && !grp.memberIds.includes(identity.userId)) {
        grp.memberIds.push(identity.userId);
        grp.members[identity.userId] = {
          userId: identity.userId,
          role: staffRole,
          joinedAt: t,
        };
      }
    }

    this.persist();
    void this.mirrorToFirestore('community_profiles', profile.userId, profile);
    return profile;
  }

  public updateMyProfile(
    identity: CommunityIdentity,
    patch: Partial<{
      displayName: string;
      bio: string;
      city: string;
      whoCanDm: DmPrivacySetting;
      showOnlineStatus: boolean;
      hideFromLeaderboard: boolean;
      notificationPrefs: Partial<CommunityProfile['notificationPrefs']>;
    }>
  ): CommunityProfile {
    const profile = this.ensureProfile(identity);
    if (typeof patch.displayName === 'string' && patch.displayName.trim().length >= 2) {
      profile.displayName = sanitizeText(patch.displayName, 80);
    }
    if (typeof patch.bio === 'string') {
      profile.bio = sanitizeText(patch.bio, 300);
    }
    if (typeof patch.city === 'string') {
      profile.city = sanitizeText(patch.city, 80);
    }
    if (patch.whoCanDm && ['everyone', 'followers', 'nobody'].includes(patch.whoCanDm)) {
      profile.whoCanDm = patch.whoCanDm;
    }
    if (typeof patch.showOnlineStatus === 'boolean') {
      profile.showOnlineStatus = patch.showOnlineStatus;
    }
    if (typeof patch.hideFromLeaderboard === 'boolean') {
      profile.hideFromLeaderboard = patch.hideFromLeaderboard;
    }
    if (patch.notificationPrefs && typeof patch.notificationPrefs === 'object') {
      profile.notificationPrefs = {
        ...profile.notificationPrefs,
        ...patch.notificationPrefs,
      };
    }
    profile.updatedAt = nowIso();
    this.persist();
    void this.mirrorToFirestore('community_profiles', profile.userId, profile);
    return profile;
  }

  public listDirectoryProfiles(viewerId: string, search = ''): Array<CommunityProfile & { isOnline: boolean }> {
    const q = search.trim().toLowerCase();
    const viewer = this.store.profiles[viewerId];
    return Object.values(this.store.profiles)
      .filter((p) => !p.banned)
      .filter((p) => !viewer?.blockedUserIds.includes(p.userId))
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.pointsTotal - a.pointsTotal || b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, 120)
      .map((p) => ({
        ...p,
        isOnline: this.isUserOnline(p.userId),
      }));
  }

  public toggleFollow(identity: CommunityIdentity, targetUserId: string): { following: boolean; followersCount: number } {
    const me = this.ensureProfile(identity);
    const target = this.store.profiles[targetUserId];
    if (!target || target.userId === me.userId) {
      throw new Error('Foydalanuvchi topilmadi.');
    }
    const already = me.following.includes(targetUserId);
    if (already) {
      me.following = me.following.filter((id) => id !== targetUserId);
      target.followers = target.followers.filter((id) => id !== me.userId);
    } else {
      if (target.blockedUserIds.includes(me.userId)) {
        throw new Error('Bu foydalanuvchiga obuna boʻlish imkoni yoʻq.');
      }
      me.following.push(targetUserId);
      if (!target.followers.includes(me.userId)) target.followers.push(me.userId);
    }
    me.updatedAt = nowIso();
    target.updatedAt = nowIso();
    this.persist();
    return { following: !already, followersCount: target.followers.length };
  }

  public toggleBlockUser(identity: CommunityIdentity, targetUserId: string): { blocked: boolean } {
    const me = this.ensureProfile(identity);
    if (targetUserId === me.userId || targetUserId === 'asaka_ziyo_admin') {
      throw new Error('Ushbu foydalanuvchini bloklab boʻlmaydi.');
    }
    const already = me.blockedUserIds.includes(targetUserId);
    if (already) {
      me.blockedUserIds = me.blockedUserIds.filter((id) => id !== targetUserId);
    } else {
      me.blockedUserIds.push(targetUserId);
      me.following = me.following.filter((id) => id !== targetUserId);
    }
    me.updatedAt = nowIso();
    this.persist();
    return { blocked: !already };
  }

  // ---------------------------------------------------------------------------
  // GROUPS & DIRECT MESSAGES
  // ---------------------------------------------------------------------------
  public listGroupsForUser(identity: CommunityIdentity): CommunityGroup[] {
    const me = this.ensureProfile(identity);
    return this.store.groups
      .filter((g) => !g.archived)
      .filter((g) => {
        if (g.type === 'dm') {
          return Array.isArray(g.dmParticipantIds) && g.dmParticipantIds.includes(me.userId);
        }
        if (g.type === 'admin_service') {
          return identity.isStaffAdmin || g.memberIds.includes(me.userId);
        }
        if (g.type === 'closed') {
          return identity.isStaffAdmin || g.memberIds.includes(me.userId);
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
        return String(b.lastMessageAt || b.createdAt).localeCompare(String(a.lastMessageAt || a.createdAt));
      });
  }

  public joinGroup(identity: CommunityIdentity, groupId: string): CommunityGroup {
    const me = this.ensureProfile(identity);
    if (me.banned) throw new Error('Akkauntingiz hamjamiyatda cheklangan.');
    const group = this.store.groups.find((g) => g.id === groupId && !g.archived);
    if (!group) throw new Error('Guruh topilmadi.');
    if ((group.type === 'closed' || group.type === 'admin_service' || group.type === 'dm') && !identity.isStaffAdmin) {
      throw new Error('Bu yopiq guruhga faqat admin taklifi bilan qoʻshilish mumkin.');
    }
    if (!group.memberIds.includes(me.userId)) {
      group.memberIds.push(me.userId);
      group.members[me.userId] = {
        userId: me.userId,
        role: identity.isStaffAdmin ? mapStaffRoleToCommunityRole(identity.staffRole) : 'member',
        joinedAt: nowIso(),
      };
      group.updatedAt = nowIso();
      this.persist();
      void this.mirrorToFirestore('community_groups', group.id, group);
    }
    return group;
  }

  public leaveGroup(identity: CommunityIdentity, groupId: string): { ok: boolean } {
    const group = this.store.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Guruh topilmadi.');
    if (group.type === 'general' && group.id === 'grp_umumiy') {
      throw new Error('Asosiy umumiy guruhdan chiqib boʻlmaydi.');
    }
    group.memberIds = group.memberIds.filter((id) => id !== identity.userId);
    delete group.members[identity.userId];
    group.updatedAt = nowIso();
    this.persist();
    return { ok: true };
  }

  public openOrCreateDm(identity: CommunityIdentity, targetUserId: string): CommunityGroup {
    const me = this.ensureProfile(identity);
    if (me.banned) throw new Error('Akkauntingiz cheklangan.');
    if (targetUserId === me.userId) throw new Error('Oʻzingiz bilan DM ochib boʻlmaydi.');
    const target = this.store.profiles[targetUserId];
    if (!target) throw new Error('Foydalanuvchi topilmadi.');

    if (!identity.isStaffAdmin) {
      if (target.blockedUserIds.includes(me.userId) || me.blockedUserIds.includes(target.userId)) {
        throw new Error('Bloklash sabab shaxsiy xabar yuborib boʻlmaydi.');
      }
      if (target.whoCanDm === 'nobody') {
        throw new Error('Bu foydalanuvchi shaxsiy xabarlarni qabul qilishni oʻchirib qoʻygan.');
      }
      if (target.whoCanDm === 'followers' && !target.following.includes(me.userId) && !target.followers.includes(me.userId)) {
        throw new Error('Bu foydalanuvchiga faqat obunachilar shaxsiy xabar yoza oladi.');
      }
    }

    const pair = [me.userId, target.userId].sort();
    const existing = this.store.groups.find(
      (g) =>
        g.type === 'dm' &&
        Array.isArray(g.dmParticipantIds) &&
        g.dmParticipantIds.length === 2 &&
        g.dmParticipantIds[0] === pair[0] &&
        g.dmParticipantIds[1] === pair[1]
    );
    if (existing) return existing;

    const t = nowIso();
    const dm: CommunityGroup = {
      id: uid('dm'),
      slug: `dm-${pair[0].slice(0, 8)}-${pair[1].slice(0, 8)}`,
      title: `${me.displayName} ↔ ${target.displayName}`,
      description: 'Shaxsiy suhbat (DM)',
      type: 'dm',
      isOfficial: false,
      isReadOnlyForMembers: false,
      allowAnonymousAdmin: false,
      aiModerationEnabled: false,
      rules: [],
      dmParticipantIds: pair,
      memberIds: pair,
      members: {
        [me.userId]: { userId: me.userId, role: 'member', joinedAt: t },
        [target.userId]: { userId: target.userId, role: 'member', joinedAt: t },
      },
      messageCount: 0,
      lastMessageAt: t,
      createdBy: me.userId,
      createdAt: t,
      updatedAt: t,
    };
    this.store.groups.unshift(dm);
    this.persist();
    void this.mirrorToFirestore('community_groups', dm.id, dm);
    return dm;
  }

  // ---------------------------------------------------------------------------
  // MESSAGES: ANONYMOUS ADMIN SANITIZATION, CRUD, SEARCH, PAGINATION, AI MOD
  // ---------------------------------------------------------------------------
  public sanitizeMessageForViewer(msg: ChatMessage, viewerIsStaffAdmin: boolean): ChatMessage {
    if (!msg.isAnonymousAdmin) {
      const { realSenderId: _r1, realSenderName: _r2, ...rest } = msg;
      return rest;
    }
    if (viewerIsStaffAdmin) {
      return { ...msg };
    }
    // Non-admin clients MUST NEVER see realSenderId or realSenderName!
    const { realSenderId: _hiddenId, realSenderName: _hiddenName, ...safe } = msg;
    return {
      ...safe,
      senderId: 'asaka_ziyo_admin',
      senderDisplayName: 'ASAKA ZIYO Maʼmuriyati',
      senderUsername: 'asaka_ziyo_official',
      senderAvatarUrl: '/images/asaka-ziyo-logo-seal.jpg',
      senderBadge: 'Rasmiy Maʼmuriyat',
    };
  }

  public listMessages(
    identity: CommunityIdentity,
    groupId: string,
    opts: { beforeId?: string; limit?: number; search?: string } = {}
  ): { items: ChatMessage[]; hasMore: boolean; pinnedMessage: ChatMessage | null } {
    const me = this.ensureProfile(identity);
    const group = this.store.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Guruh topilmadi.');

    if (group.type === 'dm' && !group.dmParticipantIds?.includes(me.userId) && !identity.isStaffAdmin) {
      throw new Error('Ushbu shaxsiy suhbatga kirish huquqingiz yoʻq.');
    }

    const limit = Math.min(80, Math.max(10, Number(opts.limit) || 40));
    const q = (opts.search || '').trim().toLowerCase();

    let list = this.store.messages.filter((m) => {
      if (m.groupId !== groupId) return false;
      if (m.deleted && !identity.isStaffAdmin) return false;
      if (m.moderationStatus === 'quarantined' && !identity.isStaffAdmin && m.senderId !== me.userId && m.realSenderId !== me.userId) {
        return false;
      }
      if (q) {
        const matchText = m.text.toLowerCase().includes(q);
        const matchName = m.senderDisplayName.toLowerCase().includes(q);
        if (!matchText && !matchName) return false;
      }
      return true;
    });

    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let endIdx = list.length;
    if (opts.beforeId) {
      const idx = list.findIndex((m) => m.id === opts.beforeId);
      if (idx >= 0) endIdx = idx;
    }

    const startIdx = Math.max(0, endIdx - limit);
    const slice = list.slice(startIdx, endIdx).map((m) => this.sanitizeMessageForViewer(m, identity.isStaffAdmin));

    const pinnedRaw = group.pinnedMessageId
      ? this.store.messages.find((m) => m.id === group.pinnedMessageId && !m.deleted)
      : null;

    return {
      items: slice,
      hasMore: startIdx > 0,
      pinnedMessage: pinnedRaw ? this.sanitizeMessageForViewer(pinnedRaw, identity.isStaffAdmin) : null,
    };
  }

  public async sendMessage(
    identity: CommunityIdentity,
    groupId: string,
    payload: {
      text?: string;
      attachments?: ChatAttachment[];
      replyToMessageId?: string;
      forwardFromMessageId?: string;
      asAnonymousAdmin?: boolean;
      clientMessageId?: string;
    }
  ): Promise<{
    message: ChatMessage;
    aiWarning?: string;
    aiReplyMessage?: ChatMessage;
    pointsAwarded: number;
  }> {
    const me = this.ensureProfile(identity);
    this.touchPresence(me.userId);

    if (me.banned) {
      throw new Error('Akkauntingiz hamjamiyatda cheklangan. Administratorga murojaat qiling.');
    }
    if (me.mutedUntil && new Date(me.mutedUntil).getTime() > Date.now()) {
      throw new Error(`Siz vaqtincha yozishdan cheklangansiz (${me.muteReason || 'qoidabuzarlik'}).`);
    }

    const group = this.store.groups.find((g) => g.id === groupId && !g.archived);
    if (!group) throw new Error('Guruh topilmadi.');

    // Auto-join open/public groups when user posts
    if (!group.memberIds.includes(me.userId)) {
      if (group.type === 'dm' || group.type === 'closed' || group.type === 'admin_service') {
        if (!identity.isStaffAdmin) throw new Error('Siz bu guruh aʼzosi emassiz.');
      }
      group.memberIds.push(me.userId);
      group.members[me.userId] = {
        userId: me.userId,
        role: identity.isStaffAdmin ? mapStaffRoleToCommunityRole(identity.staffRole) : 'member',
        joinedAt: nowIso(),
      };
    }

    const memberRec = group.members[me.userId];
    if (memberRec?.mutedUntil && new Date(memberRec.mutedUntil).getTime() > Date.now()) {
      throw new Error('Ushbu guruhda sizga yozish vaqtincha cheklangan.');
    }

    if (group.isReadOnlyForMembers && !identity.isStaffAdmin) {
      throw new Error('Bu rasmiy eʼlonlar kanali — faqat maʼmuriyat xabar joylashi mumkin.');
    }

    // Idempotency check
    const clientMsgId = sanitizeText(payload.clientMessageId || '', 80);
    if (clientMsgId) {
      const existing = this.store.messages.find(
        (m) => m.groupId === groupId && m.clientMessageId === clientMsgId && (m.senderId === me.userId || m.realSenderId === me.userId)
      );
      if (existing) {
        return {
          message: this.sanitizeMessageForViewer(existing, identity.isStaffAdmin),
          pointsAwarded: 0,
        };
      }
    }

    let text = sanitizeText(payload.text || '', 2500);
    const attachments: ChatAttachment[] = Array.isArray(payload.attachments)
      ? payload.attachments
          .filter((a) => a && typeof a.url === 'string' && a.url.trim().length > 0)
          .slice(0, 5)
          .map((a) => ({
            id: uid('att'),
            kind: ['image', 'video', 'audio', 'voice', 'document', 'link'].includes(a.kind) ? a.kind : 'link',
            url: sanitizeText(a.url, 1000),
            title: sanitizeText(a.title || '', 160) || undefined,
            mimeType: sanitizeText(a.mimeType || '', 80) || undefined,
            sizeBytes: Number.isFinite(Number(a.sizeBytes)) ? Number(a.sizeBytes) : undefined,
            durationSec: Number.isFinite(Number(a.durationSec)) ? Number(a.durationSec) : undefined,
          }))
      : [];

    // Forward reference
    let forwardedFrom: ChatMessage['forwardedFrom'] = null;
    if (payload.forwardFromMessageId) {
      const orig = this.store.messages.find((m) => m.id === payload.forwardFromMessageId && !m.deleted);
      if (orig) {
        const origGroup = this.store.groups.find((g) => g.id === orig.groupId);
        forwardedFrom = {
          originalMessageId: orig.id,
          originalGroupTitle: origGroup?.title || 'ASAKA ZIYO',
          originalSenderDisplayName: orig.isAnonymousAdmin ? 'ASAKA ZIYO Maʼmuriyati' : orig.senderDisplayName,
        };
        if (!text) text = orig.text;
      }
    }

    if (!text && attachments.length === 0) {
      throw new Error('Xabar matni yoki fayl biriktirilishi shart.');
    }

    // Reply reference
    let replyTo: ChatMessage['replyTo'] = null;
    let repliedMessage: ChatMessage | undefined;
    if (payload.replyToMessageId) {
      repliedMessage = this.store.messages.find((m) => m.id === payload.replyToMessageId && m.groupId === groupId && !m.deleted);
      if (repliedMessage) {
        replyTo = {
          messageId: repliedMessage.id,
          senderDisplayName: repliedMessage.isAnonymousAdmin ? 'ASAKA ZIYO Maʼmuriyati' : repliedMessage.senderDisplayName,
          snippet: repliedMessage.text.slice(0, 110),
        };
      }
    }

    // Anonymous Admin Messaging — strictly verified server-side!
    const useAnonymousAdmin = Boolean(payload.asAnonymousAdmin);
    if (useAnonymousAdmin && !identity.isStaffAdmin) {
      throw new Error('Faqat vakolatli ASAKA ZIYO adminlari maʼmuriyat nomidan anonim xabar yuborishi mumkin.');
    }

    // AI Moderator evaluation (skip for official staff/anonymous admin messages and DMs)
    let moderationStatus: ChatMessage['moderationStatus'] = 'approved';
    let aiFlagLevel: ChatMessage['aiFlagLevel'] = 0;
    let aiFlagReason: string | undefined;
    let aiFlagCategory: string | undefined;
    let aiWarning: string | undefined;

    if (group.aiModerationEnabled && !identity.isStaffAdmin && group.type !== 'dm') {
      const fiveMinAgo = Date.now() - 5 * 60 * 1000;
      const recentUserMessages = this.store.messages
        .filter(
          (m) =>
            m.senderId === me.userId &&
            new Date(m.createdAt).getTime() >= fiveMinAgo &&
            !m.deleted
        )
        .map((m) => m.text);

      const verdict = await evaluateCommunityMessageWithAI({
        text,
        recentUserMessages,
        config: this.store.aiModerator,
      });

      if (verdict.flagged) {
        aiFlagLevel = verdict.level;
        aiFlagReason = verdict.reasonUz;
        aiFlagCategory = verdict.category;
        aiWarning = verdict.userWarningUz;

        if (verdict.shouldQuarantine) {
          moderationStatus = 'quarantined';
        } else {
          moderationStatus = 'warned';
        }

        // Notify user with explicit AI warning
        this.pushNotification({
          userId: me.userId,
          type: 'moderation',
          title: `${this.store.aiModerator.displayName} — Ogohlantirish`,
          body: verdict.userWarningUz || verdict.reasonUz,
          linkGroupId: groupId,
        });

        // Level 2, 3, 4: Create moderator queue report (NEVER permanently auto-ban!)
        if (verdict.notifyModerators) {
          const rep: CommunityReport = {
            id: uid('rep'),
            targetType: 'message',
            targetId: 'pending',
            groupId,
            targetPreview: text.slice(0, 180),
            targetAuthorId: me.userId,
            reporterId: 'ai_moderator',
            reporterName: this.store.aiModerator.displayName,
            reason: verdict.category,
            details: verdict.recommendRestriction
              ? `${verdict.reasonUz} [AI tavsiyasi: foydalanuvchini tekshirib cheklov qarorini inson-moderator tasdiqlasin]`
              : verdict.reasonUz,
            source: 'ai_moderator',
            aiLevel: verdict.level > 0 ? (verdict.level as 1 | 2 | 3 | 4) : 2,
            status: 'open',
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };
          this.store.reports.unshift(rep);
        }
      }
    }

    const t = nowIso();
    const message: ChatMessage = {
      id: uid('msg'),
      groupId,
      clientMessageId: clientMsgId || undefined,
      senderId: useAnonymousAdmin ? 'asaka_ziyo_admin' : me.userId,
      senderDisplayName: useAnonymousAdmin ? 'ASAKA ZIYO Maʼmuriyati' : me.displayName,
      senderUsername: useAnonymousAdmin ? 'asaka_ziyo_official' : me.username,
      senderAvatarUrl: useAnonymousAdmin ? '/images/asaka-ziyo-logo-seal.jpg' : me.avatarUrl,
      senderRole: useAnonymousAdmin ? 'admin' : me.communityRole,
      senderBadge: useAnonymousAdmin
        ? 'Rasmiy Maʼmuriyat'
        : me.isVerifiedStaff
        ? 'Tasdiqlangan xodim'
        : undefined,
      isAnonymousAdmin: useAnonymousAdmin,
      realSenderId: me.userId,
      realSenderName: me.displayName,
      text,
      attachments,
      replyTo,
      forwardedFrom,
      reactions: {},
      readBy: [me.userId],
      pinned: false,
      moderationStatus,
      aiFlagLevel,
      aiFlagReason,
      aiFlagCategory,
      createdAt: t,
      editedAt: null,
      deleted: false,
    };

    // Link AI report targetId if created above
    if (aiFlagLevel && aiFlagLevel >= 2 && this.store.reports[0]?.targetId === 'pending') {
      this.store.reports[0].targetId = message.id;
    }

    this.store.messages.push(message);
    group.messageCount += 1;
    if (moderationStatus !== 'quarantined') {
      group.lastMessagePreview = `${message.senderDisplayName}: ${text || '[Media]'}`.slice(0, 120);
      group.lastMessageAt = t;
    }
    group.updatedAt = t;

    // Audit log for Anonymous Admin Messaging
    if (useAnonymousAdmin) {
      this.appendAuditLog({
        actorId: me.userId,
        actorName: me.displayName,
        actorRole: identity.staffRole || me.communityRole,
        action: 'anonymous_admin_message_sent',
        targetType: 'message',
        targetId: message.id,
        details: {
          groupId,
          groupTitle: group.title,
          realSenderId: me.userId,
          realSenderName: me.displayName,
          preview: text.slice(0, 120),
        },
      });
    }

    // Award activity points (only if clean & non-DM & anti-spam passes)
    let pointsAwarded = 0;
    if (moderationStatus === 'approved' && group.type !== 'dm') {
      me.messagesCount += 1;
      const isHelpfulReply = Boolean(repliedMessage && repliedMessage.realSenderId !== me.userId && text.length >= 20);
      if (isHelpfulReply) me.helpfulRepliesCount += 1;
      pointsAwarded = this.awardPoints(
        me,
        isHelpfulReply ? 'helpful_reply' : 'message',
        isHelpfulReply ? 'Foydali javob yozildi' : 'Hamjamiyatda faol xabar',
        message.id,
        text.length
      );
      this.evaluateAutoBadges(me);
    }

    // Notify replied user or DM recipient
    if (repliedMessage && repliedMessage.realSenderId && repliedMessage.realSenderId !== me.userId) {
      this.pushNotification({
        userId: repliedMessage.realSenderId,
        type: 'reply',
        title: `${message.senderDisplayName} xabaringizga javob berdi`,
        body: text.slice(0, 140),
        linkGroupId: groupId,
      });
    } else if (group.type === 'dm' && group.dmParticipantIds) {
      const peerId = group.dmParticipantIds.find((id) => id !== me.userId);
      if (peerId) {
        this.pushNotification({
          userId: peerId,
          type: 'dm',
          title: `${me.displayName} sizga shaxsiy xabar yozdi`,
          body: text.slice(0, 140),
          linkGroupId: groupId,
        });
      }
    }

    // Optional AI Moderator Q&A response when explicitly mentioned with @AI or @moderator
    let aiReplyMessage: ChatMessage | undefined;
    if (
      moderationStatus === 'approved' &&
      group.aiModerationEnabled &&
      this.store.aiModerator.enabled &&
      this.store.aiModerator.allowAutoAnswerQuestions &&
      /@(ai|moderator)\b/i.test(text)
    ) {
      const answerText = await answerCommunityQuestionWithAI({
        question: text,
        groupTitle: group.title,
        config: this.store.aiModerator,
      });
      const aiMsg: ChatMessage = {
        id: uid('msg_ai'),
        groupId,
        senderId: 'asaka_ziyo_ai_moderator',
        senderDisplayName: `${this.store.aiModerator.displayName} (AI)`,
        senderUsername: 'ai_moderator',
        senderRole: 'ai_moderator',
        senderBadge: 'Sunʼiy Intellekt · AI',
        isAnonymousAdmin: false,
        isAiModerator: true,
        text: answerText,
        attachments: [],
        replyTo: {
          messageId: message.id,
          senderDisplayName: message.senderDisplayName,
          snippet: text.slice(0, 100),
        },
        reactions: {},
        readBy: [],
        pinned: false,
        moderationStatus: 'approved',
        createdAt: nowIso(),
        deleted: false,
      };
      this.store.messages.push(aiMsg);
      group.messageCount += 1;
      group.lastMessagePreview = `AI Moderator: ${answerText.slice(0, 100)}`;
      group.lastMessageAt = aiMsg.createdAt;
      aiReplyMessage = aiMsg;
    }

    this.persist();
    void this.mirrorToFirestore('community_messages', message.id, message);

    // Real-time SSE broadcast (sanitizing anonymous admin per client!)
    for (const client of this.sseClients.values()) {
      if (group.type === 'dm' && !group.dmParticipantIds?.includes(client.userId) && !client.isStaffAdmin) {
        continue;
      }
      if (
        moderationStatus === 'quarantined' &&
        !client.isStaffAdmin &&
        client.userId !== me.userId
      ) {
        continue;
      }
      this.sendSseRaw(client.res, 'message', {
        groupId,
        message: this.sanitizeMessageForViewer(message, client.isStaffAdmin),
      });
      if (aiReplyMessage) {
        this.sendSseRaw(client.res, 'message', {
          groupId,
          message: aiReplyMessage,
        });
      }
    }

    return {
      message: this.sanitizeMessageForViewer(message, identity.isStaffAdmin),
      aiWarning,
      aiReplyMessage,
      pointsAwarded,
    };
  }

  public editMessage(identity: CommunityIdentity, messageId: string, newText: string): ChatMessage {
    const msg = this.store.messages.find((m) => m.id === messageId && !m.deleted);
    if (!msg) throw new Error('Xabar topilmadi.');
    const isOwner = msg.realSenderId === identity.userId || msg.senderId === identity.userId;
    if (!isOwner && !identity.isStaffAdmin) {
      throw new Error('Faqat oʻz xabaringizni tahrirlashingiz mumkin.');
    }
    const clean = sanitizeText(newText, 2500);
    if (!clean) throw new Error('Xabar matni boʻsh boʻlishi mumkin emas.');

    msg.text = clean;
    msg.editedAt = nowIso(); // Separate edit timestamp preserved!
    this.persist();

    for (const client of this.sseClients.values()) {
      this.sendSseRaw(client.res, 'message_updated', {
        groupId: msg.groupId,
        message: this.sanitizeMessageForViewer(msg, client.isStaffAdmin),
      });
    }
    return this.sanitizeMessageForViewer(msg, identity.isStaffAdmin);
  }

  public deleteMessage(identity: CommunityIdentity, messageId: string): { ok: boolean } {
    const msg = this.store.messages.find((m) => m.id === messageId);
    if (!msg) throw new Error('Xabar topilmadi.');
    const isOwner = msg.realSenderId === identity.userId || msg.senderId === identity.userId;
    if (!isOwner && !identity.isStaffAdmin) {
      throw new Error('Bu xabarni oʻchirish huquqingiz yoʻq.');
    }
    msg.deleted = true;
    msg.deletedAt = nowIso();
    msg.deletedBy = identity.userId;
    msg.moderationStatus = 'deleted';
    this.persist();

    this.broadcast('message_deleted', { groupId: msg.groupId, messageId: msg.id });
    return { ok: true };
  }

  public toggleReaction(identity: CommunityIdentity, messageId: string, emoji: string): ChatMessage {
    const me = this.ensureProfile(identity);
    const msg = this.store.messages.find((m) => m.id === messageId && !m.deleted);
    if (!msg) throw new Error('Xabar topilmadi.');
    const cleanEmoji = sanitizeText(emoji, 12);
    if (!cleanEmoji) throw new Error('Reaksiya tanlanmadi.');

    if (!msg.reactions[cleanEmoji]) msg.reactions[cleanEmoji] = [];
    const list = msg.reactions[cleanEmoji];
    const idx = list.indexOf(me.userId);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (list.length === 0) delete msg.reactions[cleanEmoji];
    } else {
      list.push(me.userId);
      // Anti-self-vote: never award points when reacting to own message!
      if (msg.realSenderId && msg.realSenderId !== me.userId && msg.realSenderId !== 'asaka_ziyo_admin') {
        const author = this.store.profiles[msg.realSenderId];
        if (author) {
          this.awardPoints(author, 'reaction_received', 'Xabarga foydali reaksiya olindi', `${msg.id}:${me.userId}`, 20);
          this.evaluateAutoBadges(author);
        }
      }
    }

    this.persist();
    for (const client of this.sseClients.values()) {
      this.sendSseRaw(client.res, 'message_updated', {
        groupId: msg.groupId,
        message: this.sanitizeMessageForViewer(msg, client.isStaffAdmin),
      });
    }
    return this.sanitizeMessageForViewer(msg, identity.isStaffAdmin);
  }

  public togglePinMessage(identity: CommunityIdentity, groupId: string, messageId: string): { pinnedMessageId: string | null } {
    if (!identity.isStaffAdmin) {
      throw new Error('Xabarni mahkamlash (pin) faqat moderator va adminlarga ruxsat etilgan.');
    }
    const group = this.store.groups.find((g) => g.id === groupId);
    const msg = this.store.messages.find((m) => m.id === messageId && m.groupId === groupId && !m.deleted);
    if (!group || !msg) throw new Error('Guruh yoki xabar topilmadi.');

    if (group.pinnedMessageId === messageId) {
      group.pinnedMessageId = null;
      msg.pinned = false;
    } else {
      for (const m of this.store.messages) {
        if (m.groupId === groupId && m.pinned) m.pinned = false;
      }
      group.pinnedMessageId = messageId;
      msg.pinned = true;
    }
    group.updatedAt = nowIso();
    this.persist();
    this.broadcast('pin_updated', { groupId, pinnedMessageId: group.pinnedMessageId });
    return { pinnedMessageId: group.pinnedMessageId };
  }

  public markGroupRead(identity: CommunityIdentity, groupId: string, lastMessageId?: string): { ok: boolean } {
    const group = this.store.groups.find((g) => g.id === groupId);
    if (!group) return { ok: false };
    const t = nowIso();
    if (group.members[identity.userId]) {
      group.members[identity.userId].lastReadMessageId = lastMessageId || null;
      group.members[identity.userId].lastReadAt = t;
    }
    const recent = this.store.messages.filter((m) => m.groupId === groupId).slice(-25);
    for (const m of recent) {
      if (!m.readBy.includes(identity.userId)) m.readBy.push(identity.userId);
    }
    this.persist();
    return { ok: true };
  }

  public broadcastTyping(identity: CommunityIdentity, groupId: string, isTyping: boolean): void {
    const me = this.ensureProfile(identity);
    this.touchPresence(me.userId);
    this.broadcast('typing', {
      groupId,
      userId: me.userId,
      displayName: me.displayName,
      isTyping,
    });
  }

  // ---------------------------------------------------------------------------
  // STORIES (ACTIVE, 24H AUTO-ARCHIVE, PRIVACY, VIEWS, REACTIONS, REPLIES)
  // ---------------------------------------------------------------------------
  private refreshStoryArchives(): void {
    const nowMs = Date.now();
    let changed = false;
    for (const st of this.store.stories) {
      if (!st.archived && !st.removed && new Date(st.expiresAt).getTime() <= nowMs) {
        st.archived = true;
        st.archivedAt = nowIso();
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  private canViewStory(story: CommunityStory, viewerId: string, viewerIsStaffAdmin: boolean): boolean {
    if (story.removed) return false;
    if (story.authorId === viewerId || viewerIsStaffAdmin) return true;
    if (story.isAdminStory) return true;
    if (story.privacy === 'self') return false;
    if (story.privacy === 'all') return true;
    if (story.privacy === 'selected') {
      return Array.isArray(story.allowedUserIds) && story.allowedUserIds.includes(viewerId);
    }
    if (story.privacy === 'followers') {
      const author = this.store.profiles[story.authorId];
      return Boolean(author?.followers.includes(viewerId) || author?.following.includes(viewerId));
    }
    return false;
  }

  public listStories(identity: CommunityIdentity): { active: CommunityStory[]; archived: CommunityStory[] } {
    this.refreshStoryArchives();
    const me = this.ensureProfile(identity);

    const active = this.store.stories
      .filter((s) => !s.archived && !s.removed && this.canViewStory(s, me.userId, identity.isStaffAdmin))
      .sort((a, b) => {
        if (a.isAdminStory !== b.isAdminStory) return a.isAdminStory ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    // User's own archive (expired stories preserved, never hard-deleted!)
    const archived = this.store.stories
      .filter((s) => s.archived && !s.removed && (s.authorId === me.userId || identity.isStaffAdmin))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { active, archived };
  }

  public createStory(
    identity: CommunityIdentity,
    payload: {
      mediaType: 'image' | 'video' | 'text';
      mediaUrl?: string;
      text?: string;
      bgGradient?: string;
      linkUrl?: string;
      linkLabel?: string;
      privacy?: StoryPrivacySetting;
      allowedUserIds?: string[];
      isAdminStory?: boolean;
      durationHours?: number;
    }
  ): CommunityStory {
    const me = this.ensureProfile(identity);
    if (me.banned) throw new Error('Akkauntingiz cheklangan.');

    const isAdminStory = Boolean(payload.isAdminStory);
    if (isAdminStory && !identity.isStaffAdmin) {
      throw new Error('Rasmiy Admin Story faqat vakolatli maʼmuriyat xodimlari tomonidan joylanadi.');
    }

    const mediaType = ['image', 'video', 'text'].includes(payload.mediaType) ? payload.mediaType : 'text';
    const text = sanitizeText(payload.text || '', 500);
    const mediaUrl = sanitizeText(payload.mediaUrl || '', 1000);
    if (mediaType === 'text' && !text) throw new Error('Story matni kiritilishi shart.');
    if ((mediaType === 'image' || mediaType === 'video') && !mediaUrl) {
      throw new Error('Rasm yoki video havolasi kiritilishi shart.');
    }

    const hours = isAdminStory
      ? Math.min(168, Math.max(1, Number(payload.durationHours) || 48))
      : 24;
    const t = nowIso();
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

    const story: CommunityStory = {
      id: uid('st'),
      authorId: isAdminStory ? 'asaka_ziyo_admin' : me.userId,
      authorDisplayName: isAdminStory ? 'ASAKA ZIYO Maʼmuriyati' : me.displayName,
      authorAvatarUrl: isAdminStory ? '/images/asaka-ziyo-logo-seal.jpg' : me.avatarUrl,
      isAdminStory,
      officialLabel: isAdminStory ? 'Rasmiy' : undefined,
      mediaType,
      mediaUrl: mediaUrl || undefined,
      text: text || undefined,
      bgGradient:
        sanitizeText(payload.bgGradient || '', 160) ||
        'linear-gradient(135deg, #064E3B 0%, #0F3B2E 55%, #C8A85E 100%)',
      linkUrl: sanitizeText(payload.linkUrl || '', 600) || undefined,
      linkLabel: sanitizeText(payload.linkLabel || '', 60) || undefined,
      privacy: isAdminStory
        ? 'all'
        : ['all', 'followers', 'selected', 'self'].includes(String(payload.privacy))
        ? (payload.privacy as StoryPrivacySetting)
        : 'all',
      allowedUserIds: Array.isArray(payload.allowedUserIds) ? payload.allowedUserIds.slice(0, 100) : undefined,
      createdAt: t,
      expiresAt,
      archived: false,
      views: [],
      reactions: [],
      replies: [],
    };

    this.store.stories.unshift(story);
    me.storiesCount += 1;
    this.awardPoints(me, 'story', 'Hamjamiyat Story joylandi', story.id, 20);
    this.evaluateAutoBadges(me);
    this.persist();
    void this.mirrorToFirestore('community_stories', story.id, story);

    this.broadcast('story_created', { story });
    return story;
  }

  public viewStory(identity: CommunityIdentity, storyId: string): CommunityStory {
    const me = this.ensureProfile(identity);
    const story = this.store.stories.find((s) => s.id === storyId && !s.removed);
    if (!story) throw new Error('Story topilmadi.');
    if (!this.canViewStory(story, me.userId, identity.isStaffAdmin)) {
      throw new Error('Bu Storyni koʻrish huquqingiz yoʻq.');
    }
    if (!story.views.some((v) => v.userId === me.userId)) {
      story.views.push({
        userId: me.userId,
        displayName: me.displayName,
        viewedAt: nowIso(),
      });
      this.persist();
    }
    return story;
  }

  public reactToStory(identity: CommunityIdentity, storyId: string, emoji: string): CommunityStory {
    const me = this.ensureProfile(identity);
    const story = this.store.stories.find((s) => s.id === storyId && !s.removed);
    if (!story) throw new Error('Story topilmadi.');
    story.reactions.push({
      userId: me.userId,
      displayName: me.displayName,
      emoji: sanitizeText(emoji || '👍', 12),
      createdAt: nowIso(),
    });
    this.persist();
    return story;
  }

  public replyToStory(identity: CommunityIdentity, storyId: string, text: string): CommunityStory {
    const me = this.ensureProfile(identity);
    const story = this.store.stories.find((s) => s.id === storyId && !s.removed);
    if (!story) throw new Error('Story topilmadi.');
    const clean = sanitizeText(text, 400);
    if (!clean) throw new Error('Javob matni boʻsh.');
    story.replies.push({
      id: uid('srep'),
      userId: me.userId,
      displayName: me.displayName,
      text: clean,
      createdAt: nowIso(),
    });
    if (story.authorId !== me.userId && story.authorId !== 'asaka_ziyo_admin') {
      this.pushNotification({
        userId: story.authorId,
        type: 'story',
        title: `${me.displayName} Storyingizga javob yozdi`,
        body: clean.slice(0, 140),
        linkStoryId: story.id,
      });
    }
    this.persist();
    return story;
  }

  // ---------------------------------------------------------------------------
  // AUTOMATIC ACTIVITY RANKING & PARTICIPATION BADGES
  // ---------------------------------------------------------------------------
  private awardPoints(
    profile: CommunityProfile,
    action: PointsLedgerEntry['action'],
    reason: string,
    referenceId: string,
    contentLength: number
  ): number {
    const rules = this.store.pointsRules;
    if (action === 'message' && contentLength < rules.minMessageLength) return 0;

    // Anti-spam cooldown check
    const cooldownKey = `${profile.userId}:${action}`;
    const lastTs = this.lastPointsActionAt.get(cooldownKey) || 0;
    if (action !== 'event_rsvp' && Date.now() - lastTs < rules.cooldownSeconds * 1000) {
      return 0;
    }

    // Prevent duplicate award for same referenceId
    if (
      referenceId &&
      this.store.pointsLedger.some(
        (e) => e.userId === profile.userId && e.action === action && e.referenceId === referenceId
      )
    ) {
      return 0;
    }

    const baseMap: Record<PointsLedgerEntry['action'], number> = {
      message: rules.messagePoints,
      helpful_reply: rules.helpfulReplyPoints,
      reaction_received: rules.reactionReceivedPoints,
      story: rules.storyPoints,
      event_rsvp: rules.eventRsvpPoints,
      admin_adjust: 0,
    };
    const pts = baseMap[action] || 0;
    if (pts <= 0) return 0;

    // Daily caps (Asia/Tashkent date boundary)
    const todayKey = getTashkentDateKey();
    const todayEntries = this.store.pointsLedger.filter(
      (e) => e.userId === profile.userId && getTashkentDateKey(e.createdAt) === todayKey
    );
    const todayTotal = todayEntries.reduce((sum, e) => sum + Math.max(0, e.points), 0);
    if (todayTotal + pts > rules.dailyTotalCap) return 0;

    if (action === 'message') {
      const todayMsgPts = todayEntries
        .filter((e) => e.action === 'message')
        .reduce((sum, e) => sum + e.points, 0);
      if (todayMsgPts + pts > rules.dailyMessageCap) return 0;
    }

    this.lastPointsActionAt.set(cooldownKey, Date.now());
    profile.pointsTotal = (profile.pointsTotal || 0) + pts;
    const entry: PointsLedgerEntry = {
      id: uid('pts'),
      userId: profile.userId,
      displayName: profile.displayName,
      action,
      points: pts,
      reason,
      referenceId,
      createdAt: nowIso(),
    };
    this.store.pointsLedger.unshift(entry);
    if (this.store.pointsLedger.length > 5000) {
      this.store.pointsLedger.length = 5000;
    }
    return pts;
  }

  private evaluateAutoBadges(profile: CommunityProfile): void {
    for (const badge of this.store.badges) {
      if (!badge.autoRule || badge.autoRule.metric === 'manual') continue;
      if (profile.badges.includes(badge.key)) continue;
      let earned = false;
      if (badge.autoRule.metric === 'messages' && profile.messagesCount >= badge.autoRule.threshold) {
        earned = true;
      } else if (badge.autoRule.metric === 'helpful_replies' && profile.helpfulRepliesCount >= badge.autoRule.threshold) {
        earned = true;
      } else if (badge.autoRule.metric === 'points' && profile.pointsTotal >= badge.autoRule.threshold) {
        earned = true;
      } else if (badge.autoRule.metric === 'days_active') {
        earned = true;
      }
      if (earned) {
        profile.badges.push(badge.key);
        this.pushNotification({
          userId: profile.userId,
          type: 'badge',
          title: `Yangi nishon: ${badge.title}`,
          body: badge.description,
        });
      }
    }
  }

  public getLeaderboard(params: {
    period: 'daily' | 'weekly' | 'monthly' | 'all_time';
    category: 'most_active' | 'new_users' | 'most_helpful';
  }): CommunityRankingEntry[] {
    const nowMs = Date.now();
    const periodMsMap: Record<string, number> = {
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
      all_time: Number.MAX_SAFE_INTEGER,
    };
    const windowMs = periodMsMap[params.period] || Number.MAX_SAFE_INTEGER;
    const cutoffMs = params.period === 'all_time' ? 0 : nowMs - windowMs;

    const periodPoints = new Map<string, number>();
    if (params.period !== 'all_time') {
      for (const entry of this.store.pointsLedger) {
        if (new Date(entry.createdAt).getTime() >= cutoffMs) {
          periodPoints.set(entry.userId, (periodPoints.get(entry.userId) || 0) + entry.points);
        }
      }
    }

    const candidates = Object.values(this.store.profiles).filter(
      (p) => !p.banned && !p.hideFromLeaderboard && p.userId !== 'asaka_ziyo_admin'
    );

    const mapped = candidates.map((p) => ({
      userId: p.userId,
      displayName: p.displayName,
      username: p.username,
      avatarUrl: p.avatarUrl,
      badges: p.badges,
      communityRole: p.communityRole,
      isVerifiedStaff: p.isVerifiedStaff,
      points: params.period === 'all_time' ? p.pointsTotal : periodPoints.get(p.userId) || 0,
      messagesCount: p.messagesCount,
      helpfulRepliesCount: p.helpfulRepliesCount,
      joinedAt: p.joinedAt,
    }));

    if (params.category === 'new_users') {
      mapped.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt) || b.points - a.points);
    } else if (params.category === 'most_helpful') {
      mapped.sort((a, b) => b.helpfulRepliesCount - a.helpfulRepliesCount || b.points - a.points);
    } else {
      mapped.sort((a, b) => b.points - a.points || b.messagesCount - a.messagesCount);
    }

    return mapped.slice(0, 50).map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));
  }

  // ---------------------------------------------------------------------------
  // EVENTS & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  public listEvents(): CommunityEvent[] {
    return [...this.store.events].sort((a, b) => a.startAt.localeCompare(b.startAt));
  }

  public toggleEventRsvp(identity: CommunityIdentity, eventId: string): CommunityEvent {
    const me = this.ensureProfile(identity);
    const ev = this.store.events.find((e) => e.id === eventId);
    if (!ev) throw new Error('Tadbir topilmadi.');
    const idx = ev.rsvpUserIds.indexOf(me.userId);
    if (idx >= 0) {
      ev.rsvpUserIds.splice(idx, 1);
      ev.reminderUserIds = ev.reminderUserIds.filter((id) => id !== me.userId);
    } else {
      if (ev.maxParticipants && ev.rsvpUserIds.length >= ev.maxParticipants) {
        throw new Error('Tadbir ishtirokchilari soni toʻlgan.');
      }
      ev.rsvpUserIds.push(me.userId);
      if (!ev.reminderUserIds.includes(me.userId)) ev.reminderUserIds.push(me.userId);
      me.eventsAttendedCount += 1;
      this.awardPoints(me, 'event_rsvp', `Tadbirga yozildi: ${ev.title}`, ev.id, 20);
      this.evaluateAutoBadges(me);
    }
    ev.updatedAt = nowIso();
    this.persist();
    void this.mirrorToFirestore('community_events', ev.id, ev);
    return ev;
  }

  public createEvent(
    identity: CommunityIdentity,
    payload: Partial<CommunityEvent>
  ): CommunityEvent {
    if (!identity.isStaffAdmin) {
      throw new Error('Tadbir yaratish faqat vakolatli adminlar uchun ruxsat etilgan.');
    }
    const title = sanitizeText(payload.title || '', 160);
    if (!title) throw new Error('Tadbir nomi majburiy.');
    const startAt = payload.startAt && !Number.isNaN(Date.parse(payload.startAt))
      ? new Date(payload.startAt).toISOString()
      : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const endAt = payload.endAt && !Number.isNaN(Date.parse(payload.endAt))
      ? new Date(payload.endAt).toISOString()
      : new Date(Date.parse(startAt) + 90 * 60 * 1000).toISOString();
    const t = nowIso();
    const ev: CommunityEvent = {
      id: uid('evt'),
      title,
      description: sanitizeText(payload.description || '', 1200),
      category: (payload.category as CommunityEvent['category']) || 'lecture',
      mode: payload.mode === 'offline' ? 'offline' : 'online',
      locationOrLink: sanitizeText(payload.locationOrLink || 'ASAKA ZIYO', 300),
      startAt,
      endAt,
      speakerName: sanitizeText(payload.speakerName || '', 120) || undefined,
      coverImage: sanitizeText(payload.coverImage || '', 600) || undefined,
      maxParticipants: Number(payload.maxParticipants) > 0 ? Number(payload.maxParticipants) : undefined,
      rsvpUserIds: [],
      reminderUserIds: [],
      createdBy: identity.userId,
      createdByName: identity.displayName,
      createdAt: t,
      updatedAt: t,
      status: 'upcoming',
    };
    this.store.events.unshift(ev);
    this.appendAuditLog({
      actorId: identity.userId,
      actorName: identity.displayName,
      actorRole: identity.staffRole || 'admin',
      action: 'event_created',
      targetType: 'event',
      targetId: ev.id,
      details: { title: ev.title, mode: ev.mode },
    });
    this.persist();
    void this.mirrorToFirestore('community_events', ev.id, ev);
    return ev;
  }

  public pushNotification(input: Omit<CommunityNotification, 'id' | 'read' | 'createdAt'>): void {
    const target = this.store.profiles[input.userId];
    if (target) {
      const prefs = target.notificationPrefs;
      if (input.type === 'reply' && !prefs.replies) return;
      if (input.type === 'dm' && !prefs.directMessages) return;
      if (input.type === 'story' && !prefs.stories) return;
      if (input.type === 'event' && !prefs.events) return;
      if (input.type === 'announcement' && !prefs.announcements) return;
    }
    const notif: CommunityNotification = {
      id: uid('ntf'),
      ...input,
      read: false,
      createdAt: nowIso(),
    };
    this.store.notifications.unshift(notif);
    if (this.store.notifications.length > 3000) {
      this.store.notifications.length = 3000;
    }
    this.broadcast('notification', { notification: notif }, (c) => c.userId === input.userId);
  }

  public listNotifications(userId: string): CommunityNotification[] {
    return this.store.notifications.filter((n) => n.userId === userId).slice(0, 80);
  }

  public markNotificationsRead(userId: string): { ok: boolean } {
    for (const n of this.store.notifications) {
      if (n.userId === userId) n.read = true;
    }
    this.persist();
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // REPORTS (USER SUBMITTED)
  // ---------------------------------------------------------------------------
  public createReport(
    identity: CommunityIdentity,
    payload: {
      targetType: CommunityReport['targetType'];
      targetId: string;
      groupId?: string;
      reason: string;
      details?: string;
    }
  ): CommunityReport {
    const me = this.ensureProfile(identity);
    let preview = payload.targetId;
    let targetAuthorId: string | undefined;

    if (payload.targetType === 'message') {
      const m = this.store.messages.find((x) => x.id === payload.targetId);
      if (m) {
        preview = m.text.slice(0, 160);
        targetAuthorId = m.realSenderId || m.senderId;
      }
    } else if (payload.targetType === 'story') {
      const s = this.store.stories.find((x) => x.id === payload.targetId);
      if (s) {
        preview = s.text || s.mediaUrl || s.id;
        targetAuthorId = s.authorId;
      }
    } else if (payload.targetType === 'user') {
      const u = this.store.profiles[payload.targetId];
      if (u) {
        preview = u.displayName;
        targetAuthorId = u.userId;
      }
    }

    const rep: CommunityReport = {
      id: uid('rep'),
      targetType: payload.targetType,
      targetId: payload.targetId,
      groupId: payload.groupId,
      targetPreview: preview,
      targetAuthorId,
      reporterId: me.userId,
      reporterName: me.displayName,
      reason: sanitizeText(payload.reason || 'Qoidabuzarlik', 120),
      details: sanitizeText(payload.details || '', 600) || undefined,
      source: 'user',
      status: 'open',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    this.store.reports.unshift(rep);
    this.persist();
    void this.mirrorToFirestore('community_reports', rep.id, rep);
    return rep;
  }

  // ---------------------------------------------------------------------------
  // ADMIN COMMUNITY MANAGEMENT
  // ---------------------------------------------------------------------------
  private appendAuditLog(entry: Omit<CommunityAuditLog, 'id' | 'createdAt'>): void {
    const log: CommunityAuditLog = {
      id: uid('aud'),
      ...entry,
      createdAt: nowIso(),
    };
    this.store.auditLogs.unshift(log);
    if (this.store.auditLogs.length > 2000) {
      this.store.auditLogs.length = 2000;
    }
    void this.mirrorToFirestore('community_audit_logs', log.id, log);
  }

  public getAdminOverview(): Record<string, any> {
    this.refreshStoryArchives();
    const quarantinedMessages = this.store.messages
      .filter((m) => m.moderationStatus === 'quarantined' && !m.deleted)
      .slice(0, 100);

    return {
      stats: {
        totalMembers: Object.keys(this.store.profiles).length,
        onlineNow: this.getOnlineUserIds().length,
        totalGroups: this.store.groups.filter((g) => g.type !== 'dm' && !g.archived).length,
        totalMessages: this.store.messages.filter((m) => !m.deleted).length,
        activeStories: this.store.stories.filter((s) => !s.archived && !s.removed).length,
        archivedStories: this.store.stories.filter((s) => s.archived && !s.removed).length,
        openReports: this.store.reports.filter((r) => r.status === 'open').length,
        quarantinedCount: quarantinedMessages.length,
        upcomingEvents: this.store.events.filter((e) => e.status === 'upcoming').length,
      },
      groups: this.store.groups.filter((g) => g.type !== 'dm'),
      members: Object.values(this.store.profiles).sort((a, b) => b.pointsTotal - a.pointsTotal),
      reports: this.store.reports.slice(0, 100),
      quarantinedMessages,
      stories: this.store.stories.slice(0, 100),
      events: this.store.events,
      badges: this.store.badges,
      pointsRules: this.store.pointsRules,
      pointsLedger: this.store.pointsLedger.slice(0, 100),
      aiModerator: this.store.aiModerator,
      auditLogs: this.store.auditLogs.slice(0, 120),
    };
  }

  public adminCreateGroup(
    actor: CommunityIdentity,
    payload: {
      title: string;
      description?: string;
      type?: CommunityGroupType;
      isReadOnlyForMembers?: boolean;
      aiModerationEnabled?: boolean;
      rules?: string[];
    }
  ): CommunityGroup {
    const title = sanitizeText(payload.title || '', 120);
    if (!title) throw new Error('Guruh nomi majburiy.');
    const t = nowIso();
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 40) || uid('grp');

    const group: CommunityGroup = {
      id: uid('grp'),
      slug,
      title,
      description: sanitizeText(payload.description || '', 400),
      type: payload.type || 'open',
      isOfficial: true,
      isReadOnlyForMembers: Boolean(payload.isReadOnlyForMembers),
      allowAnonymousAdmin: true,
      aiModerationEnabled: payload.aiModerationEnabled !== false,
      rules: Array.isArray(payload.rules) && payload.rules.length > 0
        ? payload.rules.map((r) => sanitizeText(r, 200)).filter(Boolean)
        : ['Oʻzaro hurmat va hamjamiyat tartibiga rioya qiling.'],
      memberIds: ['asaka_ziyo_admin', actor.userId],
      members: {
        asaka_ziyo_admin: { userId: 'asaka_ziyo_admin', role: 'owner', joinedAt: t },
        [actor.userId]: { userId: actor.userId, role: 'admin', joinedAt: t },
      },
      messageCount: 0,
      lastMessageAt: t,
      createdBy: actor.userId,
      createdAt: t,
      updatedAt: t,
    };

    this.store.groups.unshift(group);
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'group_created',
      targetType: 'group',
      targetId: group.id,
      details: { title: group.title, type: group.type },
    });
    this.persist();
    void this.mirrorToFirestore('community_groups', group.id, group);
    return group;
  }

  public adminUpdateMember(
    actor: CommunityIdentity,
    targetUserId: string,
    action: {
      communityRole?: CommunityRole;
      muteHours?: number;
      unmute?: boolean;
      ban?: boolean;
      banReason?: string;
      humanConfirmed?: boolean;
      addBadgeKey?: string;
      removeBadgeKey?: string;
    }
  ): CommunityProfile {
    const target = this.store.profiles[targetUserId];
    if (!target) throw new Error('Foydalanuvchi topilmadi.');
    if (target.userId === 'asaka_ziyo_admin') throw new Error('Tizim akkauntini oʻzgartirib boʻlmaydi.');

    if (action.communityRole && ['owner', 'super_admin', 'admin', 'moderator', 'member'].includes(action.communityRole)) {
      target.communityRole = action.communityRole;
      if (action.communityRole === 'moderator' && !target.badges.includes('moderator')) {
        target.badges.push('moderator');
      }
    }
    if (action.unmute) {
      target.mutedUntil = null;
      target.muteReason = null;
    } else if (action.muteHours && action.muteHours > 0) {
      target.mutedUntil = new Date(Date.now() + action.muteHours * 60 * 60 * 1000).toISOString();
      target.muteReason = sanitizeText(action.banReason || 'Moderator tomonidan vaqtincha cheklov', 200);
    }
    if (typeof action.ban === 'boolean') {
      if (action.ban && !action.humanConfirmed) {
        throw new Error('Doimiy bloklash faqat inson-moderator tasdigʻi (humanConfirmed=true) bilan bajariladi.');
      }
      target.banned = action.ban;
      target.banReason = action.ban ? sanitizeText(action.banReason || 'Moderator qarori', 240) : null;
      target.banConfirmedBy = action.ban ? actor.displayName : null;
    }
    if (action.addBadgeKey && !target.badges.includes(action.addBadgeKey)) {
      target.badges.push(action.addBadgeKey);
    }
    if (action.removeBadgeKey) {
      target.badges = target.badges.filter((b) => b !== action.removeBadgeKey);
    }

    target.updatedAt = nowIso();
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'member_updated',
      targetType: 'user',
      targetId: target.userId,
      details: { ...action },
    });
    this.persist();
    void this.mirrorToFirestore('community_profiles', target.userId, target);
    return target;
  }

  public adminResolveQuarantine(
    actor: CommunityIdentity,
    messageId: string,
    decision: 'approve' | 'delete',
    note = ''
  ): ChatMessage {
    const msg = this.store.messages.find((m) => m.id === messageId);
    if (!msg) throw new Error('Xabar topilmadi.');

    if (decision === 'approve') {
      msg.moderationStatus = 'approved';
    } else {
      msg.moderationStatus = 'deleted';
      msg.deleted = true;
      msg.deletedAt = nowIso();
      msg.deletedBy = actor.userId;
    }

    // Mark related open reports resolved
    for (const r of this.store.reports) {
      if (r.targetId === messageId && r.status === 'open') {
        r.status = 'resolved';
        r.resolutionNote = note || (decision === 'approve' ? 'Moderator tasdiqladi' : 'Moderator oʻchirdi');
        r.resolvedBy = actor.displayName;
        r.updatedAt = nowIso();
      }
    }

    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: `quarantine_${decision}`,
      targetType: 'message',
      targetId: msg.id,
      details: { note },
    });
    this.persist();
    this.broadcast('message_updated', { groupId: msg.groupId, message: this.sanitizeMessageForViewer(msg, false) });
    return msg;
  }

  public adminResolveReport(
    actor: CommunityIdentity,
    reportId: string,
    status: 'resolved' | 'dismissed',
    resolutionNote = ''
  ): CommunityReport {
    const rep = this.store.reports.find((r) => r.id === reportId);
    if (!rep) throw new Error('Shikoyat topilmadi.');
    rep.status = status;
    rep.resolutionNote = sanitizeText(resolutionNote, 300);
    rep.resolvedBy = actor.displayName;
    rep.updatedAt = nowIso();
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'report_resolved',
      targetType: 'report',
      targetId: rep.id,
      details: { status, resolutionNote: rep.resolutionNote },
    });
    this.persist();
    return rep;
  }

  public adminUpdateAiConfig(actor: CommunityIdentity, patch: Partial<AiModeratorConfig>): AiModeratorConfig {
    if (typeof patch.enabled === 'boolean') this.store.aiModerator.enabled = patch.enabled;
    if (patch.sensitivity && ['standard', 'strict', 'relaxed'].includes(patch.sensitivity)) {
      this.store.aiModerator.sensitivity = patch.sensitivity;
    }
    if (typeof patch.autoQuarantineLevel3 === 'boolean') {
      this.store.aiModerator.autoQuarantineLevel3 = patch.autoQuarantineLevel3;
    }
    if (typeof patch.allowAutoAnswerQuestions === 'boolean') {
      this.store.aiModerator.allowAutoAnswerQuestions = patch.allowAutoAnswerQuestions;
    }
    if (Array.isArray(patch.customBlockedKeywords)) {
      this.store.aiModerator.customBlockedKeywords = patch.customBlockedKeywords
        .map((k) => sanitizeText(k, 60))
        .filter(Boolean)
        .slice(0, 100);
    }
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'ai_moderator_config_updated',
      targetType: 'config',
      targetId: 'ai_moderator',
      details: { ...patch },
    });
    this.persist();
    return this.store.aiModerator;
  }

  public async adminGenerateDailyAiReport(actor: CommunityIdentity) {
    const dateKey = getTashkentDateKey();
    const report = await generateDailyAiModeratorReport({
      messages: this.store.messages,
      reports: this.store.reports,
      dateKey,
    });
    const entry = {
      id: uid('airep'),
      dateKey,
      ...report,
      generatedAt: nowIso(),
    };
    this.store.aiModerator.dailyReports.unshift(entry);
    if (this.store.aiModerator.dailyReports.length > 30) {
      this.store.aiModerator.dailyReports.length = 30;
    }
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'ai_daily_report_generated',
      targetType: 'ai_report',
      targetId: entry.id,
      details: { dateKey, flaggedCount: entry.flaggedCount },
    });
    this.persist();
    return entry;
  }

  public adminUpdatePointsRules(actor: CommunityIdentity, patch: Partial<PointsRuleConfig>): PointsRuleConfig {
    const clamp = (val: any, min: number, max: number, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
    };
    this.store.pointsRules = {
      messagePoints: clamp(patch.messagePoints, 0, 50, this.store.pointsRules.messagePoints),
      helpfulReplyPoints: clamp(patch.helpfulReplyPoints, 0, 100, this.store.pointsRules.helpfulReplyPoints),
      reactionReceivedPoints: clamp(patch.reactionReceivedPoints, 0, 30, this.store.pointsRules.reactionReceivedPoints),
      storyPoints: clamp(patch.storyPoints, 0, 50, this.store.pointsRules.storyPoints),
      eventRsvpPoints: clamp(patch.eventRsvpPoints, 0, 100, this.store.pointsRules.eventRsvpPoints),
      dailyMessageCap: clamp(patch.dailyMessageCap, 5, 500, this.store.pointsRules.dailyMessageCap),
      dailyTotalCap: clamp(patch.dailyTotalCap, 10, 1000, this.store.pointsRules.dailyTotalCap),
      minMessageLength: clamp(patch.minMessageLength, 1, 100, this.store.pointsRules.minMessageLength),
      cooldownSeconds: clamp(patch.cooldownSeconds, 0, 600, this.store.pointsRules.cooldownSeconds),
    };
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'points_rules_updated',
      targetType: 'config',
      targetId: 'points_rules',
      details: { ...this.store.pointsRules },
    });
    this.persist();
    return this.store.pointsRules;
  }

  public adminRemoveStory(actor: CommunityIdentity, storyId: string, reason = ''): { ok: boolean } {
    const story = this.store.stories.find((s) => s.id === storyId);
    if (!story) throw new Error('Story topilmadi.');
    story.removed = true;
    story.removedReason = sanitizeText(reason || 'Moderator tomonidan olib tashlandi', 240);
    this.appendAuditLog({
      actorId: actor.userId,
      actorName: actor.displayName,
      actorRole: actor.staffRole || 'admin',
      action: 'story_removed',
      targetType: 'story',
      targetId: story.id,
      details: { reason: story.removedReason },
    });
    this.persist();
    return { ok: true };
  }

  public getBootstrap(identity: CommunityIdentity) {
    const me = this.ensureProfile(identity);
    this.touchPresence(me.userId);
    const { active, archived } = this.listStories(identity);
    const unreadNotificationsCount = this.store.notifications.filter(
      (n) => n.userId === me.userId && !n.read
    ).length;

    return {
      ok: true,
      me,
      isStaffAdmin: identity.isStaffAdmin,
      groups: this.listGroupsForUser(identity),
      stories: active,
      archivedStories: archived,
      badges: this.store.badges,
      unreadNotificationsCount,
      onlineUserIds: this.getOnlineUserIds(),
      aiModerator: {
        enabled: this.store.aiModerator.enabled,
        displayName: this.store.aiModerator.displayName,
        allowAutoAnswerQuestions: this.store.aiModerator.allowAutoAnswerQuestions,
      },
    };
  }
}
