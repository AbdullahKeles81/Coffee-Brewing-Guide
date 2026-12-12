import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  compileSequenceToMilestones,
  createDefaultStepForKind,
  areSequenceStepsEqual,
  deriveRecipeStepMeta,
  detectIngredientOrder,
  findMatchingBuiltInPreset,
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
  scalePourSequenceForCups,
  summarizePourSequence,
  summarizePourSequenceCompact,
} from './pourSequences.ts';
import { createSessionConfig, deriveBrewVisualPhase } from './brewMath.ts';
import type { PourSequenceStep } from '../types/brew.ts';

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

test('custom immersion flips copy the target preset wording and preserve step settings', () => {
  for (const prefix of ['clever', 'fp']) {
    for (const targetOrder of ['water_first', 'coffee_first'] as const) {
      const sourceOrder = targetOrder === 'water_first' ? 'coffee_first' : 'water_first';
      const source = getPresetById(`${prefix}_${sourceOrder}`);
      const target = getPresetById(`${prefix}_${targetOrder}`);
      assert.ok(source && target);

      for (const isCustom of [false, true]) {
        const steps: PourSequenceStep[] = source.steps.map((step) => ({
          ...step, id: `my_${step.id}`, durationSec: 33,
        }));
        const flipped = flipImmersionIngredientOrder({ ...source, id: 'custom', isCustom, steps }, targetOrder);

        assert.equal(detectIngredientOrder(flipped), targetOrder);
        assert.equal(flipped.isCustom, true);
        const expected = [steps[1], steps[0]].map((step): PourSequenceStep => {
          const wording: PourSequenceStep | undefined = target.steps.find(
            (candidate) => candidate.stageKind === step.stageKind,
          );
          assert.ok(wording);
          const { labelEn, labelTr, cueEn, cueTr } = wording;
          return { ...step, labelEn, labelTr, cueEn, cueTr };
        });
        assert.deepEqual(flipped.steps.slice(0, 2), expected);
        assert.deepEqual(flipped.steps.slice(2), steps.slice(2));
        assert.equal(steps[0].cueEn, source.steps[0].cueEn);
      }
    }
  }
});

