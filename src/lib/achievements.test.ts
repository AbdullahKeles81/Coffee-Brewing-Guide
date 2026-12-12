import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { BrewLogEntry } from '../types/brew.ts';
import {
  ACHIEVEMENT_CATALOG, createEmptyAchievementState, evaluateAchievements, getAchievementProgress,
  getLongestConsecutiveDayStreak, mergeAchievementStates, normalizeAchievementState,
  recordBloomSkippedAchievement, recordBrewLoggedAchievement, recordCustomRecipeBuiltAchievement,
  recordStickerDownloadedAchievement, recordTimerStartedAchievement, toLocalDateKey,
} from './achievements.ts';

const local = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute);

function brew(id: string, date: Date, methodId = 'v60'): BrewLogEntry {
  return {
    id, brewedAt: date.toISOString(), methodId, methodLabel: methodId, dateLabel: '',
    score: 9, coffeeName: 'Coffee', durationSec: 180, durationLabel: '3:00', coffeeGrams: 20,
    waterGrams: 300, tempC: 93, tds: '', notes: '', grind: 'Medium', ratio: '1:15',
  };
}

test('legacy demo IDs and explicit demo flags do not count toward any brew achievement', () => {
  const initial = createEmptyAchievementState();
  const demoLogs = [
    brew('log_1', local(1, 1, 6)),
    brew('log_2', local(1, 2, 7), 'clever'),
    brew('log_3', local(1, 3, 8), 'frenchpress'),
    { ...brew('demo', local(1, 4, 0), 'frenchpress'), isDemo: true },
  ];
  const allLogs = Array.from({ length: 100 }, (_, i) => ({ ...demoLogs[i % demoLogs.length], id: `demo_${i}`, isDemo: true }));
  for (const entry of demoLogs) {
    assert.deepEqual(recordBrewLoggedAchievement(initial, entry, demoLogs), { state: initial, newlyUnlocked: [] });
  }
  const real = brew('real', local(1, 2));
  const { state } = recordBrewLoggedAchievement(initial, real, [...demoLogs, ...allLogs, real]);
  assert.deepEqual(state.unlocked, {});
  assert.deepEqual(state.counters, { ...initial.counters, brewedMethods: ['v60'], totalRealBrews: 1 });
});

test('Morning Ritual uses local calendar days, deduplicates days and respects hourly boundaries', () => {
  let state = createEmptyAchievementState();
  const dates = [
    local(1, 29, 5, 59), local(1, 30, 6), local(1, 30, 7),
    local(1, 31, 8, 59), local(2, 1, 9), local(2, 2, 8),
  ];
  for (const [i, date] of dates.entries()) {
    const result = recordBrewLoggedAchievement(state, brew(`real_${i}`, date), [], date);
    assert.deepEqual(result.newlyUnlocked, []);
    state = result.state;
  }
  assert.deepEqual(state.counters.morningBrewDates, ['2026-01-30', '2026-01-31', '2026-02-02']);
  assert.deepEqual(getAchievementProgress('morning_ritual', state), { current: 2, target: 3 });
  const date = local(2, 1, 6);
  const result = recordBrewLoggedAchievement(state, brew('backdated', date), [], local(2, 3));
  assert.deepEqual(result.newlyUnlocked, ['morning_ritual']);
  assert.equal(getAchievementProgress('morning_ritual', result.state).current, 4);
});

test('calendar arithmetic handles year boundaries, leap day, invalid dates and a gap', () => {
  assert.equal(getLongestConsecutiveDayStreak(['2026-01-01', '2025-12-30', '2025-12-31']), 3);
  assert.equal(getLongestConsecutiveDayStreak(['2024-02-28', '2024-02-29', '2024-03-01']), 3);
  assert.equal(getLongestConsecutiveDayStreak(['2026-02-30', '2026-01-01', '2026-01-03']), 1);
  assert.equal(getLongestConsecutiveDayStreak([]), 0);
  assert.equal(toLocalDateKey(local(1, 1, 0)), '2026-01-01');
});

