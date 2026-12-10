import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ZiyoDigitalLifeService } from './ziyoDigitalLifeService';
import type { CommunityIdentity } from './communityService';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ziyo-digital-life-test-'));

const userA: CommunityIdentity = {
  userId: 'user_alice',
  displayName: 'Alisher Karimov',
  username: 'alisher',
  isStaffAdmin: false,
};

const userB: CommunityIdentity = {
  userId: 'user_bob',
  displayName: 'Bobur Rahimov',
  username: 'bobur',
  isStaffAdmin: false,
};

const staffAdmin: CommunityIdentity = {
  userId: 'admin_main',
  displayName: 'ASAKA ZIYO Admin',
  username: 'menageradmin',
  isStaffAdmin: true,
  staffRole: 'super_admin',
};

function runTests() {
  const svc = new ZiyoDigitalLifeService({ dataDir: tmpDir });

  // 1. ZIYO Booking: creation, double-book prevention, HMAC QR verification, cancellation
  const booking = svc.createBooking(userA, {
    serviceId: 'svc-imam-consult',
    date: '2026-12-20',
    slot: '10:30',
    phone: '+998901234567',
    notes: 'Oilaviy maslahat',
  });
  assert.ok(booking.ticketCode.startsWith('AZB-'), 'Booking ticket code must use AZB prefix');
  assert.throws(
    () =>
      svc.createBooking(userB, {
        serviceId: 'svc-imam-consult',
        date: '2026-12-20',
        slot: '10:30',
        phone: '+998907654321',
      }),
    /band qilingan/i,
    'Double-booking same service/date/slot must fail'
  );
  const qrCheck = svc.verifyQrCode(booking.ticketCode);
  assert.equal(qrCheck.valid, true, 'Booking QR code must verify via HMAC');
  assert.throws(() => svc.cancelBooking(userB, booking.id), /oʻzingizning/i, 'User B cannot cancel User A booking');
  svc.adminUpdateBookingStatus(staffAdmin, booking.id, 'confirmed', 'Qabul tasdiqlandi');
  assert.equal(svc.listBookingData(userA).myBookings[0].status, 'confirmed');

  // 2. ZIYO Languages: quiz grading, XP & streak sync
  const langRes = svc.submitLanguageLessonQuiz(userA, 'lang-ar-01', [0, 1]);
  assert.equal(langRes.scorePercent, 100);
  assert.ok(langRes.xpAwarded >= 40);
  assert.equal(langRes.progress.streakDays, 1);

  // 3. ZIYO Mahalla: post, support, comment, admin moderation
  const post = svc.createMahallaPost(userA, {
    district: 'Niyozbotir',
    type: 'hashar',
    title: 'Koʻcha tozalash hashari',
    body: 'Yakshanba kuni ertalab mahalla ariqlarini tozalashga barchani chorlaymiz.',
  });
  svc.toggleMahallaSupport(userB, post.id);
  const commented = svc.addMahallaComment(userB, post.id, 'Albatta qatnashaman!');
  assert.equal(commented.supporterIds.length, 2);
  assert.equal(commented.comments.length, 1);
  svc.adminModerateMahallaPost(staffAdmin, post.id, { verified: true, pinned: true });

  // 4. ZIYO Volunteer: join, log hours, admin approval + QR certificate
  const camp = svc.adminCreateVolunteerCampaign(staffAdmin, {
    titleUz: 'Qishki koʻmak aksiyasi',
    description: 'Ehtiyojmand oilalarga issiq kiyim yetkazish.',
    category: 'food_drive',
    location: 'Asaka markaz',
    date: '2026-12-25',
    targetVolunteers: 15,
  });
  svc.toggleJoinVolunteerCampaign(userA, camp.id);
  const log = svc.logVolunteerHours(userA, {
    campaignId: camp.id,
    hours: 4,
    summary: '10 ta oilaga mahsulot yetkazildi',
  });
  const approvedLog = svc.adminVerifyVolunteerHours(staffAdmin, log.id, 'approved');
  assert.ok(approvedLog.certificateCode?.startsWith('AZV-'));
  assert.equal(svc.verifyQrCode(approvedLog.certificateCode!).valid, true);

  // 5. ZIYO Kids: scrypt-hashed parental PIN + age filter + star reward
  const kidsProfile = svc.updateKidsParentalControls(userA, {
    newPin: '2468',
    childName: 'Bilol',
    allowedAgeGroup: '4-6',
    dailyLimitMinutes: 20,
  });
  assert.equal(kidsProfile.hasPin, true);
  assert.throws(
    () => svc.updateKidsParentalControls(userA, { currentPin: '0000', allowedAgeGroup: '10-12' }),
    /PIN/i,
    'Wrong parental PIN must be rejected'
  );
  const kidsData = svc.getKidsData(userA);
  assert.ok(kidsData.stories.every((s) => s.ageGroup === '4-6'), 'Age filter must restrict stories to 4-6');
  const storyResult = svc.completeKidsStoryQuiz(userA, kidsData.stories[0].id, 0);
  assert.equal(storyResult.correct, true);
  assert.ok(storyResult.starsAwarded > 0);

  // 6. ZIYO Finance: strict user isolation & budget summary
  const txA = svc.addFinanceTransaction(userA, {
    type: 'income',
    category: 'Oylik maosh',
    amount: 5_000_000,
    date: '2026-12-05',
  });
  svc.addFinanceTransaction(userA, {
    type: 'sadaqa',
    category: 'Sadaqa va xayriya',
    amount: 250_000,
    date: '2026-12-05',
  });
  assert.equal(svc.getFinanceData(userB).transactions.length, 0, 'User B must NEVER see User A finances');
  assert.throws(() => svc.deleteFinanceTransaction(userB, txA.id), /tegishli emas/i);
  assert.equal(svc.getFinanceData(userA, '2026-12').summary.netBalance, 4_750_000);

  // 7. ZIYO Vault: real AES-256-GCM encryption, zero-plaintext disk persistence, strict isolation
  svc.initializeVaultPassphrase(userA, 'SuperSecretVaultKey#2026');
  const secretText = 'Mening maxfiy vasiyatnomam va bank rekvizitlarim 99887766';
  const vaultMeta = svc.createVaultItem(userA, {
    passphrase: 'SuperSecretVaultKey#2026',
    category: 'wasiyat',
    title: 'Shaxsiy vasiyatnoma',
    secretContent: secretText,
  });
  const rawStoreOnDisk = fs.readFileSync(path.join(tmpDir, 'ziyo_digital_life_store.json'), 'utf8');
  assert.equal(rawStoreOnDisk.includes(secretText), false, 'Plaintext vault secret must NEVER appear on disk');
  assert.equal(rawStoreOnDisk.includes('SuperSecretVaultKey#2026'), false, 'Vault passphrase must NEVER appear on disk');
  assert.throws(
    () => svc.decryptVaultItem(userA, vaultMeta.id, 'WrongPassphrase'),
    /notoʻgʻri/i,
    'Wrong vault passphrase must fail'
  );
  assert.throws(
    () => svc.decryptVaultItem(userB, vaultMeta.id, 'SuperSecretVaultKey#2026'),
    /Avval shaxsiy ombor|tegishli emas/i,
    'User B cannot decrypt User A vault record'
  );
  const decrypted = svc.decryptVaultItem(userA, vaultMeta.id, 'SuperSecretVaultKey#2026');
  assert.equal(decrypted.secretContent, secretText, 'Owner with valid passphrase must decrypt exact plaintext');

  // 8. Cross-Platform Activity Sync & Admin Module Toggle
  svc.recordActivity(userA, {
    platform: 'telegram_miniapp',
    moduleId: 'languages',
    title: 'Arab tili 1-dars',
    resumePath: '/ziyo/languages',
    progressPercent: 100,
  });
  assert.equal(svc.getActivities(userA).length, 1);

  svc.adminToggleModule(staffAdmin, 'booking', false, 'Profilaktika');
  assert.throws(() => svc.listBookingData(userA), /Profilaktika/i, 'Disabled module must block requests');
  svc.adminToggleModule(staffAdmin, 'booking', true);

  const adminOverview = svc.getAdminOverview();
  assert.ok(adminOverview.auditLogs.length >= 4, 'Admin actions must be recorded in audit logs');
  assert.equal(adminOverview.stats.encryptedVaultRecordsCount, 1);
  assert.equal('vaultItems' in adminOverview, false, 'Admin overview must never expose vault records');

  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL ZIYO DIGITAL LIFE SUPER APP TESTS PASSED (8/8 suites)');
}

runTests();
