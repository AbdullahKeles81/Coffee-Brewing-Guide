import type { AchievementId, AchievementState, BrewEquipmentKind, BrewLogEntry } from '../types/brew.ts';
import { normalizeEquipmentKind } from './brewMath.ts';
import { isDemoBrewLog } from './dialInAssistant.ts';

interface AchievementDefinition {
  id: AchievementId;
  icon: string;
  target: number;
  hidden?: boolean;
  titleEn: string;
  titleTr: string;
  descEn: string;
  descTr: string;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  { id: 'recipe_engineer', icon: '🛠️', target: 1, titleEn: 'Recipe Engineer', titleTr: 'Reçete Mühendisi',
    descEn: 'Save a custom recipe using the pour sequence editor.', descTr: 'Akış editörünü kullanarak özel bir reçete kaydet.' },
  { id: 'morning_ritual', icon: '🌅', target: 3, titleEn: 'Morning Ritual', titleTr: 'Sabah Ritüeli',
    descEn: 'Log a brew between 06:00 and 08:59 on three consecutive days.', descTr: 'Üç gün üst üste 06.00–08.59 arasında demleme kaydet.' },
  { id: 'night_owl', icon: '🦉', target: 1, titleEn: 'Night Owl', titleTr: 'Gece Kuşu',
    descEn: 'Log a brew between 00:00 and 03:59.', descTr: '00.00–03.59 arasında bir demleme kaydet.' },
  { id: 'sticker_customizer', icon: '🎨', target: 1, titleEn: 'Sticker Customizer', titleTr: 'Kişiselleştirme Ustası',
    descEn: 'Download a sticker with a photo you uploaded.', descTr: 'Yüklediğin bir fotoğrafla hazırladığın çıkartmayı indir.' },
  { id: 'sticker_collector_10', icon: '🏷️', target: 10, titleEn: 'Sticker Collector · 10', titleTr: 'Çıkartma Koleksiyoneri · 10',
    descEn: 'Download 10 stickers.', descTr: '10 çıkartma indir.' },
  { id: 'sticker_collector_50', icon: '🏷️', target: 50, titleEn: 'Sticker Collector · 50', titleTr: 'Çıkartma Koleksiyoneri · 50',
    descEn: 'Download 50 stickers.', descTr: '50 çıkartma indir.' },
  { id: 'sticker_collector_100', icon: '🏷️', target: 100, titleEn: 'Sticker Collector · 100', titleTr: 'Çıkartma Koleksiyoneri · 100',
    descEn: 'Download 100 stickers.', descTr: '100 çıkartma indir.' },
  { id: 'regular_10', icon: '☕', target: 10, titleEn: 'Regular · 10', titleTr: 'Müdavim · 10',
    descEn: 'Log 10 brews.', descTr: '10 demleme kaydet.' },
  { id: 'regular_50', icon: '☕', target: 50, titleEn: 'Regular · 50', titleTr: 'Müdavim · 50',
    descEn: 'Log 50 brews.', descTr: '50 demleme kaydet.' },
  { id: 'regular_100', icon: '☕', target: 100, titleEn: 'Regular · 100', titleTr: 'Müdavim · 100',
    descEn: 'Log 100 brews.', descTr: '100 demleme kaydet.' },
  { id: 'comparison_maniac', icon: '⏱️', target: 3, titleEn: 'Comparison Maniac', titleTr: 'Kıyaslama Manyağı',
    descEn: 'Start the timer for three different methods or recipes on the same day.', descTr: 'Aynı gün üç farklı yöntem veya reçete için zamanlayıcıyı başlat.' },
  { id: 'versatile', icon: '🌈', target: 3, titleEn: 'Versatile', titleTr: 'Çok Yönlü',
    descEn: 'Log a brew with each of V60, Clever Dripper, and French Press.', descTr: 'V60, Clever Dripper ve French Press ile en az birer demleme kaydet.' },
  { id: 'impatient', icon: '⚡', target: 1, hidden: true, titleEn: 'Impatient', titleTr: 'Sabırsız',
    descEn: 'Skip the bloom before it finishes.', descTr: 'Çiçeklenme adımını bitmeden geç.' },
];

export const ACHIEVEMENT_NUMERIC_COUNTERS = [
  'customRecipesBuilt', 'customPhotoStickers', 'stickerDownloads',
  'totalRealBrews', 'nightBrews', 'skippedBlooms',
] as const;

const EQUIPMENT: readonly BrewEquipmentKind[] = ['v60', 'clever', 'frenchpress'];
const DAY_MS = 86_400_000;
export const MAX_TIMER_RUN_KEY_LENGTH = 300;
export const MAX_TIMER_RUNS_PER_DAY = 200;
const TIMER_HISTORY_DAYS = 14;

