import { test } from 'vitest';
import assert from 'node:assert/strict';
import { INITIAL_DRIPPERS, INITIAL_RECIPES } from '../data/initialData.ts';
import {
  areSequenceStepsEqual,
  deriveRecipeStepMeta,
  getPresetById,
  POUR_SEQUENCE_PRESETS,
} from './pourSequences.ts';
import {
  createStarterRecipeForDripper,
  migrateLegacyBrewData,
} from './recipeMigration.ts';
import type { DripperMethod, PourSequence } from '../types/brew.ts';

test('all 10 pour presets are represented as built-in recipes with matching sequences', () => {
  assert.equal(INITIAL_RECIPES.length, 10);
  const presetIds = new Set(POUR_SEQUENCE_PRESETS.map((p) => p.id));
  const recipePresetIds = new Set(INITIAL_RECIPES.map((r) => r.pourSequenceId));
  assert.deepEqual(recipePresetIds, presetIds);

  for (const recipe of INITIAL_RECIPES) {
    assert.ok(recipe.pourSequence, `Recipe ${recipe.id} must materialize pourSequence`);
    assert.ok(recipe.titleTr && recipe.titleTr !== recipe.title || recipe.id === 'r_french_hoffmann');
  }
});

test('migrateLegacyBrewData converts customized V60 pour sequence (5s dosing, 7 steps, 02:20) into a new custom recipe and selects it', () => {
  const customV60: PourSequence = {
    id: 'v60_standard_3pour',
    equipment: 'v60',
    nameEn: 'Standard 3-Pour (Custom)',
    nameTr: 'Standart 3 Döküş (Özel)',
    shortTagEn: '3 Pours · Custom',
    shortTagTr: '3 Döküş · Özel',
    isCustom: true,
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g',
        cueTr: '{coffee} g ekleyin',
        durationSec: 5,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water',
        labelEn: 'Wet & Bloom',
        labelTr: 'Ön Demleme (Bloom)',
        cueEn: 'Bloom',
        cueTr: 'Bloom',
        durationSec: 10,
        pourDurationSec: 5,
        waitDurationSec: 5,
        waterPct: 20,
      },
      {
        id: 'swirl',
        stageKind: 'swirl',
        labelEn: 'Gentle Swirl',
        labelTr: 'Nazik Çalkalama',
        cueEn: 'Swirl',
        cueTr: 'Çalkala',
        durationSec: 5,
      },
      {
        id: 'steep1',
        stageKind: 'steep',
        labelEn: 'Immersion Steep',
        labelTr: 'Daldırma Beklemesi',
        cueEn: 'Wait',
        cueTr: 'Bekle',
        durationSec: 15,
      },
      {
        id: 'main',
        stageKind: 'pour_water',
        labelEn: 'Main Spiral Pour',
        labelTr: 'Ana Dairesel Döküş',
        cueEn: 'Main',
        cueTr: 'Ana döküş',
        durationSec: 35,
        pourDurationSec: 20,
        waitDurationSec: 15,
        waterPct: 40,
      },
      {
        id: 'final',
        stageKind: 'pour_water',
        labelEn: 'Final Pour',
        labelTr: 'Son Döküş',
        cueEn: 'Final',
        cueTr: 'Son döküş',
        durationSec: 10,
        pourDurationSec: 10,
        waitDurationSec: 0,
        waterPct: 40,
      },
      {
        id: 'steep2',
        stageKind: 'steep',
        labelEn: 'Drawdown Steep',
        labelTr: 'Daldırma Beklemesi',
        cueEn: 'Drawdown',
        cueTr: 'Bekle',
        durationSec: 60,
      },
    ],
  };

  const result = migrateLegacyBrewData({
    recipes: INITIAL_RECIPES.slice(0, 4),
    drippers: INITIAL_DRIPPERS,
    legacyPourSequences: { v60: customV60 },
    selectedRecipeByMethod: {},
    seedMissingBuiltIns: true,
  });

  assert.equal(result.didMigrateLegacySequences, true);
  assert.deepEqual(result.createdMigratedRecipeIds, ['r_migrated_v60']);
  assert.equal(result.selectedRecipeByMethod.v60, 'r_migrated_v60');
  assert.equal(result.recipes.length, 11);

  const migrated = result.recipes.find((r) => r.id === 'r_migrated_v60');
  assert.ok(migrated);
  assert.equal(migrated.method, 'v60');
  assert.equal(migrated.time, '2:20');
  assert.equal(migrated.timeNoteTr, '3 Döküş');
  assert.equal(migrated.pourSequence?.steps[0].durationSec, 5);
  assert.ok(areSequenceStepsEqual(migrated.pourSequence!.steps, customV60.steps));

  // Built-in standard V60 recipe remains untouched (12s dosing)
  const builtInStandard = result.recipes.find((r) => r.id === 'r_v60_standard');
  assert.equal(builtInStandard?.pourSequence?.steps[0].durationSec, 12);

  // Idempotent on second run
  const second = migrateLegacyBrewData({
    recipes: result.recipes,
    drippers: INITIAL_DRIPPERS,
    legacyPourSequences: { v60: customV60 },
    selectedRecipeByMethod: result.selectedRecipeByMethod,
    seedMissingBuiltIns: true,
  });
  assert.equal(second.recipes.length, 11);
  assert.deepEqual(second.createdMigratedRecipeIds, []);
});

