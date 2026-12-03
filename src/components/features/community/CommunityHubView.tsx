import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Award,
  Bell,
  Bot,
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  Copy,
  Download,
  Edit3,
  EyeOff,
  Flag,
  Forward,
  Lock,
  MessageSquare,
  Paperclip,
  Pin,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatAttachment,
  ChatMessage,
  CommunityBadge,
  CommunityEvent,
  CommunityGroup,
  CommunityNotification,
  CommunityProfile,
  CommunityRankingEntry,
  CommunityStory,
  DmPrivacySetting,
} from '../../../types/community';
import {
  communityApi,
  downloadEventIcs,
  formatTashkentDateLabel,
  formatTashkentDateTime,
  formatTashkentTime,
  openCommunityEventStream,
  setLocalCommunityDisplayName,
} from '../../../utils/communityClient';
import { StoriesTray } from './StoriesTray';
import { FeatureErrorBoundary } from '../../ui/FeatureErrorBoundary';

type CommunitySubTab = 'chats' | 'users' | 'stories' | 'ranking' | 'events' | 'settings';

interface CommunityHubViewProps {
  onNavigatePath?: (path: string) => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '🤲', '👏', '✨'];

function groupTypeLabel(type: CommunityGroup['type']): string {
  switch (type) {
    case 'general':
      return 'Umumiy';
    case 'announcement':
      return 'Eʼlonlar';
    case 'qa':
      return 'Savol-Javob';
    case 'mosque':
      return 'Masjid / Mahalla';
    case 'lessons':
      return 'Ilm / Darslar';
    case 'dm':
      return 'Shaxsiy (DM)';
    case 'closed':
      return 'Yopiq';
    case 'admin_service':
      return 'Xizmat';
    default:
      return 'Guruh';
  }
}

