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

test('waitDurationSec is preserved accurately for exact unrounded values (42s, >600s, 0s) and legacy steps', () => {
  const customSeq = {
    id: 'custom_precision',
    equipment: 'v60' as const,
    nameEn: 'Custom Precision',
    nameTr: 'Özel Hassas',
    shortTagEn: 'Custom',
    shortTagTr: 'Özel',
    isCustom: true,
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee' as const,
        labelEn: 'Dose',
        labelTr: 'Doz',
        cueEn: 'Add {coffee}g and tare.',
        cueTr: '{coffee}g ekle ve sıfırla.',
        durationSec: 13,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water' as const,
        labelEn: 'Bloom',
        labelTr: 'Bloom',
        cueEn: 'Bloom evenly.',
        cueTr: 'Eşit ıslat.',
        durationSec: 59,
        pourDurationSec: 17,
        waitDurationSec: 42,
        waterPct: 25,
      },
      {
        id: 'long_pour',
        stageKind: 'pour_water' as const,
        labelEn: 'Long Steep Pour',
        labelTr: 'Uzun Döküş',
        cueEn: 'Pour and steep > 10 minutes.',
        cueTr: '10 dakikadan uzun demle.',
        durationSec: 742,
        pourDurationSec: 42,
        waitDurationSec: 700,
        waterPct: 50,
      },
      {
        id: 'zero_wait',
        stageKind: 'pour_water' as const,
        labelEn: 'Quick Top-Up',
        labelTr: 'Hızlı Tamamlama',
        cueEn: 'Pour without wait.',
        cueTr: 'Beklemeden dök.',
        durationSec: 19,
        pourDurationSec: 19,
        waitDurationSec: 0,
        waterPct: 25,
      },
    ],
  };

  const compiled = compileSequenceToMilestones(customSeq, 20, 300);
  assert.equal(compiled[0].endSec, 13);

  // Bloom step: 17s pour (13->30) + 42s wait (30->72)
  assert.equal(compiled[1].startSec, 13);
  assert.equal(compiled[1].pourDurationSec, 17);
  assert.equal(compiled[1].waitDurationSec, 42);
  assert.equal(compiled[1].pourEndSec, 30);
  assert.equal(compiled[1].endSec, 72);

  // Long step (> 600s): 42s pour (72->114) + 700s wait (114->814)
  assert.equal(compiled[2].pourDurationSec, 42);
  assert.equal(compiled[2].waitDurationSec, 700);
  assert.equal(compiled[2].pourEndSec, 114);
  assert.equal(compiled[2].endSec, 814);

  // Zero-wait step: 19s pour + 0s wait (814->833)
  assert.equal(compiled[3].pourDurationSec, 19);
  assert.equal(compiled[3].waitDurationSec, 0);
  assert.equal(compiled[3].pourEndSec, 833);
  assert.equal(compiled[3].endSec, 833);

  // Legacy pour step without waitDurationSec derives wait = durationSec - pourDurationSec
  const legacySeq = {
    ...customSeq,
    steps: [
      {
        id: 'legacy_bloom',
        stageKind: 'pour_water' as const,
        labelEn: 'Legacy Bloom',
        labelTr: 'Eski Bloom',
        cueEn: 'Pour and bloom.',
        cueTr: 'Dök ve bekle.',
        durationSec: 52,
        pourDurationSec: 10,
        waterPct: 100,
      },
    ],
  };
  const legacyCompiled = compileSequenceToMilestones(legacySeq, 20, 300);
  assert.equal(legacyCompiled[0].pourDurationSec, 10);
  assert.equal(legacyCompiled[0].waitDurationSec, 42);
  assert.equal(legacyCompiled[0].pourEndSec, 10);
  assert.equal(legacyCompiled[0].endSec, 52);
});

