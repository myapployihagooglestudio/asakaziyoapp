import { AdminRoleConfig, AuditLogEntry, UserRole } from '../types';

export const ADMIN_ROLES_CONFIG: AdminRoleConfig[] = [
  {
    role: 'SUPER_ADMIN',
    labelUz: 'Bosh Maʼmur (Super Admin)',
    descriptionUz: 'Tizimning barcha 29 moduli, xavfsizlik, admin rollari, zaxira nusxalar va maʼlumotlar bazasi ustidan toʻliq nazorat.',
    permissions: ['all_access', 'manage_users', 'assign_roles', 'publish_prayer_schedule', 'manage_content', 'manage_quran_audio', 'manage_adhan_audio', 'broadcast_notifications', 'view_audit_logs', 'manage_backups'],
    allowedModules: ['*'],
    allowedActions: ['view', 'create', 'edit', 'publish', 'archive', 'delete', 'manage_permissions'],
  },
  {
    role: 'ADMIN',
    labelUz: 'Tizim Administratori (Admin)',
    descriptionUz: 'Barcha operatsion kontent, namoz vaqtlari, audio kutubxona va foydalanuvchilarni boshqarish (Super Admin hisoblarini oʻzgartirishdan tashqari).',
    permissions: ['manage_users', 'publish_prayer_schedule', 'manage_content', 'manage_quran_audio', 'manage_adhan_audio', 'broadcast_notifications', 'view_audit_logs', 'manage_backups'],
    allowedModules: ['*'],
    allowedActions: ['view', 'create', 'edit', 'publish', 'archive', 'delete'],
  },
  {
    role: 'CONTENT_MANAGER',
    labelUz: 'Kontent Boshqaruvchisi (Content Manager)',
    descriptionUz: 'Bosh sahifa, maqolalar, yangiliklar, eʼlonlar, hadislar, zikrlar, viktorina, kutubxona va masjid tadbirlarini nashr etish.',
    permissions: ['create_article', 'edit_article', 'publish_article', 'manage_announcements', 'manage_hadiths', 'manage_dhikrs', 'manage_quiz', 'manage_library', 'manage_events'],
    allowedModules: ['dashboard', 'home_featured', 'hadith', 'dhikr_duas', 'articles', 'news', 'announcements', 'quiz_bank', 'mosque_events', 'digital_library'],
    allowedActions: ['view', 'create', 'edit', 'publish', 'archive'],
  },
  {
    role: 'QURAN_AUDIO_MANAGER',
    labelUz: 'Qurʼon va Audio Boshqaruvchisi (Quran & Audio Manager)',
    descriptionUz: 'Qurʼon tarjimalari, qorilar, 114 sura audio katalogi, azon kutubxonasi hamda audio/video media fayllarini boshqarish.',
    permissions: ['manage_quran_translations', 'manage_quran_reciters', 'manage_quran_audio', 'manage_adhan_audio', 'manage_media_library'],
    allowedModules: ['dashboard', 'quran_translations', 'quran_reciters_audio', 'adhan_library', 'audio_video_media', 'reels_short_videos'],
    allowedActions: ['view', 'create', 'edit', 'publish', 'archive'],
  },
  {
    role: 'PRAYER_TIMES_MANAGER',
    labelUz: 'Namoz Vaqtlari Boshqaruvchisi (Prayer Times Manager)',
    descriptionUz: 'Asaka shahri kunlik va oylik namoz vaqtlari taqvimi hamda iqomat vaqtlarini kiritish va tasdiqlash huquqi.',
    permissions: ['edit_prayer_schedule', 'publish_prayer_schedule', 'preview_prayer_times'],
    allowedModules: ['dashboard', 'prayer_schedules'],
    allowedActions: ['view', 'create', 'edit', 'publish'],
  },
  {
    role: 'EDITOR',
    labelUz: 'Muharrir (Editor)',
    descriptionUz: 'Maqola, yangilik, hadis, zikr va tarjimalarni yaratish va tahrirlash (xavfsizlik va admin sozlamalariga kira olmaydi).',
    permissions: ['edit_drafts', 'suggest_edits', 'review_content', 'manage_translations'],
    allowedModules: ['dashboard', 'articles', 'news', 'announcements', 'hadith', 'dhikr_duas', 'languages_translations'],
    allowedActions: ['view', 'create', 'edit'],
  },
  {
    role: 'MODERATOR',
    labelUz: 'Moderator (Comments & Q&A)',
    descriptionUz: 'Izohlar, foydalanuvchi murojaatlari, Imomdan soʻrang savollari va Telegram qoralamalarini koʻrib chiqish hamda moderatsiya qilish.',
    permissions: ['moderate_comments', 'reply_inquiries', 'answer_imam_questions', 'review_drafts'],
    allowedModules: ['dashboard', 'comments_moderation', 'ask_imam', 'notifications_broadcast'],
    allowedActions: ['view', 'edit', 'publish', 'archive'],
  },
  {
    role: 'ANALYST',
    labelUz: 'Tahlilchi (Read-Only Analyst)',
    descriptionUz: 'Barcha tahlillar, koʻrishlar, yoqtirishlar, saqlangan kontent va tizim jurnallarini faqat oʻqish rejimida kuzatish.',
    permissions: ['view_dashboard', 'view_reports', 'view_audit_logs', 'view_analytics'],
    allowedModules: ['dashboard', 'engagement_analytics', 'favorites_saved', 'audit_logs'],
    allowedActions: ['view'],
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [];
