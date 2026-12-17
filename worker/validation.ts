import type {
  AchievementState,
  BrewEquipmentKind,
  BrewLogEntry,
  DripperMethod,
  Language,
  PourSequence,
  Recipe,
  RoastProfile,
} from '../src/types/brew.ts';
import {
  ACHIEVEMENT_CATALOG,
  canonicalTimestamp,
  ACHIEVEMENT_NUMERIC_COUNTERS,
  isAchievementDateKey,
  MAX_TIMER_RUN_KEY_LENGTH,
  MAX_TIMER_RUNS_PER_DAY,
  normalizeAchievementState,
} from '../src/lib/achievements.ts';

export const MAX_BODY_BYTES = 1_500_000;
export const MAX_PHOTO_DATA_URL_LENGTH = 160_000;

export interface VaultPrefs {
  lang: Language;
  tempUnit: 'C' | 'F';
  activeRoastId: string;
  activeDripperId: string;
  selectedRecipes?: Record<string, string>;
}

export interface VaultDeletedIds {
  roasts?: string[];
  drippers?: string[];
  recipes?: string[];
  logs?: string[];
}

export type PartialPourSequenceMap = Partial<Record<BrewEquipmentKind, PourSequence>>;

export interface VaultSyncPayload {
  achievements?: AchievementState;
  prefs: VaultPrefs;
  prefsChanged?: boolean;
  roasts: RoastProfile[];
  drippers: DripperMethod[];
  recipes: Recipe[];
  logs: BrewLogEntry[];
  pourSequences?: PartialPourSequenceMap;
  deletedIds?: VaultDeletedIds;
  replaceAll?: boolean;
  clearLegacyPourSequences?: boolean;
}

type ValidationResult =
  | { ok: true; data: VaultSyncPayload }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maxLen = 500): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

export function isValidPhotoUrl(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  if (value.startsWith('/images/')) {
    return value.length <= 2048 &&
      /^\/images\/(?:[\w-]+\/)*[\w-][\w.-]*\.(?:jpe?g|png|webp|avif)$/i.test(value);
  }
  if (value.length > MAX_PHOTO_DATA_URL_LENGTH) return false;
  const match = /^data:image\/(?:jpeg|png|webp|avif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  return !!match && match[1].length % 4 === 0;
}

function photoError(value: unknown): string {
  return typeof value === 'string' && value.startsWith('data:') && value.length > MAX_PHOTO_DATA_URL_LENGTH
    ? 'photo_too_large' : 'invalid_photo_url';
}

function validateIdArray(value: unknown, maxLen: number): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxLen) return null;
  const out: string[] = [];
  for (const item of value) {
    if (!isNonEmptyString(item, 128)) return null;
    out.push(item);
  }
  return out;
}

export function parseVaultAchievements(raw: unknown): AchievementState | undefined {
  if (!isRecord(raw) || Object.keys(raw).length !== 2 ||
      !isRecord(raw.unlocked) || !isRecord(raw.counters)) return undefined;
  const { unlocked, counters } = raw;
  const unlockEntries = Object.entries(unlocked);
  if (unlockEntries.length > ACHIEVEMENT_CATALOG.length || unlockEntries.some(([id, timestamp]) =>
    !ACHIEVEMENT_CATALOG.some((badge) => badge.id === id) || !isNonEmptyString(timestamp, 30))) return undefined;

  if (Object.keys(counters).length !== ACHIEVEMENT_NUMERIC_COUNTERS.length + 3 ||
      ACHIEVEMENT_NUMERIC_COUNTERS.some((key) =>
        !Number.isSafeInteger(counters[key]) || (counters[key] as number) < 0)) return undefined;

  const { morningBrewDates, brewedMethods, dailyTimerRuns } = counters;
  if (!Array.isArray(morningBrewDates) || morningBrewDates.length > 36_600 ||
      !morningBrewDates.every(isAchievementDateKey) ||
      !Array.isArray(brewedMethods) || brewedMethods.length > 3 ||
      !brewedMethods.every((kind) => kind === 'v60' || kind === 'clever' || kind === 'frenchpress') ||
      !isRecord(dailyTimerRuns)) return undefined;

  const days = Object.entries(dailyTimerRuns);
  if (days.length > 14 || days.some(([key, runs]) =>
    !isAchievementDateKey(key) || !Array.isArray(runs) || runs.length > MAX_TIMER_RUNS_PER_DAY ||
    !runs.every((run) => isNonEmptyString(run, MAX_TIMER_RUN_KEY_LENGTH)))) return undefined;

  const normalized = normalizeAchievementState(raw);
  return Object.keys(normalized.unlocked).length === unlockEntries.length ? normalized : undefined;
}

