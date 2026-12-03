import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { SURAHS_LIST } from '../src/data/quranData';
import { parseAppRoute } from '../src/utils/appRouter';
import { detectSocialUrlStatic } from '../src/services/socialMediaPostsHelper';
import { EditorialCmsService } from '../src/services/editorialCmsServer';
import { CommunityIdentity, CommunityService } from '../server/communityService';
import { createCommunityRouter } from '../server/communityRouter';

async function runTests() {
  console.log('=== ASAKA ZIYO Part A & Part B Verification Suite ===');

  // 1. Admin / Hifz / Community / Ask-Imam Routing
  assert.equal(parseAppRoute('/admin').tab, 'admin');
  assert.equal(parseAppRoute('/mamuriyat').tab, 'admin');
  assert.equal(parseAppRoute('/admin/social-posts').tab, 'admin');
  assert.equal(parseAppRoute('/hifz').tab, 'hifz_istiqomat');
  assert.equal(parseAppRoute('/community').tab, 'community');
  assert.equal(parseAppRoute('/hamjamiyat').tab, 'community');
  assert.equal(parseAppRoute('/ask-imam').tab, 'ask_imam');
  console.log('PASS [1/8] Direct URL & refresh routes (/admin, /mamuriyat, /hifz, /community, /hamjamiyat, /ask-imam)');

  // 2. Quran 114 Surahs completeness
  assert.equal(SURAHS_LIST.length, 114);
  const nums = new Set<number>();
  for (let i = 0; i < 114; i++) {
    const s = SURAHS_LIST[i];
    assert.equal(s.number, i + 1);
    nums.add(s.number);
    assert.ok(s.nameAr.trim().length > 0, `Surah ${s.number} missing Arabic name`);
    assert.ok(s.nameUz.trim().length > 0, `Surah ${s.number} missing Uzbek name`);
    assert.ok(s.numberOfAyahs > 0, `Surah ${s.number} missing ayah count`);
  }
  assert.equal(nums.size, 114);
  assert.ok(SURAHS_LIST[0].nameUz.includes('Fotiha'));
  assert.ok(SURAHS_LIST[113].nameUz.includes('Nos'));
  console.log('PASS [2/8] Quran 114 surahs verified (1..114, Arabic + Uzbek names, ayah counts)');

  // 3. Universal Social Media URL Resolver & Persistence
  const ytWatch = detectSocialUrlStatic('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.valid, true);
  assert.equal(ytWatch.platform, 'youtube');
  assert.equal(ytWatch.aspectRatio, '16:9');
  assert.ok(ytWatch.embedUrl?.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));

  const ytShort = detectSocialUrlStatic('https://youtube.com/shorts/abcdefghijk');
  assert.equal(ytShort.valid, true);
  assert.equal(ytShort.contentType, 'short');
  assert.equal(ytShort.aspectRatio, '9:16');

  const ytList = detectSocialUrlStatic('https://www.youtube.com/playlist?list=PL1234567890abcdef');
  assert.equal(ytList.valid, true);
  assert.equal(ytList.contentType, 'playlist');

  const fbVideo = detectSocialUrlStatic('https://www.facebook.com/watch/?v=1234567890123');
  assert.equal(fbVideo.valid, true);
  assert.equal(fbVideo.platform, 'facebook');
  assert.ok(fbVideo.embedUrl?.includes('facebook.com/plugins/video.php'));

  const fbPost = detectSocialUrlStatic('https://www.facebook.com/asakaziyo/posts/987654321');
  assert.equal(fbPost.valid, true);
  assert.equal(fbPost.platform, 'facebook');
  assert.ok(fbPost.embedUrl?.includes('facebook.com/plugins/post.php'));

  const igReel = detectSocialUrlStatic('https://www.instagram.com/reel/C9xYz123456/');
  assert.equal(igReel.valid, true);
  assert.equal(igReel.platform, 'instagram');
  assert.equal(igReel.contentType, 'reel');
  assert.equal(igReel.aspectRatio, '9:16');

  const igPost = detectSocialUrlStatic('https://www.instagram.com/p/C8aBc123456/');
  assert.equal(igPost.valid, true);
  assert.equal(igPost.contentType, 'post');

  const tiktok = detectSocialUrlStatic('https://www.tiktok.com/@asakaziyo/video/7345678901234567890');
  assert.equal(tiktok.valid, true);
  assert.equal(tiktok.platform, 'tiktok');
  assert.equal(tiktok.aspectRatio, '9:16');

  const mp4 = detectSocialUrlStatic('https://cdn.example.org/videos/juma-maruza.mp4');
  assert.equal(mp4.valid, true);
  assert.equal(mp4.platform, 'direct');
  assert.equal(mp4.contentType, 'video');

  assert.equal(detectSocialUrlStatic('https://unknown-unsupported-site.example/abc').valid, false);
  assert.equal(detectSocialUrlStatic('http://127.0.0.1:3000/secret.mp4').valid, false);
  console.log('PASS [3/8] Universal Media Resolver (YouTube/Shorts/Playlist, FB, IG, TikTok, Direct MP4, Invalid/SSRF rejection)');

  // 4. Editorial CMS Social Post persistence across reload
  const cmsTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-cms-test-'));
  const cmsUploads = path.join(cmsTmp, 'uploads');
  fs.mkdirSync(cmsUploads, { recursive: true });
  try {
    const cms = new EditorialCmsService({
      storePath: path.join(cmsTmp, 'editorial_cms.json'),
    });
    const saved = await cms.upsertSocialPost(
      {
        platform: 'youtube',
        originalUrl: 'https://youtube.com/shorts/abcdefghijk',
        title: 'Test Juma Shorts',
        aspectRatio: '9:16',
        status: 'published',
      },
      'admin-asakaziyo0'
    );
    assert.equal(saved.post.aspectRatio, '9:16');
    assert.equal(saved.post.contentType, 'short');

    const cmsReloaded = new EditorialCmsService({
      storePath: path.join(cmsTmp, 'editorial_cms.json'),
    });
    const found = cmsReloaded.getSocialPost(saved.post.id);
    assert.ok(found);
    assert.equal(found!.title, 'Test Juma Shorts');
    assert.equal(found!.aspectRatio, '9:16');
    console.log('PASS [4/8] Media post persistence across reload verified');
  } finally {
    fs.rmSync(cmsTmp, { recursive: true, force: true });
  }

  // 5-8. Community Service & HTTP RBAC
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-community-test-'));
  try {
    const service = new CommunityService({ dataDir: tmpDir });
    const staffAdmin: CommunityIdentity = {
      userId: 'emp_super_1',
      displayName: 'Ulugbek Admin',
      username: 'ulugbek_admin',
      isStaffAdmin: true,
      staffRole: 'SUPER_ADMIN',
    };
    const memberA: CommunityIdentity = {
      userId: 'user_ali',
      displayName: 'Ali Valiyev',
      username: 'ali_valiyev',
      isStaffAdmin: false,
    };
    const memberB: CommunityIdentity = {
      userId: 'user_odil',
      displayName: 'Odilbek Karimov',
      username: 'odil_karimov',
      isStaffAdmin: false,
    };
    service.ensureProfile(staffAdmin);
    service.ensureProfile(memberA);
    service.ensureProfile(memberB);

    // Chat CRUD, idempotency, edit timestamp, reply, reaction, pin, search
    const sent = await service.sendMessage(memberA, 'grp_umumiy', {
      text: 'Assalomu alaykum barcha Asaka ahli, xayrli kun!',
      clientMessageId: 'idem_001',
    });
    assert.ok(sent.pointsAwarded > 0);
    const dup = await service.sendMessage(memberA, 'grp_umumiy', {
      text: 'Assalomu alaykum barcha Asaka ahli, xayrli kun!',
      clientMessageId: 'idem_001',
    });
    assert.equal(dup.message.id, sent.message.id);
    assert.equal(dup.pointsAwarded, 0);

    const edited = service.editMessage(memberA, sent.message.id, 'Assalomu alaykum, xayrli va barakali kun!');
    assert.ok(edited.editedAt);
    assert.equal(edited.createdAt, sent.message.createdAt);

    const reply = await service.sendMessage(memberB, 'grp_umumiy', {
      text: 'Va alaykum assalom! Sizga ham xayrli kun tilaymiz.',
      replyToMessageId: sent.message.id,
    });
    assert.equal(reply.message.replyTo?.messageId, sent.message.id);

    const reacted = service.toggleReaction(memberB, sent.message.id, '🤲');
    assert.ok(reacted.reactions['🤲'].includes(memberB.userId));

    assert.throws(() => service.togglePinMessage(memberA, 'grp_umumiy', sent.message.id));
    const pinned = service.togglePinMessage(staffAdmin, 'grp_umumiy', sent.message.id);
    assert.equal(pinned.pinnedMessageId, sent.message.id);

    const searchRes = service.listMessages(memberA, 'grp_umumiy', { search: 'barakali' });
    assert.ok(searchRes.items.some((m) => m.id === sent.message.id));
    console.log('PASS [5/8] Community chat (CRUD, idempotency, edit timestamp, reply, reactions, pin RBAC, search)');

    // Anonymous Admin Messaging privacy + audit log
    await assert.rejects(() =>
      service.sendMessage(memberA, 'grp_umumiy', { text: 'Fake admin', asAnonymousAdmin: true })
    );
    const anonSent = await service.sendMessage(staffAdmin, 'grp_umumiy', {
      text: 'Rasmiy eʼlon: juma maʼruzasi soat 12:30 da boshlanadi.',
      asAnonymousAdmin: true,
    });
    const memberView = service.listMessages(memberA, 'grp_umumiy');
    const seenByMember = memberView.items.find((m) => m.id === anonSent.message.id)!;
    assert.equal(seenByMember.senderId, 'asaka_ziyo_admin');
    assert.equal(seenByMember.senderDisplayName, 'ASAKA ZIYO Maʼmuriyati');
    assert.equal(seenByMember.realSenderId, undefined);
    assert.equal(seenByMember.realSenderName, undefined);

    const audit = service
      .getAdminOverview()
      .auditLogs.find((l: any) => l.action === 'anonymous_admin_message_sent' && l.targetId === anonSent.message.id);
    assert.ok(audit);
    assert.equal(audit.details.realSenderId, staffAdmin.userId);
    console.log('PASS [6/8] Anonymous Admin Messaging hides personal identity & writes audit trail');

    // AI Moderator (scam quarantine, NO auto permanent ban, @AI answer) + DM privacy + Stories + Leaderboard + Reload
    const scamRes = await service.sendMessage(memberA, 'grp_umumiy', {
      text: 'Tez pul ishlash! 1xbet bonus olish uchun karta raqam va sms kodini yuboring!',
    });
    assert.equal(scamRes.message.moderationStatus, 'quarantined');
    assert.equal(service.ensureProfile(memberA).banned, false);
    assert.throws(() => service.adminUpdateMember(staffAdmin, memberA.userId, { ban: true }));

    const aiQ = await service.sendMessage(memberB, 'grp_umumiy', {
      text: '@AI Hamjamiyat qoidalari haqida qisqacha maʼlumot bering',
    });
    assert.ok(aiQ.aiReplyMessage?.isAiModerator);
    assert.ok(aiQ.aiReplyMessage?.senderDisplayName.includes('AI'));

    service.updateMyProfile(memberB, { whoCanDm: 'nobody' });
    assert.throws(() => service.openOrCreateDm(memberA, memberB.userId));
    service.updateMyProfile(memberB, { whoCanDm: 'everyone' });
    const dm = service.openOrCreateDm(memberA, memberB.userId);
    assert.equal(dm.type, 'dm');

    const st = service.createStory(memberA, {
      mediaType: 'text',
      text: 'Asaka bogʻida obodonlashtirish hashari!',
      privacy: 'all',
    });
    const stViewed = service.viewStory(memberB, st.id);
    assert.ok(stViewed.views.some((v) => v.userId === memberB.userId));

    service.updateMyProfile(memberA, { hideFromLeaderboard: true });
    const lb = service.getLeaderboard({ period: 'all_time', category: 'most_active' });
    assert.equal(lb.some((e) => e.userId === memberA.userId), false);

    const reloaded = new CommunityService({ dataDir: tmpDir });
    assert.ok(reloaded.listStories(memberB).active.some((x) => x.id === st.id));
    console.log('PASS [7/8] AI Moderator, DM privacy, Stories, Leaderboard hide-self & reload persistence');

    // HTTP RBAC test (403 for member, 200 for staff)
    const app = express();
    app.use(express.json());
    app.use(
      '/api/community',
      createCommunityRouter({
        service,
        resolveIdentity: (req) => (req.headers['x-test-role'] === 'admin' ? staffAdmin : memberA),
      })
    );
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const r403 = await fetch(`http://127.0.0.1:${port}/api/community/admin/overview`);
      assert.equal(r403.status, 403);
      const r200 = await fetch(`http://127.0.0.1:${port}/api/community/admin/overview`, {
        headers: { 'x-test-role': 'admin' },
      });
      assert.equal(r200.status, 200);
      const body = await r200.json();
      assert.equal(body.ok, true);
      console.log('PASS [8/8] HTTP RBAC verified (403 regular user, 200 authorized staff)');
    } finally {
      server.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('=== ALL 8 VERIFICATION SUITES PASSED ===');
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
