import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  calculateRatioBreakdown,
  calculateDoseForYield,
  formatRatio,
  formatTime,
  formatWaterAmount,
  getBrewElapsedSec,
  parseDurationToSeconds,
  parseRatioString,
  parseDosePair,
  computeRecipeWaterFromRatio,
  computeRecipeRatioFromDose,
  formatRecipeRatioString,
  formatRecipeDoseString,
  resolveInitialRecipeFormNumbers,
  buildMilestonesForBrew,
  createSessionConfig,
  deriveBrewVisualPhase,
  normalizeEquipmentKind,
  CARAFE_CAPACITY_ML,
  CUP_CAPACITY_ML,
  calculateVesselFillRatio,
  resolveActiveStepSubPhase,
  resolveSessionScaleState,
  computeBrewStateAtElapsedSec,
  computeVesselVisualState,
} from './brewMath.ts';
import { POUR_SEQUENCE_PRESETS, createDefaultStepForKind, compileSequenceToMilestones } from './pourSequences.ts';

test('brew clock preserves milliseconds across repeated pauses and resumes', () => {
  let elapsedSec = 0;
  for (let cycle = 0; cycle < 10; cycle += 1) {
    const resumedAt = 1000 + cycle * 5000;
    elapsedSec = getBrewElapsedSec(elapsedSec, resumedAt, resumedAt + 100);
    assert.equal(getBrewElapsedSec(elapsedSec, null, resumedAt + 4000), elapsedSec);
  }
  assert.equal(elapsedSec, 1);
  assert.equal(Math.floor(getBrewElapsedSec(elapsedSec, 60_000, 60_999)), 1);
  assert.equal(Math.floor(getBrewElapsedSec(elapsedSec, 60_000, 61_000)), 2);
});

test('calculateRatioBreakdown matches V60 standard 20g @ 1:15 = 300ml', () => {
  const b = calculateRatioBreakdown(20.0, 15.0);
  assert.equal(b.totalWater, 300.0);
  assert.equal(b.retainedWater, 42.0);
  assert.equal(b.netYield, 258);
  assert.equal(b.bloomWater, 60.0);
  assert.equal(b.accumFinal, 300.0);
});

test('calculateDoseForYield matches V60 (20g/300ml), Clever (20g/266.66ml), French Press (20g/266.66ml)', () => {
  assert.equal(calculateDoseForYield(300, 15.0), 20.0);
  assert.equal(calculateDoseForYield(266.66, 13.333), 20.0);
  assert.equal(formatWaterAmount(300), '300');
  assert.equal(formatWaterAmount(266.66), '266.66');
});

test('formatting helpers format ratios and durations cleanly', () => {
  assert.equal(formatRatio(15.0), '1:15.0');
  assert.equal(formatRatio(13.333), '1:13.3');
  assert.equal(formatTime(75), '01:15');
  assert.equal(formatTime(180), '03:00');
  assert.equal(formatTime(0), '00:00');
});

test('parsers extract duration, ratio, and dose pairs accurately including comma decimals', () => {
  assert.equal(parseDurationToSeconds('3:30'), 210);
  assert.equal(parseDurationToSeconds('04:00'), 240);
  assert.equal(parseRatioString('1:15.0'), 15.0);
  assert.equal(parseRatioString('1:13.3'), 13.3);
  assert.equal(parseRatioString('1:13,3'), 13.3);
  assert.deepEqual(parseDosePair('20g / 266.66g'), { coffee: 20, water: 266.66 });
  assert.deepEqual(parseDosePair('20g / 266,66ml'), { coffee: 20, water: 266.66 });
  assert.deepEqual(parseDosePair('20g → 300g'), { coffee: 20, water: 300 });
});

test('buildMilestonesForBrew enforces coffee-first for V60 and water-first for Clever & French Press', () => {
  const v60Steps = buildMilestonesForBrew(20, 300, 'v60', 180);
  assert.equal(v60Steps.length, 4);
  assert.equal(v60Steps[0].stageKind, 'dose_coffee');
  assert.equal(v60Steps[1].stageKind, 'pour_water');
  assert.equal(v60Steps[3].targetWeightGrams, 300);
  // V60 bloom & final pour finish pouring early so kettle parks for bloom and drawdown
  assert.ok((v60Steps[1].pourDurationSec ?? 999) < v60Steps[1].endSec - v60Steps[1].startSec);
  assert.ok((v60Steps[3].pourDurationSec ?? 999) < v60Steps[3].endSec - v60Steps[3].startSec);

  const cleverSteps = buildMilestonesForBrew(20, 266.66, 'clever', 180);
  assert.equal(cleverSteps.length, 4);
  assert.equal(cleverSteps[0].stageKind, 'pour_water');
  assert.equal(cleverSteps[1].stageKind, 'dose_coffee');
  assert.equal(cleverSteps[2].stageKind, 'steep');
  assert.equal(cleverSteps[3].stageKind, 'release');

  const fpSteps = buildMilestonesForBrew(20, 266.66, 'frenchpress', 240);
  assert.equal(fpSteps.length, 4);
  assert.equal(fpSteps[0].stageKind, 'pour_water');
  assert.equal(fpSteps[1].stageKind, 'dose_coffee');
  assert.equal(fpSteps[2].stageKind, 'steep');
  assert.equal(fpSteps[3].stageKind, 'plunge');

  // Short custom French Press recipe (02:00 = 120s) stays strictly within [0, 120]
  const shortFp = buildMilestonesForBrew(18, 240, 'frenchpress', 120);
  assert.equal(shortFp[3].endSec, 120);
  assert.ok(shortFp[2].endSec < shortFp[3].endSec);
  assert.ok(shortFp[1].endSec < shortFp[2].endSec);
});

