import { test, vi, onTestFinished } from 'vitest';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { createEmptyAchievementState } from './achievements.ts';
import assert from 'node:assert/strict';
import {
  acknowledgeDeletes,
  buildCloudDelta,
  createCloudVault,
  emptyPendingDeletes,
  MAX_SYNC_CHUNK_BYTES,
  mergeCloudChanges,
  pushCloudVault,
  splitSyncPayload,
  SYNC_CHUNK_LIMITS,
  type CloudVaultSnapshot,
  generateVaultKey,
  isValidVaultKey,
  normalizeVaultKey,
} from './cloudSync.ts';

test('generateVaultKey produces valid canonical DRIP keys with high uniqueness', () => {
  const keys = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const key = generateVaultKey();
    assert.match(key, /^DRIP(-[0-9A-HJKMNP-TV-Z]{5}){5}$/);
    assert.equal(isValidVaultKey(key), true);
    keys.add(key);
  }
  assert.equal(keys.size, 20);
});

test('normalizeVaultKey handles lowercase, spaces, missing hyphens, and optional DRIP prefix', () => {
  const key = generateVaultKey();
  const compact = key.replace(/^DRIP-/, '').replace(/-/g, '').toLowerCase();
  assert.equal(normalizeVaultKey(compact), key);
  assert.equal(normalizeVaultKey(`  ${key.toLowerCase()}  `), key);
  assert.equal(normalizeVaultKey(key.replace(/-/g, ' ')), key);
});

test('normalizeVaultKey and isValidVaultKey reject invalid characters and lengths', () => {
  assert.equal(normalizeVaultKey(''), null);
  assert.equal(normalizeVaultKey('DRIP-12345'), null);
  // Crockford Base32 excludes I, L, O, U
  assert.equal(normalizeVaultKey('DRIP-IIIII-LLLLL-OOOOO-UUUUU-12345'), null);
  assert.equal(isValidVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQR'), true);
  assert.equal(isValidVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQ'), false);
});

const original: CloudVaultSnapshot = {
  prefs: { lang: 'en', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
  roasts: INITIAL_ROASTS, drippers: INITIAL_DRIPPERS, recipes: INITIAL_RECIPES, logs: INITIAL_LOGS,
  achievements: createEmptyAchievementState(),
};

test('delta excludes unchanged, reordered and equivalent rows and sends additions and edits', () => {
  const clone = structuredClone(original);
  clone.logs.reverse();
  assert.equal(buildCloudDelta(clone, original).hasChanges, false);
  const newLog = { ...clone.logs[0], id: 'new' };
  clone.logs.push(newLog);
  clone.recipes[0].points += 1;
  const delta = buildCloudDelta(clone, original);
  assert.ok(delta.hasChanges);
  assert.equal(delta.prefsChanged, false);
  assert.deepEqual(delta.snapshot, {
    prefs: original.prefs, roasts: [], drippers: [], recipes: [clone.recipes[0]], logs: [newLog],
  });
  assert.ok(buildCloudDelta({ ...clone, prefs: { ...clone.prefs, lang: 'tr' } }, clone).prefsChanged);
});

test('acknowledging a push keeps deletions made while the request was in flight', () => {
  const sent = { ...emptyPendingDeletes(), recipes: ['first'] };
  const remaining = acknowledgeDeletes({ ...sent, recipes: ['first', 'second'], logs: ['third'] }, sent);
  assert.deepEqual(remaining, { ...emptyPendingDeletes(), recipes: ['second'], logs: ['third'] });
});

test('PUT retries only an achievement conflict, using the same delta', async () => {
  const calls: RequestInit[] = [];
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls.push(init);
    if (calls.length === 1) return Response.json({ error: 'achievement_sync_conflict' }, { status: 409 });
    if (calls.length === 2) return Response.json({ ok: true, updatedAt: 'now' });
    return Response.json({ error: 'vault_not_found' }, { status: 404 });
  });
  const delta = buildCloudDelta(original, { ...original, achievements: undefined });
  const result = await pushCloudVault(generateVaultKey(), delta.snapshot, undefined, { prefsChanged: false });
  assert.ok(result.ok);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body, calls[1].body);
  assert.equal(JSON.parse(String(calls[0].body)).prefsChanged, false);
  await assert.rejects(pushCloudVault(generateVaultKey(), delta.snapshot), { code: 'vault_not_found', status: 404 });
  assert.equal(calls.length, 3);
});

test('merge gives pending edits and deletes priority while accepting clean remote changes and deletions', () => {
  const local = structuredClone(original);
  local.recipes[0].title = 'Locally edited';
  local.roasts[0].name = 'Offline';
  local.prefs.selectedRecipes = { v60: 'new' };
  local.drippers.push({ ...local.drippers[0], id: 'custom' });
  const remote = structuredClone(original);
  remote.prefs.selectedRecipes = { clever: 'remote' };
  remote.recipes[0].title = 'Concurrent edit';
  remote.recipes[1].title = 'From cloud';
  remote.logs = [];
  const merged = mergeCloudChanges(remote, local, original, {
    ...emptyPendingDeletes(), drippers: [local.drippers[0].id], recipes: [local.recipes[2].id],
  });
  assert.equal(merged.recipes[0].title, 'Locally edited');
  assert.equal(merged.recipes[1].title, 'From cloud');
  assert.equal(merged.recipes.some(r => r.id === local.recipes[2].id), false);
  assert.deepEqual(merged.logs, []);
  assert.deepEqual(merged.prefs.selectedRecipes, { clever: 'remote', v60: 'new' });
  const { snapshot } = buildCloudDelta(merged, remote);
  assert.deepEqual(snapshot.drippers.map(row => row.id), ['custom']);
  assert.deepEqual(snapshot.recipes, [local.recipes[0]]);
  assert.deepEqual(snapshot.roasts, [local.roasts[0]]);
});

