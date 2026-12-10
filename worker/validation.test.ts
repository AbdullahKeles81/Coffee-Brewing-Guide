import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Database, D1PreparedStatement } from './env.ts';
import worker from './index.ts';
import { hashVaultKey, normalizeVaultKey } from './vaultCrypto.ts';
import { MAX_PHOTO_DATA_URL_LENGTH, validateSyncPayload } from './validation.ts';
import { createEmptyAchievementState, toLocalDateKey } from '../src/lib/achievements.ts';

function sqliteD1(sqlite: DatabaseSync): D1Database {
  return {
    prepare(query) {
      let bindings: SQLInputValue[] = [];
      const execute = async <T>() => ({
        results: sqlite.prepare(query).all(...bindings) as T[],
        success: true,
        meta: {},
      });
      return {
        bind(...values) {
          bindings = values.map((value) => (value ?? null) as SQLInputValue);
          return this;
        },
        async first<T>() {
          return (await execute<T>()).results[0] ?? null;
        },
        run: execute,
        all: execute,
      };
    },
    batch<T>(statements: D1PreparedStatement[]) {
      return Promise.all(statements.map((statement) => statement.all<T>()));
    },
  };
}

const emptyVaultPayload = {
  prefs: { lang: 'en', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
  roasts: [], drippers: [], recipes: [], logs: [],
};

test('sync validates optional achievement state and rejects malformed or oversized progress', () => {
  const achievements = createEmptyAchievementState();
  const accepted = validateSyncPayload({ ...emptyVaultPayload, achievements });
  assert.ok(accepted.ok);
  assert.deepEqual(accepted.data.achievements, achievements);
  const legacy = validateSyncPayload(emptyVaultPayload);
  assert.ok(legacy.ok);
  assert.equal(legacy.data.achievements, undefined);

  for (const invalid of [
    null, [], {}, { ...achievements, extra: true },
    { ...achievements, unlocked: { incorrect: '2026-01-01T00:00:00.000Z' } },
    { ...achievements, unlocked: { impatient: '2026-02-30T00:00:00.000Z' } },
    { ...achievements, counters: { ...achievements.counters, stickerDownloads: -1 } },
    { ...achievements, counters: { ...achievements.counters, nightBrews: 1.5 } },
    { ...achievements, counters: { ...achievements.counters, totalRealBrews: Number.MAX_SAFE_INTEGER + 1 } },
    { ...achievements, counters: { ...achievements.counters, skippedBlooms: '1' } },
    { ...achievements, counters: { ...achievements.counters, morningBrewDates: ['2026-04-31'] } },
    { ...achievements, counters: { ...achievements.counters, morningBrewDates: Array(36_601).fill('2026-01-01') } },
    { ...achievements, counters: { ...achievements.counters, brewedMethods: ['espresso'] } },
    { ...achievements, counters: { ...achievements.counters, dailyTimerRuns: { ['__proto__']: ['x'] } } },
    { ...achievements, counters: { ...achievements.counters, dailyTimerRuns: { '2026-01-01': ['x'.repeat(301)] } } },
    { ...achievements, counters: { ...achievements.counters, dailyTimerRuns: { '2026-01-01': Array(201).fill('v60::a') } } },
    { ...achievements, counters: { ...achievements.counters, dailyTimerRuns: Object.fromEntries(
      Array.from({ length: 15 }, (_, i) => [`2026-01-${String(i + 1).padStart(2, '0')}`, ['v60::a']]),
    ) } },
  ]) {
    assert.deepEqual(validateSyncPayload({ ...emptyVaultPayload, achievements: invalid }), {
      ok: false, error: 'invalid_achievements',
    });
  }
});

test('D1 Vault round-trips achievements, merges concurrent device writes and supports a demo reset', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const migration of ['0001_init.sql', '0002_recipe_selection.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${migration}`, import.meta.url), 'utf8'));
  }
  const env = { DB: sqliteD1(sqlite), ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const headers = { 'X-Vault-Key': 'DRIP-01234-56789-ABCDE-FGHJK-MNPQR' };
  const request = (path: string, method: string, body?: unknown) =>
    worker.fetch(new Request(`https://example.com/api/${path}`, {
      headers, method, ...(body ? { body: JSON.stringify(body) } : {}),
    }), env, ctx);
  const read = async () => {
    const response = await request('sync', 'GET');
    assert.equal(response.status, 200);
    return (await response.json()).achievements;
  };

  const original = createEmptyAchievementState();
  original.unlocked.recipe_engineer = '2026-01-02T00:00:00.000Z';
  original.counters.customRecipesBuilt = 1;
  original.counters.brewedMethods = ['v60'];
  original.counters.morningBrewDates = ['2026-01-31'];
  const today = toLocalDateKey(new Date());
  original.counters.dailyTimerRuns = { [today]: ['v60::a'] };
  assert.equal((await request('vault', 'POST', { ...emptyVaultPayload, achievements: original })).status, 201);
  assert.deepEqual(await read(), original);

  const deviceB = createEmptyAchievementState();
  deviceB.unlocked.recipe_engineer = '2026-01-01T00:00:00.000Z';
  deviceB.counters.brewedMethods = ['clever'];
  deviceB.counters.morningBrewDates = ['2026-02-01'];
  deviceB.counters.dailyTimerRuns = { [today]: ['clever::b'] };
  deviceB.counters.stickerDownloads = 8;
  const deviceC = createEmptyAchievementState();
  deviceC.counters.brewedMethods = ['frenchpress'];
  deviceC.counters.morningBrewDates = ['2026-02-02'];
  deviceC.counters.dailyTimerRuns = { [today]: ['frenchpress::c'] };
  deviceC.counters.stickerDownloads = 5;
  const responses = await Promise.all([deviceB, deviceC].map((achievements) =>
    request('sync', 'PUT', { ...emptyVaultPayload, achievements })));
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.ok((await response.json()).achievements);
  }
  const merged = await read();
  assert.equal(merged.unlocked.recipe_engineer, deviceB.unlocked.recipe_engineer);
  assert.ok(merged.unlocked.versatile);
  assert.ok(merged.unlocked.morning_ritual);
  assert.ok(merged.unlocked.comparison_maniac);
  assert.equal(merged.counters.stickerDownloads, 8);
  assert.deepEqual(merged.counters.dailyTimerRuns[today], ['clever::b', 'frenchpress::c', 'v60::a']);
  assert.equal((await request('sync', 'PUT', emptyVaultPayload)).status, 200);
  assert.deepEqual(await read(), merged);
  const reset = createEmptyAchievementState();
  assert.equal((await request('sync', 'PUT', { ...emptyVaultPayload, replaceAll: true, achievements: reset })).status, 200);
  assert.deepEqual(await read(), reset);
});

