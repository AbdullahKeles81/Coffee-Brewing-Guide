import { expect, test } from 'vitest';
import { validateSyncPayload } from '../../worker/validation.ts';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { createEmptyAchievementState } from './achievements.ts';
import { splitSyncPayload, type CloudVaultSnapshot } from './cloudSync.ts';
import { migrateLegacyBrewData } from './recipeMigration.ts';
import {
  applyBackupImportSelection, computeBackupDiff, createDefaultImportSelection, parseBackupJsonFile,
} from './backupImport.ts';

function snapshot(): CloudVaultSnapshot {
  return structuredClone({
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: INITIAL_ROASTS[0].id, activeDripperId: 'v60', selectedRecipes: {} },
    roasts: INITIAL_ROASTS, drippers: INITIAL_DRIPPERS, logs: INITIAL_LOGS,
    recipes: migrateLegacyBrewData({ recipes: INITIAL_RECIPES, drippers: INITIAL_DRIPPERS }).recipes,
    achievements: createEmptyAchievementState(), pourSequences: {},
  });
}

const parse = (value: unknown) => parseBackupJsonFile(JSON.stringify(value));

test('exports and plain snapshots round-trip without false conflicts, including reordered keys', () => {
  const current = snapshot();
  for (const incoming of [parse(current), parse({ app: 'Drip & Ratio', exportedAt: new Date().toISOString(), ...current })]) {
    incoming.roasts[0] = Object.fromEntries(Object.entries(incoming.roasts[0]).reverse()) as typeof incoming.roasts[number];
    const diff = computeBackupDiff(current, incoming, 'en');
    expect(diff.roasts.modified).toEqual([]);
    expect(diff.recipes.modified).toEqual([]);
    expect(diff.hasAnyDifferences).toBe(false);
  }
});

test('migrates a legacy custom sequence and retains its selection', () => {
  const data = snapshot();
  const seq = data.recipes[0].pourSequence!;
  seq.steps[0].durationSec += 42;
  const migrated = parse({ ...data, recipes: [], pourSequences: { v60: seq } });
  expect(migrated.recipes[0].id).toBe('r_migrated_v60');
  expect(migrated.prefs.selectedRecipes).toEqual({ v60: 'r_migrated_v60' });
  expect(validateSyncPayload(migrated).ok).toBe(true);
});

test('rejects malformed, empty, foreign, oversized or structurally unsafe data', () => {
  const current = snapshot();
  expect(() => parseBackupJsonFile('{')).toThrow('invalid_json');
  expect(() => parseBackupJsonFile('é'.repeat(2_500_001))).toThrow('file_too_large');
  expect(() => parse({ roasts: [], drippers: [], recipes: [], logs: [] })).toThrow('empty_backup');
  for (const value of [null, [], {}, { ...current, app: 'other' }, { ...current, logs: {} },
    { ...current, recipes: undefined }, { ...current, drippers: [null] },
    { ...current, roasts: [{ id: 'x'.repeat(129), name: 'Long ID' }] },
    { ...current, roasts: [{ id: ' ', name: 'Invalid' }] },
    { ...current, recipes: [{ ...current.recipes[0], title: '' }] },
    { ...current, logs: [{ ...current.logs[0], pourSequence: { steps: [null] } }] }]) {
    expect(() => parse(value)).toThrow('invalid_backup_format');
  }
});

test('deduplicates rows, cleans photos, dates, counters and finite numbers to worker bounds', () => {
  const data = snapshot();
  const cleaned = parse({
    ...data,
    roasts: [data.roasts[0], { ...data.roasts[0], name: 'a'.repeat(210), photoUrl: '/src/assets/images/beans.jpg' },
      { ...data.roasts[1], photoUrl: 'data:image/png;base64,' + 'a'.repeat(160000) },
      { ...data.roasts[2], photoUrl: 'data:image/webp;base64,AAAA' }],
    drippers: [{ ...data.drippers[0], photoUrl: '/images/../evil.png' }],
    recipes: [{ ...data.recipes[0], points: 'NaN', title: 'x'.repeat(202) }],
    logs: [{ ...data.logs[0], id: 'log_1700000000000', brewedAt: 'bad', score: '8.2', durationSec: null }],
    achievements: { unlocked: { invalid: 'bad' }, counters: { totalRealBrews: -1 } },
  });
  expect(cleaned.roasts.map(r => r.photoUrl)).toEqual(['/images/beans.jpg', DESIGN_ASSETS.beansCupping, 'data:image/webp;base64,AAAA']);
  expect(cleaned.drippers[0].photoUrl).toBeUndefined();
  expect(cleaned.roasts[0].name).toHaveLength(200);
  expect(cleaned.recipes[0].title).toHaveLength(200);
  expect(cleaned.logs[0]).toMatchObject({ score: 8.2, durationSec: 0, brewedAt: new Date(1700000000000).toISOString() });
  expect(cleaned.achievements).toEqual(createEmptyAchievementState());
  expect(validateSyncPayload(cleaned).ok).toBe(true);
  const large = parse({ ...data, logs: Array.from({ length: 1001 }, (_, i) => ({ ...data.logs[0], id: String(i) })) });
  expect(large.logs).toHaveLength(1001);
  expect(splitSyncPayload(large).every(chunk => validateSyncPayload(chunk).ok)).toBe(true);
});