test('createSessionConfig and normalizeEquipmentKind map custom drippers and preserve water decimals', () => {
  assert.equal(normalizeEquipmentKind('v60'), 'v60');
  assert.equal(normalizeEquipmentKind('clever'), 'clever');
  assert.equal(normalizeEquipmentKind('frenchpress'), 'frenchpress');
  assert.equal(normalizeEquipmentKind('custom_1', 'Conical'), 'v60');
  assert.equal(normalizeEquipmentKind('custom_2', 'Steep & Release'), 'clever');
  assert.equal(normalizeEquipmentKind('custom_3', 'Hybrid'), 'clever');
  assert.equal(normalizeEquipmentKind('custom_4', 'Full Immersion'), 'frenchpress');

  const customImmersionSession = createSessionConfig({
    title: 'My Custom Press',
    subtitle: 'Single Cup',
    methodId: 'custom_press_99',
    methodLabel: 'My Custom Press',
    dripperType: 'Full Immersion',
    coffeeGrams: 20.0,
    waterGrams: 266.66,
    tempC: 94,
    grindLabel: 'Coarse',
    grindDetail: '~1000 μm burr',
    roastName: 'Ethiopia Yirgacheffe',
    targetDurationSec: 150,
  });
  assert.equal(customImmersionSession.equipmentKind, 'frenchpress');
  assert.equal(customImmersionSession.ratioText, '20g : 266.66g');
  assert.equal(customImmersionSession.milestones[0].stageKind, 'pour_water');
  assert.equal(customImmersionSession.milestones[3].stageKind, 'plunge');
  assert.equal(customImmersionSession.milestones[3].endSec, 150);

  // Calculator 2-decimal precision for 1:13.333
  const b = calculateRatioBreakdown(20, 13.333);
  assert.equal(b.totalWater, 266.66);
});

test('deriveBrewVisualPhase stays idle before start and transitions across dosing, pouring, waiting, draining, ready', () => {
  const doseStep = { pourAmountGrams: 0, targetWeightGrams: 0, stageKind: 'dose_coffee' as const };
  const pourStep = { pourAmountGrams: 100, targetWeightGrams: 150, stageKind: 'pour_water' as const };
  const steepStep = { pourAmountGrams: 0, targetWeightGrams: 266.66, stageKind: 'steep' as const };
  const releaseStep = { pourAmountGrams: 0, targetWeightGrams: 266.66, stageKind: 'release' as const };

  // Never pours before user starts!
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: false, isReady: false, isRunning: false, activeStep: pourStep, currentWeight: 0 }),
    'idle'
  );
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep: doseStep, currentWeight: 0 }),
    'dosing'
  );
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep: pourStep, currentWeight: 60 }),
    'pouring'
  );
  // Once bloom/pour hits target weight, transitions smoothly to waiting (kettle parks on coaster!)
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep: pourStep, currentWeight: 150 }),
    'waiting'
  );
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep: steepStep, currentWeight: 266.66 }),
    'waiting'
  );
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep: releaseStep, currentWeight: 266.66 }),
    'draining'
  );
  assert.equal(
    deriveBrewVisualPhase({ hasStarted: true, isReady: true, isRunning: false, activeStep: releaseStep, currentWeight: 266.66 }),
    'ready'
  );
});

test('calculateVesselFillRatio scales against 800 ml carafe capacity and caps recipes above 800 ml at 1.0', () => {
  assert.equal(CARAFE_CAPACITY_ML, 800);
  assert.equal(calculateVesselFillRatio(0), 0);
  assert.equal(calculateVesselFillRatio(-50), 0);
  assert.equal(calculateVesselFillRatio(300), 0.375);
  assert.ok(Math.abs(calculateVesselFillRatio(266.66) - 266.66 / 800) < 1e-6);
  assert.equal(calculateVesselFillRatio(600), 0.75);
  assert.equal(calculateVesselFillRatio(800), 1);
  // Recipes larger than 800 ml must NOT scale beyond 1.0
  assert.equal(calculateVesselFillRatio(950), 1);
  assert.equal(calculateVesselFillRatio(1200), 1);
});

test('resolveSessionScaleState tares scale to 0g after coffee dosing across Coffee-First, Water-First, and custom sequences', () => {
  // 1. Coffee-First (V60: Dose 20g -> Bloom 60g -> Main 186g -> Final 300g)
  const v60Steps = buildMilestonesForBrew(20, 300, 'v60', 180);

  // Idle before start
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: false,
      milestones: v60Steps,
      activeStepIdx: 0,
      currentWeight: 0,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 0, isTaredAfterDose: false, isJustTared: false }
  );

  // Step 0: Dosing 20g coffee
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: v60Steps,
      activeStepIdx: 0,
      currentWeight: 0,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 20, isTaredAfterDose: false, isJustTared: false }
  );

  // Step 1 start: Immediately tared to 0g before water pours
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: v60Steps,
      activeStepIdx: 1,
      currentWeight: 0,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 0, isTaredAfterDose: true, isJustTared: true }
  );

  // Step 1 mid-pour: Counts from 0g -> 60g
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: v60Steps,
      activeStepIdx: 1,
      currentWeight: 60,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 60, isTaredAfterDose: true, isJustTared: true }
  );

  // Step 2: Still post-tare, no longer "just tared"
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: v60Steps,
      activeStepIdx: 2,
      currentWeight: 186,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 186, isTaredAfterDose: true, isJustTared: false }
  );

  // 2. Water-First (Clever / French Press: Water 266.66g -> Dose 20g -> Steep -> Release)
  const cleverSteps = buildMilestonesForBrew(20, 266.66, 'clever', 180);

  // Step 0: Pouring water first reads live water weight
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: cleverSteps,
      activeStepIdx: 0,
      currentWeight: 266.66,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 266.66, isTaredAfterDose: false, isJustTared: false }
  );

  // Step 1: Adding 20g coffee onto 266.66g water displays combined 286.7g
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: cleverSteps,
      activeStepIdx: 1,
      currentWeight: 266.66,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 286.7, isTaredAfterDose: false, isJustTared: false }
  );

  // Step 2 (Steep): Scale tares to 0g right after coffee dosing
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: cleverSteps,
      activeStepIdx: 2,
      currentWeight: 266.66,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 0, isTaredAfterDose: true, isJustTared: true }
  );

  // Step 3 (Release): Remains tared at 0g
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: cleverSteps,
      activeStepIdx: 3,
      currentWeight: 266.66,
      coffeeGrams: 20,
    }),
    { displayWeightGrams: 0, isTaredAfterDose: true, isJustTared: false }
  );

  // 3. Custom sequence with a water pour AFTER mid-brew coffee dosing
  const customMilestones = [
    { stageKind: 'pour_water' as const, targetWeightGrams: 100 },
    { stageKind: 'dose_coffee' as const, targetWeightGrams: 100 },
    { stageKind: 'pour_water' as const, targetWeightGrams: 250 },
  ];
  assert.deepEqual(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: customMilestones,
      activeStepIdx: 2,
      currentWeight: 165,
      coffeeGrams: 18,
    }),
    { displayWeightGrams: 65, isTaredAfterDose: true, isJustTared: true }
  );
});