test('createCloudVault sends 1 POST for small vaults and chunks 1250 logs within worker limits', async () => {
  const requests: Array<{ path: string; method: string; body: Record<string, unknown> }> = [];
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    requests.push({
      path,
      method: init.method ?? 'GET',
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    });
    return Response.json({ ok: true, updatedAt: `2026-12-16T10:00:0${requests.length}Z` });
  });

  await createCloudVault(generateVaultKey(), original);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].path, '/api/vault');

  requests.length = 0;
  const manyLogs = Array.from({ length: 1250 }, (_, idx) => ({
    ...INITIAL_LOGS[0],
    id: `log-${idx}`,
    coffeeName: `Coffee ${idx}`,
  }));
  const largeSnapshot: CloudVaultSnapshot = { ...original, logs: manyLogs };
  const result = await createCloudVault(generateVaultKey(), largeSnapshot);
  assert.equal(result.ok, true);
  assert.equal(result.updatedAt, `2026-12-16T10:00:0${requests.length}Z`);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].path, '/api/vault');
  assert.ok(requests.length >= 3);

  const transmittedIds: string[] = [];
  const encoder = new TextEncoder();
  requests.forEach((req, idx) => {
    const rawBytes = encoder.encode(JSON.stringify(req.body)).byteLength;
    assert.ok(rawBytes <= MAX_SYNC_CHUNK_BYTES, `Chunk ${idx} exceeded byte limit: ${rawBytes}`);
    const logs = req.body.logs as Array<{ id: string }>;
    assert.ok(logs.length <= SYNC_CHUNK_LIMITS.logs);
    if (idx > 0) {
      assert.equal(req.method, 'PUT');
      assert.equal(req.path, '/api/sync');
      assert.equal(req.body.prefsChanged, false);
      assert.equal('achievements' in req.body, false);
    }
    transmittedIds.push(...logs.map((l) => l.id));
  });
  assert.equal(transmittedIds.length, 1250);
  assert.deepEqual(new Set(transmittedIds).size, 1250);
});

test('createCloudVault splits >1.5MB photo payloads and cleans up partial vault if a chunk fails', async () => {
  const requests: Array<{ path: string; method: string; bytes: number }> = [];
  onTestFinished(() => { vi.unstubAllGlobals(); });
  let putCount = 0;
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    const bytes = init.body ? new TextEncoder().encode(String(init.body)).byteLength : 0;
    requests.push({ path, method, bytes });
    if (method === 'PUT') {
      putCount += 1;
      if (putCount === 1) {
        return Response.json({ error: 'internal_error' }, { status: 500 });
      }
    }
    return Response.json({ ok: true, deleted: true, updatedAt: '2026-12-16T10:00:00Z' });
  });

  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(120_000);
  const heavyRoasts = Array.from({ length: 16 }, (_, idx) => ({
    ...INITIAL_ROASTS[0],
    id: `roast-${idx}`,
    name: `Roast ${idx}`,
    photoUrl: photo,
  }));
  const heavySnapshot: CloudVaultSnapshot = { ...original, roasts: heavyRoasts, logs: [] };
  const previewChunks = splitSyncPayload(heavySnapshot);
  assert.ok(previewChunks.length >= 2);
  for (const chunk of previewChunks) {
    assert.ok(new TextEncoder().encode(JSON.stringify(chunk)).byteLength <= MAX_SYNC_CHUNK_BYTES);
  }

  await assert.rejects(createCloudVault(generateVaultKey(), heavySnapshot), { status: 500 });
  assert.deepEqual(
    requests.map((r) => `${r.method} ${r.path}`),
    ['POST /api/vault', 'PUT /api/sync', 'DELETE /api/vault']
  );
});

test('pushCloudVault with replaceAll sends replaceAll and achievements only on chunk 0', async () => {
  const requests: Array<Record<string, unknown>> = [];
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    if (requests.length === 1) {
      return Response.json({ ok: true, updatedAt: 't1', achievements: original.achievements });
    }
    return Response.json({ ok: true, updatedAt: `t${requests.length}` });
  });

  const logs = Array.from({ length: 650 }, (_, idx) => ({ ...INITIAL_LOGS[0], id: `r-${idx}` }));
  const res = await pushCloudVault(
    generateVaultKey(),
    { ...original, logs },
    { ...emptyPendingDeletes(), logs: ['old-1', 'old-2'] },
    { replaceAll: true }
  );
  assert.equal(requests.length, 2);
  assert.equal(requests[0].replaceAll, true);
  assert.ok('achievements' in requests[0]);
  assert.equal(requests[1].replaceAll, undefined);
  assert.equal(requests[1].prefsChanged, false);
  assert.equal('achievements' in requests[1], false);
  assert.deepEqual(requests[1].deletedIds, { logs: ['old-1', 'old-2'] });
  assert.equal(res.updatedAt, 't2');
  assert.deepEqual(res.achievements, original.achievements);
});
