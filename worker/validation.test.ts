import { test, onTestFinished, vi } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { AchievementState } from '../src/types/brew.ts';
import worker from './index.ts';
import { hashVaultKey, normalizeVaultKey } from './vaultCrypto.ts';
import { MAX_PHOTO_DATA_URL_LENGTH, validateSyncPayload } from './validation.ts';
import { createEmptyAchievementState, toLocalDateKey } from '../src/lib/achievements.ts';

function sqliteD1(sqlite: DatabaseSync): D1Database {
  return {
    prepare(query: string) {
      let bindings: SQLInputValue[] = [];
      const execute = async <T>() => ({
        results: sqlite.prepare(query).all(...bindings) as T[],
        success: true,
        meta: sqlite.prepare('SELECT changes() AS changes').get(),
      });
      return {
        bind(...values: unknown[]) {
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
  } as unknown as D1Database;
}

const headers = { 'X-Vault-Key': 'DRIP-01234-56789-ABCDE-FGHJK-MNPQR', 'CF-Connecting-IP': '192.0.2.1' };

function setupVault() {
  const sqlite = new DatabaseSync(':memory:');
  onTestFinished(() => sqlite.close());
  const dir = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, dir), 'utf8'));
  }
  const env: Env = {
    DB: sqliteD1(sqlite),
    ASSETS: { fetch: async () => new Response(null, { status: 404 }), connect() { throw new Error('Unexpected connection'); } },
    VAULT_CREATE_LIMIT: { limit: async () => ({ success: true }) },
    SYNC_WRITE_LIMIT: { limit: async () => ({ success: true }) },
  };
  const request = (path: string, method: string, body?: unknown) =>
    worker.fetch(new Request(`https://example.com/api/${path}`, {
      headers, method, ...(body ? { body: JSON.stringify(body) } : {}),
    }), env);
  return { sqlite, env, request };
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

test('D1 Vault round-trips achievements, merges concurrent device writes and supports a demo reset', async () => {
  const { request } = setupVault();
  const read = async () => {
    const response = await request('sync', 'GET');
    assert.equal(response.status, 200);
    return (await response.json<{ achievements: AchievementState }>()).achievements;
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
    assert.ok((await response.json<{ achievements: AchievementState }>()).achievements);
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

test('sync preserves brewedAt and reorders existing logs by their brew time', async () => {
  const { sqlite, request } = setupVault();
  assert.equal((await request('vault', 'POST', emptyVaultPayload)).status, 201);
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

  const sync = () => request('sync', 'PUT', payload);
  const assertOrdered = async () => {
    const response = await request('sync', 'GET');
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json<{ logs: unknown[] }>()).logs, [newer, older]);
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

test('PUT cannot provision a missing vault and errors include the API security headers', async () => {
  const { request } = setupVault();
  const response = await request('sync', 'PUT', emptyVaultPayload);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'vault_not_found' });
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.ok(response.headers.get('Permissions-Policy'));
  assert.equal((await request('sync', 'GET')).status, 404);
});

test('write limits use the connecting IP and leave reads available', async () => {
  const { request, env } = setupVault();
  const keys: string[] = [];
  const deny = async ({ key }: RateLimitOptions) => {
    keys.push(key);
    return { success: false };
  };
  env.VAULT_CREATE_LIMIT.limit = deny;
  env.SYNC_WRITE_LIMIT.limit = deny;
  assert.equal((await request('vault', 'POST', emptyVaultPayload)).status, 429);
  assert.equal((await request('sync', 'PUT', emptyVaultPayload)).status, 429);
  assert.equal((await request('sync', 'GET')).status, 404);
  assert.deepEqual(keys, ['192.0.2.1', '192.0.2.1']);
});

test('failed achievement compare-and-swap returns a retryable conflict', async () => {
  const { request, sqlite } = setupVault();
  await request('vault', 'POST', emptyVaultPayload);
  sqlite.exec('CREATE TRIGGER block_merge BEFORE UPDATE OF achievements_json ON vaults BEGIN SELECT RAISE(IGNORE); END');
  const response = await request('sync', 'PUT', { ...emptyVaultPayload, achievements: createEmptyAchievementState() });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'achievement_sync_conflict' });
});

test('delta writes preserve omitted rows and prefs, skip unchanged rows and apply deletes', async () => {
  const { request, sqlite } = setupVault();
  const a = { id: 'a', name: 'A' };
  const b = { id: 'b', name: 'B' };
  await request('vault', 'POST', { ...emptyVaultPayload, roasts: [a, b] });
  sqlite.exec("UPDATE roasts SET updated_at = 'original'");
  const delta = { ...emptyVaultPayload, prefsChanged: false, prefs: { ...emptyVaultPayload.prefs, lang: 'tr' } };
  const edited = { ...a, name: 'edited' };
  assert.equal((await request('sync', 'PUT', { ...delta, roasts: [edited, b] })).status, 200);
  assert.equal(sqlite.prepare("SELECT updated_at FROM roasts WHERE id = 'b'").get()?.updated_at, 'original');
  await request('sync', 'PUT', { ...delta, deletedIds: { roasts: ['b'] } });
  const result = await (await request('sync', 'GET')).json<typeof emptyVaultPayload>();
  assert.deepEqual(result.roasts, [edited]);
  assert.equal(result.prefs.lang, 'en');
});