test('all preset and default dose_coffee steps instruct taring the scale in EN and TR', () => {
  for (const preset of POUR_SEQUENCE_PRESETS) {
    const doseSteps = preset.steps.filter((s) => s.stageKind === 'dose_coffee');
    assert.ok(doseSteps.length >= 1, `Expected dose_coffee step in ${preset.id}`);
    for (const step of doseSteps) {
      assert.match(step.cueEn, /tare/i, `${preset.id} EN cue should mention taring`);
      assert.match(step.cueTr, /sıfırla/i, `${preset.id} TR cue should mention sıfırla`);
    }
  }

  const defaultDose = createDefaultStepForKind('dose_coffee', 'v60');
  assert.match(defaultDose.cueEn, /tare/i);
  assert.match(defaultDose.cueTr, /sıfırla/i);

  for (const method of ['v60', 'clever', 'frenchpress'] as const) {
    const fallbackDose = buildMilestonesForBrew(20, 300, method, 180).find(
      (m) => m.stageKind === 'dose_coffee'
    );
    assert.ok(fallbackDose);
    assert.match(fallbackDose.cue, /tare/i);
    assert.match(fallbackDose.cueTr, /sıfırla/i);
  }
});

test('resolveActiveStepSubPhase and deriveBrewVisualPhase distinguish pouring vs wait/bloom phases cleanly', () => {
  const bloomMilestone = {
    id: 'm2_bloom',
    title: 'Step 2: Wet & Bloom',
    phaseSubtitle: 'Water Pour',
    stageKind: 'pour_water' as const,
    pourAmountGrams: 60,
    targetWeightGrams: 60,
    startSec: 12,
    pourDurationSec: 10,
    waitDurationSec: 42,
    pourEndSec: 22,
    endSec: 64,
  };

  // Mid-pour (elapsed 17s < pourEndSec 22s)
  const pouringState = resolveActiveStepSubPhase({
    hasStarted: true,
    isComplete: false,
    activeStep: bloomMilestone,
    elapsedSec: 17,
  });
  assert.equal(pouringState.subPhase, 'pouring');
  assert.equal(pouringState.isBloomWait, false);
  assert.equal(pouringState.phaseRemainingSec, 5);
  assert.equal(
    deriveBrewVisualPhase({
      hasStarted: true,
      isReady: false,
      isRunning: true,
      activeStep: bloomMilestone,
      currentWeight: 30,
      elapsedSec: 17,
    }),
    'pouring'
  );

  // Exact transition to wait/bloom (elapsed 22s === pourEndSec 22s)
  const bloomWaitStart = resolveActiveStepSubPhase({
    hasStarted: true,
    isComplete: false,
    activeStep: bloomMilestone,
    elapsedSec: 22,
  });
  assert.equal(bloomWaitStart.subPhase, 'waiting');
  assert.equal(bloomWaitStart.isBloomWait, true);
  assert.equal(bloomWaitStart.phaseRemainingSec, 42);
  assert.equal(
    deriveBrewVisualPhase({
      hasStarted: true,
      isReady: false,
      isRunning: true,
      activeStep: bloomMilestone,
      currentWeight: 60,
      elapsedSec: 22,
    }),
    'waiting'
  );
});

test('computeBrewStateAtElapsedSec resolves step, weight, and completion across background jumps', () => {
  const session = createSessionConfig({
    title: 'V60 Test',
    subtitle: 'Standard 3-Pour',
    methodId: 'v60',
    methodLabel: 'Hario V60',
    coffeeGrams: 20,
    waterGrams: 300,
    tempC: 93,
    grindLabel: 'Medium-Fine',
    grindDetail: '620um',
    roastName: 'Ethiopia',
  });

  const midJump = computeBrewStateAtElapsedSec({
    elapsedSec: 20,
    milestones: session.milestones,
    targetDurationSec: session.targetDurationSec,
    waterGrams: session.waterGrams,
  });
  assert.ok(midJump.stepIndex >= 1);
  assert.ok(midJump.currentWeightGrams > 0 && midJump.currentWeightGrams <= 300);
  assert.equal(midJump.isComplete, false);

  const doneJump = computeBrewStateAtElapsedSec({
    elapsedSec: session.targetDurationSec + 12,
    milestones: session.milestones,
    targetDurationSec: session.targetDurationSec,
    waterGrams: session.waterGrams,
  });
  assert.equal(doneJump.isComplete, true);
  assert.equal(doneJump.currentWeightGrams, 300);
  assert.equal(doneJump.stepIndex, session.milestones.length - 1);
});

test('getRestedDaysFromRoastDate calculates calendar days from YYYY-MM-DD and falls back cleanly', async () => {
  const { getRestedDaysFromRoastDate, toIsoDateOffset } = await import('./brewMath.ts');
  const fixedNow = new Date(2026, 11, 8, 14, 30, 0);
  assert.equal(toIsoDateOffset(0, fixedNow), '2026-12-08');
  assert.equal(toIsoDateOffset(11, fixedNow), '2026-11-27');
  assert.equal(getRestedDaysFromRoastDate('2026-11-27', 0, fixedNow), 11);
  assert.equal(getRestedDaysFromRoastDate('2026-12-08', 5, fixedNow), 0);
  assert.equal(getRestedDaysFromRoastDate('2026-12-20', 5, fixedNow), 0);
  assert.equal(getRestedDaysFromRoastDate(undefined, 9, fixedNow), 9);
  assert.equal(getRestedDaysFromRoastDate('invalid', 6, fixedNow), 6);
});

