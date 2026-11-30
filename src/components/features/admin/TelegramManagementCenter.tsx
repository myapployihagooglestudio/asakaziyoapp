import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Send,
  Smartphone,
  Terminal,
  ShieldCheck,
  Clock,
  RotateCcw,
  Rocket,
  History,
  Ban,
  CloudDownload,
} from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { getActiveAdminToken } from '../../../utils/firebaseClient';
import { PremiumEmojiManagerPanel } from './PremiumEmojiManagerPanel';

interface PlatformHealth {
  status?: string;
  botUsername?: string;
  mode?: string;
  tokenConfigured?: boolean;
  stats?: {
    totalUsers?: number;
    activeUsers?: number;
    blockedUsers?: number;
    totalBookmarks?: number;
    pendingSupportTickets?: number;
  };
  sync?: {
    pending?: number;
    processing?: number;
    completed?: number;
    delivered?: number;
    failed?: number;
    deadLetter?: number;
    workerRunning?: boolean;
  };
}

interface SyncOutboxItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  title?: string;
  payload?: { title?: string };
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'dead_letter';
  attempts: number;
  lastError?: string;
  updatedAt: string;
}

interface ReleaseSummary {
  version: string;
  buildCode: number;
  targetVersion?: string;
  targetBuildCode?: number;
  upcomingVersion?: string;
  upcomingBuildCode?: number;
  upcomingStatus?: string;
  upcomingMessageUz?: string;
  packageId: string;
  apkFilename?: string;
  canonicalDownloadFilename?: string;
  apkAvailable: boolean;
  signed: boolean;
  apksignerVerified: boolean;
  fileSizeDisplay: string;
  sha256Checksum: string;
  downloadCount?: number;
  source?: string;
  status?: string;
  statusMessageUz?: string;
}

interface RegistryReleaseItem {
  id: string;
  platform: string;
  versionName: string;
  versionCode: number;
  releaseChannel: string;
  releaseStatus: string;
  signed: boolean;
  apksignerVerified: boolean;
  fileName: string;
  fileSize: number;
  checksumSha256: string;
  isLatest: boolean;
  releaseDate: string;
  releaseNotesUz: string;
}

interface RollbackEntry {
  id: string;
  platform: string;
  fromVersion: string;
  toVersion: string;
  reason: string;
  actor: string;
  rolledBackAt: string;
}

interface ReleaseMonitoringPayload {
  pinnedSigningCertSha256: string;
  totalReleases: number;
  publishedByPlatform: Record<string, string>;
  warnings: string[];
  recentRollbacks: RollbackEntry[];
}

