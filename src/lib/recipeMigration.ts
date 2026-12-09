import { INITIAL_RECIPES } from '../data/initialData.ts';
import {
  calculateDoseForYield,
  formatRatio,
  formatWaterAmount,
  normalizeEquipmentKind,
} from './brewMath.ts';
import {
  cloneSequence,
  deriveRecipeStepMeta,
  findMatchingBuiltInPreset,
  getDefaultSequenceForEquipment,
  PRESET_TO_BUILTIN_RECIPE_MAP,
  resolvePourSequence,
} from './pourSequences.ts';
import type {
  BrewEquipmentKind,
  DripperMethod,
  PourSequence,
  Recipe,
} from '../types/brew.ts';

const EQUIPMENT_KINDS: readonly BrewEquipmentKind[] = ['v60', 'clever', 'frenchpress'];

function stripCustomSuffix(name: string): string {
  return name.replace(/\s*\((Custom|Özel)\)\s*$/i, '').trim();
}

function formatMigratedTitle(dripperName: string, seqName: string, suffix: string): string {
  const cleanSeq = stripCustomSuffix(seqName);
  const base = cleanSeq.toLowerCase().includes(dripperName.toLowerCase())
    ? cleanSeq
    : `${dripperName} · ${cleanSeq}`;
  return `${base} (${suffix})`;
}

/**
 * Normalizes a recipe so its localized built-in metadata, materialized `pourSequence`,
 * and derived duration/pour-count labels stay consistent with its actual steps.
 */
export function normalizeRecipeWithSequence(
  recipe: Recipe,
  drippers: DripperMethod[]
): Recipe {
  const builtIn = INITIAL_RECIPES.find((r) => r.id === recipe.id);
  const matchedDripper = drippers.find((d) => d.id === recipe.method);
  const equip = normalizeEquipmentKind(recipe.method, matchedDripper?.type);

  const resolvedSeq = resolvePourSequence(
    equip,
    recipe.pourSequence,
    recipe.pourSequenceId,
    recipe.id
  );
  const meta = deriveRecipeStepMeta(resolvedSeq);
  const matchedPreset = findMatchingBuiltInPreset(resolvedSeq);

  return {
    ...recipe,
    tagTr: recipe.tagTr ?? builtIn?.tagTr,
    titleTr: recipe.titleTr ?? builtIn?.titleTr,
    descTr: recipe.descTr ?? builtIn?.descTr,
    tempTr: recipe.tempTr ?? builtIn?.tempTr,
    time: meta.timeLabel,
    timeNote: meta.shortTagEn,
    timeNoteTr: meta.shortTagTr,
    pourSequenceId: matchedPreset ? matchedPreset.id : undefined,
    pourSequence: resolvedSeq,
  };
}

/**
 * Creates a starter Recipe whenever a user adds a custom dripper so it
 * immediately appears in Home, Calculator, and Recipes with editable steps.
 */
export function createStarterRecipeForDripper(dripper: DripperMethod): Recipe {
  const equip = normalizeEquipmentKind(dripper.id, dripper.type);
  const seq = getDefaultSequenceForEquipment(equip);
  const meta = deriveRecipeStepMeta(seq);
  const doseGrams = calculateDoseForYield(dripper.baseWaterMl, dripper.ratioVal);
  const waterStr = formatWaterAmount(dripper.baseWaterMl);

  return {
    id: `r_custom_${dripper.id}`,
    method: dripper.id,
    tag: 'Starter',
    tagTr: 'Başlangıç',
    title: `${dripper.name} Standard`,
    titleTr: `${dripper.name} Standart`,
    desc: dripper.description,
    descTr: dripper.descriptionTr,
    ratio: formatRatio(dripper.ratioVal),
    dose: `${doseGrams}g / ${waterStr}g`,
    grind: dripper.grind,
    grindNote: dripper.grindNote || '',
    time: meta.timeLabel,
    timeNote: meta.shortTagEn,
    timeNoteTr: meta.shortTagTr,
    temp: `${dripper.tempC}°C`,
    tempTr: `${dripper.tempC}°C`,
    points: 9.0,
    saved: true,
    pourSequenceId: seq.id,
    pourSequence: seq,
  };
}

export interface MigrateLegacyBrewDataInput {
  recipes: Recipe[];
  drippers: DripperMethod[];
  legacyPourSequences?: Partial<Record<BrewEquipmentKind, PourSequence>> | null;
  selectedRecipeByMethod?: Record<string, string>;
  seedMissingBuiltIns?: boolean;
  deletedRecipeIds?: string[];
}

export interface MigrateLegacyBrewDataResult {
  recipes: Recipe[];
  selectedRecipeByMethod: Record<string, string>;
  didMigrateLegacySequences: boolean;
  createdMigratedRecipeIds: string[];
}