test('resolveSceneAmbiance switches between bright morning and warm evening cafe bar by hour', async () => {
  const { resolveSceneAmbiance } = await import('./brewMath.ts');
  assert.equal(resolveSceneAmbiance(6).mode, 'morning');
  assert.equal(resolveSceneAmbiance(10).mode, 'morning');
  assert.equal(resolveSceneAmbiance(18).mode, 'morning');
  assert.equal(resolveSceneAmbiance(19).mode, 'evening');
  assert.equal(resolveSceneAmbiance(23).mode, 'evening');
  assert.equal(resolveSceneAmbiance(4).mode, 'evening');
  assert.ok(resolveSceneAmbiance(10).envIntensity > resolveSceneAmbiance(21).envIntensity);
  assert.ok(resolveSceneAmbiance(21).cafeAccentIntensity > 0);
});

test('formatBrewDate, formatBrewDateTime, and resolveBrewLogDates format real calendar dates and migrate legacy relative labels', async () => {
  const {
    formatBrewDate,
    formatBrewDateTime,
    isLegacyRelativeDateLabel,
    resolveBrewLogDates,
  } = await import('./brewMath.ts');

  const fixedNow = new Date(2026, 11, 9, 14, 5, 0);
  assert.equal(formatBrewDate(fixedNow), '09.12.2026');
  assert.equal(formatBrewDateTime(fixedNow), '09.12.2026 · 14:05');

  assert.equal(isLegacyRelativeDateLabel('4 gün önce · 10:15'), true);
  assert.equal(isLegacyRelativeDateLabel('Yesterday at 08:15 AM'), true);
  assert.equal(isLegacyRelativeDateLabel('Az önce'), true);
  assert.equal(isLegacyRelativeDateLabel('09.12.2026 · 10:15'), false);

  const fromLegacy4Days = resolveBrewLogDates(
    { dateLabel: '4 days ago at 10:15 AM', dateLabelTr: '4 gün önce · 10:15' },
    fixedNow
  );
  assert.equal(fromLegacy4Days.dateTimeLabel, '05.12.2026 · 10:15');
  assert.equal(fromLegacy4Days.stickerDateLabel, '05.12.2026');

  const fromLegacyPm = resolveBrewLogDates(
    { dateLabel: 'Yesterday at 08:15 PM', dateLabelTr: 'Dün · 20:15' },
    fixedNow
  );
  assert.equal(fromLegacyPm.dateTimeLabel, '08.12.2026 · 20:15');
  assert.equal(fromLegacyPm.stickerDateLabel, '08.12.2026');

  const ts = new Date(2026, 11, 7, 9, 30, 0);
  const fromLogId = resolveBrewLogDates(
    { id: `log_${ts.getTime()}`, dateLabel: 'Just now', dateLabelTr: 'Az önce' },
    fixedNow
  );
  assert.equal(fromLogId.dateTimeLabel, '07.12.2026 · 09:30');
  assert.equal(fromLogId.stickerDateLabel, '07.12.2026');

  const fromFormatted = resolveBrewLogDates(
    { dateLabel: '01.12.2026 · 11:20' },
    fixedNow
  );
  assert.equal(fromFormatted.dateTimeLabel, '01.12.2026 · 11:20');
  assert.equal(fromFormatted.stickerDateLabel, '01.12.2026');
});

test('linked recipe form math helpers compute clean rounded water, ratio, and initial values', () => {
  assert.equal(computeRecipeWaterFromRatio(22.5, 13.33), 300);
  assert.equal(computeRecipeWaterFromRatio(20, 13.33), 266.6);
  assert.equal(computeRecipeWaterFromRatio(15, 13.33), 200);
  assert.equal(computeRecipeWaterFromRatio(18, 16.67), 300);
  assert.equal(computeRecipeWaterFromRatio(20, 15), 300);
  assert.equal(computeRecipeWaterFromRatio(18.5, 15), 277.5);
  assert.equal(computeRecipeWaterFromRatio(10, 15.01), 150.1);

  assert.equal(computeRecipeRatioFromDose(22.5, 300), 13.33);
  assert.equal(computeRecipeRatioFromDose(20, 266.6), 13.33);
  assert.equal(computeRecipeRatioFromDose(20, 300), 15);
  assert.equal(computeRecipeRatioFromDose(20, 320), 16);

  assert.equal(formatRecipeRatioString(15), '1:15.0');
  assert.equal(formatRecipeRatioString(13.33), '1:13.33');
  assert.equal(formatRecipeRatioString(16.6), '1:16.6');
  assert.equal(formatRecipeDoseString(22.5, 300), '22.5g / 300g');
  assert.equal(formatRecipeDoseString(20, 266.6), '20g / 266.6g');

  assert.deepEqual(resolveInitialRecipeFormNumbers('1:13.3', '20g / 266.66g'), {
    ratio: 13.33,
    coffeeGrams: 20,
    waterGrams: 266.6,
  });
  assert.deepEqual(resolveInitialRecipeFormNumbers('1:13.33', '22.5g / 300g'), {
    ratio: 13.33,
    coffeeGrams: 22.5,
    waterGrams: 300,
  });
  assert.deepEqual(resolveInitialRecipeFormNumbers('1:15.0', '20g / 300g'), {
    ratio: 15,
    coffeeGrams: 20,
    waterGrams: 300,
  });
  assert.deepEqual(resolveInitialRecipeFormNumbers('1:16.0', 'invalid'), {
    ratio: 16,
    coffeeGrams: 20,
    waterGrams: 320,
  });
});



