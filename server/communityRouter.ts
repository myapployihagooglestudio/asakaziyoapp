import express, { Request, Response } from 'express';
import { CommunityIdentity, CommunityService } from './communityService';

export interface CommunityRouterDeps {
  service: CommunityService;
  resolveIdentity: (req: Request) => CommunityIdentity;
}

export function createCommunityRouter(deps: CommunityRouterDeps): express.Router {
  const router = express.Router();
  const { service, resolveIdentity } = deps;

  const requireStaff = (req: Request, res: Response): CommunityIdentity | null => {
    const id = resolveIdentity(req);
    if (!id.isStaffAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Ushbu amal faqat vakolatli ASAKA ZIYO admin va moderatorlari uchun ruxsat etilgan.',
      });
      return null;
    }
    return id;
  };

  // Bootstrap & SSE Real-Time Stream
  router.get('/bootstrap', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json(service.getBootstrap(identity));
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Yuklashda xatolik' });
    }
  });

  router.get('/stream', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      service.registerSseClient(identity, res);
    } catch {
      res.status(400).end();
    }
  });

  // Profile, Directory, Follow & Block
  router.patch('/profile/me', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const profile = service.updateMyProfile(identity, req.body || {});
      res.json({ ok: true, profile });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Profilni saqlab boʻlmadi' });
    }
  });

  router.get('/users', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const search = String(req.query.search || '');
      const items = service.listDirectoryProfiles(identity.userId, search);
      res.json({ ok: true, items });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Foydalanuvchilarni yuklab boʻlmadi' });
    }
  });

  router.post('/users/:userId/follow', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.toggleFollow(identity, req.params.userId);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Obuna amalga oshmadi' });
    }
  });

  router.post('/users/:userId/block', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.toggleBlockUser(identity, req.params.userId);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Bloklash amalga oshmadi' });
    }
  });

  // Groups & DM
  router.get('/groups', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, items: service.listGroupsForUser(identity) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Guruhlarni yuklab boʻlmadi' });
    }
  });

  router.post('/groups/:groupId/join', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const group = service.joinGroup(identity, req.params.groupId);
      res.json({ ok: true, group });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Guruhga qoʻshilib boʻlmadi' });
    }
  });

  router.post('/groups/:groupId/leave', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json(service.leaveGroup(identity, req.params.groupId));
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Guruhdan chiqib boʻlmadi' });
    }
  });

  router.post('/dm/open', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const targetUserId = String(req.body?.targetUserId || '');
      const group = service.openOrCreateDm(identity, targetUserId);
      res.json({ ok: true, group });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Shaxsiy suhbat ochilmadi' });
    }
  });

  // Messages
  router.get('/groups/:groupId/messages', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.listMessages(identity, req.params.groupId, {
        beforeId: req.query.beforeId ? String(req.query.beforeId) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Xabarlarni yuklab boʻlmadi' });
    }
  });

  router.post('/groups/:groupId/messages', async (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = await service.sendMessage(identity, req.params.groupId, req.body || {});
      res.status(201).json({ ok: true, ...result });
    } catch (err: any) {
      const msg = err?.message || 'Xabar yuborilmadi';
      const status = /vakolatli|huquq|cheklangan/i.test(msg) ? 403 : 400;
      res.status(status).json({ ok: false, error: msg });
    }
  });

  router.patch('/messages/:messageId', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const message = service.editMessage(identity, req.params.messageId, String(req.body?.text || ''));
      res.json({ ok: true, message });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Xabar tahrirlanmadi' });
    }
  });

  router.delete('/messages/:messageId', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json(service.deleteMessage(identity, req.params.messageId));
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Xabar oʻchirilmadi' });
    }
  });

  router.post('/messages/:messageId/react', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const message = service.toggleReaction(identity, req.params.messageId, String(req.body?.emoji || ''));
      res.json({ ok: true, message });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Reaksiya saqlanmadi' });
    }
  });

  router.post('/groups/:groupId/pin', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.togglePinMessage(identity, req.params.groupId, String(req.body?.messageId || ''));
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Xabar mahkamlanmadi' });
    }
  });

  router.post('/groups/:groupId/read', (req, res) => {
    const identity = resolveIdentity(req);
    res.json(service.markGroupRead(identity, req.params.groupId, req.body?.lastMessageId));
  });

  router.post('/groups/:groupId/typing', (req, res) => {
    const identity = resolveIdentity(req);
    service.broadcastTyping(identity, req.params.groupId, Boolean(req.body?.isTyping));
    res.json({ ok: true });
  });

  // Stories
  router.get('/stories', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.listStories(identity);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Stories yuklanmadi' });
    }
  });

  router.post('/stories', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const story = service.createStory(identity, req.body || {});
      res.status(201).json({ ok: true, story });
    } catch (err: any) {
      const msg = err?.message || 'Story yaratilmadi';
      res.status(/vakolatli|cheklangan/i.test(msg) ? 403 : 400).json({ ok: false, error: msg });
    }
  });

  router.post('/stories/:storyId/view', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const story = service.viewStory(identity, req.params.storyId);
      res.json({ ok: true, story });
    } catch (err: any) {
      res.status(403).json({ ok: false, error: err?.message || 'Story koʻrilmadi' });
    }
  });

  router.post('/stories/:storyId/react', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const story = service.reactToStory(identity, req.params.storyId, String(req.body?.emoji || '👍'));
      res.json({ ok: true, story });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Reaksiya saqlanmadi' });
    }
  });

  router.post('/stories/:storyId/reply', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const story = service.replyToStory(identity, req.params.storyId, String(req.body?.text || ''));
      res.json({ ok: true, story });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Javob yuborilmadi' });
    }
  });

  // Leaderboard & Badges
  router.get('/leaderboard', (req, res) => {
    try {
      const periodRaw = String(req.query.period || 'all_time');
      const categoryRaw = String(req.query.category || 'most_active');
      const period = ['daily', 'weekly', 'monthly', 'all_time'].includes(periodRaw)
        ? (periodRaw as any)
        : 'all_time';
      const category = ['most_active', 'new_users', 'most_helpful'].includes(categoryRaw)
        ? (categoryRaw as any)
        : 'most_active';
      const items = service.getLeaderboard({ period, category });
      res.json({ ok: true, period, category, items });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Reyting yuklanmadi' });
    }
  });

  // Events
  router.get('/events', (_req, res) => {
    res.json({ ok: true, items: service.listEvents() });
  });

  router.post('/events/:eventId/rsvp', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const event = service.toggleEventRsvp(identity, req.params.eventId);
      res.json({ ok: true, event });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Tadbirga yozilib boʻlmadi' });
    }
  });

  // Notifications & Reports
  router.get('/notifications', (req, res) => {
    const identity = resolveIdentity(req);
    res.json({ ok: true, items: service.listNotifications(identity.userId) });
  });

  router.post('/notifications/read', (req, res) => {
    const identity = resolveIdentity(req);
    res.json(service.markNotificationsRead(identity.userId));
  });

  router.post('/reports', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const report = service.createReport(identity, req.body || {});
      res.status(201).json({ ok: true, report });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Shikoyat yuborilmadi' });
    }
  });

  // =========================================================================
  // ADMIN COMMUNITY MANAGEMENT ROUTES (STRICTLY RBAC STAFF PROTECTED)
  // =========================================================================
  router.get('/admin/overview', (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ ok: true, ...service.getAdminOverview() });
  });

  router.post('/admin/groups', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const group = service.adminCreateGroup(actor, req.body || {});
      res.status(201).json({ ok: true, group });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Guruh yaratilmadi' });
    }
  });

  router.patch('/admin/members/:userId', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const profile = service.adminUpdateMember(actor, req.params.userId, req.body || {});
      res.json({ ok: true, profile });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Aʼzo yangilanmadi' });
    }
  });

  router.post('/admin/quarantine/:messageId', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const decision = req.body?.decision === 'delete' ? 'delete' : 'approve';
      const message = service.adminResolveQuarantine(actor, req.params.messageId, decision, String(req.body?.note || ''));
      res.json({ ok: true, message });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Karantin qarori saqlanmadi' });
    }
  });

  router.post('/admin/reports/:reportId/resolve', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
      const report = service.adminResolveReport(actor, req.params.reportId, status, String(req.body?.resolutionNote || ''));
      res.json({ ok: true, report });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Shikoyat yopilmadi' });
    }
  });

  router.patch('/admin/ai-moderator', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const config = service.adminUpdateAiConfig(actor, req.body || {});
    res.json({ ok: true, config });
  });

  router.post('/admin/ai-moderator/daily-report', async (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const report = await service.adminGenerateDailyAiReport(actor);
      res.json({ ok: true, report });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'AI hisoboti tuzilmadi' });
    }
  });

  router.patch('/admin/points-rules', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const rules = service.adminUpdatePointsRules(actor, req.body || {});
    res.json({ ok: true, rules });
  });

  router.post('/admin/events', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      const event = service.createEvent(actor, req.body || {});
      res.status(201).json({ ok: true, event });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Tadbir yaratilmadi' });
    }
  });

  router.delete('/admin/stories/:storyId', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    try {
      res.json(service.adminRemoveStory(actor, req.params.storyId, String(req.body?.reason || '')));
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Story olib tashlanmadi' });
    }
  });

  return router;
}