test('Night Owl includes midnight and 03:59, excludes 04:00 and falls back to the current clock', () => {
  for (const [hour, minute, expected] of [[0, 0, true], [3, 59, true], [4, 0, false]] as const) {
    const now = local(1, 1, hour, minute);
    const initial = createEmptyAchievementState();
    const entry = brew('real', now);
    assert.equal(recordBrewLoggedAchievement(initial, entry, [entry], now).state.unlocked.night_owl === now.toISOString(), expected);
    assert.equal(recordBrewLoggedAchievement(initial, { ...entry, brewedAt: undefined }, [], now).state.counters.nightBrews, Number(expected));
    assert.equal(recordBrewLoggedAchievement(initial, { ...entry, brewedAt: 'invalid' }, [], now).state.counters.nightBrews, Number(expected));
  }
});

test('real log count unlocks Regular at 10, 50 and 100 and survives log deletion', () => {
  let state = createEmptyAchievementState();
  const logs: BrewLogEntry[] = [];
  const now = local(1, 1);
  for (let i = 1; i <= 101; i++) {
    const entry = brew(`real_${i}`, now);
    logs.push(entry);
    const result = recordBrewLoggedAchievement(state, entry, logs, now);
    assert.deepEqual(result.newlyUnlocked, [10, 50, 100].includes(i) ? [`regular_${i}`] : []);
    state = result.state;
  }
  assert.equal(recordBrewLoggedAchievement(state, brew('after_delete', now), [], now).state.counters.totalRealBrews, 102);
  assert.deepEqual(recordBrewLoggedAchievement(createEmptyAchievementState(), logs[100], logs, now).newlyUnlocked,
    ['regular_10', 'regular_50', 'regular_100']);
});

test('Versatile recognizes normalized equipment and requires all three methods', () => {
  let state = createEmptyAchievementState();
  const now = local(1, 1);
  for (const method of ['v60', 'v60', 'clever-dripper', 'French Press']) {
    const result = recordBrewLoggedAchievement(state, brew(method, now, method), [], now);
    assert.deepEqual(result.newlyUnlocked, method === 'French Press' ? ['versatile'] : []);
    state = result.state;
  }
  assert.deepEqual(state.counters.brewedMethods, ['clever', 'frenchpress', 'v60']);
});

test('Recipe Engineer and hidden Impatient unlock on their first qualifying event', () => {
  const now = local(1, 1);
  const initial = createEmptyAchievementState();
  assert.equal(ACHIEVEMENT_CATALOG.length, 13);
  assert.deepEqual(ACHIEVEMENT_CATALOG.filter((badge) => badge.hidden).map((badge) => badge.id), ['impatient']);
  const recipe = recordCustomRecipeBuiltAchievement(initial, now);
  assert.deepEqual(recipe.newlyUnlocked, ['recipe_engineer']);
  assert.equal(recipe.state.unlocked.recipe_engineer, now.toISOString());
  assert.deepEqual(recordCustomRecipeBuiltAchievement(recipe.state, now).newlyUnlocked, []);
  const bloom = recordBloomSkippedAchievement(recipe.state, now);
  assert.deepEqual(bloom.newlyUnlocked, ['impatient']);
  assert.equal(bloom.state.unlocked.impatient, now.toISOString());
  assert.deepEqual(recordBloomSkippedAchievement(bloom.state, now).newlyUnlocked, []);
  assert.deepEqual(initial.unlocked, {});
});

test('sticker downloads count once per event and recognize the custom photo and all collector tiers', () => {
  let state = createEmptyAchievementState();
  const now = local(1, 1);
  for (let i = 1; i <= 101; i++) {
    const result = recordStickerDownloadedAchievement(state, i === 10 || i === 11, now);
    const expected = i === 10 ? ['sticker_customizer', 'sticker_collector_10']
      : [50, 100].includes(i) ? [`sticker_collector_${i}`] : [];
    assert.deepEqual(result.newlyUnlocked, expected);
    state = result.state;
  }
  assert.equal(state.counters.stickerDownloads, 101);
  assert.equal(state.counters.customPhotoStickers, 2);
});

