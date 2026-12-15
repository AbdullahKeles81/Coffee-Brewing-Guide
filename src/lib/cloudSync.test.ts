import { test, vi, onTestFinished } from 'vitest';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { createEmptyAchievementState } from './achievements.ts';
import assert from 'node:assert/strict';
import {
  acknowledgeDeletes,
  buildCloudDelta,
  emptyPendingDeletes,
  mergeCloudChanges,
  pushCloudVault,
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
