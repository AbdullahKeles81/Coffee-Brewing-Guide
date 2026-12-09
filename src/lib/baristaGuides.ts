import { isLegacyRelativeDateLabel, resolveBrewLogDates } from './brewMath.ts';
import type { BrewLogEntry, BrewTip, Language, Recipe, TipPlacement } from '../types/brew.ts';

/**
 * Returns all enabled tips for a given placement, preserving curated order.
 */
export function getEnabledTipsByPlacement(
  tips: BrewTip[],
  placement: TipPlacement
): BrewTip[] {
  return tips.filter((tip) => tip.placement === placement && tip.enabled);
}

/**
 * Deterministic day-of-year index so the Daily Barista Note rotates naturally
 * each calendar day while remaining stable during a session.
 */
export function getDailyNoteIndex(total: number, date: Date = new Date()): number {
  if (total <= 0) return 0;
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const currentDay = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const dayOfYear = Math.max(0, Math.floor((currentDay - startOfYear) / 86_400_000));
  return dayOfYear % total;
}

/**
 * Wraps an index smoothly forward or backward within [0, length - 1].
 */
export function cycleIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}

/**
 * Merges newly added built-in tips into a previously persisted tip array without
 * discarding user edits or custom tips.
 */
export function mergeBuiltInTips(stored: BrewTip[], builtIn: BrewTip[]): BrewTip[] {
  if (!Array.isArray(stored) || stored.length === 0) return builtIn;
  const existingById = new Map(stored.map((tip) => [tip.id, tip]));
  const builtInIds = new Set(builtIn.map((tip) => tip.id));

  const mergedBuiltIn = builtIn.map((fresh) => {
    const existing = existingById.get(fresh.id);
    if (!existing) return fresh;
    // Keep user's enabled toggle & custom edits, while backfilling new optional metadata
    return {
      ...fresh,
      ...existing,
      categoryEn: existing.categoryEn ?? fresh.categoryEn,
      categoryTr: existing.categoryTr ?? fresh.categoryTr,
      actionEn: existing.actionEn ?? fresh.actionEn,
      actionTr: existing.actionTr ?? fresh.actionTr,
    };
  });

  const userCustomTips = stored.filter((tip) => !builtInIds.has(tip.id));
  return [...mergedBuiltIn, ...userCustomTips];
}

// ============================================================================
// Unified Specialty Coffee Localization Helpers (EN / TR)
// ============================================================================

const GRIND_TR_MAP: Record<string, string> = {
  fine: 'İnce',
  'med-fine': 'Orta-İnce',
  'medium-fine': 'Orta-İnce',
  medium: 'Orta',
  'med-coarse': 'Orta-Kalın',
  'medium-coarse': 'Orta-Kalın',
  coarse: 'Kalın',
};

const DRIPPER_TYPE_TR_MAP: Record<string, string> = {
  conical: 'Konik',
  'flat bed': 'Düz Taban',
  'flat-bottom': 'Düz Taban',
  'steep & release': 'Daldırma ve Süzme',
  'full immersion': 'Tam Daldırma',
  immersion: 'Daldırma',
  hybrid: 'Hibrit',
  custom: 'Özel',
};

const PROCESS_TR_MAP: Record<string, string> = {
  washed: 'Yıkanmış',
  'double washed': 'Çift Yıkanmış',
  'thermal shock washed': 'Termal Şok Yıkanmış',
  natural: 'Natürel',
  honey: 'Honey (Bal)',
  anaerobic: 'Anaerobik',
};

const ROAST_LEVEL_TR_MAP: Record<string, string> = {
  'light roast': 'Açık Kavrum',
  light: 'Açık Kavrum',
  'light nordic': 'Nordic Açık Kavrum',
  'light-medium': 'Açık-Orta Kavrum',
  'medium roast': 'Orta Kavrum',
  medium: 'Orta Kavrum',
  'medium-dark': 'Orta-Koyu Kavrum',
  'dark roast': 'Koyu Kavrum',
};

export function localizeGrind(grind: string, lang: Language): string {
  if (lang !== 'tr') return grind;
  return GRIND_TR_MAP[grind.trim().toLowerCase()] || grind;
}

export function localizeDripperType(type: string, lang: Language): string {
  if (lang !== 'tr') return type;
  return DRIPPER_TYPE_TR_MAP[type.trim().toLowerCase()] || type;
}

export function localizeProcess(process: string, lang: Language): string {
  if (lang !== 'tr') return process;
  return PROCESS_TR_MAP[process.trim().toLowerCase()] || process;
}

export function localizeRoastLevel(roastLevel: string, lang: Language): string {
  if (lang !== 'tr') return roastLevel;
  return ROAST_LEVEL_TR_MAP[roastLevel.trim().toLowerCase()] || roastLevel;
}

export function getLocalizedRecipeFields(recipe: Recipe, lang: Language) {
  const isTr = lang === 'tr';
  return {
    title: isTr && recipe.titleTr ? recipe.titleTr : recipe.title,
    tag: isTr && recipe.tagTr ? recipe.tagTr : recipe.tag,
    desc: isTr && recipe.descTr ? recipe.descTr : recipe.desc,
    grind: localizeGrind(recipe.grind, lang),
    timeNote: isTr && recipe.timeNoteTr ? recipe.timeNoteTr : recipe.timeNote,
    temp: isTr && recipe.tempTr ? recipe.tempTr : recipe.temp,
  };
}

export function getLocalizedLogFields(entry: BrewLogEntry, lang: Language) {
  const isTr = lang === 'tr';
  const rawLabel = isTr && entry.dateLabelTr ? entry.dateLabelTr : entry.dateLabel;
  const resolvedDates = resolveBrewLogDates(entry);
  const dateLabel =
    entry.brewedAt || isLegacyRelativeDateLabel(rawLabel)
      ? resolvedDates.dateTimeLabel
      : rawLabel;
  return {
    dateLabel,
    stickerDateLabel: resolvedDates.stickerDateLabel,
    notes: isTr && entry.notesTr ? entry.notesTr : entry.notes,
    grind: localizeGrind(entry.grind, lang),
    pourSequenceName:
      isTr && entry.pourSequenceNameTr
        ? entry.pourSequenceNameTr
        : entry.pourSequenceName,
  };
}