test('required recipe and brew log values are validated before binding', () => {
  const recipe = { id: 'r', title: 'Recipe', method: 'v60', points: 9.5 };
  const log = { id: 'l', score: 9, coffeeName: 'Coffee', methodId: 'v60', durationSec: 60, brewedAt: '2026-02-28T12:00:00Z' };
  assert.ok(validateSyncPayload({ ...emptyVaultPayload, recipes: [recipe], logs: [log] }).ok);
  for (const invalid of [{ method: undefined }, { method: ' ' }, { points: undefined }, { points: Infinity }, { points: '9' }]) {
    assert.equal(validateSyncPayload({ ...emptyVaultPayload, recipes: [{ ...recipe, ...invalid }] }).ok, false);
  }
  for (const invalid of [{ coffeeName: '' }, { methodId: undefined }, { durationSec: NaN }, { durationSec: undefined },
    { brewedAt: undefined }, { brewedAt: '2026-02-30T12:00:00Z' }, { brewedAt: 'March 5' }]) {
    assert.equal(validateSyncPayload({ ...emptyVaultPayload, logs: [{ ...log, ...invalid }] }).ok, false);
  }
});

test('photos accept only local images or bounded base64 raster URLs', () => {
  const valid = (photoUrl: string) => validateSyncPayload({
    ...emptyVaultPayload, drippers: [{ id: 'd', name: 'D', photoUrl }],
  }).ok;
  for (const type of ['jpeg', 'png', 'webp', 'avif']) assert.ok(valid(`data:image/${type};base64,YQ==`));
  assert.ok(valid('/images/coffee.jpg'));
  for (const url of ['/images/../x.png', '/images/%2e%2e/x.jpg', '/images/x.svg', 'https://example.org/x.jpg',
    '//example.org/a', 'data:image/svg+xml;base64,YQ==', 'data:image/jpeg;base64,!', 'data:image/png,abc']) {
    assert.equal(valid(url), false, url);
  }
});

test('resending an identical snapshot writes zero D1 rows, including vault metadata', async () => {
  const { request, sqlite } = setupVault();
  const payload = { ...emptyVaultPayload, roasts: [{ id: 'r', name: 'Roast' }], achievements: createEmptyAchievementState() };
  assert.equal((await request('vault', 'POST', payload)).status, 201);
  const changes = () => sqlite.prepare('SELECT total_changes() AS total').get()?.total;
  const before = changes();
  assert.equal((await request('sync', 'PUT', payload)).status, 200);
  assert.equal(changes(), before);
});

test('GET preserves raw stored JSON and skips malformed rows, including broken objects', async () => {
  const { request, sqlite } = setupVault();
  const roasts = ['raw', 'broken', 'missing'].map(id => ({ id, name: id }));
  assert.equal((await request('vault', 'POST', { ...emptyVaultPayload, roasts })).status, 201);
  const update = sqlite.prepare('UPDATE roasts SET payload_json = ? WHERE id = ?');
  const raw = '{ "id" : "raw", "photoUrl": "data:image/jpeg;base64,' + 'A'.repeat(100_000) + '" }';
  update.run(raw, 'raw');
  update.run('{"id":}', 'broken');
  update.run('not JSON', 'missing');
  const addSequence = sqlite.prepare(
    "INSERT INTO pour_sequences (vault_id, equipment, payload_json, updated_at) SELECT id, ?, ?, updated_at FROM vaults"
  );
  addSequence.run('v60', '{ "steps" : [] }');
  addSequence.run('clever', '{invalid}');
  const response = await request('sync', 'GET');
  const text = await response.text();
  assert.ok(text.includes(raw));
  assert.ok(text.includes('{ "steps" : [] }'));
  assert.deepEqual(JSON.parse(text).pourSequences, { v60: { steps: [] } });
  assert.deepEqual(JSON.parse(text).roasts, [JSON.parse(raw)]);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('PUT batches the achievement CAS with row writes and only retries a real miss', async () => {
  const { request, env, sqlite } = setupVault();
  const achievements = createEmptyAchievementState();
  await request('vault', 'POST', { ...emptyVaultPayload, achievements });
  const prepare = vi.spyOn(env.DB, 'prepare');
  const batch = vi.spyOn(env.DB, 'batch');
  achievements.counters.stickerDownloads = 2;
  const payload = { ...emptyVaultPayload, achievements, roasts: [{ id: 'a', name: 'A' }] };
  assert.equal((await request('sync', 'PUT', payload)).status, 200);
  assert.equal(batch.mock.calls.length, 1);
  assert.equal(batch.mock.calls[0][0].length, 2);
  assert.match(prepare.mock.calls[0][0], /selected_recipes_json, achievements_json FROM vaults/);
  assert.ok(!prepare.mock.calls.some(([sql]) => sql.startsWith('SELECT achievements_json')));
  const other = createEmptyAchievementState();
  other.counters.customRecipesBuilt = 3;
  const runBatch = env.DB.batch.bind(env.DB);
  batch.mockImplementationOnce(statements => {
    sqlite.prepare('UPDATE vaults SET achievements_json = ?').run(JSON.stringify(other));
    return runBatch(statements);
  });
  achievements.counters.stickerDownloads++;
  const response = await request('sync', 'PUT', payload);
  const { counters } = (await response.json<{ achievements: AchievementState }>()).achievements;
  assert.equal(counters.customRecipesBuilt, 3);
  assert.equal(counters.stickerDownloads, 3);
  assert.equal(prepare.mock.calls.filter(([sql]) => sql.startsWith('SELECT achievements_json')).length, 1);
});