const CommunityHubInner: React.FC<CommunityHubViewProps> = ({ onNavigatePath }) => {
  const [subTab, setSubTab] = useState<CommunitySubTab>('chats');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [me, setMe] = useState<CommunityProfile | null>(null);
  const [isStaffAdmin, setIsStaffAdmin] = useState(false);
  const [groups, setGroups] = useState<CommunityGroup[]>([]);
  const [stories, setStories] = useState<CommunityStory[]>([]);
  const [archivedStories, setArchivedStories] = useState<CommunityStory[]>([]);
  const [badges, setBadges] = useState<CommunityBadge[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  // Chat state
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [groupSearch, setGroupSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [pinnedMessage, setPinnedMessage] = useState<ChatMessage | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [editTarget, setEditTarget] = useState<ChatMessage | null>(null);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [asAnonymousAdmin, setAsAnonymousAdmin] = useState(false);
  const [showAttachBox, setShowAttachBox] = useState(false);
  const [attachKind, setAttachKind] = useState<ChatAttachment['kind']>('image');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachTitle, setAttachTitle] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);

  // Secondary tabs state
  const [usersList, setUsersList] = useState<Array<CommunityProfile & { isOnline: boolean }>>([]);
  const [userSearch, setUserSearch] = useState('');
  const [rankingPeriod, setRankingPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all_time'>('weekly');
  const [rankingCategory, setRankingCategory] = useState<'most_active' | 'new_users' | 'most_helpful'>('most_active');
  const [rankingItems, setRankingItems] = useState<CommunityRankingEntry[]>([]);
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);

  // Settings form state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editWhoCanDm, setEditWhoCanDm] = useState<DmPrivacySetting>('everyone');
  const [editShowOnline, setEditShowOnline] = useState(true);
  const [editHideLeaderboard, setEditHideLeaderboard] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeGroupIdRef = useRef<string | null>(null);
  activeGroupIdRef.current = activeGroupId;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await communityApi.bootstrap();
      setMe(data.me);
      setIsStaffAdmin(Boolean(data.isStaffAdmin));
      setGroups(data.groups || []);
      setStories(data.stories || []);
      setArchivedStories(data.archivedStories || []);
      setBadges(data.badges || []);
      setOnlineUserIds(data.onlineUserIds || []);
      setUnreadNotifs(data.unreadNotificationsCount || 0);

      setEditDisplayName(data.me.displayName);
      setEditBio(data.me.bio || '');
      setEditCity(data.me.city || 'Asaka');
      setEditWhoCanDm(data.me.whoCanDm || 'everyone');
      setEditShowOnline(data.me.showOnlineStatus !== false);
      setEditHideLeaderboard(Boolean(data.me.hideFromLeaderboard));

      setActiveGroupId((prev) => prev || data.groups?.[0]?.id || null);
    } catch (err: any) {
      setError(err?.message || 'Hamjamiyatni yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  // Real-time SSE connection
  useEffect(() => {
    const close = openCommunityEventStream({
      onMessage: ({ groupId, message }) => {
        setGroups((prev) =>
          prev.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  messageCount: g.messageCount + 1,
                  lastMessagePreview: `${message.senderDisplayName}: ${message.text || '[Media]'}`.slice(0, 120),
                  lastMessageAt: message.createdAt,
                }
              : g
          )
        );
        if (activeGroupIdRef.current === groupId) {
          setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
        }
      },
      onMessageUpdated: ({ groupId, message }) => {
        if (activeGroupIdRef.current === groupId) {
          setMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));
        }
      },
      onMessageDeleted: ({ groupId, messageId }) => {
        if (activeGroupIdRef.current === groupId) {
          setMessages((prev) => prev.filter((m) => m.id !== messageId));
        }
      },
      onTyping: ({ groupId, userId, displayName, isTyping }) => {
        if (activeGroupIdRef.current !== groupId) return;
        setTypingUsers((prev) => {
          const next = { ...prev };
          if (isTyping) next[userId] = displayName;
          else delete next[userId];
          return next;
        });
      },
      onPresence: ({ onlineUserIds: ids }) => {
        if (Array.isArray(ids)) setOnlineUserIds(ids);
      },
      onStoryCreated: ({ story }) => {
        setStories((prev) => (prev.some((s) => s.id === story.id) ? prev : [story, ...prev]));
      },
      onNotification: ({ notification }) => {
        setNotifications((prev) => [notification, ...prev]);
        setUnreadNotifs((n) => n + 1);
      },
    });
    return close;
  }, []);

  const loadGroupMessages = useCallback(async (groupId: string, search = '') => {
    setLoadingMessages(true);
    try {
      const res = await communityApi.listMessages(groupId, { limit: 40, search: search || undefined });
      setMessages(res.items || []);
      setHasMoreMessages(Boolean(res.hasMore));
      setPinnedMessage(res.pinnedMessage || null);
      if (res.items?.length) {
        void communityApi.markRead(groupId, res.items[res.items.length - 1].id);
      }
    } catch (err: any) {
      notify(err?.message || 'Xabarlar yuklanmadi');
    } finally {
      setLoadingMessages(false);
    }
  }, [notify]);

  useEffect(() => {
    if (activeGroupId) {
      void loadGroupMessages(activeGroupId, messageSearch);
    }
  }, [activeGroupId, messageSearch, loadGroupMessages]);

  useEffect(() => {
    if (!loadingMessages) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, loadingMessages]);

  // Load secondary tabs on demand
  useEffect(() => {
    if (subTab === 'users') {
      communityApi.listUsers(userSearch).then((r) => setUsersList(r.items || [])).catch(() => {});
    } else if (subTab === 'ranking') {
      communityApi
        .getLeaderboard(rankingPeriod, rankingCategory)
        .then((r) => setRankingItems(r.items || []))
        .catch(() => {});
    } else if (subTab === 'events') {
      communityApi.listEvents().then((r) => setEvents(r.items || [])).catch(() => {});
    } else if (subTab === 'settings') {
      communityApi.listNotifications().then((r) => setNotifications(r.items || [])).catch(() => {});
    }
  }, [subTab, userSearch, rankingPeriod, rankingCategory]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || null,
    [groups, activeGroupId]
  );

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) => g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)
    );
  }, [groups, groupSearch]);

  const handleLoadOlder = async () => {
    if (!activeGroupId || !messages.length) return;
    try {
      const res = await communityApi.listMessages(activeGroupId, {
        beforeId: messages[0].id,
        limit: 40,
      });
      setMessages((prev) => [...(res.items || []), ...prev]);
      setHasMoreMessages(Boolean(res.hasMore));
    } catch {
      // ignore
    }
  };

  const handleSendOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || sending) return;
    if (!draftText.trim() && pendingAttachments.length === 0) return;
    setSending(true);
    try {
      if (editTarget) {
        const res = await communityApi.editMessage(editTarget.id, draftText.trim());
        setMessages((prev) => prev.map((m) => (m.id === res.message.id ? res.message : m)));
        setEditTarget(null);
        setDraftText('');
        notify('Xabar tahrirlandi.');
      } else {
        const clientMessageId = `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const res = await communityApi.sendMessage(activeGroupId, {
          text: draftText.trim(),
          attachments: pendingAttachments,
          replyToMessageId: replyTarget?.id,
          asAnonymousAdmin: isStaffAdmin && asAnonymousAdmin,
          clientMessageId,
        });
        setMessages((prev) => {
          const next = prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message];
          if (res.aiReplyMessage && !next.some((m) => m.id === res.aiReplyMessage!.id)) {
            return [...next, res.aiReplyMessage!];
          }
          return next;
        });
        setDraftText('');
        setReplyTarget(null);
        setPendingAttachments([]);
        setShowAttachBox(false);
        void communityApi.sendTyping(activeGroupId, false);
        if (res.aiWarning) {
          notify(res.aiWarning);
        } else if (res.pointsAwarded > 0) {
          notify(`+${res.pointsAwarded} faollik bali qoʻshildi`);
        }
      }
    } catch (err: any) {
      notify(err?.message || 'Xabar yuborilmadi');
    } finally {
      setSending(false);
    }
  };

  const handleForwardToGroup = async (targetGroupId: string) => {
    if (!forwardTarget) return;
    try {
      await communityApi.sendMessage(targetGroupId, {
        text: forwardTarget.text,
        forwardFromMessageId: forwardTarget.id,
      });
      setForwardTarget(null);
      notify('Xabar tanlangan guruhga uzatildi (forward).');
    } catch (err: any) {
      notify(err?.message || 'Uzatishda xatolik');
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    try {
      const res = await communityApi.toggleReaction(messageId, emoji);
      setMessages((prev) => prev.map((m) => (m.id === res.message.id ? res.message : m)));
    } catch {
      // ignore
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await communityApi.deleteMessage(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      notify('Xabar oʻchirildi.');
    } catch (err: any) {
      notify(err?.message || 'Oʻchirib boʻlmadi');
    }
  };

  const handlePinMessage = async (messageId: string) => {
    if (!activeGroupId) return;
    try {
      await communityApi.togglePin(activeGroupId, messageId);
      await loadGroupMessages(activeGroupId);
      notify('Mahkamlangan xabar yangilandi.');
    } catch (err: any) {
      notify(err?.message || 'Mahkamlab boʻlmadi');
    }
  };

  const handleOpenDm = async (targetUserId: string) => {
    try {
      const res = await communityApi.openDm(targetUserId);
      setGroups((prev) => (prev.some((g) => g.id === res.group.id) ? prev : [res.group, ...prev]));
      setActiveGroupId(res.group.id);
      setSubTab('chats');
      setMobileShowChat(true);
    } catch (err: any) {
      notify(err?.message || 'DM ochib boʻlmadi');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await communityApi.updateMyProfile({
        displayName: editDisplayName,
        bio: editBio,
        city: editCity,
        whoCanDm: editWhoCanDm,
        showOnlineStatus: editShowOnline,
        hideFromLeaderboard: editHideLeaderboard,
      });
      setMe(res.profile);
      setLocalCommunityDisplayName(res.profile.displayName);
      notify('Hamjamiyat profili va maxfiylik sozlamalari saqlandi!');
    } catch (err: any) {
      notify(err?.message || 'Saqlashda xatolik');
    } finally {
      setSavingSettings(false);
    }
  };

  const badgeMap = useMemo(() => {
    const map = new Map<string, CommunityBadge>();
    for (const b of badges) map.set(b.key, b);
    return map;
  }, [badges]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto py-16 text-center space-y-3">
        <RefreshCw className="w-7 h-7 mx-auto animate-spin text-[#064E3B] dark:text-[#C8A85E]" />
        <p className="text-sm text-stone-600 dark:text-stone-400">ASAKA ZIYO Hamjamiyati yuklanmoqda...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        <button
          type="button"
          onClick={() => void loadBootstrap()}
          className="px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold cursor-pointer"
        >
          Qayta yuklash
        </button>
      </div>
    );
  }

  const typingList = Object.entries(typingUsers)
    .filter(([uid]) => uid !== me?.userId)
    .map(([, name]) => name);

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-10">
      {/* Header Banner */}
      <div className="rounded-3xl border border-[#064E3B]/15 dark:border-white/10 bg-gradient-to-br from-[#064E3B] via-[#0A3A2C] to-[#0D261F] text-[#F7F4EC] p-5 sm:p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8A85E]">
              <Users className="w-4 h-4" />
              <span>ASAKA ZIYO Ijtimoiy Ekotizimi</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold">Hamjamiyat</h1>
            <p className="text-xs sm:text-sm text-[#D6E2DC] max-w-2xl">
              Guruh chatlari, shaxsiy xabarlar, Stories, foydali tadbirlar va AI Moderator himoyasidagi sogʻlom muloqot maydoni.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{onlineUserIds.length} onlayn</span>
            </span>
            {me && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C8A85E]/20 border border-[#C8A85E]/40 text-[#F4D992] text-xs font-bold">
                <Trophy className="w-3.5 h-3.5" />
                <span className="font-mono-numbers">{me.pointsTotal} ball</span>
              </span>
            )}
            {onNavigatePath && (
              <button
                type="button"
                onClick={() => onNavigatePath('/ask-imam')}
                className="px-3.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                Imomdan soʻrash →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-[110] max-w-sm px-4 py-3 rounded-2xl bg-[#064E3B] text-white border border-[#C8A85E]/50 shadow-xl text-xs font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#C8A85E] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Stories Tray */}
      <StoriesTray
        externalStories={stories}
        externalIsStaffAdmin={isStaffAdmin}
        onStoriesChange={setStories}
        onNavigatePath={onNavigatePath}
      />

      {/* Community Sub-Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'chats', label: 'Chatlar va Guruhlar', icon: MessageSquare },
          { id: 'users', label: 'Foydalanuvchilar & DM', icon: Users },
          { id: 'stories', label: 'Stories & Arxiv', icon: Archive },
          { id: 'ranking', label: 'Faollik Reytingi', icon: Trophy },
          { id: 'events', label: 'Tadbirlar', icon: Calendar },
          {
            id: 'settings',
            label: unreadNotifs > 0 ? `Bildirishnomalar (${unreadNotifs})` : 'Sozlamalar',
            icon: unreadNotifs > 0 ? Bell : Settings,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as CommunitySubTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#064E3B] text-white dark:bg-[#C8A85E] dark:text-[#071410] shadow-sm'
                  : 'bg-white dark:bg-[#0B1C16] border border-[#064E3B]/12 dark:border-white/10 text-[#1F352E] dark:text-[#D5E1DC] hover:border-[#064E3B]/35'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================ */}
      {/* TAB 1: REAL-TIME CHATS & GROUPS                                  */}
      {/* ================================================================ */}
      {subTab === 'chats' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[600px]">
          {/* Left Pane: Groups & DMs */}
          <div
            className={`lg:col-span-4 rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-col overflow-hidden ${
              mobileShowChat ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-3.5 border-b border-[#064E3B]/10 dark:border-white/10 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Guruh yoki suhbat qidirish..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-stone-50 dark:bg-[#071510] border border-stone-200 dark:border-white/10 text-xs focus:outline-none focus:border-[#064E3B]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-white/[0.06]">
              {filteredGroups.map((g) => {
                const selected = g.id === activeGroupId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setActiveGroupId(g.id);
                      setMobileShowChat(true);
                    }}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 border-l-4 border-[#064E3B] dark:border-[#C8A85E]'
                        : 'hover:bg-stone-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                            {g.title}
                          </span>
                          {g.isOfficial && <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {g.lastMessagePreview || g.description}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] font-mono-numbers text-stone-400">
                          {formatTashkentTime(g.lastMessageAt)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-white/10 text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                          {groupTypeLabel(g.type)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Active Chat Room */}
          <div
            className={`lg:col-span-8 rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] flex flex-col overflow-hidden h-[660px] ${
              mobileShowChat ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {activeGroup ? (
              <>
                {/* Chat Header */}
                <div className="px-4 py-3 border-b border-[#064E3B]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#F8F6F0] dark:bg-[#081612]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowChat(false)}
                      className="lg:hidden w-9 h-9 rounded-xl bg-white dark:bg-white/10 flex items-center justify-center cursor-pointer"
                      aria-label="Guruhlar roʻyxati"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm sm:text-base font-bold text-[#091813] dark:text-[#F7F4EC] truncate">
                          {activeGroup.title}
                        </h2>
                        {activeGroup.isReadOnlyForMembers && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            <Lock className="w-3 h-3" />
                            Eʼlon kanali
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {activeGroup.memberIds.length} aʼzo
                        {activeGroup.aiModerationEnabled ? ' · AI Moderator faol' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Message search */}
                  <div className="relative w-44 sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={messageSearch}
                      onChange={(e) => setMessageSearch(e.target.value)}
                      placeholder="Xabar qidirish..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B1C16] border border-stone-200 dark:border-white/10 text-xs"
                    />
                  </div>
                </div>

                {/* Pinned Message Banner */}
                {pinnedMessage && (
                  <div className="px-4 py-2 bg-[#064E3B]/8 dark:bg-[#C8A85E]/10 border-b border-[#064E3B]/15 dark:border-[#C8A85E]/20 flex items-center gap-2 text-xs">
                    <Pin className="w-3.5 h-3.5 text-[#064E3B] dark:text-[#C8A85E] shrink-0" />
                    <span className="font-bold text-[#064E3B] dark:text-[#C8A85E] shrink-0">Mahkamlangan:</span>
                    <span className="truncate text-[#21362E] dark:text-[#DDE7E2]">{pinnedMessage.text}</span>
                  </div>
                )}

                {/* Messages Stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FBF9F4] dark:bg-[#07130F]">
                  {hasMoreMessages && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => void handleLoadOlder()}
                        className="px-3.5 py-1.5 rounded-lg bg-stone-200/70 dark:bg-white/10 text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        Eski xabarlarni yuklash
                      </button>
                    </div>
                  )}

                  {loadingMessages ? (
                    <p className="text-center text-xs text-stone-500 py-8">Xabarlar yuklanmoqda...</p>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-xs text-stone-500 py-10">
                      Hozircha xabarlar yoʻq. Birinchi boʻlib samimiy salom yozing!
                    </p>
                  ) : (
                    messages.map((msg, idx) => {
                      const prevDate = idx > 0 ? formatTashkentDateLabel(messages[idx - 1].createdAt) : '';
                      const curDate = formatTashkentDateLabel(msg.createdAt);
                      const isMine =
                        me &&
                        (msg.senderId === me.userId || (isStaffAdmin && msg.realSenderId === me.userId));

                      return (
                        <React.Fragment key={msg.id}>
                          {curDate !== prevDate && (
                            <div className="flex justify-center my-2">
                              <span className="px-3 py-1 rounded-full bg-stone-200/80 dark:bg-white/10 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                                {curDate}
                              </span>
                            </div>
                          )}

                          <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                            <div
                              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl p-3.5 shadow-sm border ${
                                msg.isAiModerator
                                  ? 'bg-sky-50 dark:bg-sky-950/35 border-sky-300/60 dark:border-sky-500/30'
                                  : msg.isAnonymousAdmin
                                  ? 'bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 border-[#C8A85E]/50'
                                  : isMine
                                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                                  : 'bg-white dark:bg-[#0E221B] text-[#091813] dark:text-[#F4F1E8] border-stone-200 dark:border-white/10'
                              }`}
                            >
                              {/* Sender Meta */}
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span
                                  className={`text-xs font-bold ${
                                    isMine && !msg.isAnonymousAdmin && !msg.isAiModerator
                                      ? 'text-[#F4D992]'
                                      : msg.isAiModerator
                                      ? 'text-sky-700 dark:text-sky-300'
                                      : 'text-[#064E3B] dark:text-[#C8A85E]'
                                  }`}
                                >
                                  {msg.senderDisplayName}
                                </span>
                                {msg.isAiModerator && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                                    <Bot className="w-3 h-3" />
                                    AI
                                  </span>
                                )}
                                {msg.isAnonymousAdmin && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#C8A85E] text-[#071410] text-[10px] font-bold">
                                    <ShieldCheck className="w-3 h-3" />
                                    Rasmiy Maʼmuriyat
                                  </span>
                                )}
                                {isStaffAdmin && msg.isAnonymousAdmin && msg.realSenderName && (
                                  <span className="text-[10px] opacity-75">
                                    (Audit: {msg.realSenderName})
                                  </span>
                                )}
                                {msg.moderationStatus === 'quarantined' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                    Karantinda (moderator tekshiruvida)
                                  </span>
                                )}
                              </div>

                              {/* Reply / Forward context */}
                              {msg.forwardedFrom && (
                                <div className="mb-1.5 text-[11px] opacity-80 italic flex items-center gap-1">
                                  <Forward className="w-3 h-3" />
                                  <span>
                                    Uzatildi: {msg.forwardedFrom.originalSenderDisplayName} ({msg.forwardedFrom.originalGroupTitle})
                                  </span>
                                </div>
                              )}
                              {msg.replyTo && (
                                <div className="mb-2 pl-2.5 border-l-2 border-[#C8A85E] text-[11px] opacity-85">
                                  <p className="font-bold">{msg.replyTo.senderDisplayName}</p>
                                  <p className="truncate">{msg.replyTo.snippet}</p>
                                </div>
                              )}

                              {/* Message Body */}
                              {msg.text && (
                                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                  {msg.text}
                                </p>
                              )}

                              {/* Attachments */}
                              {msg.attachments?.length > 0 && (
                                <div className="mt-2 space-y-2">
                                  {msg.attachments.map((att) => (
                                    <div key={att.id} className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
                                      {att.kind === 'image' ? (
                                        <img src={att.url} alt={att.title || 'Rasm'} className="max-h-60 w-full object-cover" />
                                      ) : att.kind === 'video' ? (
                                        <video src={att.url} controls playsInline className="max-h-64 w-full bg-black" />
                                      ) : att.kind === 'audio' || att.kind === 'voice' ? (
                                        <audio src={att.url} controls className="w-full p-2" />
                                      ) : (
                                        <a
                                          href={att.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="flex items-center gap-2 p-2.5 text-xs underline"
                                        >
                                          <Paperclip className="w-3.5 h-3.5" />
                                          <span className="truncate">{att.title || att.url}</span>
                                        </a>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Reactions & Time */}
                              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1">
                                  {Object.entries(msg.reactions || {}).map(([emoji, uids]) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => void handleToggleReaction(msg.id, emoji)}
                                      className={`px-2 py-0.5 rounded-full text-xs cursor-pointer ${
                                        me && uids.includes(me.userId)
                                          ? 'bg-[#C8A85E] text-[#071410] font-bold'
                                          : 'bg-black/10 dark:bg-white/10'
                                      }`}
                                    >
                                      {emoji} {uids.length}
                                    </button>
                                  ))}
                                </div>

                                <div className="flex items-center gap-1.5 text-[10px] opacity-75 font-mono-numbers">
                                  {msg.editedAt && <span title={formatTashkentDateTime(msg.editedAt)}>(tahrirlangan)</span>}
                                  <span>{formatTashkentTime(msg.createdAt)}</span>
                                  {isMine &&
                                    (msg.readBy.length > 1 ? (
                                      <CheckCheck className="w-3.5 h-3.5 text-emerald-300" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5" />
                                    ))}
                                </div>
                              </div>
                            </div>

                            {/* Quick Action Strip */}
                            <div className="flex flex-wrap items-center gap-1 mt-1 px-1 text-[11px] text-stone-500">
                              {REACTION_EMOJIS.slice(0, 3).map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void handleToggleReaction(msg.id, em)}
                                  className="hover:scale-125 transition-transform px-1 cursor-pointer"
                                  title="Reaksiya"
                                >
                                  {em}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setReplyTarget(msg)}
                                className="px-1.5 py-0.5 hover:text-[#064E3B] dark:hover:text-[#C8A85E] cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <Reply className="w-3 h-3" /> Javob
                              </button>
                              <button
                                type="button"
                                onClick={() => setForwardTarget(msg)}
                                className="px-1.5 py-0.5 hover:text-[#064E3B] dark:hover:text-[#C8A85E] cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <Forward className="w-3 h-3" /> Uzatish
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(msg.text).catch(() => {});
                                  notify('Matn nusxalandi');
                                }}
                                className="px-1.5 py-0.5 hover:text-[#064E3B] cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              {(isMine || isStaffAdmin) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditTarget(msg);
                                      setDraftText(msg.text);
                                    }}
                                    className="px-1.5 py-0.5 hover:text-[#064E3B] cursor-pointer inline-flex items-center gap-0.5"
                                    title="Tahrirlash"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMessage(msg.id)}
                                    className="px-1.5 py-0.5 hover:text-red-600 cursor-pointer inline-flex items-center gap-0.5"
                                    title="Oʻchirish"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                              {isStaffAdmin && (
                                <button
                                  type="button"
                                  onClick={() => void handlePinMessage(msg.id)}
                                  className="px-1.5 py-0.5 hover:text-[#C8A85E] cursor-pointer inline-flex items-center gap-0.5"
                                  title="Mahkamlash (Pin)"
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                              )}
                              {!isMine && !msg.isAiModerator && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void communityApi
                                      .submitReport({
                                        targetType: 'message',
                                        targetId: msg.id,
                                        groupId: activeGroup.id,
                                        reason: 'Hamjamiyat qoidabuzarligi',
                                      })
                                      .then(() => notify('Shikoyat moderatorlarga yuborildi.'));
                                  }}
                                  className="px-1.5 py-0.5 hover:text-amber-600 cursor-pointer inline-flex items-center gap-0.5"
                                  title="Shikoyat qilish"
                                >
                                  <Flag className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Typing Indicator */}
                {typingList.length > 0 && (
                  <div className="px-4 py-1 text-[11px] text-[#064E3B] dark:text-[#C8A85E] italic bg-[#FBF9F4] dark:bg-[#07130F]">
                    {typingList.join(', ')} yozmoqda...
                  </div>
                )}

                {/* Message Composer */}
                <div className="p-3 border-t border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0B1C16] space-y-2">
                  {(replyTarget || editTarget) && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-white/[0.06] text-xs">
                      <span className="truncate">
                        {editTarget
                          ? `Tahrirlanmoqda: ${editTarget.text.slice(0, 80)}`
                          : `Javob: ${replyTarget?.senderDisplayName} — ${replyTarget?.text.slice(0, 70)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(null);
                          setEditTarget(null);
                          setDraftText('');
                        }}
                        className="cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {showAttachBox && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={attachKind}
                        onChange={(e) => setAttachKind(e.target.value as any)}
                        className="px-2 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510]"
                      >
                        <option value="image">Rasm</option>
                        <option value="video">Video</option>
                        <option value="audio">Audio</option>
                        <option value="document">Hujjat</option>
                        <option value="link">Havola</option>
                      </select>
                      <input
                        type="url"
                        value={attachUrl}
                        onChange={(e) => setAttachUrl(e.target.value)}
                        placeholder="Media / fayl URL..."
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510]"
                      />
                      <input
                        type="text"
                        value={attachTitle}
                        onChange={(e) => setAttachTitle(e.target.value)}
                        placeholder="Sarlavha (ixtiyoriy)"
                        className="w-36 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!attachUrl.trim()) return;
                          setPendingAttachments((prev) => [
                            ...prev,
                            {
                              id: `att_${Date.now()}`,
                              kind: attachKind,
                              url: attachUrl.trim(),
                              title: attachTitle.trim() || undefined,
                            },
                          ]);
                          setAttachUrl('');
                          setAttachTitle('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#064E3B] text-white font-semibold cursor-pointer"
                      >
                        Qoʻshish
                      </button>
                    </div>
                  )}

                  {pendingAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pendingAttachments.map((a) => (
                        <span
                          key={a.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{a.title || a.kind}</span>
                          <button
                            type="button"
                            onClick={() => setPendingAttachments((p) => p.filter((x) => x.id !== a.id))}
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Anonymous Admin Toggle (ONLY visible to authorized staff admins) */}
                  {isStaffAdmin && activeGroup.allowAnonymousAdmin && (
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={asAnonymousAdmin}
                        onChange={(e) => setAsAnonymousAdmin(e.target.checked)}
                        className="w-4 h-4 accent-[#064E3B]"
                      />
                      <Shield className="w-3.5 h-3.5" />
                      <span>«ASAKA ZIYO Maʼmuriyati» nomidan anonim yuborish (shaxsiy ismingiz yashiriladi, auditga yoziladi)</span>
                    </label>
                  )}

                  {activeGroup.isReadOnlyForMembers && !isStaffAdmin ? (
                    <p className="text-xs text-center text-stone-500 py-2">
                      Bu rasmiy eʼlonlar kanali. Faqat maʼmuriyat xabar joylashi mumkin.
                    </p>
                  ) : (
                    <form onSubmit={handleSendOrEdit} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAttachBox((v) => !v)}
                        className="w-10 h-10 rounded-xl border border-stone-200 dark:border-white/15 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:border-[#064E3B] cursor-pointer shrink-0"
                        title="Fayl / media biriktirish"
                      >
                        <Paperclip className="w-4 h-4" />
                      </button>
                      {activeGroup.aiModerationEnabled && (
                        <button
                          type="button"
                          onClick={() => setDraftText((t) => (t.startsWith('@AI ') ? t : `@AI ${t}`))}
                          className="px-2.5 h-10 rounded-xl border border-sky-400/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                          title="ASAKA ZIYO AI Moderatordan savol soʻrash"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">@AI</span>
                        </button>
                      )}
                      <input
                        type="text"
                        value={draftText}
                        onChange={(e) => {
                          setDraftText(e.target.value);
                          void communityApi.sendTyping(activeGroup.id, e.target.value.length > 0);
                        }}
                        placeholder={
                          asAnonymousAdmin && isStaffAdmin
                            ? 'ASAKA ZIYO Maʼmuriyati nomidan yozing...'
                            : 'Xabar yozing... (AI yordamchisi uchun @AI deb yozing)'
                        }
                        className="flex-1 px-3.5 py-2.5 min-h-[42px] rounded-xl border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-[#071510] text-sm focus:outline-none focus:border-[#064E3B]"
                      />
                      <button
                        type="submit"
                        disabled={sending || (!draftText.trim() && pendingAttachments.length === 0)}
                        className="px-4 h-[42px] rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <Send className="w-4 h-4" />
                        <span className="hidden sm:inline">{editTarget ? 'Saqlash' : 'Yuborish'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-stone-500">
                Suhbatlashish uchun chap tomondan guruh tanlang.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Forward Modal */}
      {forwardTarget && (
        <div className="fixed inset-0 z-[120] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0B1C16] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Xabarni qaysi guruhga uzatasiz?</h3>
              <button type="button" onClick={() => setForwardTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {groups
                .filter((g) => !g.isReadOnlyForMembers || isStaffAdmin)
                .map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => void handleForwardToGroup(g.id)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-white/10 hover:bg-[#064E3B]/10 text-xs font-semibold cursor-pointer"
                  >
                    {g.title}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: USERS DIRECTORY & DM                                      */}
      {/* ================================================================ */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Aʼzo ismi, username yoki shahar..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#0B1C16] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {usersList.map((u) => {
              const isMe = u.userId === me?.userId;
              const isFollowing = Boolean(me?.following.includes(u.userId));
              return (
                <div
                  key={u.userId}
                  className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-11 h-11 rounded-full bg-[#064E3B] text-white flex items-center justify-center font-bold text-sm shrink-0">
                        {u.displayName.slice(0, 2).toUpperCase()}
                        {u.isOnline && (
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white dark:border-[#0B1C16]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <h3 className="text-sm font-bold truncate">{u.displayName}</h3>
                          {u.isVerifiedStaff && <ShieldCheck className="w-4 h-4 text-[#064E3B] dark:text-[#C8A85E]" />}
                        </div>
                        <p className="text-xs text-stone-500 truncate">
                          @{u.username} · {u.city}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono-numbers font-bold text-[#8B6B2E] dark:text-[#C8A85E]">
                      {u.pointsTotal} ball
                    </span>
                  </div>

                  {u.bio && <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-2">{u.bio}</p>}

                  <div className="flex flex-wrap gap-1">
                    {u.badges.slice(0, 4).map((bk) => {
                      const b = badgeMap.get(bk);
                      return (
                        <span
                          key={bk}
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#064E3B]/10 dark:bg-white/10 text-[#064E3B] dark:text-[#C8A85E]"
                        >
                          {b?.title || bk}
                        </span>
                      );
                    })}
                  </div>

                  {!isMe && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenDm(u.userId)}
                        className="flex-1 px-3 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Shaxsiy xabar (DM)
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await communityApi.toggleFollow(u.userId);
                            setMe((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    following: r.following
                                      ? [...prev.following, u.userId]
                                      : prev.following.filter((id) => id !== u.userId),
                                  }
                                : prev
                            );
                            notify(r.following ? 'Obuna boʻldingiz' : 'Obuna bekor qilindi');
                          } catch (err: any) {
                            notify(err?.message || 'Xatolik');
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        <span>{isFollowing ? 'Obuna' : 'Kuzatish'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await communityApi.toggleBlock(u.userId);
                          notify('Foydalanuvchi bloklandi');
                          const refreshed = await communityApi.listUsers(userSearch);
                          setUsersList(refreshed.items || []);
                        }}
                        className="px-2.5 py-2 rounded-xl border border-red-400/30 text-red-600 dark:text-red-400 text-xs cursor-pointer"
                        title="Bloklash"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: STORIES & ARCHIVE                                         */}
      {/* ================================================================ */}
      {subTab === 'stories' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-3">
            <h2 className="font-serif text-lg font-bold">Mening Story Arxivim ({archivedStories.length})</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              24 soat muddati tugagan Storylaringiz butunlay oʻchib ketmaydi — shu yerda xavfsiz arxivda saqlanadi.
            </p>
            {archivedStories.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">Hozircha arxivlangan Storylar yoʻq.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {archivedStories.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 p-4 text-white space-y-2"
                    style={{ background: st.bgGradient || '#064E3B' }}
                  >
                    <p className="text-xs opacity-75">{formatTashkentDateTime(st.createdAt)}</p>
                    <p className="text-sm font-medium line-clamp-3">{st.text || st.mediaUrl}</p>
                    <p className="text-[11px] opacity-80">
                      Koʻrishlar: {st.views.length} · Reaksiyalar: {st.reactions.length}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: ACTIVITY RANKING & PARTICIPATION BADGES                   */}
      {/* ================================================================ */}
      {subTab === 'ranking' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#C8A85E]" />
                  <span>Hamjamiyat Faollik Reytingi</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Reyting va nishonlar faqat foydali hamjamiyat ishtirokini (savollarga yordam, tadbirlar, faol suhbat) aks ettiradi — hech qachon shaxsiy taqvo yoki ibodat darajasini oʻlchamaydi.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'daily', label: 'Kunlik' },
                  { id: 'weekly', label: 'Haftalik' },
                  { id: 'monthly', label: 'Oylik' },
                  { id: 'all_time', label: 'Umumiy' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setRankingPeriod(p.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      rankingPeriod === p.id
                        ? 'bg-[#064E3B] text-white'
                        : 'bg-stone-100 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'most_active', label: 'Eng faol aʼzolar' },
                { id: 'most_helpful', label: 'Eng foydali javoblar' },
                { id: 'new_users', label: 'Yangi qoʻshilganlar' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setRankingCategory(c.id as any)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    rankingCategory === c.id
                      ? 'border-[#C8A85E] bg-[#C8A85E]/15 text-[#7A5B1F] dark:text-[#F4D992]'
                      : 'border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-stone-100 dark:divide-white/[0.06]">
              {rankingItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-500">
                  Ushbu davr boʻyicha faollik maʼlumotlari hali shakllanmoqda.
                </p>
              ) : (
                rankingItems.map((entry) => (
                  <div key={entry.userId} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono-numbers shrink-0 ${
                          entry.rank === 1
                            ? 'bg-[#C8A85E] text-[#071410]'
                            : entry.rank === 2
                            ? 'bg-stone-300 text-stone-900'
                            : entry.rank === 3
                            ? 'bg-amber-700 text-white'
                            : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {entry.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{entry.displayName}</p>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {entry.badges.slice(0, 3).map((bk) => (
                            <span
                              key={bk}
                              className="px-1.5 py-0.5 rounded bg-[#064E3B]/10 dark:bg-white/10 text-[10px] font-semibold text-[#064E3B] dark:text-[#C8A85E]"
                            >
                              {badgeMap.get(bk)?.title || bk}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono-numbers text-[#064E3B] dark:text-[#C8A85E]">
                        {entry.points} ball
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {entry.messagesCount} xabar · {entry.helpfulRepliesCount} yordam
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Participation Badges Showcase */}
          <div className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-3">
            <h3 className="font-serif text-lg font-bold flex items-center gap-2">
              <Award className="w-5 h-5 text-[#C8A85E]" />
              <span>Hamjamiyat Nishonlari (Badges)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {badges.map((b) => {
                const earned = Boolean(me?.badges.includes(b.key));
                return (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-xl border ${
                      earned
                        ? 'border-[#064E3B]/35 bg-[#064E3B]/8 dark:bg-[#064E3B]/20'
                        : 'border-stone-200 dark:border-white/10 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{b.title}</span>
                      {earned && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#064E3B] text-white">
                          Olingan
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">{b.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 5: EVENTS (TADBIRLAR)                                        */}
      {/* ================================================================ */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const joined = Boolean(me && ev.rsvpUserIds.includes(me.userId));
            return (
              <div
                key={ev.id}
                className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-md bg-[#064E3B]/10 dark:bg-[#C8A85E]/15 text-[#064E3B] dark:text-[#C8A85E] font-bold">
                      {ev.mode === 'online' ? 'Onlayn tadbir' : 'Oflayn uchrashuv'}
                    </span>
                    <span className="font-mono-numbers text-stone-500">{formatTashkentDateTime(ev.startAt)}</span>
                  </div>
                  <h3 className="font-serif text-lg font-bold">{ev.title}</h3>
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    {ev.description}
                  </p>
                  <p className="text-xs text-stone-500">
                    Manzil / Havola: <span className="font-semibold">{ev.locationOrLink}</span>
                  </p>
                  <p className="text-xs text-stone-500">Ishtirokchilar: {ev.rsvpUserIds.length} kishi</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await communityApi.toggleEventRsvp(ev.id);
                        setEvents((prev) => prev.map((x) => (x.id === ev.id ? r.event : x)));
                        notify(
                          r.event.rsvpUserIds.includes(me?.userId || '')
                            ? 'Tadbirga yozildingiz! Eslatma yoqildi.'
                            : 'Tadbir qatnashuvi bekor qilindi.'
                        );
                      } catch (err: any) {
                        notify(err?.message || 'Xatolik');
                      }
                    }}
                    className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                      joined
                        ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                        : 'bg-[#064E3B] text-white'
                    }`}
                  >
                    {joined ? 'Qatnashmoqdasiz (Bekor qilish)' : 'Tadbirga yozilish (RSVP)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadEventIcs(ev)}
                    className="px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Taqvim (.ics)</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 6: NOTIFICATIONS & COMMUNITY PRIVACY SETTINGS                */}
      {/* ================================================================ */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Notifications */}
          <div className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#C8A85E]" />
                <span>Bildirishnomalar</span>
              </h3>
              <button
                type="button"
                onClick={async () => {
                  await communityApi.markNotificationsRead();
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                  setUnreadNotifs(0);
                }}
                className="text-xs font-semibold text-[#064E3B] dark:text-[#C8A85E] cursor-pointer"
              >
                Barchasini oʻqilgan deb belgilash
              </button>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-xs text-stone-500 py-6 text-center">Yangi bildirishnomalar yoʻq.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs ${
                      n.read
                        ? 'border-stone-200 dark:border-white/10 opacity-75'
                        : 'border-[#064E3B]/30 bg-[#064E3B]/6 dark:bg-[#C8A85E]/10'
                    }`}
                  >
                    <p className="font-bold">{n.title}</p>
                    <p className="text-stone-600 dark:text-stone-300 mt-0.5">{n.body}</p>
                    <p className="text-[10px] text-stone-400 mt-1">{formatTashkentDateTime(n.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Profile & Privacy Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-[#064E3B]/12 dark:border-white/10 bg-white dark:bg-[#0B1C16] p-5 space-y-4"
          >
            <h3 className="font-serif text-lg font-bold flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#C8A85E]" />
              <span>Profil va Maxfiylik Sozlamalari</span>
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">Koʻrinadigan ism</label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">Shahar / Tuman</label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">Qisqa taʼrif (Bio)</label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  Menga kim shaxsiy xabar (DM) yoza oladi?
                </label>
                <select
                  value={editWhoCanDm}
                  onChange={(e) => setEditWhoCanDm(e.target.value as DmPrivacySetting)}
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
                >
                  <option value="everyone">Barcha aʼzolar</option>
                  <option value="followers">Faqat obunachilar</option>
                  <option value="nobody">Hech kim (DM yopiq)</option>
                </select>
              </div>
              <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editShowOnline}
                  onChange={(e) => setEditShowOnline(e.target.checked)}
                  className="w-4 h-4 accent-[#064E3B]"
                />
                <span>Onlayn holatimni boshqalarga koʻrsatish</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editHideLeaderboard}
                  onChange={(e) => setEditHideLeaderboard(e.target.checked)}
                  className="w-4 h-4 accent-[#064E3B]"
                />
                <span>Faollik reytingida (Leaderboard) oʻzimni yashirish</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export const CommunityHubView: React.FC<CommunityHubViewProps> = (props) => (
  <FeatureErrorBoundary
    featureName="ASAKA ZIYO Hamjamiyat"
    fallbackHint="Sahifani qayta yuklang. Barcha xabarlar va maʼlumotlaringiz serverda xavfsiz saqlangan."
    onGoHome={props.onNavigatePath ? () => props.onNavigatePath!('/') : undefined}
  >
    <CommunityHubInner {...props} />
  </FeatureErrorBoundary>
);