test('ice counts, cup visibility and dripper parking replay independently at every boundary', () => {
  for (const targets of [['carafe'], ['cup'], ['cup', 'cup'], ['carafe', 'carafe'], ['carafe', 'cup']] as const) {
    const make = createDefaultStepForKind;
    const steps = [make('add_ice', 'v60', targets[0]), make('dose_coffee', 'v60'), make('pour_water', 'v60')];
    for (const target of targets.slice(1)) steps.push(make('add_ice', 'v60', target));
    steps.push(make('serve_cup', 'v60'));
    const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 20, 300);
    const stateAt = (idx: number, started = true, complete = false) => computeVesselVisualState({
      milestones, activeStepIdx: idx, elapsedSec: milestones[idx].startSec,
      hasStarted: started, isComplete: complete, brewWaterGrams: 300,
    });
    assert.equal(stateAt(0, false).cupVisible, false);
    assert.equal(stateAt(0, false).carafeHasIce, false);
    let carafeCount = 0;
    let cupCount = 0;
    milestones.forEach((m, idx) => {
      if (m.stageKind === 'add_ice') {
        if (m.targetVessel === 'cup') cupCount++;
        else carafeCount++;
      }
      const state = stateAt(idx);
      assert.equal(state.carafeHasIce, carafeCount > 0);
      assert.equal(state.cupHasIce, cupCount > 0);
      assert.equal(state.carafeIceAddCount, carafeCount);
      assert.equal(state.cupIceAddCount, cupCount);
      assert.equal(state.cupVisible, cupCount > 0 || m.stageKind === 'serve_cup');
      if (idx === 0) assert.equal(state.dripperShouldPark, targets[0] === 'carafe');
      if (idx === 1 || idx === 2) assert.equal(state.dripperShouldPark, false);
    });
    const complete = stateAt(0, true, true);
    assert.equal(complete.carafeIceAddCount, carafeCount);
    assert.equal(complete.cupIceAddCount, cupCount);
    assert.equal(complete.carafeHasIce, carafeCount > 0);
    assert.equal(complete.cupHasIce, cupCount > 0);
    assert.ok(complete.cupVisible && complete.hasServedCup && complete.dripperShouldPark);
    assert.equal(complete.activeTargetVessel, null);
  }
});

test('bypass, serving and ice retain released liquid, plunge state and on-scale weight', () => {
  for (const equipment of ['clever', 'frenchpress'] as const) {
    const finish = equipment === 'clever' ? 'release' : 'plunge';
    const kinds = ['dose_coffee', 'pour_water', finish, 'bypass_water', 'add_ice', 'serve_cup', 'bypass_water'] as const;
    const steps = kinds.map((kind, i) => createDefaultStepForKind(kind, equipment, i === 6 ? 'cup' : 'carafe'));
    const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], equipment, steps }, 20, 300);
    const targetDurationSec = milestones[6].endSec;
    const weights = [325, 400, 450, 450];
    const phases = ['bypass_water', 'adding_ice', 'serving', 'bypass_water'];
    for (let idx = 3; idx <= 6; idx++) {
      const activeStep = milestones[idx];
      const elapsedSec = (activeStep.startSec + activeStep.endSec) / 2;
      const currentWeight = computeBrewStateAtElapsedSec({ elapsedSec, milestones, targetDurationSec, waterGrams: 300 }).currentWeightGrams;
      assert.equal(currentWeight, weights[idx - 3]);
      assert.equal(resolveSessionScaleState({ hasStarted: true, milestones, activeStepIdx: idx, coffeeGrams: 20, currentWeight }).displayWeightGrams, currentWeight);
      assert.equal(deriveBrewVisualPhase({ hasStarted: true, isReady: false, isRunning: true, activeStep, currentWeight, elapsedSec }), phases[idx - 3]);
      const state = computeVesselVisualState({ milestones, activeStepIdx: idx, elapsedSec, hasStarted: true, isComplete: false, brewWaterGrams: 300, equipment });
      assert.equal(state.activeStepProgress, 0.5);
      assert.equal(state.activeTargetVessel, idx >= 5 ? 'cup' : 'carafe');
      assert.equal(state.hasCompletedRelease, finish === 'release');
      assert.equal(state.hasCompletedPlunge, finish === 'plunge');
      assert.equal(state.carafeBypassAddedMl, idx === 3 ? 25 : 50);
      assert.equal(state.carafeIceGrams, idx === 3 ? 0 : idx === 4 ? 50 : 100);
      assert.equal(state.cupBypassAddedMl, idx === 6 ? 25 : 0);
      assert.equal(state.cupCount, idx >= 5 ? 2 : 0);
      const served = idx === 5 ? 225 : idx === 6 ? 450 : 0;
      const carafeVol = idx === 3 ? 325 : idx === 4 ? 400 : 450;
      assert.equal(state.carafeServedFraction, Math.min(0.96, served / carafeVol));
      const expectedFill = idx === 5 ? (225 / CUP_CAPACITY_ML) / 2 : idx === 6 ? ((225 + 25) / CUP_CAPACITY_ML + 225 / CUP_CAPACITY_ML) / 2 : 0;
      assert.ok(Math.abs(state.cupFillProgress - expectedFill) < 1e-9);
    }
    assert.equal(computeBrewStateAtElapsedSec({ elapsedSec: targetDurationSec, milestones, targetDurationSec, waterGrams: 300 }).currentWeightGrams, 450);
    const complete = computeVesselVisualState({ milestones, activeStepIdx: 0, elapsedSec: 0, hasStarted: true, isComplete: true, brewWaterGrams: 300, equipment });
    assert.equal(complete.cups[0].servedMl, 225);
    assert.equal(complete.cups[1].servedMl, 225);
    assert.equal(complete.cups[0].bypassAddedMl, 25);
    assert.equal(complete.cups[1].bypassAddedMl, 25);
    assert.equal(complete.carafeServedFraction, 0.96);
  }
});

