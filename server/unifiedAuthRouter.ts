/**
 * ASAKA ZIYO — Unified Dual Authentication, Permanent Profiles, RBAC & Brand Intro Router (2026)
 *
 * Mounted under `/api`:
 * - Public / Auth Gate:
 *   - GET  /api/intro/config
 *   - POST /api/auth/employee/login
 *   - POST /api/auth/employee/password-reset-request
 *   - POST /api/auth/telegram/start
 *   - GET  /api/auth/telegram/status/:token
 *   - POST /api/auth/telegram/miniapp
 *   - POST /api/auth/session/refresh
 *   - POST /api/auth/session/logout
 *   - GET  /api/auth/session
 *   - GET  /api/auth/sessions
 *   - POST /api/auth/sessions/:sessionId/revoke
 *   - DELETE /api/auth/account
 * - Admin & RBAC Management:
 *   - PUT  /api/admin/intro/config
 *   - GET  /api/admin/employees
 *   - POST /api/admin/employees
 *   - PATCH /api/admin/employees/:employeeId/role
 *   - PATCH /api/admin/employees/:employeeId/status
 *   - GET  /api/admin/users
 *   - PATCH /api/admin/users/:userId/status
 *   - GET  /api/admin/auth/sessions
 *   - POST /api/admin/auth/sessions/:sessionId/revoke
 *   - GET  /api/admin/auth/audit-logs
 */

import express, { NextFunction, Request, Response, Router } from 'express';
import {
  EmployeeRole,
  UnifiedAuthService,
} from '../src/services/unifiedAuthService';

export interface UnifiedAuthRouterDeps {
  authService: UnifiedAuthService;
  requireAdminAuth: (req: Request, res: Response, next: NextFunction) => void;
  sensitiveActionLimiter?: (req: Request, res: Response, next: NextFunction) => void;
  getLegacyAdminActor?: (req: Request) => { employeeId: string; role: EmployeeRole } | null;
}

function extractBearerToken(req: Request): string {
  const auth = String(req.headers.authorization || '').trim();
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const xTok = String(req.headers['x-session-token'] || '').trim();
  if (xTok) return xTok;
  return '';
}

function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || 'unknown';
}

