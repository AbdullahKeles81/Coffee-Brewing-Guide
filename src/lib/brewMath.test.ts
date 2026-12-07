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
  buildMilestonesForBrew,
  createSessionConfig,
  deriveBrewVisualPhase,
  normalizeEquipmentKind,
  CARAFE_CAPACITY_ML,
  calculateVesselFillRatio,
} from './brewMath';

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