export const TelegramManagementCenter: React.FC = () => {
  const [health, setHealth] = useState<PlatformHealth | null>(null);
  const [outbox, setOutbox] = useState<SyncOutboxItem[]>([]);
  const [release, setRelease] = useState<ReleaseSummary | null>(null);
  const [allReleases, setAllReleases] = useState<RegistryReleaseItem[]>([]);
  const [monitoring, setMonitoring] = useState<ReleaseMonitoringPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const token = getActiveAdminToken();
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = authHeaders();
      const [hRes, sRes, rRes, listRes, monRes] = await Promise.all([
        fetch('/api/telegram/platform/health', { cache: 'no-store' }),
        fetch('/api/telegram/platform/sync/status', { headers, cache: 'no-store' }),
        fetch('/api/apk/info', { cache: 'no-store' }),
        fetch('/api/admin/releases', { headers, cache: 'no-store' }),
        fetch('/api/admin/releases/monitoring', { headers, cache: 'no-store' }),
      ]);

      if (hRes.ok) {
        const hJson = await hRes.json();
        setHealth(hJson);
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        const events = Array.isArray(sJson.recentEvents)
          ? sJson.recentEvents
          : Array.isArray(sJson.events)
          ? sJson.events
          : [];
        setOutbox(events.slice(0, 12));
      }
      if (rRes.ok) {
        const rJson = await rRes.json();
        setRelease(rJson.apk || rJson);
      }
      if (listRes.ok) {
        const lJson = await listRes.json();
        if (Array.isArray(lJson.releases)) {
          setAllReleases(lJson.releases);
        }
      }
      if (monRes.ok) {
        const mJson = await monRes.json();
        if (mJson.success) {
          setMonitoring(mJson);
        }
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Platforma maʼlumotlarini yuklashda xatolik.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSyncCommands = async () => {
    setActionBusy('commands');
    setNotice(null);
    try {
      const res = await fetch('/api/telegram/platform/commands/sync', {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'BotFather komandalarini sinxronlashda xatolik.');
      }
      setNotice({ type: 'ok', text: 'BotFather komandalari va menyu muvaffaqiyatli sinxronlandi.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Xatolik yuz berdi.' });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRetryFailed = async () => {
    setActionBusy('retry');
    setNotice(null);
    try {
      const res = await fetch('/api/telegram/platform/sync/retry-failed', {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Qayta yuborishda xatolik.');
      }
      setNotice({
        type: 'ok',
        text: `Qayta yuborishga navbatga qoʻshildi: ${json.retriedCount ?? 0} ta hodisa.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Xatolik yuz berdi.' });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSyncGitHubReleases = async () => {
    setActionBusy('sync_github');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/releases/sync-github', {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'GitHub Relizlarini sinxronlashda xatolik.');
      }
      setNotice({
        type: 'ok',
        text: `GitHub Releases tekshirildi. Faol Android reliz: v${json.activeAndroid?.version || '6.0.0'}.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Xatolik yuz berdi.' });
    } finally {
      setActionBusy(null);
    }
  };

  const handleReleaseAction = async (
    id: string,
    action: 'publish' | 'deprecate' | 'rollback'
  ) => {
    setActionBusy(`${action}:${id}`);
    setNotice(null);
    try {
      const bodyPayload =
        action === 'rollback'
          ? { reason: 'Admin panel orqali xavfsiz rollback bajarildi.' }
          : action === 'deprecate'
          ? { reason: 'Admin panel orqali eskirgan deb belgilandi.' }
          : {};
      const res = await fetch(`/api/admin/releases/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Reliz amali (${action}) rad etildi.`);
      }
      setNotice({
        type: 'ok',
        text:
          action === 'publish'
            ? `Reliz v${json.release?.versionName} muvaffaqiyatli nashr qilindi.`
            : action === 'rollback'
            ? `Xavfsiz rollback bajarildi -> v${json.release?.versionName} faol holatga qaytarildi.`
            : `Reliz v${json.release?.versionName} eskirgan (deprecated) holatga oʻtkazildi.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Reliz amalida xatolik yuz berdi.' });
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card elevated className="p-6 space-y-6 border border-[#c5a869]/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500" />
              <span>ASAKA ZIYO v7.0.0 — Markaziy Reliz, Telegram & Android Sinxronizatsiya Markazi</span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Web App, PWA, Android APK, Telegram Mini App, Telegram Bot va Backend boʻylab yagona reliz nazorati, Outbox navbati va xavfsiz rollback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
              <span>Yangilash</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncGitHubReleases}
              disabled={actionBusy === 'sync_github'}
            >
              <CloudDownload className="w-3.5 h-3.5 mr-1" />
              <span>GitHub APK Tekshirish</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSyncCommands}
              disabled={actionBusy === 'commands'}
            >
              <Terminal className="w-3.5 h-3.5 mr-1" />
              <span>BotFather Menyu Sinxron</span>
            </Button>
          </div>
        </div>

        {notice && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              notice.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {notice.type === 'ok' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-stone-200 dark:border-emerald-950 bg-stone-50/70 dark:bg-[#071614]/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-500 dark:text-stone-400">
              <span>Telegram Bot Holati</span>
              <Send className="w-4 h-4 text-[#c5a869]" />
            </div>
            <div className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {health?.tokenConfigured ? 'Faol (TELEGRAM_BOT_TOKEN1)' : 'Token kutilmoqda'}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
              <span>Rejim: {health?.mode || 'polling'}</span>
              <span>Foydalanuvchilar: {health?.stats?.totalUsers ?? 0}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-stone-200 dark:border-emerald-950 bg-stone-50/70 dark:bg-[#071614]/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-500 dark:text-stone-400">
              <span>Faol Android APK Reliz</span>
              <Smartphone className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <span>v{release?.version || '7.0.0'} (Build {release?.buildCode || 700})</span>
              {release?.apkAvailable && release?.signed && (
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              )}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
              <span>{release?.apkAvailable ? `Tayyor · ${release.fileSizeDisplay}` : 'Tayyorlanmoqda'}</span>
              <span>Yuklab olishlar: {release?.downloadCount ?? 0}</span>
            </div>
            {release?.upcomingVersion && release?.upcomingStatus === 'awaiting_ci_artifact' && (
              <div className="text-[11px] text-amber-600 dark:text-amber-300 font-medium pt-1">
                v{release.upcomingVersion} (Build {release.upcomingBuildCode}) kompilatsiya qilingan · RSA-4096 imzolashni kutmoqda.
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl border border-stone-200 dark:border-emerald-950 bg-stone-50/70 dark:bg-[#071614]/70 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-500 dark:text-stone-400">
              <span>Sinxronizatsiya Navbati (Outbox)</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {health?.sync?.completed ?? health?.sync?.delivered ?? 0} yetkazildi · {(health?.sync?.failed ?? 0) + (health?.sync?.deadLetter ?? 0)} xato
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
              <span>Kutilmoqda: {health?.sync?.pending ?? 0}</span>
              <button
                type="button"
                onClick={handleRetryFailed}
                disabled={actionBusy === 'retry'}
                className="text-[#c5a869] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Xatolarni qayta urinish</span>
              </button>
            </div>
          </div>
        </div>

        {/* Unified Multi-Platform Release Manager (Phase 7) */}
        <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-emerald-950/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Rocket className="w-3.5 h-3.5 text-[#c5a869]" />
              <span>Markaziy Reliz Reyestri ({allReleases.length} ta reliz)</span>
            </div>
            {monitoring?.pinnedSigningCertSha256 && (
              <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                Pinned RSA-4096: {monitoring.pinnedSigningCertSha256.slice(0, 16)}…
              </span>
            )}
          </div>

          {monitoring?.warnings && monitoring.warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
              {monitoring.warnings.map((w, i) => (
                <div key={i} className="text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {allReleases.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-emerald-950">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-100 dark:bg-[#071614] text-stone-600 dark:text-stone-300">
                  <tr>
                    <th className="py-2 px-3">Platforma</th>
                    <th className="py-2 px-3">Versiya</th>
                    <th className="py-2 px-3">Holat</th>
                    <th className="py-2 px-3">Fayl / Tekshiruv</th>
                    <th className="py-2 px-3 text-right">Boshqaruv</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-emerald-950/60">
                  {allReleases.map((rel) => (
                    <tr key={rel.id} className="bg-white dark:bg-[#091a18]">
                      <td className="py-2 px-3 font-mono text-[11px] font-semibold uppercase">{rel.platform}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        v{rel.versionName} ({rel.versionCode})
                        {rel.isLatest && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">
                            ACTIVE
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rel.releaseStatus === 'published'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : rel.releaseStatus === 'verified'
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              : rel.releaseStatus === 'deprecated' || rel.releaseStatus === 'failed'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {rel.releaseStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[11px] text-stone-500 dark:text-stone-400">
                        <div className="truncate max-w-[210px] font-mono">{rel.fileName || '—'}</div>
                        {rel.platform === 'android' && (
                          <div className="text-[10px]">
                            {rel.signed && rel.apksignerVerified ? 'Signed + Verified' : 'Artifact kutilmoqda'}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                        {rel.releaseStatus !== 'published' && (
                          <button
                            type="button"
                            onClick={() => void handleReleaseAction(rel.id, 'publish')}
                            disabled={actionBusy === `publish:${rel.id}`}
                            className="px-2 py-1 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 text-[10px] font-bold cursor-pointer"
                          >
                            Nashr
                          </button>
                        )}
                        {!rel.isLatest && (rel.releaseStatus === 'published' || rel.releaseStatus === 'deprecated' || rel.releaseStatus === 'verified') && (
                          <button
                            type="button"
                            onClick={() => void handleReleaseAction(rel.id, 'rollback')}
                            disabled={actionBusy === `rollback:${rel.id}`}
                            className="px-2 py-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>Rollback</span>
                          </button>
                        )}
                        {rel.releaseStatus === 'published' && !rel.isLatest && (
                          <button
                            type="button"
                            onClick={() => void handleReleaseAction(rel.id, 'deprecate')}
                            disabled={actionBusy === `deprecate:${rel.id}`}
                            className="px-2 py-1 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Eskirgan</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {monitoring?.recentRollbacks && monitoring.recentRollbacks.length > 0 && (
            <div className="p-3 rounded-xl border border-stone-200 dark:border-emerald-950 bg-stone-50/60 dark:bg-[#071614]/60 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Soʻnggi Rollback Tarixi
              </div>
              {monitoring.recentRollbacks.slice(0, 4).map((rb) => (
                <div key={rb.id} className="text-[11px] text-stone-600 dark:text-stone-300 flex flex-wrap justify-between gap-2">
                  <span>
                    <b>{rb.platform}</b>: v{rb.fromVersion} → v{rb.toVersion} ({rb.reason})
                  </span>
                  <span className="font-mono text-[10px] text-stone-400">{rb.actor}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Sync Outbox Table */}
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Soʻnggi Avtomatik Sinxronizatsiya Hodisalari
          </div>
          {outbox.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-stone-300 dark:border-emerald-950 text-xs text-stone-500 dark:text-stone-400 text-center">
              Hozircha sinxronizatsiya hodisalari qayd etilmagan. Admin panelda maqola, eʼlon, yangilik yoki namoz vaqti saqlanganda bu yerda koʻrinadi.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-emerald-950">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-100 dark:bg-[#071614] text-stone-600 dark:text-stone-300">
                  <tr>
                    <th className="py-2 px-3">Tur</th>
                    <th className="py-2 px-3">Amal</th>
                    <th className="py-2 px-3">Sarlavha / ID</th>
                    <th className="py-2 px-3">Holat</th>
                    <th className="py-2 px-3">Urinish</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-emerald-950/60">
                  {outbox.map((ev) => (
                    <tr key={ev.id} className="bg-white dark:bg-[#091a18]">
                      <td className="py-2 px-3 font-mono text-[11px]">{ev.entityType}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{ev.action}</td>
                      <td className="py-2 px-3 max-w-[260px] truncate">{ev.payload?.title || ev.title || ev.entityId}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            ev.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : ev.status === 'pending' || ev.status === 'processing'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {ev.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-stone-500">{ev.attempts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
      <PremiumEmojiManagerPanel />
    </div>
  );
};