test('sync preserves brewedAt and reorders existing logs by their brew time', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const env = { DB: sqliteD1(sqlite), ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const headers = { 'X-Vault-Key': 'DRIP-01234-56789-ABCDE-FGHJK-MNPQR' };
  const syncUrl = 'https://example.com/api/sync';
  const older = {
    id: 'older', coffeeName: 'Test Coffee', methodId: 'v60', durationSec: 180, score: 4,
    brewedAt: '2026-06-01T12:00:00.000Z',
  };
  const newer = { ...older, id: 'newer', score: 5, brewedAt: '2026-06-02T12:00:00.000Z' };
  const payload = {
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
    roasts: [], drippers: [], recipes: [], logs: [older, newer],
  };
  const validated = validateSyncPayload(payload);
  assert.ok(validated.ok);
  assert.deepEqual(validated.data.logs, [older, newer]);

  const sync = () => worker.fetch(new Request(syncUrl, {
    method: 'PUT', headers, body: JSON.stringify(payload),
  }), env, ctx);
  const assertOrdered = async () => {
    const response = await worker.fetch(new Request(syncUrl, { headers }), env, ctx);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).logs, [newer, older]);
  };

  assert.equal((await sync()).status, 200);
  await assertOrdered();
  sqlite.prepare('UPDATE brew_logs SET created_at = ? WHERE id = ?').run('2099-01-01T00:00:00.000Z', older.id);
  assert.equal((await sync()).status, 200);
  await assertOrdered();
});

test('hashVaultKey produces deterministic 64-char hex digest that never exposes plaintext', async () => {
  const key = normalizeVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQR');
  assert.ok(key);
  const hash1 = await hashVaultKey(key);
  const hash2 = await hashVaultKey(key);
  assert.equal(hash1, hash2);
  assert.match(hash1, /^[0-9a-f]{64}$/);
  assert.equal(hash1.includes('01234'), false);
});

test('validateSyncPayload accepts valid snapshot and rejects oversized photos or invalid prefs', () => {
  const valid = validateSyncPayload({
    prefs: {
      lang: 'tr',
      tempUnit: 'C',
      activeRoastId: 'ethiopia_yirgacheffe',
      activeDripperId: 'v60',
    },
    roasts: [
      {
        id: 'ethiopia_yirgacheffe',
        name: 'Ethiopia Yirgacheffe',
        originNote: 'Washed, Heirloom',
        process: 'Washed',
        varietal: 'Heirloom',
        roastLevel: 'Light Roast',
        restedDays: 8,
        tastingNotes: ['Bergamot'],
        photoUrl: '/images/coffee_beans_cupping_1796628292388.jpg',
      },
    ],
    drippers: [
      {
        id: 'v60',
        name: 'Hario V60',
        type: 'Conical',
        description: 'Conical dripper',
        ratioVal: 15,
        ratioNote: '1:15',
        tempC: 93,
        tempNote: '93C',
        grind: 'Med-Fine',
        grindNote: '',
        baseWaterMl: 300,
        targetDurationSec: 180,
        flowTitle: 'Spiral',
        flowNote: 'Pour gently',
        iconName: 'filter_vintage',
      },
    ],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(valid.ok, true);

  const badLang = validateSyncPayload({
    prefs: { lang: 'de', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(badLang.ok, false);

  const oversizedPhoto = validateSyncPayload({
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
    roasts: [
      {
        id: 'r1',
        name: 'Test',
        photoUrl: `data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO_DATA_URL_LENGTH + 1)}`,
      },
    ],
    drippers: [],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(oversizedPhoto.ok, false);
  if (!oversizedPhoto.ok) {
    assert.equal(oversizedPhoto.error, 'photo_too_large');
  }

  const unifiedNoLegacy = validateSyncPayload({
    prefs: {
      lang: 'tr',
      tempUnit: 'C',
      activeRoastId: 'ethiopia_yirgacheffe',
      activeDripperId: 'v60',
      selectedRecipes: { v60: 'r_v60_hoffmann' },
    },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
    clearLegacyPourSequences: true,
  });
  assert.equal(unifiedNoLegacy.ok, true);
  if (unifiedNoLegacy.ok) {
    assert.deepEqual(unifiedNoLegacy.data.prefs.selectedRecipes, { v60: 'r_v60_hoffmann' });
    assert.equal(unifiedNoLegacy.data.clearLegacyPourSequences, true);
  }

  const invalidSelectedRecipes = validateSyncPayload({
    prefs: {
      lang: 'en',
      tempUnit: 'C',
      activeRoastId: 'x',
      activeDripperId: 'v60',
      selectedRecipes: { v60: '' },
    },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
  });
  assert.equal(invalidSelectedRecipes.ok, false);
});