test('successive serves share the available coffee and respect cup capacity after bypass', () => {
  const steps = [createDefaultStepForKind('pour_water', 'v60'),
    { ...createDefaultStepForKind('bypass_water', 'v60', 'cup'), amountGrams: 200 },
    createDefaultStepForKind('serve_cup', 'v60'), createDefaultStepForKind('serve_cup', 'v60')];
  const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 20, 400);
  const firstServe = computeVesselVisualState({ milestones, activeStepIdx: 2, hasStarted: true,
    isComplete: false, elapsedSec: milestones[2].endSec, brewWaterGrams: 400 });
  assert.equal(firstServe.cupCount, 2);
  assert.equal(firstServe.cups[0].servedMl, 200);
  assert.equal(firstServe.cups[0].bypassAddedMl, 100);
  assert.equal(firstServe.cups[1].servedMl, 0);
  assert.equal(firstServe.cups[1].bypassAddedMl, 100);
  assert.equal(firstServe.cupFillProgress, (300 / CUP_CAPACITY_ML + 100 / CUP_CAPACITY_ML) / 2);
  assert.equal(firstServe.carafeServedFraction, 200 / 400);

  const secondServe = computeVesselVisualState({ milestones, activeStepIdx: 3, hasStarted: true,
    isComplete: false, elapsedSec: milestones[3].endSec, brewWaterGrams: 400 });
  assert.equal(secondServe.cups[1].servedMl, 200);
  assert.equal(secondServe.cupFillProgress, 300 / CUP_CAPACITY_ML);
  assert.equal(secondServe.carafeServedFraction, 0.96);
});

test('water-first scale tares the poured water and shows only subsequent carafe bypass', () => {
  const steps = (['pour_water', 'dose_coffee', 'steep', 'bypass_water', 'bypass_water'] as const)
    .map((kind, i) => createDefaultStepForKind(kind, 'clever', i === 4 ? 'cup' : 'carafe'));
  const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], equipment: 'clever', steps }, 20, 300);
  const scaleAt = (idx: number, elapsedSec: number) => {
    const { currentWeightGrams } = computeBrewStateAtElapsedSec({
      milestones, elapsedSec, targetDurationSec: milestones[4].endSec, waterGrams: 300,
    });
    return resolveSessionScaleState({ milestones, activeStepIdx: idx, coffeeGrams: 20, hasStarted: true, currentWeight: currentWeightGrams });
  };
  assert.equal(scaleAt(1, milestones[1].startSec).displayWeightGrams, 320);
  assert.deepEqual(scaleAt(2, milestones[2].startSec), { displayWeightGrams: 0, isTaredAfterDose: true, isJustTared: true });
  assert.deepEqual(scaleAt(3, (milestones[3].startSec + milestones[3].endSec) / 2),
    { displayWeightGrams: 25, isTaredAfterDose: true, isJustTared: false });
  assert.equal(scaleAt(4, milestones[4].endSec).displayWeightGrams, 50);
});

test('vessel replay clamps the active index and remembers each ice addition in one vessel', () => {
  for (const target of ['cup', 'carafe'] as const) {
    const steps = Array.from({ length: 3 }, () => createDefaultStepForKind('add_ice', 'v60', target));
    const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 20, 300);
    const stateAt = (activeStepIdx: number, hasStarted = true) => computeVesselVisualState({
      milestones, activeStepIdx, hasStarted, elapsedSec: milestones[2].endSec, isComplete: false, brewWaterGrams: 300,
    });
    const idle = stateAt(-1, false);
    assert.equal(idle.cupVisible || idle.cupHasIce || idle.carafeHasIce, false);
    const first = stateAt(-1);
    assert.deepEqual(first, stateAt(0));
    assert.equal(first.activeTargetVessel, target);
    const count = target === 'cup' ? 'cupIceAddCount' : 'carafeIceAddCount';
    assert.deepEqual([-1, 1, 2, 3].map((idx) => stateAt(idx)[count]), [1, 2, 3, 3]);
  }
});

test('serving without a brew pour transfers only the available carafe bypass', () => {
  for (const bypassMl of [0, 100]) {
    const serve = createDefaultStepForKind('serve_cup', 'v60');
    const steps = bypassMl ? [{ ...createDefaultStepForKind('bypass_water', 'v60'), amountGrams: bypassMl }, serve] : [serve];
    const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 20, 300);
    const state = computeVesselVisualState({ milestones, activeStepIdx: steps.length - 1, hasStarted: true,
      elapsedSec: milestones.at(-1)!.endSec, isComplete: false, brewWaterGrams: 0 });
    assert.equal(state.cupVisible, true);
    assert.equal(state.cupCount, 1);
    assert.equal(state.carafeBypassAddedMl, bypassMl);
    assert.equal(state.cupFillProgress, bypassMl / CUP_CAPACITY_ML);
    assert.equal(state.carafeServedFraction, bypassMl ? 0.96 : 0);
  }
});

test('CUP_CAPACITY_ML is 350 and 2-cup rule splits 600 ml into 300/350 per cup on single serve', () => {
  assert.equal(CUP_CAPACITY_ML, 350);
  const steps = [
    createDefaultStepForKind('pour_water', 'v60'),
    createDefaultStepForKind('serve_cup', 'v60'),
  ];
  const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 40, 600);
  const serve = milestones[1];
  const dur = serve.endSec - serve.startSec;

  const q1 = computeVesselVisualState({
    milestones, activeStepIdx: 1, elapsedSec: serve.startSec + dur * 0.25,
    hasStarted: true, isComplete: false, brewWaterGrams: 600,
  });
  assert.equal(q1.cupCount, 2);
  assert.equal(q1.activeCupIndex, 0);
  assert.equal(q1.cups[0].servedMl, 150);
  assert.equal(q1.cups[1].servedMl, 0);
  assert.equal(q1.cups[0].scaleLabel, 'SERVE');

  const q3 = computeVesselVisualState({
    milestones, activeStepIdx: 1, elapsedSec: serve.startSec + dur * 0.75,
    hasStarted: true, isComplete: false, brewWaterGrams: 600,
  });
  assert.equal(q3.activeCupIndex, 1);
  assert.equal(q3.cups[0].servedMl, 300);
  assert.equal(q3.cups[1].servedMl, 150);
  assert.equal(q3.cups[0].scaleLabel, 'DONE');
  assert.equal(q3.cups[1].scaleLabel, 'SERVE');

  const done = computeVesselVisualState({
    milestones, activeStepIdx: 1, elapsedSec: serve.endSec,
    hasStarted: true, isComplete: true, brewWaterGrams: 600,
  });
  assert.equal(done.activeCupIndex, null);
  assert.equal(done.cups[0].servedMl, 300);
  assert.equal(done.cups[1].servedMl, 300);
  assert.equal(done.cups[0].fillProgress, 300 / 350);
  assert.equal(done.cups[1].fillProgress, 300 / 350);
  assert.equal(done.cups[0].scaleWeightGrams, 300);
  assert.equal(done.cups[1].scaleWeightGrams, 300);
  assert.equal(done.cups[0].scaleLabel, 'DONE');
  assert.equal(done.cups[1].scaleLabel, 'DONE');
});