export function createEmptyAchievementState(): AchievementState {
  return {
    unlocked: {},
    counters: {
      customRecipesBuilt: 0, customPhotoStickers: 0, stickerDownloads: 0,
      totalRealBrews: 0, nightBrews: 0, skippedBlooms: 0,
      morningBrewDates: [], brewedMethods: [], dailyTimerRuns: {},
    },
  };
}

export function toLocalDateKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function calendarDay(key: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return NaN;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.toISOString().slice(0, 10) === key ? date.getTime() / DAY_MS : NaN;
}

export function isAchievementDateKey(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(calendarDay(value));
}

export function canonicalTimestamp(value: unknown): string | undefined {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !isAchievementDateKey(value.slice(0, 10))) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function sortedUnique<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)].sort();
}

export function normalizeAchievementState(raw: unknown): AchievementState {
  const state = createEmptyAchievementState();
  const input = record(raw);
  const unlocked = record(input.unlocked);
  const counters = record(input.counters);

  for (const { id } of ACHIEVEMENT_CATALOG) {
    const timestamp = canonicalTimestamp(unlocked[id]);
    if (timestamp) state.unlocked[id] = timestamp;
  }
  for (const key of ACHIEVEMENT_NUMERIC_COUNTERS) {
    const value = counters[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) state.counters[key] = value;
  }
  if (Array.isArray(counters.morningBrewDates)) {
    state.counters.morningBrewDates = sortedUnique(counters.morningBrewDates.filter(isAchievementDateKey));
  }
  if (Array.isArray(counters.brewedMethods)) {
    const methods = counters.brewedMethods;
    state.counters.brewedMethods = sortedUnique(EQUIPMENT.filter((kind) => methods.includes(kind)));
  }
  const runs = record(counters.dailyTimerRuns);
  for (const key of Object.keys(runs).filter(isAchievementDateKey).sort().slice(-TIMER_HISTORY_DAYS)) {
    const entries = runs[key];
    if (!Array.isArray(entries)) continue;
    const keys = sortedUnique(entries.filter((entry): entry is string =>
      typeof entry === 'string' && entry.trim().length > 0 && entry.length <= MAX_TIMER_RUN_KEY_LENGTH));
    if (keys.length) state.counters.dailyTimerRuns[key] = keys.slice(0, MAX_TIMER_RUNS_PER_DAY);
  }
  return state;
}

export function getLongestConsecutiveDayStreak(dateKeys: string[]): number {
  let longest = 0;
  let streak = 0;
  let previous = -Infinity;
  for (const key of sortedUnique(dateKeys)) {
    const day = calendarDay(key);
    if (!Number.isFinite(day)) continue;
    streak = day === previous + 1 ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    previous = day;
  }
  return longest;
}

export function getAchievementProgress(id: AchievementId, { counters }: AchievementState): { current: number; target: number } {
  const target = ACHIEVEMENT_CATALOG.find((badge) => badge.id === id)!.target;
  let current: number;
  switch (id) {
    case 'recipe_engineer': current = counters.customRecipesBuilt; break;
    case 'morning_ritual': current = getLongestConsecutiveDayStreak(counters.morningBrewDates); break;
    case 'night_owl': current = counters.nightBrews; break;
    case 'sticker_customizer': current = counters.customPhotoStickers; break;
    case 'sticker_collector_10':
    case 'sticker_collector_50':
    case 'sticker_collector_100': current = counters.stickerDownloads; break;
    case 'regular_10':
    case 'regular_50':
    case 'regular_100': current = counters.totalRealBrews; break;
    case 'comparison_maniac': current = Math.max(0, ...Object.values(counters.dailyTimerRuns).map((runs) => runs.length)); break;
    case 'versatile': current = counters.brewedMethods.length; break;
    case 'impatient': current = counters.skippedBlooms; break;
  }
  return { current, target };
}

export function evaluateAchievements(state: AchievementState, now = new Date()) {
  const newlyUnlocked = ACHIEVEMENT_CATALOG.filter(({ id }) => {
    if (state.unlocked[id]) return false;
    const { current, target } = getAchievementProgress(id, state);
    return current >= target;
  }).map(({ id }) => id);
  if (!newlyUnlocked.length) return { state, newlyUnlocked };

  const unlocked = { ...state.unlocked };
  const timestamp = now.toISOString();
  for (const id of newlyUnlocked) unlocked[id] = timestamp;
  return { state: { ...state, unlocked }, newlyUnlocked };
}

function increment(value: number): number {
  return Math.min(Number.MAX_SAFE_INTEGER, value + 1);
}

