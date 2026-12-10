import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  HandHeart,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  XCircle,
} from 'lucide-react';
import { ziyoApi } from '../../../utils/ziyoDigitalLifeClient';
import type {
  BookingStatus,
  VolunteerCategory,
  ZiyoAdminOverview,
  ZiyoPriorityModuleId,
} from '../../../types/ziyoDigitalLife';

type SubTab = 'modules' | 'bookings' | 'mahalla' | 'volunteer' | 'audit';

export const ZiyoServicesAdminPanel: React.FC<{ onStatus?: (msg: string) => void }> = ({ onStatus }) => {
  const [tab, setTab] = useState<SubTab>('modules');
  const [overview, setOverview] = useState<ZiyoAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Volunteer Campaign form
  const [vcTitle, setVcTitle] = useState('');
  const [vcDesc, setVcDesc] = useState('');
  const [vcLoc, setVcLoc] = useState('Asaka shahri');
  const [vcDate, setVcDate] = useState(new Date().toISOString().slice(0, 10));
  const [vcTarget, setVcTarget] = useState(30);
  const [vcCategory, setVcCategory] = useState<VolunteerCategory>('mosque_hashar');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ziyoApi.adminOverview();
      setOverview(res.overview);
    } catch (err: any) {
      setError(err?.message || 'ZIYO xizmatlar boshqaruvini yuklab boʻlmadi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleModule = async (id: ZiyoPriorityModuleId, enabled: boolean) => {
    try {
      await ziyoApi.adminToggleModule(id, enabled);
      onStatus?.(`ZIYO ${id} moduli ${enabled ? 'yoqildi' : 'oʻchirildi'}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Modul holati oʻzgarmadi');
    }
  };

  const handleBookingStatus = async (bookingId: string, status: BookingStatus) => {
    try {
      await ziyoApi.adminUpdateBooking(bookingId, status);
      onStatus?.(`Bron holati «${status}» ga yangilandi.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Bron holati yangilanmadi');
    }
  };

  const handleModerateMahalla = async (postId: string, patch: { verified?: boolean; pinned?: boolean; status?: 'active' | 'resolved' | 'hidden' }) => {
    try {
      await ziyoApi.adminModerateMahalla(postId, patch);
      onStatus?.('Mahalla posti moderatsiya qilindi.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Moderatsiya bajarilmadi');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ziyoApi.adminCreateVolunteerCampaign({
        titleUz: vcTitle,
        description: vcDesc,
        category: vcCategory,
        location: vcLoc,
        date: vcDate,
        targetVolunteers: vcTarget,
      });
      setVcTitle('');
      setVcDesc('');
      onStatus?.('Yangi koʻngillilar aksiyasi yaratildi.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Aksiya yaratilmadi');
    }
  };

  const handleVerifyHours = async (logId: string, status: 'approved' | 'rejected') => {
    try {
      await ziyoApi.adminVerifyVolunteerHours(logId, status);
      onStatus?.(`Koʻngilli soati ${status === 'approved' ? 'tasdiqlandi va QR sertifikat berildi' : 'rad etildi'}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Amal bajarilmadi');
    }
  };

  if (loading && !overview) {
    return <div className="py-12 text-center text-sm text-stone-500">ZIYO Digital Life Admin Panel yuklanmoqda...</div>;
  }

  if (error && !overview) {
    return (
      <div className="p-5 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-300 space-y-2">
        <p>{error}</p>
        <button type="button" onClick={() => void load()} className="px-4 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-semibold cursor-pointer">
          Qayta urinish
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0B1B16] dark:text-[#F7F5F0]">
            ZIYO Digital Life Super App — Admin Control Center
          </h2>
          <p className="text-xs text-[#5F736C] dark:text-[#8EA39B]">
            Modullarni yoqish/oʻchirish, bronlarni tasdiqlash, mahalla va koʻngillilar moderatsiyasi, audit jurnali.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Yangilash</span>
        </button>
      </div>

      {/* KPI Metrics (privacy-safe: Vault & Finance show anonymized counts only) */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
            <div className="text-stone-500">Bronlar (kutilmoqda)</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{overview.stats.totalBookings} ({overview.stats.pendingBookings})</div>
          </div>
          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
            <div className="text-stone-500">Mahalla / Koʻngillilar</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{overview.stats.totalMahallaPosts} / {overview.stats.totalVolunteerCampaigns}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
            <div className="text-stone-500">Til oʻrganuvchilar / Kids</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{overview.stats.totalLanguageLearners} / {overview.stats.totalKidsStories}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
            <div className="text-stone-500">Shifrlangan Vault / Finance (anonim)</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{overview.stats.encryptedVaultRecordsCount} / {overview.stats.activeFinanceUsersCount}</div>
          </div>
        </div>
      )}

      {/* Subtabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-stone-200 dark:border-white/10">
        {[
          { id: 'modules' as SubTab, label: 'Modullar (ON/OFF)', icon: Sliders },
          { id: 'bookings' as SubTab, label: `Booking (${overview?.stats.pendingBookings ?? 0})`, icon: Calendar },
          { id: 'mahalla' as SubTab, label: 'Mahalla Moderatsiya', icon: MapPin },
          { id: 'volunteer' as SubTab, label: `Volunteer (${overview?.stats.pendingVolunteerHours ?? 0})`, icon: HandHeart },
          { id: 'audit' as SubTab, label: 'Audit Jurnali', icon: Shield },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D]'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {overview && tab === 'modules' && (
        <div className="divide-y divide-stone-200 dark:divide-white/10 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          {overview.modules.map((m) => (
            <div key={m.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold capitalize">ZIYO {m.id}</div>
                <div className="text-xs text-stone-500 tabular-nums">
                  {m.enabled ? 'Faol (barcha platformalarda ochiq)' : 'Oʻchirilgan (texnik tanaffus)'} · {m.updatedAt.slice(0, 16).replace('T', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleModule(m.id, !m.enabled)}
                className={`min-h-[36px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  m.enabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-300 dark:bg-white/15 text-stone-800 dark:text-stone-200'
                }`}
              >
                {m.enabled ? 'YOQILGAN' : 'OʻCHIRILGAN'}
              </button>
            </div>
          ))}
        </div>
      )}

      {overview && tab === 'bookings' && (
        <div className="divide-y divide-stone-200 dark:divide-white/10 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          {overview.bookings.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">Hozircha bronlar kelib tushmagan.</div>
          ) : (
            overview.bookings.map((b) => (
              <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <div className="text-sm font-semibold">{b.serviceTitle}</div>
                  <div className="text-stone-500 tabular-nums">
                    {b.userName} · {b.phone} · {b.date} {b.slot} · <span className="font-mono">{b.ticketCode}</span>
                  </div>
                  <div className="font-medium text-emerald-700 dark:text-emerald-400">Holat: {b.status}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleBookingStatus(b.id, 'confirmed')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tasdiqlash</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBookingStatus(b.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Rad etish</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {overview && tab === 'mahalla' && (
        <div className="divide-y divide-stone-200 dark:divide-white/10 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
          {overview.mahallaPosts.map((p) => (
            <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="text-sm font-semibold">{p.title}</div>
                <div className="text-stone-500">
                  {p.district} · {p.authorName} · status={p.status} · shikoyat={p.reportsCount}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleModerateMahalla(p.id, { verified: !p.verified })}
                  className="px-3 py-1.5 rounded-lg border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 text-xs font-semibold cursor-pointer"
                >
                  {p.verified ? 'Tasdiqni olish' : 'Tasdiqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleModerateMahalla(p.id, { status: p.status === 'hidden' ? 'active' : 'hidden' })}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 text-xs font-semibold cursor-pointer"
                >
                  {p.status === 'hidden' ? 'Tiklash' : 'Yashirish'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {overview && tab === 'volunteer' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateCampaign} className="p-4 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15] space-y-3">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>Yangi rasmiy koʻngillilar aksiyasi yaratish</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={vcTitle}
                onChange={(e) => setVcTitle(e.target.value)}
                placeholder="Aksiya nomi..."
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent text-xs"
              />
              <input
                type="text"
                required
                value={vcLoc}
                onChange={(e) => setVcLoc(e.target.value)}
                placeholder="Manzil"
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent text-xs"
              />
              <input
                type="date"
                value={vcDate}
                onChange={(e) => setVcDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent text-xs tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={vcCategory}
                onChange={(e) => setVcCategory(e.target.value as VolunteerCategory)}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-xs"
              >
                <option value="mosque_hashar">Masjid hashari</option>
                <option value="elderly_care">Keksalarga koʻmak</option>
                <option value="food_drive">Oziq-ovqat aksiyasi</option>
                <option value="education_tutor">Taʼlim yordam</option>
                <option value="eco_clean">Ekologiya</option>
              </select>
              <input
                type="number"
                min={1}
                max={1000}
                value={vcTarget}
                onChange={(e) => setVcTarget(Number(e.target.value))}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent text-xs tabular-nums"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#064E3B] dark:bg-[#10B981] text-white dark:text-[#04120D] text-xs font-semibold cursor-pointer">
                Yaratish
              </button>
            </div>
            <textarea
              rows={2}
              required
              value={vcDesc}
              onChange={(e) => setVcDesc(e.target.value)}
              placeholder="Aksiya tavsifi..."
              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent text-xs"
            />
          </form>

          <div className="divide-y divide-stone-200 dark:divide-white/10 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15]">
            {overview.volunteerHours.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-500">Tasdiqlash uchun yuborilgan soatlar yoʻq.</div>
            ) : (
              overview.volunteerHours.map((h) => (
                <div key={h.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold">{h.userName} · {h.hours} soat · {h.status}</div>
                    <div className="text-stone-500">{h.summary}</div>
                    {h.certificateCode && <div className="font-mono text-emerald-700 dark:text-emerald-400">{h.certificateCode}</div>}
                  </div>
                  {h.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleVerifyHours(h.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Tasdiqlash & QR
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVerifyHours(h.id, 'rejected')}
                        className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 font-semibold cursor-pointer"
                      >
                        Rad etish
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {overview && tab === 'audit' && (
        <div className="divide-y divide-stone-200 dark:divide-white/10 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#0D1A15] text-xs">
          {overview.auditLogs.length === 0 ? (
            <div className="p-6 text-center text-stone-500">Audit jurnali boʻsh.</div>
          ) : (
            overview.auditLogs.map((a) => (
              <div key={a.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{a.actorName}</span> · <span className="font-mono">{a.action}</span> ({a.module}) — {a.details}
                </div>
                <span className="text-stone-500 tabular-nums">{a.createdAt.slice(0, 19).replace('T', ' ')}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