test('Comparison Maniac counts distinct method/recipe pairs within a day and prunes the timer history', () => {
  const first = local(1, 1);
  const second = local(1, 2);
  let { state } = recordTimerStartedAchievement(createEmptyAchievementState(), 'v60', 'recipe_a', first);
  ({ state } = recordTimerStartedAchievement(state, 'v60', 'recipe_a', first));
  ({ state } = recordTimerStartedAchievement(state, 'v60', 'recipe_b', first));
  ({ state } = recordTimerStartedAchievement(state, 'clever', 'recipe_b', second));
  assert.deepEqual(getAchievementProgress('comparison_maniac', state), { current: 2, target: 3 });
  assert.equal(state.unlocked.comparison_maniac, undefined);
  const unlocked = recordTimerStartedAchievement(state, 'clever', 'recipe_b', first);
  assert.deepEqual(unlocked.newlyUnlocked, ['comparison_maniac']);
  state = unlocked.state;
  for (let day = 3; day <= 16; day++) {
    ({ state } = recordTimerStartedAchievement(state, 'v60', 'recipe_a', local(1, day)));
  }
  assert.equal(Object.keys(state.counters.dailyTimerRuns).length, 14);
  assert.equal(state.counters.dailyTimerRuns['2026-01-02'], undefined);
  assert.equal(state.unlocked.comparison_maniac, first.toISOString());
});

test('merge keeps the earliest unlock, max counters and reevaluates combined cross-device sets', () => {
  const now = local(2, 2);
  const left = createEmptyAchievementState();
  left.unlocked.recipe_engineer = '2026-01-01T12:00:00.000Z';
  left.unlocked.sticker_customizer = '2026-01-01T12:00:00.000Z';
  Object.assign(left.counters, {
    stickerDownloads: 8, totalRealBrews: 6, morningBrewDates: ['2026-01-31'],
    brewedMethods: ['v60', 'clever'],
    dailyTimerRuns: { '2026-02-02': ['v60::a', 'clever::a'], '2026-01-01': ['v60::a'] },
  });
  const right = createEmptyAchievementState();
  right.unlocked.recipe_engineer = '2026-01-01T10:00:00.000Z';
  right.unlocked.night_owl = '2026-01-01T10:00:00.000Z';
  Object.assign(right.counters, {
    stickerDownloads: 5, totalRealBrews: 9, morningBrewDates: ['2026-02-01', '2026-02-02'],
    brewedMethods: ['frenchpress', 'v60'],
    dailyTimerRuns: { '2026-02-02': ['frenchpress::a', 'v60::a'] },
  });
  const merged = mergeAchievementStates(left, right, now);
  assert.deepEqual(merged.newlyUnlocked, ['morning_ritual', 'comparison_maniac', 'versatile']);
  assert.equal(merged.state.unlocked.recipe_engineer, right.unlocked.recipe_engineer);
  assert.equal(merged.state.unlocked.sticker_customizer, left.unlocked.sticker_customizer);
  assert.equal(merged.state.unlocked.night_owl, right.unlocked.night_owl);
  assert.equal(merged.state.counters.stickerDownloads, 8);
  assert.equal(merged.state.counters.totalRealBrews, 9);
  assert.deepEqual(merged.state.counters.dailyTimerRuns, { '2026-02-02': ['clever::a', 'frenchpress::a', 'v60::a'] });
  assert.deepEqual(merged.state, mergeAchievementStates(right, left, now).state);
  assert.equal(merged.changedComparedToRemote, true);
  assert.equal(mergeAchievementStates(left, merged.state, now).changedComparedToRemote, false);
  assert.equal(mergeAchievementStates(left, null, now).changedComparedToRemote, true);
  assert.equal(evaluateAchievements(merged.state, now).state, merged.state);
});

test('normalization drops malformed input and canonicalizes valid progress', () => {
  assert.deepEqual(normalizeAchievementState(null), createEmptyAchievementState());
  const state = normalizeAchievementState({
    unlocked: { impatient: '2026-02-30T00:00:00.000Z', versatile: '2026-01-01T03:00:00+03:00', unknown: '2026-01-01T00:00:00Z' },
    counters: {
      totalRealBrews: 2.5, stickerDownloads: -1, customRecipesBuilt: Infinity, customPhotoStickers: '1', nightBrews: 2,
      morningBrewDates: ['2026-01-01', '2026-01-01', '2026-01-32', 0],
      brewedMethods: ['v60', 'invalid', 'v60', 'clever'],
      dailyTimerRuns: { '2026-01-01': ['v60::a', 'v60::a', '', null], '2026-02-29': ['a'] },
    },
  });
  assert.deepEqual(state.unlocked, { versatile: '2026-01-01T00:00:00.000Z' });
  assert.deepEqual(state.counters, {
    ...createEmptyAchievementState().counters,
    nightBrews: 2, morningBrewDates: ['2026-01-01'], brewedMethods: ['clever', 'v60'],
    dailyTimerRuns: { '2026-01-01': ['v60::a'] },
  });
});