export function recordBrewLoggedAchievement(
  state: AchievementState, entry: BrewLogEntry, allLogs: BrewLogEntry[], now = new Date(),
) {
  if (isDemoBrewLog(entry)) return { state, newlyUnlocked: [] };
  const realLogCount = allLogs.filter((log) => !isDemoBrewLog(log)).length;
  const counters = { ...state.counters };
  const parsed = entry.brewedAt ? new Date(entry.brewedAt) : now;
  const brewedAt = Number.isFinite(parsed.getTime()) ? parsed : now;
  const hour = brewedAt.getHours();
  counters.totalRealBrews = Math.max(increment(counters.totalRealBrews), realLogCount);
  if (hour >= 6 && hour < 9) {
    counters.morningBrewDates = sortedUnique([...counters.morningBrewDates, toLocalDateKey(brewedAt)]);
  }
  if (hour >= 0 && hour < 4) counters.nightBrews = increment(counters.nightBrews);
  const equipment = entry.pourSequence?.equipment ?? normalizeEquipmentKind(entry.methodId, entry.methodLabel);
  counters.brewedMethods = sortedUnique([...counters.brewedMethods, equipment]);
  return evaluateAchievements({ ...state, counters }, now);
}

function recentTimerRuns(runs: Record<string, string[]>, now: Date): Record<string, string[]> {
  const cutoff = calendarDay(toLocalDateKey(now)) - TIMER_HISTORY_DAYS + 1;
  return Object.fromEntries(Object.keys(runs).sort().filter((key) => calendarDay(key) >= cutoff)
    .slice(-TIMER_HISTORY_DAYS).map((key) => [key, runs[key]]));
}

export function recordTimerStartedAchievement(
  state: AchievementState, methodId: string, recipeKey: string, now = new Date(),
) {
  const key = toLocalDateKey(now);
  const runs = state.counters.dailyTimerRuns;
  const run = `${methodId}::${recipeKey}`;
  const dailyTimerRuns = recentTimerRuns({
    ...runs,
    [key]: sortedUnique([...(runs[key] ?? []), run.slice(0, MAX_TIMER_RUN_KEY_LENGTH)]).slice(0, MAX_TIMER_RUNS_PER_DAY),
  }, now);
  return evaluateAchievements({ ...state, counters: { ...state.counters, dailyTimerRuns } }, now);
}

export function recordCustomRecipeBuiltAchievement(state: AchievementState, now = new Date()) {
  const counters = { ...state.counters, customRecipesBuilt: increment(state.counters.customRecipesBuilt) };
  return evaluateAchievements({ ...state, counters }, now);
}

export function recordStickerDownloadedAchievement(state: AchievementState, usedCustomPhoto: boolean, now = new Date()) {
  const counters = {
    ...state.counters,
    stickerDownloads: increment(state.counters.stickerDownloads),
    customPhotoStickers: usedCustomPhoto ? increment(state.counters.customPhotoStickers) : state.counters.customPhotoStickers,
  };
  return evaluateAchievements({ ...state, counters }, now);
}

export function recordBloomSkippedAchievement(state: AchievementState, now = new Date()) {
  const counters = { ...state.counters, skippedBlooms: increment(state.counters.skippedBlooms) };
  return evaluateAchievements({ ...state, counters }, now);
}

export function mergeAchievementStates(local: AchievementState, remote?: AchievementState | null, now = new Date()) {
  const left = normalizeAchievementState(local);
  const right = normalizeAchievementState(remote);
  const merged = createEmptyAchievementState();
  for (const { id } of ACHIEVEMENT_CATALOG) {
    const earliest = [left.unlocked[id], right.unlocked[id]].filter((value) => value !== undefined).sort()[0];
    if (earliest) merged.unlocked[id] = earliest;
  }
  for (const key of ACHIEVEMENT_NUMERIC_COUNTERS) {
    merged.counters[key] = Math.max(left.counters[key], right.counters[key]);
  }
  merged.counters.morningBrewDates = sortedUnique([...left.counters.morningBrewDates, ...right.counters.morningBrewDates]);
  merged.counters.brewedMethods = sortedUnique([...left.counters.brewedMethods, ...right.counters.brewedMethods]);
  const leftRuns = left.counters.dailyTimerRuns;
  const rightRuns = right.counters.dailyTimerRuns;
  const runs = Object.fromEntries(sortedUnique([...Object.keys(leftRuns), ...Object.keys(rightRuns)]).map((key) =>
    [key, sortedUnique([...(leftRuns[key] ?? []), ...(rightRuns[key] ?? [])]).slice(0, MAX_TIMER_RUNS_PER_DAY)]));
  merged.counters.dailyTimerRuns = recentTimerRuns(runs, now);

  const { state, newlyUnlocked } = evaluateAchievements(merged, now);
  return {
    state,
    newlyUnlocked,
    changedComparedToRemote: JSON.stringify(normalizeAchievementState(state)) !== JSON.stringify(right),
  };
}