export function validateSyncPayload(raw: unknown): ValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: 'invalid_payload_object' };
  }

  if (!isRecord(raw.prefs)) {
    return { ok: false, error: 'invalid_prefs' };
  }
  const { lang, tempUnit, activeRoastId, activeDripperId, selectedRecipes } = raw.prefs;
  if (lang !== 'en' && lang !== 'tr') {
    return { ok: false, error: 'invalid_lang' };
  }
  if (tempUnit !== 'C' && tempUnit !== 'F') {
    return { ok: false, error: 'invalid_temp_unit' };
  }
  if (typeof activeRoastId !== 'string' || activeRoastId.length > 128) {
    return { ok: false, error: 'invalid_active_roast_id' };
  }
  if (!isNonEmptyString(activeDripperId, 128)) {
    return { ok: false, error: 'invalid_active_dripper_id' };
  }

  let validatedSelectedRecipes: Record<string, string> | undefined;
  if (selectedRecipes !== undefined) {
    if (!isRecord(selectedRecipes) || Object.keys(selectedRecipes).length > 50) {
      return { ok: false, error: 'invalid_selected_recipes' };
    }
    validatedSelectedRecipes = {};
    for (const [k, v] of Object.entries(selectedRecipes)) {
      if (!isNonEmptyString(k, 128) || !isNonEmptyString(v, 128)) {
        return { ok: false, error: 'invalid_selected_recipes' };
      }
      validatedSelectedRecipes[k] = v;
    }
  }

  if (!Array.isArray(raw.roasts) || raw.roasts.length > 100) {
    return { ok: false, error: 'invalid_roasts_list' };
  }
  for (const item of raw.roasts) {
    if (!isRecord(item) || !isNonEmptyString(item.id, 128) || !isNonEmptyString(item.name, 200)) {
      return { ok: false, error: 'invalid_roast_item' };
    }
    if (!isValidPhotoUrl(item.photoUrl)) {
      return { ok: false, error: photoError(item.photoUrl) };
    }
  }

  if (!Array.isArray(raw.drippers) || raw.drippers.length > 50) {
    return { ok: false, error: 'invalid_drippers_list' };
  }
  for (const item of raw.drippers) {
    if (!isRecord(item) || !isNonEmptyString(item.id, 128) || !isNonEmptyString(item.name, 200)) {
      return { ok: false, error: 'invalid_dripper_item' };
    }
    if (!isValidPhotoUrl(item.photoUrl)) {
      return { ok: false, error: photoError(item.photoUrl) };
    }
  }

  if (!Array.isArray(raw.recipes) || raw.recipes.length > 200) {
    return { ok: false, error: 'invalid_recipes_list' };
  }
  for (const item of raw.recipes) {
    if (!isRecord(item) || !isNonEmptyString(item.id, 128) || !isNonEmptyString(item.title, 200) ||
        !isNonEmptyString(item.method, 128) || !Number.isFinite(item.points)) {
      return { ok: false, error: 'invalid_recipe_item' };
    }
  }

  if (!Array.isArray(raw.logs) || raw.logs.length > 1000) {
    return { ok: false, error: 'invalid_logs_list' };
  }
  for (const item of raw.logs) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id, 128) ||
      !isNonEmptyString(item.coffeeName, 200) ||
      !isNonEmptyString(item.methodId, 128) ||
      !Number.isFinite(item.durationSec) ||
      !canonicalTimestamp(item.brewedAt) ||
      typeof item.score !== 'number' ||
      !Number.isFinite(item.score)
    ) {
      return { ok: false, error: 'invalid_log_item' };
    }
  }

  const allowedEquip: readonly BrewEquipmentKind[] = ['v60', 'clever', 'frenchpress'];
  const pourSequences: PartialPourSequenceMap = {};
  if (raw.pourSequences !== undefined) {
    if (!isRecord(raw.pourSequences)) {
      return { ok: false, error: 'invalid_pour_sequences' };
    }
    for (const key of Object.keys(raw.pourSequences)) {
      if (!allowedEquip.includes(key as BrewEquipmentKind)) {
        return { ok: false, error: 'invalid_pour_sequence_equipment' };
      }
      const seq = raw.pourSequences[key];
      if (seq !== undefined) {
        if (!isRecord(seq) || !isNonEmptyString(seq.id, 128) || !Array.isArray(seq.steps)) {
          return { ok: false, error: 'invalid_pour_sequence_item' };
        }
        pourSequences[key as BrewEquipmentKind] = seq as unknown as PourSequence;
      }
    }
  }

  let deletedIds: VaultDeletedIds | undefined;
  if (raw.deletedIds !== undefined) {
    if (!isRecord(raw.deletedIds)) {
      return { ok: false, error: 'invalid_deleted_ids' };
    }
    const roastsDel = validateIdArray(raw.deletedIds.roasts, 100);
    const drippersDel = validateIdArray(raw.deletedIds.drippers, 50);
    const recipesDel = validateIdArray(raw.deletedIds.recipes, 200);
    const logsDel = validateIdArray(raw.deletedIds.logs, 1000);
    if (!roastsDel || !drippersDel || !recipesDel || !logsDel) {
      return { ok: false, error: 'invalid_deleted_id_entry' };
    }
    deletedIds = {
      roasts: roastsDel,
      drippers: drippersDel,
      recipes: recipesDel,
      logs: logsDel,
    };
  }

  if (raw.prefsChanged !== undefined && typeof raw.prefsChanged !== 'boolean') {
    return { ok: false, error: 'invalid_prefs_changed' };
  }
  if (raw.replaceAll !== undefined && typeof raw.replaceAll !== 'boolean') {
    return { ok: false, error: 'invalid_replace_all' };
  }
  if (
    raw.clearLegacyPourSequences !== undefined &&
    typeof raw.clearLegacyPourSequences !== 'boolean'
  ) {
    return { ok: false, error: 'invalid_clear_legacy_sequences' };
  }

  const achievements = raw.achievements === undefined ? undefined : parseVaultAchievements(raw.achievements);
  if (raw.achievements !== undefined && !achievements) return { ok: false, error: 'invalid_achievements' };

  return {
    ok: true,
    data: {
      ...(achievements ? { achievements } : {}),
      prefs: {
        lang,
        tempUnit,
        activeRoastId,
        activeDripperId,
        ...(validatedSelectedRecipes ? { selectedRecipes: validatedSelectedRecipes } : {}),
      },
      roasts: raw.roasts as unknown as RoastProfile[],
      drippers: raw.drippers as unknown as DripperMethod[],
      recipes: raw.recipes as unknown as Recipe[],
      logs: raw.logs as unknown as BrewLogEntry[],
      pourSequences,
      deletedIds,
      prefsChanged: raw.prefsChanged,
      replaceAll: raw.replaceAll,
      clearLegacyPourSequences: raw.clearLegacyPourSequences,
    },
  };
}
