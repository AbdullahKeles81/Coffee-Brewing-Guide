import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileSequenceToMilestones,
  detectIngredientOrder,
  flipImmersionIngredientOrder,
  getAgitationKindFromStage,
  getDefaultSequenceForEquipment,
  getPresetById,
  getPresetsForEquipment,
  getSequenceWaterPctSum,
  hasCoffeeBeenDosedAtStep,
  normalizePourPercentages,
  reorderSequenceSteps,
  resolvePourSequence,
  summarizePourSequence,
  summarizePourSequenceCompact,
} from './pourSequences.ts';
import { createSessionConfig, deriveBrewVisualPhase } from './brewMath.ts';

test('curated presets exist for V60, Clever, and French Press and sum to 100% water', () => {
  const v60 = getPresetsForEquipment('v60');
  const clever = getPresetsForEquipment('clever');
  const fp = getPresetsForEquipment('frenchpress');

  assert.ok(v60.length >= 4);
  assert.ok(clever.length >= 3);
  assert.ok(fp.length >= 3);

  for (const seq of [...v60, ...clever, ...fp]) {
    assert.equal(getSequenceWaterPctSum(seq), 100, `Preset ${seq.id} must sum to 100%`);
  }
});

test('Tetsu Kasuya 4:6 compiles into 5 equal 20% pours scaling automatically for any dose', () => {
  const kasuya = getPresetById('v60_kasuya_46');
  assert.ok(kasuya);

  // 20g / 300ml -> 60, 120, 180, 240, 300g
  const m300 = compileSequenceToMilestones(kasuya, 20, 300);
  assert.equal(m300.length, 6);
  assert.equal(m300[0].stageKind, 'dose_coffee');
  assert.deepEqual(
    m300.slice(1).map((m) => m.targetWeightGrams),
    [60, 120, 180, 240, 300]
  );
  assert.equal(m300[m300.length - 1].endSec, 210);

  // Scale to 25g / 375ml -> 75, 150, 225, 300, 375g
  const m375 = compileSequenceToMilestones(kasuya, 25, 375);
  assert.deepEqual(
    m375.slice(1).map((m) => m.targetWeightGrams),
    [75, 150, 225, 300, 375]
  );
});

test('normalizePourPercentages and compileSequenceToMilestones eliminate rounding drift on 266.66ml', () => {
  const hybrid = getPresetById('clever_bloom_hybrid');
  assert.ok(hybrid);

  // Intentionally drift percentages (30 + 90 = 120%)
  const drifted = {
    ...hybrid,
    steps: hybrid.steps.map((s) =>
      s.id === 'bloom' ? { ...s, waterPct: 30 } : s.id === 'fill' ? { ...s, waterPct: 90 } : s
    ),
  };
  const normalized = normalizePourPercentages(drifted.steps);
  const sum = normalized.reduce((acc, s) => acc + (s.stageKind === 'pour_water' ? s.waterPct || 0 : 0), 0);
  assert.equal(sum, 100);

  const compiled = compileSequenceToMilestones(drifted, 20, 266.66);
  const lastPour = [...compiled].reverse().find((m) => m.stageKind === 'pour_water');
  assert.equal(lastPour?.targetWeightGrams, 266.66);
  assert.equal(compiled[compiled.length - 1].targetWeightGrams, 266.66);
});

test('flipImmersionIngredientOrder switches Clever and French Press between Water-First and Coffee-First cleanly', () => {
  const cleverWater = getDefaultSequenceForEquipment('clever');
  assert.equal(detectIngredientOrder(cleverWater), 'water_first');

  const cleverCoffee = flipImmersionIngredientOrder(cleverWater, 'coffee_first');
  assert.equal(detectIngredientOrder(cleverCoffee), 'coffee_first');
  assert.equal(cleverCoffee.steps[0].stageKind, 'dose_coffee');
  assert.equal(cleverCoffee.steps[1].stageKind, 'pour_water');

  const mWater = compileSequenceToMilestones(cleverWater, 20, 266.66);
  assert.equal(hasCoffeeBeenDosedAtStep(mWater, 0), false);
  assert.equal(hasCoffeeBeenDosedAtStep(mWater, 1), true);

  const mCoffee = compileSequenceToMilestones(cleverCoffee, 20, 266.66);
  assert.equal(hasCoffeeBeenDosedAtStep(mCoffee, 0), true);
  assert.equal(hasCoffeeBeenDosedAtStep(mCoffee, 1), true);
});

test('agitation stages map cleanly to agitating visual phase and agitation kinds', () => {
  assert.equal(getAgitationKindFromStage('swirl'), 'swirl');
  assert.equal(getAgitationKindFromStage('stir'), 'stir');
  assert.equal(getAgitationKindFromStage('break_crust'), 'break_crust');
  assert.equal(getAgitationKindFromStage('steep'), null);

  assert.equal(
    deriveBrewVisualPhase({
      hasStarted: true,
      isReady: false,
      isRunning: true,
      activeStep: { pourAmountGrams: 0, targetWeightGrams: 300, stageKind: 'break_crust' },
      currentWeight: 300,
    }),
    'agitating'
  );
});

test('resolvePourSequence maps legacy recipe IDs and summarizes for cards and 1:1 stickers', () => {
  const kasuya = resolvePourSequence('v60', undefined, undefined, 'r_v60_kasuya');
  assert.equal(kasuya.id, 'v60_kasuya_46');

  const cardSummaryEn = summarizePourSequence(kasuya, 300, 'en');
  assert.ok(cardSummaryEn.includes('5 Pours'));
  assert.ok(cardSummaryEn.includes('60→120→180→240→300g'));

  const stickerSummaryTr = summarizePourSequenceCompact(kasuya, 300, 'tr');
  assert.ok(stickerSummaryTr.includes('60→120→180→240→300g'));

  const session = createSessionConfig({
    title: 'Tetsu Kasuya 4:6 Method',
    subtitle: 'Hario V60',
    methodId: 'v60',
    methodLabel: 'Hario V60',
    coffeeGrams: 20,
    waterGrams: 300,
    tempC: 90,
    grindLabel: 'Coarse',
    grindDetail: '',
    roastName: 'Ethiopia Yirgacheffe',
    pourSequence: kasuya,
    lang: 'en',
  });
  assert.equal(session.milestones.length, 6);
  assert.equal(session.pourSequenceName, 'Tetsu Kasuya 4:6');
  assert.equal(session.grindDetail, '1:15.0');
});

test('reorderSequenceSteps moves steps cleanly via drag-and-drop indices', () => {
  const std = getPresetById('v60_standard_3pour');
  assert.ok(std);
  const ids = std.steps.map((s) => s.id); // ['dose', 'bloom', 'main', 'final']

  const movedDown = reorderSequenceSteps(std.steps, 1, 3);
  assert.deepEqual(
    movedDown.map((s) => s.id),
    [ids[0], ids[2], ids[3], ids[1]]
  );

  const movedUp = reorderSequenceSteps(std.steps, 3, 1);
  assert.deepEqual(
    movedUp.map((s) => s.id),
    [ids[0], ids[3], ids[1], ids[2]]
  );

  const unchanged = reorderSequenceSteps(std.steps, 1, 99);
  assert.deepEqual(
    unchanged.map((s) => s.id),
    ids
  );
});