test('2+ cup ice and serve steps alternate Cup 0 and Cup 1', () => {
  const steps = [
    createDefaultStepForKind('add_ice', 'v60', 'cup'),
    createDefaultStepForKind('add_ice', 'v60', 'cup'),
    createDefaultStepForKind('pour_water', 'v60'),
    createDefaultStepForKind('serve_cup', 'v60'),
    createDefaultStepForKind('serve_cup', 'v60'),
  ];
  const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[0], steps }, 20, 300);

  const ice1 = computeVesselVisualState({
    milestones, activeStepIdx: 0, elapsedSec: milestones[0].endSec,
    hasStarted: true, isComplete: false, brewWaterGrams: 300,
  });
  assert.equal(ice1.cupCount, 2);
  assert.equal(ice1.activeCupIndex, 0);
  assert.equal(ice1.cups[0].iceGrams, 60);
  assert.equal(ice1.cups[1].iceGrams, 0);
  assert.equal(ice1.cups[0].scaleLabel, 'ICE');

  const ice2 = computeVesselVisualState({
    milestones, activeStepIdx: 1, elapsedSec: milestones[1].endSec,
    hasStarted: true, isComplete: false, brewWaterGrams: 300,
  });
  assert.equal(ice2.activeCupIndex, 1);
  assert.equal(ice2.cups[0].iceGrams, 60);
  assert.equal(ice2.cups[1].iceGrams, 60);

  const done = computeVesselVisualState({
    milestones, activeStepIdx: 4, elapsedSec: milestones[4].endSec,
    hasStarted: true, isComplete: true, brewWaterGrams: 300,
  });
  assert.equal(done.cups[0].servedMl, 150);
  assert.equal(done.cups[1].servedMl, 150);
  assert.equal(done.cups[0].scaleWeightGrams, 210);
  assert.equal(done.cups[1].scaleWeightGrams, 210);
});

test('Clever Dripper scale ownership and weight continuity across iced water-first brew', () => {
  const steps = [
    createDefaultStepForKind('add_ice', 'clever', 'carafe'),
    createDefaultStepForKind('pour_water', 'clever'),
    createDefaultStepForKind('dose_coffee', 'clever'),
    createDefaultStepForKind('steep', 'clever'),
    createDefaultStepForKind('release', 'clever'),
    createDefaultStepForKind('serve_cup', 'clever'),
  ];
  const milestones = compileSequenceToMilestones({ ...POUR_SEQUENCE_PRESETS[4], equipment: 'clever', steps }, 20, 200);
  const totalDur = milestones[5].endSec;

  const vesselAt = (idx: number, elapsedSec: number, complete = false, started = true) =>
    computeVesselVisualState({
      milestones, activeStepIdx: idx, elapsedSec, hasStarted: started,
      isComplete: complete, brewWaterGrams: 200, equipment: 'clever',
    });

  const scaleAt = (idx: number, elapsedSec: number) => {
    const { currentWeightGrams } = computeBrewStateAtElapsedSec({
      milestones, elapsedSec, targetDurationSec: totalDur, waterGrams: 200,
    });
    return resolveSessionScaleState({
      hasStarted: true, milestones, activeStepIdx: idx,
      currentWeight: currentWeightGrams, coffeeGrams: 20, equipment: 'clever',
    });
  };

  assert.equal(vesselAt(0, 0, false, false).cleverCarafeOnScale, false);
  assert.equal(vesselAt(0, (milestones[0].startSec + milestones[0].endSec) / 2).cleverCarafeOnScale, true);
  assert.equal(scaleAt(0, (milestones[0].startSec + milestones[0].endSec) / 2).displayWeightGrams, 50);
  assert.equal(vesselAt(1, milestones[1].pourEndSec!).cleverCarafeOnScale, false);
  assert.equal(scaleAt(1, milestones[1].pourEndSec!).displayWeightGrams, 200);
  assert.equal(vesselAt(2, milestones[2].startSec).cleverCarafeOnScale, false);
  assert.equal(scaleAt(2, milestones[2].startSec).displayWeightGrams, 220);
  assert.equal(vesselAt(3, milestones[3].startSec).cleverCarafeOnScale, false);
  assert.deepEqual(scaleAt(3, milestones[3].startSec), {
    displayWeightGrams: 0, isTaredAfterDose: true, isJustTared: true,
  });
  assert.equal(vesselAt(4, milestones[4].startSec).cleverCarafeOnScale, true);
  assert.equal(scaleAt(4, milestones[4].startSec).displayWeightGrams, 300);
  assert.equal(vesselAt(5, milestones[5].startSec).cleverCarafeOnScale, true);
  assert.equal(scaleAt(5, milestones[5].startSec).displayWeightGrams, 300);
  assert.equal(vesselAt(5, totalDur, true).cleverCarafeOnScale, true);
});