export function createUnifiedAuthRouter(deps: UnifiedAuthRouterDeps): Router {
  const router = express.Router();
  const limit = deps.sensitiveActionLimiter || ((_req: Request, _res: Response, next: NextFunction) => next());

  const resolveAdminEmployeeActor = (req: Request): { employeeId: string; role: EmployeeRole } | null => {
    const token = extractBearerToken(req);
    if (token) {
      const verified = deps.authService.verifyAccessToken(token);
      if (verified.ok && verified.subjectType === 'employee') {
        return { employeeId: verified.employee.employeeId, role: verified.employee.role };
      }
    }
    if (deps.getLegacyAdminActor) {
      return deps.getLegacyAdminActor(req);
    }
    return null;
  };

  const requireEmployeeAdminRole = (allowedRoles: EmployeeRole[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const actor = resolveAdminEmployeeActor(req);
      if (!actor) {
        return deps.requireAdminAuth(req, res, next);
      }
      if (!allowedRoles.includes(actor.role)) {
        res.status(403).json({
          ok: false,
          error: `Ruxsat rad etildi: ushbu amal uchun ${allowedRoles.join(' / ')} roli talab qilinadi.`,
        });
        return;
      }
      (req as any).unifiedEmployeeActor = actor;
      next();
    };
  };

  // =========================================================================
  // 1. BRAND VIDEO INTRO CONFIG
  // =========================================================================

  router.get('/intro/config', (_req: Request, res: Response) => {
    res.json({ ok: true, config: deps.authService.getBrandIntroConfig() });
  });

  router.put(
    '/admin/intro/config',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN', 'MEDIA_MANAGER']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const result = await deps.authService.updateBrandIntroConfig(actor.employeeId, req.body || {});
      res.json({ ok: true, config: result.config, firestoreSynced: result.firestoreSynced });
    }
  );

  // =========================================================================
  // 2. EMPLOYEE LOGIN & PASSWORD RESET
  // =========================================================================

  router.post('/auth/employee/login', limit, async (req: Request, res: Response) => {
    const result = await deps.authService.loginEmployee({
      loginId: String(req.body?.loginId || req.body?.username || ''),
      password: String(req.body?.password || ''),
      deviceLabel: String(req.body?.deviceLabel || req.headers['user-agent'] || 'Web Browser').slice(0, 120),
      platform: req.body?.platform === 'pwa' ? 'pwa' : 'web',
      ip: getClientIp(req),
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/auth/employee/password-reset-request', limit, async (req: Request, res: Response) => {
    const result = await deps.authService.requestEmployeePasswordReset(
      String(req.body?.loginId || ''),
      getClientIp(req)
    );
    res.json(result);
  });

  // =========================================================================
  // 3. TELEGRAM ONE-TIME LOGIN & MINI APP HMAC VERIFICATION
  // =========================================================================

  router.post('/auth/telegram/start', limit, async (req: Request, res: Response) => {
    const result = await deps.authService.startTelegramLogin({
      platform: req.body?.platform === 'pwa' ? 'pwa' : 'web',
      deviceLabel: String(req.body?.deviceLabel || req.headers['user-agent'] || 'Web Browser').slice(0, 120),
      ip: getClientIp(req),
    });
    res.json(result);
  });

  router.get('/auth/telegram/status/:token', async (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim();
    if (!/^[a-f0-9]{24,96}$/i.test(token)) {
      res.status(400).json({ ok: false, error: 'Token formati notoʻgʻri.' });
      return;
    }
    const result = await deps.authService.pollTelegramLoginStatus(token, getClientIp(req));
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/auth/telegram/miniapp', limit, async (req: Request, res: Response) => {
    const initData = String(req.body?.initData || '');
    const result = await deps.authService.authenticateTelegramMiniApp({
      initData,
      deviceLabel: String(req.body?.deviceLabel || 'Telegram Mini App'),
      ip: getClientIp(req),
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  // =========================================================================
  // 4. SESSION VERIFICATION, REFRESH ROTATION, LOGOUT & EXPLICIT DELETION
  // =========================================================================

  router.get('/auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = deps.authService.verifyAccessToken(token);
    if (!verified.ok) {
      res.status(401).json({ ok: false, authenticated: false, error: verified.error });
      return;
    }
    if (verified.subjectType === 'employee') {
      res.json({
        ok: true,
        authenticated: true,
        subjectType: 'employee',
        sessionId: verified.session.sessionId,
        expiresAt: verified.session.expiresAt,
        employee: verified.employee,
      });
      return;
    }
    res.json({
      ok: true,
      authenticated: true,
      subjectType: 'user',
      sessionId: verified.session.sessionId,
      expiresAt: verified.session.expiresAt,
      user: verified.user,
    });
  });

  router.post('/auth/session/refresh', limit, async (req: Request, res: Response) => {
    const refreshToken = String(req.body?.refreshToken || '').trim();
    const result = await deps.authService.refreshSession(refreshToken, getClientIp(req));
    if (!result.ok) {
      res.status(401).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/auth/session/logout', async (req: Request, res: Response) => {
    const token = extractBearerToken(req) || String(req.body?.accessToken || '');
    await deps.authService.logoutSession(token, getClientIp(req));
    res.json({ ok: true, message: 'Sessiya yakunlandi. Profil maʼlumotlaringiz doimiy saqlandi.' });
  });

  router.get('/auth/sessions', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = deps.authService.verifyAccessToken(token);
    if (!verified.ok) {
      res.status(401).json({ ok: false, error: verified.error });
      return;
    }
    const subjectId = verified.session.subjectId;
    res.json({
      ok: true,
      currentSessionId: verified.session.sessionId,
      sessions: deps.authService.listActiveSessions(subjectId),
    });
  });

  router.post('/auth/sessions/:sessionId/revoke', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = deps.authService.verifyAccessToken(token);
    if (!verified.ok) {
      res.status(401).json({ ok: false, error: verified.error });
      return;
    }
    const isAdmin =
      verified.subjectType === 'employee' &&
      (verified.employee.role === 'SUPER_ADMIN' || verified.employee.role === 'ADMIN');
    const result = await deps.authService.revokeSessionById(String(req.params.sessionId || ''), {
      id: verified.session.subjectId,
      type: verified.subjectType,
      isAdmin,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/auth/account', limit, async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = deps.authService.verifyAccessToken(token);
    if (!verified.ok || verified.subjectType !== 'user') {
      res.status(401).json({ ok: false, error: 'Faqat tasdiqlangan foydalanuvchi oʻz hisobini oʻchira oladi.' });
      return;
    }
    const result = await deps.authService.deleteUserAccountExplicitly(
      verified.user.internalUserId,
      String(req.body?.confirmation || '')
    );
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, message: 'Hisobingiz va faol sessiyalaringiz oʻchirildi.' });
  });

  // =========================================================================
  // 5. ADMIN USER & EMPLOYEE MANAGER (STRICT RBAC + ANTI-ESCALATION)
  // =========================================================================

  router.get(
    '/admin/employees',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    (_req: Request, res: Response) => {
      res.json({ ok: true, employees: deps.authService.listEmployees() });
    }
  );

  router.post(
    '/admin/employees',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const result = await deps.authService.createEmployee(actor, {
        loginId: String(req.body?.loginId || ''),
        fullName: String(req.body?.fullName || ''),
        email: req.body?.email ? String(req.body.email) : undefined,
        password: String(req.body?.password || ''),
        role: String(req.body?.role || 'OPERATOR') as EmployeeRole,
        avatarUrl: req.body?.avatarUrl ? String(req.body.avatarUrl) : undefined,
      });
      if (!result.ok) {
        res.status(result.httpStatus).json({ ok: false, error: result.error });
        return;
      }
      res.json(result);
    }
  );

  router.patch(
    '/admin/employees/:employeeId/role',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const result = await deps.authService.updateEmployeeRole(
        actor,
        String(req.params.employeeId || ''),
        String(req.body?.role || '') as EmployeeRole
      );
      if (!result.ok) {
        res.status(result.httpStatus).json({ ok: false, error: result.error });
        return;
      }
      res.json(result);
    }
  );

  router.patch(
    '/admin/employees/:employeeId/status',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
      const result = await deps.authService.updateEmployeeStatus(
        actor,
        String(req.params.employeeId || ''),
        status
      );
      if (!result.ok) {
        res.status(result.httpStatus).json({ ok: false, error: result.error });
        return;
      }
      res.json(result);
    }
  );

  router.get(
    '/admin/users',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN', 'MODERATOR']),
    (_req: Request, res: Response) => {
      res.json({ ok: true, users: deps.authService.listUsers() });
    }
  );

  router.patch(
    '/admin/users/:userId/status',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN', 'MODERATOR']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
      const result = await deps.authService.updateUserStatus(
        actor,
        String(req.params.userId || ''),
        status
      );
      if (!result.ok) {
        res.status(result.httpStatus).json({ ok: false, error: result.error });
        return;
      }
      res.json(result);
    }
  );

  router.get(
    '/admin/auth/sessions',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    (_req: Request, res: Response) => {
      res.json({ ok: true, sessions: deps.authService.listActiveSessions() });
    }
  );

  router.post(
    '/admin/auth/sessions/:sessionId/revoke',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    async (req: Request, res: Response) => {
      const actor = resolveAdminEmployeeActor(req) || { employeeId: 'admin', role: 'SUPER_ADMIN' as EmployeeRole };
      const result = await deps.authService.revokeSessionById(String(req.params.sessionId || ''), {
        id: actor.employeeId,
        type: 'employee',
        isAdmin: true,
      });
      if (!result.ok) {
        res.status(result.httpStatus).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true });
    }
  );

  router.get(
    '/admin/auth/audit-logs',
    requireEmployeeAdminRole(['SUPER_ADMIN', 'ADMIN']),
    (req: Request, res: Response) => {
      const limit = Number(req.query.limit) || 120;
      res.json({ ok: true, logs: deps.authService.listAuditLogs(limit) });
    }
  );

  return router;
}