test('short override budgets preserve minimum and proportional step durations', () => {
  const preset = getDefaultSequenceForEquipment('clever');
  const sequence = {
    ...preset,
    steps: [100, 100, 1, 1, 100].map((durationSec, index) => ({
      ...createDefaultStepForKind('steep', 'clever'),
      id: `steep_${index}`,
      durationSec,
    })),
  };
  for (const [target, expected] of [
    [8, [2, 2, 1, 1, 2]],
    [7, [2, 2, 1, 1, 1]],
    [5, [1, 1, 1, 1, 1]],
    [3, [1, 1, 1, 1, 1]],
  ] as const) {
    const milestones = compileSequenceToMilestones(sequence, 20, 300, target);
    assert.deepEqual(milestones.map((step) => step.endSec - step.startSec), expected);
    assert.equal(milestones.at(-1)?.endSec, Math.max(target, sequence.steps.length));
  }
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


test('vessel actions preserve brewing percentages, independent bypass amounts and scaled times', () => {
  for (const equipment of ['v60', 'clever', 'frenchpress'] as const) {
    const base = getDefaultSequenceForEquipment(equipment);
    const ice = createDefaultStepForKind('add_ice', equipment);
    const cupIce = createDefaultStepForKind('add_ice', equipment, 'cup');
    const bypass = createDefaultStepForKind('bypass_water', equipment);
    const cupBypass = { ...bypass, targetVessel: 'cup' as const, amountGrams: 85 };
    const pour = { ...createDefaultStepForKind('pour_water', equipment), waterPct: 50 };
    const serve = createDefaultStepForKind('serve_cup', equipment);
    const steps = [ice, pour, bypass, pour, cupIce, cupBypass, serve];
    const sequence = { ...base, steps };
    assert.equal(getSequenceWaterPctSum(sequence), 100);
    assert.deepEqual(normalizePourPercentages(steps), steps);
    assert.equal(deriveRecipeStepMeta(sequence).pourCount, 2);
    assert.equal(deriveRecipeStepMeta(sequence).stepCount, 7);
    const duration = steps.reduce((sum, s) => sum + s.durationSec, 0);
    const ms = compileSequenceToMilestones(sequence, 20, 300, duration * 2);
    assert.deepEqual(ms.map(m => m.targetWeightGrams), [100, 250, 300, 450, 450, 450, 450]);
    assert.deepEqual(ms.map(m => m.pourAmountGrams), [0, 150, 50, 150, 0, 85, 0]);
    assert.equal(ms[0].amountGrams, 100);
    assert.equal(ms[4].amountGrams, 60);
    for (const i of [2, 5]) {
      assert.equal(ms[i].pourEndSec, ms[i].endSec);
      assert.equal(ms[i].pourDurationSec, 36);
      assert.equal(ms[i].waitDurationSec, 0);
      assert.equal(ms[i].targetVessel, i === 2 ? 'carafe' : 'cup');
    }
    assert.match(ms[0].cue, equipment === 'frenchpress' ? /French Press/ : /carafe/);
    assert.match(ms[5].title, /85 g hot water to the serving cup/);
    assert.match(ms[5].cueTr, /servis fincanına 85 gram/);
    assert.match(ms[6].cue, equipment === 'frenchpress' ? /French Press/ : /carafe/);
    assert.doesNotMatch(ms.map(m => m.cue + m.title + m.cueTr + m.titleTr).join(' '), /[{}]/);
    for (const action of [ice, bypass]) {
      assert.equal(areSequenceStepsEqual([action], [{ ...action, targetVessel: undefined }]), true);
      assert.equal(areSequenceStepsEqual([action], [{ ...action, targetVessel: 'cup' }]), false);
      assert.equal(areSequenceStepsEqual([action], [{ ...action, amountGrams: 75 }]), false);
    }
  }
});

test('card and sticker summaries describe vessel actions in both languages and brew styles', () => {
  const actions = [
    ['add_ice', 'Ice', 'Buz', 'Adding Ice', 'Buz Ekleniyor'],
    ['bypass_water', 'Bypass', 'Seyrelt', 'Adding Bypass Water', 'Seyreltme Suyu Ekleniyor'],
    ['serve_cup', 'Serve', 'Servis', 'Pouring into the Serving Cup', 'Servis Fincanına Dökülüyor'],
  ] as const;
  for (const equipment of ['v60', 'clever'] as const) {
    const base = getDefaultSequenceForEquipment(equipment);
    const pour = createDefaultStepForKind('pour_water', equipment);
    const dose = createDefaultStepForKind('dose_coffee', equipment);
    const brew = equipment === 'v60' ? [dose, pour, { ...pour }] : [pour, dose];
    for (const [kind, modeEn, modeTr, sceneEn, sceneTr] of actions) {
      const sequence = { ...base, steps: [...brew, createDefaultStepForKind(kind, equipment)] };
      for (const lang of ['en', 'tr'] as const) {
        const name = lang === 'en' ? base.nameEn : base.nameTr;
        const tag = lang === 'en' ? base.shortTagEn : base.shortTagTr;
        const mode = lang === 'en' ? modeEn : modeTr;
        const scene = lang === 'en' ? sceneEn : sceneTr;
        assert.equal(summarizePourSequence(sequence, 300, lang), equipment === 'v60'
          ? `${name} · 2 ${lang === 'en' ? 'Pours' : 'Döküş'} · 150→300g · ${mode}`
          : `${name} · ${lang === 'en' ? 'Water-First' : 'Önce Su'} · ${scene}`);
        assert.equal(summarizePourSequenceCompact(sequence, 300, lang), equipment === 'v60'
          ? `${tag} · 150→300g · ${mode}`
          : `${lang === 'en' ? 'Water-1st' : 'Önce Su'} · ${tag} · ${scene}`);
      }
    }
  }
});

test('compiled Turkish instructions capitalize vessel names at the start of a sentence', () => {
  const base = getDefaultSequenceForEquipment('v60');
  const steps = [createDefaultStepForKind('add_ice', 'v60'), createDefaultStepForKind('add_ice', 'v60', 'cup'),
    createDefaultStepForKind('bypass_water', 'v60', 'cup'), createDefaultStepForKind('serve_cup', 'v60')];
  const [ice, cupIce, bypass, serve] = compileSequenceToMilestones({ ...base, steps }, 20, 300);
  assert.match(ice.cueTr, /^Sürahiye /);
  assert.match(cupIce.cueTr, /^Servis fincanına /);
  assert.match(bypass.titleTr, /^Adım 3: Servis fincanına /);
  assert.match(serve.cueTr, /^Sürahiden /);
});

test('invalid addition amounts use vessel defaults and keep subsequent scale targets finite', () => {
  const base = getDefaultSequenceForEquipment('v60');
  for (const amountGrams of [-25, NaN]) {
    const steps = [
      { ...createDefaultStepForKind('add_ice', 'v60'), amountGrams },
      { ...createDefaultStepForKind('add_ice', 'v60', 'cup'), amountGrams },
      { ...createDefaultStepForKind('bypass_water', 'v60'), amountGrams },
      { ...createDefaultStepForKind('bypass_water', 'v60', 'cup'), amountGrams },
      { ...createDefaultStepForKind('bypass_water', 'v60'), amountGrams: 0 },
      { ...createDefaultStepForKind('bypass_water', 'v60'), amountGrams: 12.34 },
      createDefaultStepForKind('pour_water', 'v60'),
    ];
    const ms = compileSequenceToMilestones({ ...base, steps }, 20, 300);
    assert.deepEqual(ms.slice(0, 6).map((m) => m.amountGrams), [100, 60, 50, 50, 0, 12.3]);
    assert.deepEqual(ms.map((m) => m.targetWeightGrams), [100, 100, 150, 150, 150, 162.3, 462.3]);
    assert.deepEqual(ms.map((m) => m.pourAmountGrams), [0, 0, 50, 50, 0, 12.3, 300]);
  }
});

test('appending ice or serving to a built-in preset makes it a custom sequence', () => {
  const base = getDefaultSequenceForEquipment('v60');
  assert.equal(findMatchingBuiltInPreset(base)?.id, base.id);
  for (const kind of ['add_ice', 'serve_cup'] as const) {
    assert.equal(findMatchingBuiltInPreset({ ...base, steps: [...base.steps, createDefaultStepForKind(kind, 'v60')] }), undefined);
  }
});

test('carafe add_ice increments targetWeightGrams without altering extraction pourAmountGrams', () => {
  const base = getDefaultSequenceForEquipment('v60');
  const steps = [
    { ...createDefaultStepForKind('add_ice', 'v60', 'carafe'), amountGrams: 120 },
    { ...createDefaultStepForKind('pour_water', 'v60'), waterPct: 40 },
    { ...createDefaultStepForKind('pour_water', 'v60'), waterPct: 60 },
  ];
  const ms = compileSequenceToMilestones({ ...base, steps }, 20, 200);
  assert.equal(ms[0].pourAmountGrams, 0);
  assert.equal(ms[0].waitDurationSec, 0);
  assert.equal(ms[0].targetWeightGrams, 120);
  assert.equal(ms[1].pourAmountGrams, 80);
  assert.equal(ms[1].targetWeightGrams, 200);
  assert.equal(ms[2].pourAmountGrams, 120);
  assert.equal(ms[2].targetWeightGrams, 320);
});

test('scalePourSequenceForCups scales add_ice and bypass_water without mutating original sequence', () => {
  const base = getDefaultSequenceForEquipment('clever');
  const originalSeq = {
    ...base,
    steps: [
      { ...createDefaultStepForKind('add_ice', 'clever', 'carafe'), amountGrams: 150 },
      createDefaultStepForKind('pour_water', 'clever'),
      createDefaultStepForKind('dose_coffee', 'clever'),
      { ...createDefaultStepForKind('bypass_water', 'clever', 'carafe'), amountGrams: 0 },
      { ...createDefaultStepForKind('add_ice', 'clever', 'cup'), amountGrams: undefined },
      createDefaultStepForKind('serve_cup', 'clever'),
    ],
  };

  const single = scalePourSequenceForCups(originalSeq, 1);
  assert.notEqual(single, originalSeq);
  assert.equal(single.steps[0].amountGrams, 150);
  assert.equal(single.steps[3].amountGrams, 0);
  assert.equal(single.steps[4].amountGrams, undefined);

  const twoCups = scalePourSequenceForCups(originalSeq, 2);
  assert.equal(twoCups.steps[0].amountGrams, 300);
  assert.equal(twoCups.steps[3].amountGrams, 0);
  assert.equal(twoCups.steps[4].amountGrams, 120);

  const threeCups = scalePourSequenceForCups(originalSeq, 3);
  assert.equal(threeCups.steps[0].amountGrams, 450);
  assert.equal(threeCups.steps[4].amountGrams, 180);

  // Original sequence remains untouched
  assert.equal(originalSeq.steps[0].amountGrams, 150);
  assert.equal(originalSeq.steps[4].amountGrams, undefined);
});