function changes() {
  const incoming = snapshot();
  incoming.roasts[0].name = 'New title';
  incoming.roasts[2].id = 'added';
  incoming.drippers[0].baseWaterMl = 500;
  incoming.logs[0].score = 7;
  incoming.recipes[0].pourSequence!.steps[0].durationSec++;
  incoming.achievements!.counters.stickerDownloads = 1;
  incoming.achievements!.unlocked.impatient = '2026-02-01T00:00:00.000Z';
  incoming.prefs.lang = 'tr';
  incoming.prefs.selectedRecipes = { v60: incoming.recipes[0].id };
  return incoming;
}

test('groups by ID with localized field changes and compares preferences and progress', () => {
  const current = snapshot();
  const incoming = changes();
  const diff = computeBackupDiff(current, incoming, 'en');
  expect(diff.summary).toMatchObject({ added: 1, modified: 4, onlyInCurrent: 1 });
  expect(diff.roasts.unchangedCount).toBe(1);
  expect(diff.roasts.onlyInCurrent).toEqual([current.roasts[2]]);
  expect(diff.roasts.modified[0].changes).toEqual([{ field: 'Name', before: current.roasts[0].name, after: 'New title' }]);
  expect(diff.drippers.modified[0].changes[0].after).toBe('500 ml');
  expect(diff.recipes.modified[0].changes[0].field).toBe('Pour sequence');
  expect(diff.logs.modified[0].changes[0].after).toBe('7');
  expect(diff.prefs.map(c => c.field)).toEqual(expect.arrayContaining(['Selected recipes', 'Language']));
  expect(diff.achievements.hasNewProgress).toBe(true);
  expect(computeBackupDiff(incoming, current, 'tr').achievements.hasNewProgress).toBe(false);
  expect(computeBackupDiff(current, incoming, 'tr').logs.modified[0].changes[0].field).toBe('Puan');
});

test('imports only explicitly selected conflicts and keeps device-only rows and stronger progress', () => {
  const current = snapshot();
  current.achievements!.counters.totalRealBrews = 5;
  const incoming = changes();
  const selection = createDefaultImportSelection(computeBackupDiff(current, incoming, 'en'));
  expect(selection.roasts).toEqual(new Set(['added']));
  expect(selection.applyPrefs).toBe(false);
  expect(selection.replaceMissingItems).toBe(false);
  selection.logs.add(incoming.logs[0].id);
  const { snapshot: result, importedIds, stats } = applyBackupImportSelection(current, incoming, selection);
  expect(result.roasts).toEqual([...current.roasts, incoming.roasts[2]]);
  expect(result.logs[0].score).toBe(7);
  expect(result.prefs).toEqual(current.prefs);
  expect(result.achievements!.counters).toMatchObject({ stickerDownloads: 1, totalRealBrews: 5 });
  expect(result.achievements!.unlocked.impatient).toBeTruthy();
  expect(importedIds).toEqual({ roasts: ['added'], logs: [incoming.logs[0].id], drippers: [], recipes: [] });
  expect(stats).toMatchObject({ added: 1, updated: 1, removed: 0 });
});

test('full restore retains identical rows, removes unchecked conflicts and repairs invalid preferences', () => {
  const current = snapshot();
  const incoming = changes();
  incoming.drippers = [];
  incoming.logs = [];
  const selection = createDefaultImportSelection(computeBackupDiff(current, incoming, 'en'));
  selection.replaceMissingItems = selection.applyPrefs = true;
  const { snapshot: result, importedIds } = applyBackupImportSelection(current, incoming, selection);
  expect(result.logs).toEqual([]);
  expect(result.roasts).toEqual(incoming.roasts.slice(1));
  expect(result.drippers).toEqual([current.drippers[0]]);
  expect(result.prefs).toMatchObject({ lang: 'tr', activeRoastId: result.roasts[0].id, activeDripperId: 'v60', selectedRecipes: {} });
  expect(Object.keys(result.prefs.selectedRecipes!)).toHaveLength(0);
  expect(importedIds.roasts).toEqual(['added']);
  expect(applyBackupImportSelection(current, { ...incoming, roasts: [] }, selection).snapshot.roasts).toHaveLength(1);
});
