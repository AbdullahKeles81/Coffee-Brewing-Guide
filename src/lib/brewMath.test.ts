import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRatioBreakdown,
  calculateDoseForYield,
  formatRatio,
  formatTime,
  formatWaterAmount,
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
  calculateVesselFillRatio,
  resolveActiveStepSubPhase,
  resolveSessionScaleState,
  computeBrewStateAtElapsedSec,
} from './brewMath.ts';
import { POUR_SEQUENCE_PRESETS, createDefaultStepForKind } from './pourSequences.ts';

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


