import express, { Request, Response } from 'express';
import type { CommunityIdentity } from './communityService';
import type { ZiyoDigitalLifeService } from './ziyoDigitalLifeService';
import type {
  BookingStatus,
  LanguageTrackId,
  MahallaPostType,
  ZiyoPriorityModuleId,
} from '../src/types/ziyoDigitalLife';

export interface ZiyoDigitalLifeRouterDeps {
  service: ZiyoDigitalLifeService;
  resolveIdentity: (req: Request) => CommunityIdentity;
}

export function createZiyoDigitalLifeRouter(deps: ZiyoDigitalLifeRouterDeps): express.Router {
  const router = express.Router();
  const { service, resolveIdentity } = deps;

  const requireStaff = (req: Request, res: Response): CommunityIdentity | null => {
    const id = resolveIdentity(req);
    if (!id.isStaffAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Ushbu amal faqat vakolatli ASAKA ZIYO adminlari uchun ruxsat etilgan.',
      });
      return null;
    }
    return id;
  };

  // ==================== MODULES CONFIG, SYNC & QR VERIFICATION ====================

  router.get('/modules', (_req, res) => {
    res.json({ ok: true, modules: service.getModulesConfig() });
  });

  router.get('/sync/activity', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, activities: service.getActivities(identity) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Faoliyatni yuklab boʻlmadi' });
    }
  });

  router.post('/sync/activity', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const record = service.recordActivity(identity, req.body || {});
      res.status(201).json({ ok: true, activity: record });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Faoliyatni saqlab boʻlmadi' });
    }
  });

  router.get('/qr/verify/:code', (req, res) => {
    const result = service.verifyQrCode(req.params.code);
    res.json({ ok: true, verification: result });
  });

  // ==================== 1. ZIYO BOOKING ====================

  router.get('/booking', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      res.json({ ok: true, ...service.listBookingData(identity, date) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Bron maʼlumotlarini yuklab boʻlmadi' });
    }
  });

  router.post('/booking', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const booking = service.createBooking(identity, req.body || {});
      res.status(201).json({ ok: true, booking });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Bron yaratilmadi' });
    }
  });

  router.post('/booking/:bookingId/cancel', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const booking = service.cancelBooking(identity, req.params.bookingId);
      res.json({ ok: true, booking });
    } catch (err: any) {
      const status = /Faqat oʻzingizning/i.test(String(err?.message)) ? 403 : 400;
      res.status(status).json({ ok: false, error: err?.message || 'Bron bekor qilinmadi' });
    }
  });

  // ==================== 2. ZIYO LANGUAGES ====================

  router.get('/languages', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const track = typeof req.query.track === 'string' ? (req.query.track as LanguageTrackId) : undefined;
      res.json({ ok: true, ...service.getLanguagesData(identity, track) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Til darslarini yuklab boʻlmadi' });
    }
  });

  router.post('/languages/:lessonId/submit', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const answers = Array.isArray(req.body?.answers) ? req.body.answers.map(Number) : [];
      const result = service.submitLanguageLessonQuiz(identity, req.params.lessonId, answers);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Test natijasi saqlanmadi' });
    }
  });

  // ==================== 3. ZIYO MAHALLA ====================

  router.get('/mahalla', (req, res) => {
    try {
      const district = typeof req.query.district === 'string' ? req.query.district : undefined;
      const type = typeof req.query.type === 'string' && req.query.type !== 'all' ? (req.query.type as MahallaPostType) : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const posts = service.listMahallaPosts(district, type, search);
      res.json({ ok: true, posts });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Mahalla postlarini yuklab boʻlmadi' });
    }
  });

  router.post('/mahalla', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const post = service.createMahallaPost(identity, req.body || {});
      res.status(201).json({ ok: true, post });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Post yaratilmadi' });
    }
  });

  router.post('/mahalla/:postId/support', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const post = service.toggleMahallaSupport(identity, req.params.postId);
      res.json({ ok: true, post });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Amal bajarilmadi' });
    }
  });

  router.post('/mahalla/:postId/comments', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const post = service.addMahallaComment(identity, req.params.postId, String(req.body?.text || ''));
      res.status(201).json({ ok: true, post });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Izoh qoʻshilmadi' });
    }
  });

  router.post('/mahalla/:postId/report', (req, res) => {
    try {
      const result = service.reportMahallaPost(req.params.postId);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Shikoyat yuborilmadi' });
    }
  });

  // ==================== 4. ZIYO VOLUNTEER ====================

  router.get('/volunteer', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, ...service.getVolunteerData(identity) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Koʻngillilar maʼlumotini yuklab boʻlmadi' });
    }
  });

  router.post('/volunteer/:campaignId/join', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const campaign = service.toggleJoinVolunteerCampaign(identity, req.params.campaignId);
      res.json({ ok: true, campaign });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Aksiyaga qoʻshilib boʻlmadi' });
    }
  });

  router.post('/volunteer/hours', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const log = service.logVolunteerHours(identity, req.body || {});
      res.status(201).json({ ok: true, log });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Soat yozilmadi' });
    }
  });

  // ==================== 5. ZIYO KIDS ====================

  router.get('/kids', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, ...service.getKidsData(identity) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Bolalar boʻlimini yuklab boʻlmadi' });
    }
  });

  router.put('/kids/parental', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const profile = service.updateKidsParentalControls(identity, req.body || {});
      res.json({ ok: true, profile });
    } catch (err: any) {
      const status = /PIN/i.test(String(err?.message)) ? 403 : 400;
      res.status(status).json({ ok: false, error: err?.message || 'Ota-ona sozlamasi saqlanmadi' });
    }
  });

  router.post('/kids/stories/:storyId/complete', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const selectedIndex = Number(req.body?.selectedIndex);
      const result = service.completeKidsStoryQuiz(identity, req.params.storyId, selectedIndex);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Natija saqlanmadi' });
    }
  });

  // ==================== 6. ZIYO FINANCE (PRIVATE PER-USER) ====================

  router.get('/finance', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      res.json({ ok: true, ...service.getFinanceData(identity, month) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Moliyaviy maʼlumotlarni yuklab boʻlmadi' });
    }
  });

  router.post('/finance/transactions', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const transaction = service.addFinanceTransaction(identity, req.body || {});
      res.status(201).json({ ok: true, transaction });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Operatsiya qoʻshilmadi' });
    }
  });

  router.delete('/finance/transactions/:txId', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, ...service.deleteFinanceTransaction(identity, req.params.txId) });
    } catch (err: any) {
      res.status(404).json({ ok: false, error: err?.message || 'Operatsiya oʻchirilmadi' });
    }
  });

  router.put('/finance/budgets', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const budget = service.upsertFinanceBudget(identity, req.body || {});
      res.json({ ok: true, budget });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Budjet limiti saqlanmadi' });
    }
  });

  // ==================== 7. ZIYO VAULT (AES-256-GCM PRIVATE) ====================

  router.get('/vault/status', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.json({ ok: true, ...service.getVaultStatus(identity) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Ombor holatini yuklab boʻlmadi' });
    }
  });

  router.post('/vault/init', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      res.status(201).json({ ok: true, ...service.initializeVaultPassphrase(identity, String(req.body?.passphrase || '')) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Ombor faollashtirilmadi' });
    }
  });

  router.post('/vault/items', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const item = service.createVaultItem(identity, req.body || {});
      res.status(201).json({ ok: true, item });
    } catch (err: any) {
      const status = /notoʻgʻri/i.test(String(err?.message)) ? 403 : 400;
      res.status(status).json({ ok: false, error: err?.message || 'Yozuv shifrlanmadi' });
    }
  });

  router.post('/vault/items/:itemId/decrypt', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const item = service.decryptVaultItem(identity, req.params.itemId, String(req.body?.passphrase || ''));
      res.json({ ok: true, item });
    } catch (err: any) {
      const status = /notoʻgʻri|tegishli emas/i.test(String(err?.message)) ? 403 : 400;
      res.status(status).json({ ok: false, error: err?.message || 'Yozuv ochilmadi' });
    }
  });

  router.post('/vault/items/:itemId/delete', (req, res) => {
    try {
      const identity = resolveIdentity(req);
      const result = service.deleteVaultItem(identity, req.params.itemId, String(req.body?.passphrase || ''));
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const status = /notoʻgʻri|tegishli emas/i.test(String(err?.message)) ? 403 : 400;
      res.status(status).json({ ok: false, error: err?.message || 'Yozuv oʻchirilmadi' });
    }
  });

  // ==================== ADMIN CONTROL CENTER ====================

  router.get('/admin/overview', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    res.json({ ok: true, overview: service.getAdminOverview() });
  });

  router.patch('/admin/modules/:moduleId', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    try {
      const updated = service.adminToggleModule(
        admin,
        req.params.moduleId as ZiyoPriorityModuleId,
        Boolean(req.body?.enabled),
        req.body?.maintenanceNote
      );
      res.json({ ok: true, module: updated });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Modul holati oʻzgartirilmadi' });
    }
  });

  router.patch('/admin/bookings/:bookingId', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    try {
      const booking = service.adminUpdateBookingStatus(
        admin,
        req.params.bookingId,
        req.body?.status as BookingStatus,
        req.body?.adminNote
      );
      res.json({ ok: true, booking });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Bron holati yangilanmadi' });
    }
  });

  router.patch('/admin/mahalla/:postId', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    try {
      const post = service.adminModerateMahallaPost(admin, req.params.postId, req.body || {});
      res.json({ ok: true, post });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Mahalla posti moderatsiya qilinmadi' });
    }
  });

  router.post('/admin/volunteer/campaigns', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    try {
      const campaign = service.adminCreateVolunteerCampaign(admin, req.body || {});
      res.status(201).json({ ok: true, campaign });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Aksiya yaratilmadi' });
    }
  });

  router.patch('/admin/volunteer/hours/:logId', (req, res) => {
    const admin = requireStaff(req, res);
    if (!admin) return;
    try {
      const status = req.body?.status === 'rejected' ? 'rejected' : 'approved';
      const log = service.adminVerifyVolunteerHours(admin, req.params.logId, status);
      res.json({ ok: true, log });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Soat tasdiqlanmadi' });
    }
  });

  return router;
}