test('multi-cup iced Clever recipe scales carafe and cup ice cleanly without double-scaling on replay', () => {
  const base = POUR_SEQUENCE_PRESETS.find((p) => p.id === 'clever_water_first')!;
  const icedSeq = {
    ...base,
    steps: [
      { ...createDefaultStepForKind('add_ice', 'clever', 'carafe'), amountGrams: 150 },
      createDefaultStepForKind('pour_water', 'clever'),
      createDefaultStepForKind('dose_coffee', 'clever'),
      createDefaultStepForKind('steep', 'clever'),
      createDefaultStepForKind('release', 'clever'),
      { ...createDefaultStepForKind('add_ice', 'clever', 'cup'), amountGrams: 50 },
      createDefaultStepForKind('serve_cup', 'clever'),
    ],
  };

  // 1-cup session: 20g coffee, 200g water, 150g carafe ice, 50g cup ice -> 1 cup (50g ice + 350ml coffee)
  const session1 = createSessionConfig({
    title: 'Iced Clever',
    subtitle: 'Single Cup',
    methodId: 'clever',
    methodLabel: 'Clever Dripper',
    coffeeGrams: 20,
    waterGrams: 200,
    tempC: 95,
    grindLabel: 'Medium',
    grindDetail: '',
    roastName: 'Ethiopia',
    pourSequence: icedSeq,
    cupCount: 1,
  });
  assert.equal(session1.cupCount, undefined);
  assert.equal(session1.milestones[0].amountGrams, 150);
  assert.equal(session1.milestones[4].targetWeightGrams, 350);
  const v1 = computeVesselVisualState({
    milestones: session1.milestones,
    activeStepIdx: 6,
    elapsedSec: session1.milestones[6].endSec,
    hasStarted: true,
    isComplete: true,
    brewWaterGrams: session1.waterGrams,
    equipment: 'clever',
    requestedCups: session1.cupCount,
  });
  assert.equal(v1.cupCount, 1);
  assert.equal(v1.carafeIceGrams, 150);
  assert.equal(v1.cups[0].iceGrams, 50);
  assert.equal(v1.cups[0].servedMl, 350);

  // 2-cup session: 40g coffee, 400g water, 300g carafe ice, 100g cup ice -> 2 cups (50g ice + 350ml coffee each = 400g)
  const session2 = createSessionConfig({
    title: 'Iced Clever',
    subtitle: '2 Cups',
    methodId: 'clever',
    methodLabel: 'Clever Dripper',
    coffeeGrams: 40,
    waterGrams: 400,
    tempC: 95,
    grindLabel: 'Medium',
    grindDetail: '',
    roastName: 'Ethiopia',
    pourSequence: icedSeq,
    cupCount: 2,
  });
  assert.equal(session2.cupCount, 2);
  assert.equal(session2.milestones[0].amountGrams, 300);
  assert.equal(session2.milestones[5].amountGrams, 100);
  assert.equal(session2.milestones[4].targetWeightGrams, 700);

  // During Clever water pour (step 1), scale reads 0 -> 400g (excluding 300g off-scale carafe ice)
  const pourEndWeight = computeBrewStateAtElapsedSec({
    elapsedSec: session2.milestones[1].pourEndSec!,
    milestones: session2.milestones,
    targetDurationSec: session2.targetDurationSec,
    waterGrams: session2.waterGrams,
  }).currentWeightGrams;
  assert.equal(
    resolveSessionScaleState({
      hasStarted: true,
      milestones: session2.milestones,
      activeStepIdx: 1,
      currentWeight: pourEndWeight,
      coffeeGrams: session2.coffeeGrams,
      equipment: 'clever',
    }).displayWeightGrams,
    400
  );

  const v2 = computeVesselVisualState({
    milestones: session2.milestones,
    activeStepIdx: 6,
    elapsedSec: session2.milestones[6].endSec,
    hasStarted: true,
    isComplete: true,
    brewWaterGrams: session2.waterGrams,
    equipment: 'clever',
    requestedCups: session2.cupCount,
  });
  assert.equal(v2.cupCount, 2);
  assert.equal(v2.carafeIceGrams, 300);
  assert.equal(v2.cups[0].iceGrams, 50);
  assert.equal(v2.cups[1].iceGrams, 50);
  assert.equal(v2.cups[0].servedMl, 350);
  assert.equal(v2.cups[1].servedMl, 350);
  assert.equal(v2.cups[0].scaleWeightGrams, 400);
  assert.equal(v2.cups[1].scaleWeightGrams, 400);

  // Replaying logged pourSequence without cupCount does not double-scale
  const replay = createSessionConfig({
    title: 'Replay',
    subtitle: 'Ethiopia',
    methodId: 'clever',
    methodLabel: 'Clever Dripper',
    coffeeGrams: session2.coffeeGrams,
    waterGrams: session2.waterGrams,
    tempC: 95,
    grindLabel: 'Medium',
    grindDetail: '',
    roastName: 'Ethiopia',
    pourSequence: session2.pourSequence,
  });
  assert.equal(replay.milestones[0].amountGrams, 300);
  assert.equal(replay.milestones[5].amountGrams, 100);
});

test('requestedCups: 2 renders 2 cups with full per-cup ice even when total yield <= CUP_CAPACITY_ML', () => {
  const base = POUR_SEQUENCE_PRESETS[0];
  const smallIcedSeq = {
    ...base,
    steps: [
      createDefaultStepForKind('dose_coffee', 'v60'),
      { ...createDefaultStepForKind('pour_water', 'v60'), waterPct: 100 },
      { ...createDefaultStepForKind('add_ice', 'v60', 'cup'), amountGrams: 50 },
      createDefaultStepForKind('serve_cup', 'v60'),
    ],
  };

  const session = createSessionConfig({
    title: 'Small 2-Cup Iced',
    subtitle: '2 Cups',
    methodId: 'v60',
    methodLabel: 'Hario V60',
    coffeeGrams: 20,
    waterGrams: 300,
    tempC: 93,
    grindLabel: 'Med-Fine',
    grindDetail: '',
    roastName: 'Ethiopia',
    pourSequence: smallIcedSeq,
    cupCount: 2,
  });

  const vessels = computeVesselVisualState({
    milestones: session.milestones,
    activeStepIdx: 3,
    elapsedSec: session.milestones[3].endSec,
    hasStarted: true,
    isComplete: true,
    brewWaterGrams: session.waterGrams,
    equipment: 'v60',
    requestedCups: session.cupCount,
  });

  assert.equal(vessels.cupCount, 2);
  assert.equal(vessels.cups[0].iceGrams, 50);
  assert.equal(vessels.cups[1].iceGrams, 50);
  assert.equal(vessels.cups[0].servedMl, 150);
  assert.equal(vessels.cups[1].servedMl, 150);
});