/**
 * Migrates legacy per-equipment `pour_sequences` (localStorage or D1) into first-class
 * Recipe entries without overwriting built-in recipes. Safe and idempotent.
 */
export function migrateLegacyBrewData(
  input: MigrateLegacyBrewDataInput
): MigrateLegacyBrewDataResult {
  const deletedSet = new Set(input.deletedRecipeIds ?? []);
  const normalizedRecipes: Recipe[] = input.recipes.map((r) =>
    normalizeRecipeWithSequence(r, input.drippers)
  );
  const existingIds = new Set(normalizedRecipes.map((r) => r.id));

  if (input.seedMissingBuiltIns) {
    for (const builtIn of INITIAL_RECIPES) {
      if (!existingIds.has(builtIn.id) && !deletedSet.has(builtIn.id)) {
        normalizedRecipes.push(normalizeRecipeWithSequence(builtIn, input.drippers));
        existingIds.add(builtIn.id);
      }
    }
  }

  const nextSelected: Record<string, string> = { ...(input.selectedRecipeByMethod ?? {}) };
  let didMigrateLegacySequences = false;
  const createdMigratedRecipeIds: string[] = [];

  if (input.legacyPourSequences) {
    for (const equip of EQUIPMENT_KINDS) {
      const legacySeq = input.legacyPourSequences[equip];
      if (!legacySeq || !Array.isArray(legacySeq.steps) || legacySeq.steps.length === 0) {
        continue;
      }

      didMigrateLegacySequences = true;
      const normalizedSeq = cloneSequence({ ...legacySeq, equipment: equip });
      const matchedPreset = findMatchingBuiltInPreset(normalizedSeq);

      if (matchedPreset) {
        const builtInRecipeId = PRESET_TO_BUILTIN_RECIPE_MAP[matchedPreset.id];
        if (builtInRecipeId && existingIds.has(builtInRecipeId) && !nextSelected[equip]) {
          nextSelected[equip] = builtInRecipeId;
        }
        continue;
      }

      const migratedId = `r_migrated_${equip}`;
      if (!existingIds.has(migratedId) && !deletedSet.has(migratedId)) {
        const dripper = input.drippers.find((d) => d.id === equip);
        const dripperName = dripper?.name ?? equip.toUpperCase();
        const baseWater = dripper?.baseWaterMl ?? (equip === 'v60' ? 300 : 266.66);
        const ratioVal = dripper?.ratioVal ?? (equip === 'v60' ? 15.0 : 13.333);
        const doseGrams = calculateDoseForYield(baseWater, ratioVal);
        const tempC = dripper?.tempC ?? (equip === 'v60' ? 93 : 95);
        const grind = dripper?.grind ?? (equip === 'v60' ? 'Med-Fine' : equip === 'clever' ? 'Medium' : 'Coarse');
        const customSeq: PourSequence = {
          ...normalizedSeq,
          id: migratedId,
          isCustom: true,
        };
        const meta = deriveRecipeStepMeta(customSeq);

        const migratedRecipe: Recipe = {
          id: migratedId,
          method: equip,
          tag: 'Custom',
          tagTr: 'Özel',
          title: formatMigratedTitle(dripperName, normalizedSeq.nameEn || 'Pour Sequence', 'Custom'),
          titleTr: formatMigratedTitle(dripperName, normalizedSeq.nameTr || 'Döküş Düzeni', 'Özel'),
          desc: `Migrated custom pour structure (${meta.structureSummaryEn}).`,
          descTr: `Mevcut özel döküş düzeninizden aktarılan tarif (${meta.structureSummaryTr}).`,
          ratio: formatRatio(ratioVal),
          dose: `${doseGrams}g / ${formatWaterAmount(baseWater)}g`,
          grind,
          grindNote: '',
          time: meta.timeLabel,
          timeNote: meta.shortTagEn,
          timeNoteTr: meta.shortTagTr,
          temp: `${tempC}°C`,
          tempTr: `${tempC}°C`,
          points: 9.2,
          saved: true,
          pourSequence: customSeq,
        };

        normalizedRecipes.unshift(migratedRecipe);
        existingIds.add(migratedId);
        createdMigratedRecipeIds.push(migratedId);
      }

      if (existingIds.has(migratedId)) {
        nextSelected[equip] = migratedId;
      }
    }
  }

  // Prune stale selections that point to missing recipes or mismatched methods
  const recipeById = new Map(normalizedRecipes.map((r) => [r.id, r]));
  for (const [method, recipeId] of Object.entries(nextSelected)) {
    const target = recipeById.get(recipeId);
    if (!target || target.method !== method) {
      delete nextSelected[method];
    }
  }

  return {
    recipes: normalizedRecipes,
    selectedRecipeByMethod: nextSelected,
    didMigrateLegacySequences,
    createdMigratedRecipeIds,
  };
}
