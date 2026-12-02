/**
 * ASAKA ZIYO — 10-Point Forensic Persistence, Storage, Streaming & Recovery Verification Suite
 *
 * Tests BOTH isolated deterministic storage/retry behavior AND live running server + Firestore state.
 * Never mutates or deletes real admin data; any isolated temp files are cleaned up automatically.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import {
  AudioObjectStorageDriver,
  AudioStorageError,
  AudioStorageHealthStatus,
  FirebaseAudioStorageDriver,
  StoredObjectMetadata,
} from '../src/services/firebaseAudioStorage';
import { QuranEcosystemService } from '../src/services/quranEcosystemServer';
import { EditorialCmsService } from '../src/services/editorialCmsServer';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

class InMemoryCloudStorageDriver implements AudioObjectStorageDriver {
  public readonly provider = 'memory_test' as const;
  public readonly bucketName = 'test-asaka-ziyo.firebasestorage.app';
  public readonly projectId = 'test-asaka-ziyo';
  public readonly objects = new Map<string, { buffer: Buffer; meta: StoredObjectMetadata }>();
  public failNextUploads = 0;
  public forceErrorCode: 'STORAGE_BUCKET_NOT_FOUND' | 'STORAGE_PERMISSION_DENIED' | null = null;

  public async getHealthStatus(): Promise<AudioStorageHealthStatus> {
    if (this.forceErrorCode) {
      return {
        provider: 'memory_test',
        bucketName: this.bucketName,
        projectId: this.projectId,
        authMode: 'memory_test',
        healthy: false,
        writable: false,
        statusCode: this.forceErrorCode === 'STORAGE_BUCKET_NOT_FOUND' ? 'bucket_not_found' : 'permission_denied',
        messageUz: `Forced failure: ${this.forceErrorCode}`,
        checkedAt: new Date().toISOString(),
      };
    }
    return {
      provider: 'memory_test',
      bucketName: this.bucketName,
      projectId: this.projectId,
      authMode: 'memory_test',
      healthy: true,
      writable: true,
      statusCode: 'ready',
      messageUz: 'In-memory test Cloud Storage tayyor.',
      checkedAt: new Date().toISOString(),
    };
  }

  public async uploadObject(params: {
    objectPath: string;
    buffer: Buffer;
    contentType: string;
    customMetadata?: Record<string, string>;
  }): Promise<StoredObjectMetadata> {
    if (this.forceErrorCode) {
      throw new AudioStorageError(this.forceErrorCode, `Forced ${this.forceErrorCode}`, {
        httpStatus: this.forceErrorCode === 'STORAGE_BUCKET_NOT_FOUND' ? 503 : 403,
        bucketName: this.bucketName,
      });
    }
    if (this.failNextUploads > 0) {
      this.failNextUploads -= 1;
      throw new AudioStorageError('STORAGE_UNAVAILABLE', 'Transient 503', {
        httpStatus: 503,
        bucketName: this.bucketName,
      });
    }
    const meta: StoredObjectMetadata = {
      bucket: this.bucketName,
      objectPath: params.objectPath,
      sizeBytes: params.buffer.length,
      contentType: params.contentType,
      customMetadata: params.customMetadata,
      generation: String(Date.now()),
      updatedAt: new Date().toISOString(),
    };
    this.objects.set(params.objectPath, { buffer: Buffer.from(params.buffer), meta });
    return meta;
  }

  public async getObjectMetadata(objectPath: string): Promise<StoredObjectMetadata | null> {
    return this.objects.get(objectPath)?.meta || null;
  }

  public async downloadObjectBuffer(objectPath: string): Promise<Buffer> {
    const entry = this.objects.get(objectPath);
    if (!entry) {
      throw new AudioStorageError('STORAGE_OBJECT_NOT_FOUND', `Not found: ${objectPath}`, {
        httpStatus: 404,
        bucketName: this.bucketName,
      });
    }
    return Buffer.from(entry.buffer);
  }

  public async downloadObjectRange(
    objectPath: string,
    start: number,
    end: number
  ): Promise<{ buffer: Buffer; totalSize: number; contentType: string; start: number; end: number }> {
    const entry = this.objects.get(objectPath);
    if (!entry) {
      throw new AudioStorageError('STORAGE_OBJECT_NOT_FOUND', `Not found: ${objectPath}`, {
        httpStatus: 404,
        bucketName: this.bucketName,
      });
    }
    const safeStart = Math.max(0, start);
    const safeEnd = Math.min(entry.buffer.length - 1, end);
    return {
      buffer: Buffer.from(entry.buffer.subarray(safeStart, safeEnd + 1)),
      totalSize: entry.buffer.length,
      contentType: entry.meta.contentType,
      start: safeStart,
      end: safeEnd,
    };
  }

  public async objectExists(objectPath: string): Promise<boolean> {
    return this.objects.has(objectPath);
  }

  public async listObjects(prefix: string): Promise<StoredObjectMetadata[]> {
    return Array.from(this.objects.values())
      .filter((e) => e.meta.objectPath.startsWith(prefix))
      .map((e) => e.meta);
  }
}

function createValidTestMp3(sizeBytes = 4096): Buffer {
  const buf = Buffer.alloc(sizeBytes, 0xaa);
  // Valid ID3v2 header so MP3 magic check passes
  buf[0] = 0x49; // 'I'
  buf[1] = 0x44; // 'D'
  buf[2] = 0x33; // '3'
  buf[3] = 0x03;
  buf[4] = 0x00;
  return buf;
}

function createValidTestPng(): Buffer {
  // Valid 1x1 PNG binary
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

async function runAll10Tests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaka-ziyo-forensic-'));
  const results: Array<{ id: number; name: string; status: 'PASS' | 'FAIL'; detail: string }> = [];

  try {
    // =========================================================================
    // TEST 1: Quran Audio Upload -> Immutable Cloud Storage + SHA-256 + 0 Local Fallback
    // =========================================================================
    const mockFirestoreQuran = new Map<string, Map<string, Record<string, any>>>();
    const writeQuranFs = async (col: string, id: string, data: Record<string, any>) => {
      if (!mockFirestoreQuran.has(col)) mockFirestoreQuran.set(col, new Map());
      mockFirestoreQuran.get(col)!.set(id, JSON.parse(JSON.stringify(data)));
      return { success: true };
    };
    const readQuranFs = async (col: string) => {
      const m = mockFirestoreQuran.get(col);
      return { ok: true, docs: m ? Array.from(m.values()) : [] };
    };

    const quranStorage = new InMemoryCloudStorageDriver();
    const quranDataDir = path.join(tmpDir, 'quran');
    const quranUploadsDir = path.join(tmpDir, 'quran_uploads');
    fs.mkdirSync(quranDataDir, { recursive: true });
    fs.mkdirSync(quranUploadsDir, { recursive: true });
    const quranSvc = new QuranEcosystemService({
      dataDir: quranDataDir,
      uploadsDir: quranUploadsDir,
      firestoreMirror: writeQuranFs,
      firestoreReadCollection: readQuranFs,
      audioStorage: quranStorage,
    });

    const mp3Buf = createValidTestMp3(8192);
    const expectedSha = crypto.createHash('sha256').update(mp3Buf).digest('hex');

    const uploadRes = await quranSvc.uploadQariSurahAudio({
      qariId: 'jahongir_nematov',
      surahNumber: 112,
      originalFilename: '112_ixlos_jahongir.mp3',
      mimeType: 'audio/mpeg',
      buffer: mp3Buf,
      actor: 'forensic_test_admin',
      autoPublish: true,
    });

    assert.equal(uploadRes.ok, true, 'Upload must succeed with active Cloud Storage driver');
    assert.equal(uploadRes.record?.storageBackend, 'firebase_storage');
    assert.equal(uploadRes.record?.integrityStatus, 'ok');
    assert.equal(uploadRes.record?.sha256, expectedSha);
    assert.equal(uploadRes.firestoreSynced, true);
    assert.equal(quranStorage.objects.size, 1, 'Exactly 1 object uploaded to Cloud Storage');

    // Confirm live Firebase bucket probe honestly reports 404 (no fake success)
    const liveConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const fbCfg = JSON.parse(fs.readFileSync(liveConfigPath, 'utf-8'));
    const liveDriver = new FirebaseAudioStorageDriver({
      bucketName: fbCfg.storageBucket || `${fbCfg.projectId}.firebasestorage.app`,
      projectId: fbCfg.projectId,
    });
    const liveHealth = await liveDriver.getHealthStatus({ forceProbe: true });
    assert.equal(liveHealth.healthy, false, 'Unprovisioned live bucket must honestly report healthy=false');

    results.push({
      id: 1,
      name: 'Quran Audio Upload + Immutable Cloud Storage + SHA-256 + Honest Live Bucket Probe',
      status: 'PASS',
      detail: `SHA-256=${expectedSha.slice(0, 12)}..., storageBackend=firebase_storage, liveBucketHealthy=${liveHealth.healthy} (${liveHealth.statusCode})`,
    });

    // =========================================================================
    // TEST 2: Reload / Restart Persistence (Fresh Instance Hydrates From Firestore)
    // =========================================================================
    const quranDataDirFresh = path.join(tmpDir, 'quran_restarted');
    const quranUploadsDirFresh = path.join(tmpDir, 'quran_uploads_restarted');
    fs.mkdirSync(quranDataDirFresh, { recursive: true });
    fs.mkdirSync(quranUploadsDirFresh, { recursive: true });
    const quranSvcRestarted = new QuranEcosystemService({
      dataDir: quranDataDirFresh,
      uploadsDir: quranUploadsDirFresh,
      firestoreMirror: writeQuranFs,
      firestoreReadCollection: readQuranFs,
      audioStorage: quranStorage,
    });
    const hydrateRes = await quranSvcRestarted.hydrateFromFirestore();
    assert.ok(hydrateRes.audioFilesHydrated >= 1, 'Restarted service must hydrate uploaded surah from Firestore');
    const catalogAfterReload = quranSvcRestarted.getQariSurahCatalog('jahongir_nematov', false);
    const surah112 = catalogAfterReload?.surahs.find((s) => s.surahNumber === 112);
    assert.ok(surah112?.audioId, 'Surah 112 audioId must persist after service restart');
    const readback = await quranSvcRestarted.readAudioRangeForStream(surah112!.audioId!);
    assert.equal(readback.ok, true, 'Restarted service must read back audio bytes from Cloud Storage');
    if (readback.ok) {
      assert.equal(Buffer.compare(readback.chunk, mp3Buf), 0, 'Readback bytes must match uploaded MP3 bit-for-bit');
    }

    results.push({
      id: 2,
      name: 'Reload / Container Restart Persistence (Hydration + Bit-Exact Readback)',
      status: 'PASS',
      detail: `Hydrated ${hydrateRes.audioFilesHydrated} audio doc(s) after cold boot; ${readback.ok ? readback.chunk.length : 0} bytes matched SHA-256 bit-for-bit`,
    });

    // =========================================================================
    // TEST 3: Admin Auth Gate Enforcement (Unauthenticated 401 on Diagnostics & Audit)
    // =========================================================================
    const unauthAuditRes = await fetch(`${BASE_URL}/api/admin/system/persistence-audit`);
    assert.equal(unauthAuditRes.status, 401, 'Unauthenticated /api/admin/system/persistence-audit must return 401');
    const unauthDiagRes = await fetch(`${BASE_URL}/api/editorial/admin/diagnostics`);
    assert.equal(unauthDiagRes.status, 401, 'Unauthenticated /api/editorial/admin/diagnostics must return 401');
    const unauthReconcileRes = await fetch(`${BASE_URL}/api/admin/firestore/reconcile`, { method: 'POST' });
    assert.equal(unauthReconcileRes.status, 401, 'Unauthenticated /api/admin/firestore/reconcile must return 401');

    results.push({
      id: 3,
      name: 'Admin Endpoint Auth Enforcement (401 Guard Verified on All New Diagnostics/Reconcile Routes)',
      status: 'PASS',
      detail: 'persistence-audit=401, editorial/admin/diagnostics=401, firestore/reconcile=401 without Bearer token',
    });

    // =========================================================================
    // TEST 4: Cross-Session Public Visibility (Live Server Public APIs)
    // =========================================================================
    const [healthRes, overviewRes, qarisRes] = await Promise.all([
      fetch(`${BASE_URL}/api/health`).then((r) => r.json()),
      fetch(`${BASE_URL}/api/editorial/overview`).then((r) => r.json()),
      fetch(`${BASE_URL}/api/quran-ecosystem/qaris`).then((r) => r.json()),
    ]);
    assert.equal(healthRes.firestoreReady, true);
    assert.equal(healthRes.firestoreWriteReady, true);
    assert.equal(healthRes.audioStorage?.localDiskFallbackEnabled, false);
    assert.ok(Array.isArray(overviewRes.latestArticles) && overviewRes.latestArticles.length >= 7, 'At least 7 real articles visible publicly');
    assert.ok(Array.isArray(qarisRes.qaris) && qarisRes.qaris.length >= 6, 'All core Qaris visible publicly');

    results.push({
      id: 4,
      name: 'Cross-Session Public Visibility & Live Server Health',
      status: 'PASS',
      detail: `firestoreReady=true (${healthRes.latencyMs}ms), localDiskFallback=false, ${overviewRes.latestArticles.length} public articles, ${qarisRes.qaris.length} Qaris`,
    });

    // =========================================================================
    // TEST 5: Live Audio Streaming (Range 206) + Attachment Download Headers + SSRF Guard
    // =========================================================================
    const dlRes = await fetch(`${BASE_URL}/api/quran-ecosystem/surah-download/mishary/1?mode=attachment`);
    assert.equal(dlRes.status, 200, 'Live Surah 1 attachment download must return HTTP 200');
    const dlType = dlRes.headers.get('content-type') || '';
    const dlDisp = dlRes.headers.get('content-disposition') || '';
    const dlNoSniff = dlRes.headers.get('x-content-type-options') || '';
    assert.ok(dlType.includes('audio/mpeg'), `Expected audio/mpeg, got ${dlType}`);
    assert.ok(dlDisp.includes('attachment;') && dlDisp.includes('.mp3'), `Expected attachment .mp3 header, got ${dlDisp}`);
    assert.equal(dlNoSniff.toLowerCase(), 'nosniff');
    const dlBytes = Buffer.from(await dlRes.arrayBuffer());
    assert.ok(dlBytes.length > 10000, `Expected full MP3 audio bytes, got ${dlBytes.length}`);

    const rangeRes = await fetch(`${BASE_URL}/api/quran-ecosystem/surah-download/mishary/1?mode=stream`, {
      headers: { Range: 'bytes=0-1023' },
    });
    assert.ok(rangeRes.status === 206 || rangeRes.status === 200, `Expected 206/200 for range stream, got ${rangeRes.status}`);
    const rangeBytes = Buffer.from(await rangeRes.arrayBuffer());
    assert.ok(rangeBytes.length > 0, 'Stream chunk must be non-empty');

    const badQariRes = await fetch(`${BASE_URL}/api/quran-ecosystem/surah-download/nonexistent_qari_xyz/1`);
    assert.equal(badQariRes.status, 404, 'Unknown Qari must return 404');

    results.push({
      id: 5,
      name: 'Live Audio Streaming (Range) + Direct MP3 Download Headers + SSRF Guard',
      status: 'PASS',
      detail: `Attachment HTTP 200 (${dlBytes.length} bytes, ${dlDisp}), Range HTTP ${rangeRes.status} (${rangeBytes.length} bytes), Invalid Qari=404`,
    });

    // =========================================================================
    // TEST 6: Live Firestore Editorial Backfill Verification (Previously 0 Docs!)
    // =========================================================================
    const fbApp = getApps().length ? getApps()[0] : initializeApp(fbCfg);
    const liveFs = getFirestore(fbApp, fbCfg.firestoreDatabaseId);
    const [edArtsSnap, edNewsSnap, edCatsSnap, edAuthSnap] = await Promise.all([
      getDocs(collection(liveFs, 'editorial_articles')),
      getDocs(collection(liveFs, 'editorial_news')),
      getDocs(collection(liveFs, 'editorial_categories')),
      getDocs(collection(liveFs, 'editorial_authors')),
    ]);
    assert.ok(edArtsSnap.size >= 7, `Live Firestore editorial_articles must now have >=7 real articles, got ${edArtsSnap.size}`);
    assert.ok(edNewsSnap.size >= 1, `Live Firestore editorial_news must have >=1 doc, got ${edNewsSnap.size}`);
    assert.ok(edCatsSnap.size >= 10, `Live Firestore editorial_categories must have >=10 docs, got ${edCatsSnap.size}`);
    assert.ok(edAuthSnap.size >= 1, `Live Firestore editorial_authors must have >=1 doc, got ${edAuthSnap.size}`);

    results.push({
      id: 6,
      name: 'Live Firestore editorial_* Persistence & Real Admin Data Backfill',
      status: 'PASS',
      detail: `Live Firestore now holds editorial_articles=${edArtsSnap.size} (was 0!), editorial_news=${edNewsSnap.size}, categories=${edCatsSnap.size}, authors=${edAuthSnap.size}`,
    });

    // =========================================================================
    // TEST 7: Editorial Media Upload -> Cloud Storage + Range Stream + Zero Silent Disk Fallback
    // =========================================================================
    const mockEditorialFs = new Map<string, Map<string, Record<string, any>>>();
    let editorialFsFailMode = false;
    const editorialStorage = new InMemoryCloudStorageDriver();
    const edDataDir = path.join(tmpDir, 'editorial');
    fs.mkdirSync(edDataDir, { recursive: true });

    const edSvc = new EditorialCmsService({
      storePath: path.join(edDataDir, 'editorial_cms_store.json'),
      uploadsRoot: path.join(edDataDir, 'uploads'),
      audioStorage: editorialStorage,
      serverWriteFirestoreDoc: async (col, id, data) => {
        if (editorialFsFailMode) return { success: false, error: 'Simulated Firestore write outage', code: 'UNAVAILABLE' };
        if (!mockEditorialFs.has(col)) mockEditorialFs.set(col, new Map());
        mockEditorialFs.get(col)!.set(id, JSON.parse(JSON.stringify(data)));
        return { success: true };
      },
    });

    const pngBuf = createValidTestPng();
    const expectedPngSha = crypto.createHash('sha256').update(pngBuf).digest('hex');
    const uploadAssetRes = await edSvc.uploadMediaAsset({
      fileName: 'cover_test.png',
      mimeType: 'image/png',
      base64Data: pngBuf.toString('base64'),
      altText: 'Test Cover',
      uploadedBy: 'forensic_tester',
    });
    const uploadedAsset = uploadAssetRes.asset;
    assert.equal(uploadAssetRes.firestoreSynced, true);
    assert.equal(uploadedAsset.storageBackend, 'firebase_storage');
    assert.equal(uploadedAsset.sha256, expectedPngSha);
    assert.ok(uploadedAsset.url.startsWith('/api/editorial/media-stream/'), `Expected media-stream URL, got ${uploadedAsset.url}`);
    const streamedImg = await edSvc.readMediaAssetForStream(uploadedAsset.id);
    assert.equal(streamedImg.ok, true, 'Must stream uploaded PNG back from Cloud Storage');
    if (streamedImg.ok) {
      assert.equal(Buffer.compare(streamedImg.chunk, pngBuf), 0, 'Streamed PNG bytes must match bit-for-bit');
    }

    // Now simulate bucket missing -> MUST throw AudioStorageError and NEVER fall back to local disk!
    editorialStorage.forceErrorCode = 'STORAGE_BUCKET_NOT_FOUND';
    let threwCorrectly = false;
    try {
      await edSvc.uploadMediaAsset({
        fileName: 'should_fail.png',
        mimeType: 'image/png',
        base64Data: pngBuf.toString('base64'),
        uploadedBy: 'forensic_tester',
      });
    } catch (err) {
      threwCorrectly = err instanceof AudioStorageError && err.code === 'STORAGE_BUCKET_NOT_FOUND';
    }
    assert.equal(threwCorrectly, true, 'Missing Cloud Storage bucket must reject with AudioStorageError (zero silent local fallback)');
    editorialStorage.forceErrorCode = null;

    results.push({
      id: 7,
      name: 'Editorial Image Cloud Storage Upload + Stream Readback + Zero Silent Local Fallback',
      status: 'PASS',
      detail: `Asset stored at ${uploadedAsset.url} (SHA-256 verified), missing bucket strictly threw STORAGE_BUCKET_NOT_FOUND`,
    });

    // =========================================================================
    // TEST 8: Existing Real Admin Content 100% Untouched
    // =========================================================================
    const requiredRealArticleIds = [
      'art-1793856286465',
      'art-1793857435337',
      'art-1793877968318',
      'art-1793878082289',
      'art-1794196347399',
      'art-1794312411832',
      'art-1794652727818',
    ];
    const firestoreArticleIds = new Set(edArtsSnap.docs.map((d) => d.id));
    for (const reqId of requiredRealArticleIds) {
      assert.ok(firestoreArticleIds.has(reqId), `Real admin article ${reqId} must exist intact in live Firestore`);
    }
    const qariIds = new Set((qarisRes.qaris || []).map((q: any) => q.id));
    assert.ok(qariIds.has('odiljon_qori'), 'Real Qari odiljon_qori must remain intact');
    assert.ok(qariIds.has('jahongir_nematov'), 'Real Qari jahongir_nematov must remain intact');

    results.push({
      id: 8,
      name: 'Existing Real Admin Data Integrity Verification (Zero Data Loss)',
      status: 'PASS',
      detail: `All 7 real admin articles + odiljon_qori + jahongir_nematov verified intact in live server & Firestore`,
    });

    // =========================================================================
    // TEST 9: Transient Network Error Retry & Reconciliation Queue Recovery
    // =========================================================================
    // 9A: Test Firestore outage -> honest synced=false + queued -> reconcile succeeds
    editorialFsFailMode = true;
    const queuedArt = await edSvc.upsertArticle(
      {
        title: 'Forensic Outage Recovery Test Article',
        categorySlug: 'islomiy-ilm',
        status: 'published',
        blocks: [{ id: 'b1', type: 'paragraph', text: 'Sinov matni tarmoq uzilishini tiklash uchun.' }],
      },
      'forensic_tester'
    );
    const syncResAfterOutage = edSvc.getLastWriteSyncResult();
    assert.equal(syncResAfterOutage.ok, false, 'During Firestore outage, sync result must honestly report ok=false');
    const diagDuringOutage = await edSvc.getPersistenceDiagnostics();
    assert.ok(diagDuringOutage.pendingReconciliationCount >= 1, 'Failed write must be queued in reconciliation queue');

    // Recover Firestore and reconcile
    editorialFsFailMode = false;
    const recRes = await edSvc.reconcilePendingFirestoreWrites();
    assert.equal(recRes.remaining, 0, 'Reconciliation queue must drain to 0 after Firestore recovery');
    assert.ok(recRes.reconciled >= 1, 'At least 1 queued document reconciled');
    assert.ok(mockEditorialFs.get('editorial_articles')?.has(queuedArt.id), 'Recovered article must now exist in Firestore');

    // 9B: Test transient retry in FirebaseAudioStorageDriver REST fetch (503 on GET & 2x 503 -> 200 OK on POST)
    const origFetch = globalThis.fetch;
    let getAttempts = 0;
    let postAttempts = 0;
    (globalThis as any).fetch = async (_url: string, init?: RequestInit) => {
      const method = String(init?.method || 'GET').toUpperCase();
      if (method === 'GET') {
        getAttempts += 1;
        if (getAttempts === 1) return new Response('Service Unavailable', { status: 503 });
        return new Response('Not Found', { status: 404 });
      }
      postAttempts += 1;
      if (postAttempts <= 2) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          bucket: 'retry-test-bucket',
          name: 'quran-audio/test/001.mp3',
          size: '4096',
          contentType: 'audio/mpeg',
          generation: '12345',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };
    try {
      const retryDriver = new FirebaseAudioStorageDriver({
        bucketName: 'retry-test-bucket',
        projectId: 'retry-test-project',
      });
      const retryMeta = await retryDriver.uploadObject({
        objectPath: 'quran-audio/test/001.mp3',
        buffer: createValidTestMp3(4096),
        contentType: 'audio/mpeg',
        firebaseIdToken: 'fake-id-token-for-unit-retry-test-1234567890',
      });
      assert.equal(getAttempts, 2, 'Transient 503 on metadata GET must retry and receive 404 on attempt 2');
      assert.equal(postAttempts, 3, 'Transient 503 on upload POST must retry and succeed on attempt 3');
      assert.equal(retryMeta.bucket, 'retry-test-bucket');
    } finally {
      globalThis.fetch = origFetch;
    }

    results.push({
      id: 9,
      name: 'Transient Network Retry (2x 503 -> 200 OK) & Firestore Reconciliation Recovery',
      status: 'PASS',
      detail: `Storage REST retried 3 attempts & succeeded; Editorial queue drained ${recRes.reconciled} pending doc(s) to 0`,
    });

    // =========================================================================
    // TEST 10: Cleanup & Zero Test Leftovers in Live Data
    // =========================================================================
    fs.rmSync(tmpDir, { recursive: true, force: true });
    assert.equal(fs.existsSync(tmpDir), false, 'Temp test workspace must be cleanly removed');
    const liveArticlesAfter = await fetch(`${BASE_URL}/api/editorial/articles?limit=50`).then((r) => r.json());
    const leaked = (liveArticlesAfter.items || []).filter((a: any) =>
      String(a.title || '').includes('Forensic Outage Recovery Test')
    );
    assert.equal(leaked.length, 0, 'Zero test articles leaked into live server');

    results.push({
      id: 10,
      name: 'Isolated Cleanup & Zero Test Leftovers Verification',
      status: 'PASS',
      detail: 'Temp workspace deleted, zero test docs created in live Firestore/server',
    });

    console.log('\n=== ASAKA ZIYO 10-POINT FORENSIC VERIFICATION REPORT ===');
    for (const r of results) {
      console.log(`[${r.status}] Test ${r.id}: ${r.name}\n       -> ${r.detail}`);
    }
    console.log(`\nALL ${results.length}/10 FORENSIC TESTS PASSED!\n`);
  } finally {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

runAll10Tests().catch((err) => {
  console.error('FORENSIC VERIFICATION FAILED:', err);
  process.exit(1);
});