test('migrateLegacyBrewData maps unmodified legacy preset to existing built-in recipe without creating duplicate', () => {
  const hoffmann = getPresetById('v60_hoffmann_5pour');
  assert.ok(hoffmann);

  const result = migrateLegacyBrewData({
    recipes: INITIAL_RECIPES,
    drippers: INITIAL_DRIPPERS,
    legacyPourSequences: { v60: hoffmann },
    selectedRecipeByMethod: {},
    seedMissingBuiltIns: true,
  });

  assert.equal(result.didMigrateLegacySequences, true);
  assert.deepEqual(result.createdMigratedRecipeIds, []);
  assert.equal(result.recipes.length, 10);
  assert.equal(result.selectedRecipeByMethod.v60, 'r_v60_hoffmann');
});

test('deriveRecipeStepMeta computes exact pour count, step count, and formatted duration', () => {
  const hoffmann = getPresetById('v60_hoffmann_5pour');
  assert.ok(hoffmann);
  const meta = deriveRecipeStepMeta(hoffmann);
  assert.equal(meta.pourCount, 5);
  assert.equal(meta.stepCount, 8);
  assert.equal(meta.totalDurationSec, 185);
  assert.equal(meta.timeLabel, '3:05');
  assert.equal(meta.structureSummaryTr, '5 Döküş · 8 adım · 03:05');
  assert.equal(meta.structureSummaryEn, '5 Pours · 8 steps · 03:05');
});

test('createStarterRecipeForDripper generates valid starter recipe matching custom brewer specs', () => {
  const customDripper: DripperMethod = {
    id: 'custom_origami',
    name: 'Origami Dripper',
    type: 'Conical',
    description: 'Ribbed conical brewer',
    ratioVal: 16,
    ratioNote: '1:16',
    tempC: 92,
    tempNote: '198°F',
    grind: 'Med-Fine',
    grindNote: '',
    baseWaterMl: 250,
    targetDurationSec: 180,
    flowTitle: 'Spiral',
    flowNote: 'Pour gently',
    iconName: 'coffee_maker',
    isCustom: true,
  };

  const starter = createStarterRecipeForDripper(customDripper);
  assert.equal(starter.method, 'custom_origami');
  assert.equal(starter.ratio, '1:16.0');
  assert.equal(starter.dose, '15.6g / 250g');
  assert.equal(starter.temp, '92°C');
  assert.ok(starter.pourSequence && starter.pourSequence.steps.length > 0);
});
