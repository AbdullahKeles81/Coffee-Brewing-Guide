import {
  compileSequenceToMilestones,
  getAgitationKindFromStage,
  getSequenceTotalDurationSec,
  resolvePourSequence,
  scalePourSequenceForCups,
} from './pourSequences.ts';
import {
  CUP_CAPACITY_ML,
  type BrewMilestone,
  type ActiveSessionConfig,
  type BrewEquipmentKind,
  type BrewStepSubPhase,
  type BrewTargetVessel,
  type BrewVisualPhase,
  type CupVisualState,
  type PourSequence,
} from '../types/brew.ts';

export { CUP_CAPACITY_ML, type CupVisualState };

export interface RatioBreakdown {
  totalWater: number;
  retainedWater: number;
  netYield: number;
  bloomWater: number;
  firstPourWater: number;
  secondPourWater: number;
  accumFirst: number;
  accumFinal: number;
}

export const GRIND_BURR_NOTES: Record<string, string> = {
  Fine: '',
  'Med-Fine': '',
  Medium: '',
  'Med-Coarse': '',
  Coarse: '',
};

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function formatRatio(ratio: number): string {
  if (Math.abs(ratio - 13.333) < 0.02 || Math.abs(ratio - 13.3) < 0.02) {
    return '1:13.3';
  }
  return Number.isInteger(Math.round(ratio * 100) / 10)
    ? `1:${ratio.toFixed(1)}`
    : `1:${ratio.toFixed(2)}`;
}

export const CARAFE_CAPACITY_ML = 800;

/**
 * Scales visual coffee/water fill against an 800 ml carafe/press capacity.
 * Recipes larger than 800 ml cap cleanly at 1.0 (do not scale past 800 ml).
 */
export function calculateVesselFillRatio(
  waterMl: number,
  capacityMl = CARAFE_CAPACITY_ML
): number {
  if (waterMl <= 0 || capacityMl <= 0) return 0;
  return Math.min(1, Math.max(0, waterMl / capacityMl));
}

export function formatWaterAmount(ml: number): string {
  const r = round2(ml);
  if (Math.abs(r - Math.round(r)) < 0.01) {
    return String(Math.round(r));
  }
  return r.toFixed(2);
}

export function formatCompactDecimal1(val: number): string {
  const r = round1(val);
  if (Math.abs(r - Math.round(r)) < 0.01) {
    return String(Math.round(r));
  }
  return r.toFixed(1);
}

export function computeRecipeWaterFromRatio(coffeeGrams: number, ratio: number): number {
  const safeCoffee = Math.max(1, coffeeGrams);
  const safeRatio = Math.max(5, ratio);
  const raw = safeCoffee * safeRatio;
  const nearestInt = Math.round(raw);
  if (
    nearestInt > 0 &&
    Math.abs(raw - nearestInt) <= 0.15 &&
    round2(nearestInt / safeCoffee) === round2(safeRatio)
  ) {
    return nearestInt;
  }
  return round1(raw);
}

export function computeRecipeRatioFromDose(coffeeGrams: number, waterGrams: number): number {
  const safeCoffee = Math.max(1, coffeeGrams);
  const safeWater = Math.max(10, waterGrams);
  return Math.min(30, Math.max(5, round2(safeWater / safeCoffee)));
}

export function formatRecipeRatioString(ratio: number): string {
  const r = round2(ratio);
  return Number.isInteger(Math.round(r * 100) / 10)
    ? `1:${r.toFixed(1)}`
    : `1:${r.toFixed(2)}`;
}

export function formatRecipeDoseString(coffeeGrams: number, waterGrams: number): string {
  return `${formatCompactDecimal1(coffeeGrams)}g / ${formatCompactDecimal1(waterGrams)}g`;
}

export function resolveInitialRecipeFormNumbers(
  ratioStr: string,
  doseStr: string
): { ratio: number; coffeeGrams: number; waterGrams: number } {
  const pair = parseDosePair(doseStr);
  const parsedRatio = round2(parseRatioString(ratioStr));
  if (pair) {
    const coffeeGrams = round1(pair.coffee);
    const derivedRatio = computeRecipeRatioFromDose(pair.coffee, pair.water);
    const hasExtraDecimals = Math.abs(pair.water * 10 - Math.round(pair.water * 10)) > 1e-6;
    const waterGrams = hasExtraDecimals
      ? computeRecipeWaterFromRatio(coffeeGrams, derivedRatio)
      : round1(pair.water);
    return { ratio: derivedRatio, coffeeGrams, waterGrams };
  }
  const coffeeGrams = 20;
  const waterGrams = computeRecipeWaterFromRatio(coffeeGrams, parsedRatio);
  return { ratio: parsedRatio, coffeeGrams, waterGrams };
}

export function normalizeEquipmentKind(
  methodId: string,
  dripperType?: string
): BrewEquipmentKind {
  const id = (methodId || '').toLowerCase();
  if (id === 'clever' || id.includes('clever')) return 'clever';
  if (id === 'frenchpress' || id.includes('french') || id.includes('press')) return 'frenchpress';

  if (dripperType) {
    const dt = dripperType.toLowerCase();
    if (dt.includes('steep') || dt.includes('release') || dt.includes('hybrid')) {
      return 'clever';
    }
    if (dt.includes('immersion') || dt.includes('press')) {
      return 'frenchpress';
    }
  }
  return 'v60';
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export function parseDurationToSeconds(timeStr: string, minimumSec = 60): number {
  const cleaned = timeStr.trim();
  const parts = cleaned.split(':').map((p) => parseInt(p, 10));
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return Math.max(minimumSec, parts[0] * 60 + parts[1]);
  }
  return 180;
}

export function parseRatioString(ratioStr: string): number {
  const normalized = ratioStr.replace(/,/g, '.');
  const match = normalized.match(/1\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
  if (match) {
    const num = parseFloat(match[1]);
    if (!Number.isNaN(num) && num >= 5 && num <= 30) return num;
  }
  return 16.0;
}

export function parseDosePair(doseStr: string): { coffee: number; water: number } | null {
  const normalized = doseStr.replace(/,/g, '.');
  const match = normalized.match(/([0-9]+(?:\.[0-9]+)?)\s*g?\s*[/→:]\s*([0-9]+(?:\.[0-9]+)?)/);
  if (match) {
    const coffee = parseFloat(match[1]);
    const water = parseFloat(match[2]);
    if (!Number.isNaN(coffee) && !Number.isNaN(water) && coffee > 0 && water > 0) {
      return { coffee, water };
    }
  }
  return null;
}

export function celsiusToFahrenheit(tempC: number): number {
  return Math.round((tempC * 9) / 5 + 32);
}

/**
 * Exact formula reproduced from Ratio_Calculator.html (preserves 2-decimal precision e.g. 266.66 ml)
 */
export function calculateRatioBreakdown(doseGrams: number, ratio: number): RatioBreakdown {
  const safeDose = Math.max(5, doseGrams);
  const safeRatio = Math.max(10, ratio);
  const totalWater = round2(safeDose * safeRatio);
  const retainedWater = safeDose * 2.1;
  const netYield = Math.max(0, Math.round(totalWater - retainedWater));

  const bloomWater = round1(safeDose * 3.0);
  const remainingWater = Math.max(0, totalWater - bloomWater);
  const firstPourWater = round1(remainingWater * 0.52);
  const secondPourWater = round1(Math.max(0, remainingWater - firstPourWater));
  const accumFirst = round1(bloomWater + firstPourWater);

  return {
    totalWater,
    retainedWater: round1(retainedWater),
    netYield,
    bloomWater,
    firstPourWater,
    secondPourWater,
    accumFirst,
    accumFinal: totalWater,
  };
}

export function calculateDoseForYield(totalWaterMl: number, ratioVal: number): number {
  if (ratioVal <= 0) return 15.0;
  return round1(totalWaterMl / ratioVal);
}

export function buildMilestonesForBrew(
  coffeeGrams: number,
  waterGrams: number,
  methodId: string,
  targetDurationSec: number,
  dripperType?: string
): BrewMilestone[] {
  const equipment = normalizeEquipmentKind(methodId, dripperType);
  const totalSec = Math.max(60, Math.round(targetDurationSec));
  const waterRounded = round2(waterGrams);
  const coffeeRounded = round1(coffeeGrams);
  const bloomTarget = Math.min(waterRounded, Math.round(coffeeRounded * 3));
  const midTarget = Math.min(
    waterRounded,
    Math.round(bloomTarget + (waterRounded - bloomTarget) * 0.52)
  );

  // CLEVER DRIPPER (or Steep & Release custom dripper): Water FIRST -> Coffee -> Covered Steep -> Valve Release
  if (equipment === 'clever') {
    const waterEnd = Math.min(20, Math.max(10, Math.round(totalSec * 0.12)));
    const doseEnd = waterEnd + Math.min(15, Math.max(8, Math.round(totalSec * 0.08)));
    const steepEnd = Math.min(
      totalSec - 15,
      Math.max(doseEnd + 15, Math.round(totalSec * 0.72))
    );
    return [
      {
        id: 'm1',
        stepNumber: 1,
        title: 'Step 1: Add Water First',
        titleTr: 'Adım 1: Önce Suyu Ekle',
        phaseSubtitle: 'Water First',
        phaseSubtitleTr: 'Önce Sıcak Su',
        targetWeightGrams: waterRounded,
        pourAmountGrams: waterRounded,
        startSec: 0,
        endSec: waterEnd,
        pourDurationSec: Math.max(6, waterEnd - 3),
        waitDurationSec: Math.max(0, waterEnd - Math.max(6, waterEnd - 3)),
        pourEndSec: Math.max(6, waterEnd - 3),
        cue: 'Pour the full hot water weight into the closed Clever Dripper first to keep the filter unclogged.',
        cueTr: 'Filtre tıkanmasını önlemek için önce tüm sıcak suyu kapalı Clever Dripper içine dökün.',
        stageKind: 'pour_water',
      },
      {
        id: 'm2',
        stepNumber: 2,
        title: 'Step 2: Add Coffee & Stir',
        titleTr: 'Adım 2: Kahveyi Ekle ve Karıştır',
        phaseSubtitle: 'Coffee Dosing',
        phaseSubtitleTr: 'Kahve Ekleme',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: waterEnd,
        endSec: doseEnd,
        cue: `Pour ${coffeeRounded}g of medium grounds onto the water, stir gently so all grounds submerge, then tare the scale to 0g.`,
        cueTr: `${coffeeRounded} g orta öğütülmüş kahveyi suyun üzerine dökün, nazikçe karıştırın ve ardından tartıyı sıfırlayın (dara).`,
        stageKind: 'dose_coffee',
      },
      {
        id: 'm3',
        stepNumber: 3,
        title: 'Step 3: Covered Steep',
        titleTr: 'Adım 3: Kapaklı Demleme',
        phaseSubtitle: 'Full Immersion Steep',
        phaseSubtitleTr: 'Tam Daldırma Bekleme',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: doseEnd,
        endSec: steepEnd,
        cue: 'Close the Clever lid and let steep undisturbed for sweet, syrupy extraction.',
        cueTr: 'Clever kapağını kapatın ve dengeli tatlılık için karıştırmadan demlenmeye bırakın.',
        stageKind: 'steep',
      },
      {
        id: 'm4',
        stepNumber: 4,
        title: 'Step 4: Valve Release & Drawdown',
        titleTr: 'Adım 4: Valf Açılışı ve Süzülme',
        phaseSubtitle: 'Clean Drawdown',
        phaseSubtitleTr: 'Sürahiye Süzülme',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: steepEnd,
        endSec: totalSec,
        cue: 'Place the Clever Dripper onto the glass server to open the bottom valve and draw down cleanly.',
        cueTr: 'Clever Dripper’ı cam sürahinin üzerine yerleştirerek alt valfi açın ve temizce süzülmesini bekleyin.',
        stageKind: 'release',
      },
    ];
  }

  // FRENCH PRESS (or Full Immersion custom dripper): Water FIRST -> Coffee -> Immersion Steep -> Slow Plunge
  if (equipment === 'frenchpress') {
    const waterEnd = Math.min(25, Math.max(10, Math.round(totalSec * 0.12)));
    const doseEnd = waterEnd + Math.min(15, Math.max(8, Math.round(totalSec * 0.08)));
    const plungeStart = Math.min(
      totalSec - 12,
      Math.max(doseEnd + 15, Math.round(totalSec * 0.85))
    );
    return [
      {
        id: 'm1',
        stepNumber: 1,
        title: 'Step 1: Add Hot Water First',
        titleTr: 'Adım 1: Önce Sıcak Suyu Ekle',
        phaseSubtitle: 'Water First',
        phaseSubtitleTr: 'Önce Sıcak Su',
        targetWeightGrams: waterRounded,
        pourAmountGrams: waterRounded,
        startSec: 0,
        endSec: waterEnd,
        pourDurationSec: Math.max(6, waterEnd - 3),
        waitDurationSec: Math.max(0, waterEnd - Math.max(6, waterEnd - 3)),
        pourEndSec: Math.max(6, waterEnd - 3),
        cue: 'Pour the full hot water weight into the preheated French Press carafe first.',
        cueTr: 'Önceden ısıtılmış French Press içine önce tüm sıcak suyu dökün.',
        stageKind: 'pour_water',
      },
      {
        id: 'm2',
        stepNumber: 2,
        title: 'Step 2: Add Coarse Coffee',
        titleTr: 'Adım 2: Kahveyi Ekle',
        phaseSubtitle: 'Coffee Dosing',
        phaseSubtitleTr: 'Kahve Ekleme',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: waterEnd,
        endSec: doseEnd,
        cue: `Pour ${coffeeRounded}g of coarse grounds into the water, gently wet the top crust, then tare the scale to 0g.`,
        cueTr: `${coffeeRounded} g kalın öğütülmüş kahveyi suyun üzerine dökün, yüzeyi nazikçe ıslatın ve tartıyı sıfırlayın (dara).`,
        stageKind: 'dose_coffee',
      },
      {
        id: 'm3',
        stepNumber: 3,
        title: 'Step 3: Immersion Steep',
        titleTr: 'Adım 3: Daldırma Demleme',
        phaseSubtitle: 'Body Extraction',
        phaseSubtitleTr: 'Gövde Ekstraksiyonu',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: doseEnd,
        endSec: plungeStart,
        cue: 'Rest the lid on top with plunger raised and steep undisturbed for velvety body.',
        cueTr: 'Kapağı piston yukarıda olacak şekilde kapatın ve kadifemsi gövde için bekleyin.',
        stageKind: 'steep',
      },
      {
        id: 'm4',
        stepNumber: 4,
        title: 'Step 4: Slow Plunge & Serve',
        titleTr: 'Adım 4: Piston İndirme ve Servis',
        phaseSubtitle: 'Mesh Plunge',
        phaseSubtitleTr: 'Yavaş Süzme',
        targetWeightGrams: waterRounded,
        pourAmountGrams: 0,
        startSec: plungeStart,
        endSec: totalSec,
        cue: 'Press the metal mesh plunger smoothly down to separate grounds and serve immediately.',
        cueTr: 'Metal filtre pistonunu yavaşça aşağı indirin ve taze kahvenizi servis edin.',
        stageKind: 'plunge',
      },
    ];
  }

  // HARIO V60 / POUR-OVER: Coffee FIRST -> Bloom (pour ~10s, then park kettle & bloom!) -> Main Pour -> Final Pour & Drawdown
  const doseEnd = Math.min(12, Math.max(6, Math.round(totalSec * 0.08)));
  const bloomEnd = Math.min(
    Math.round(totalSec * 0.42),
    Math.max(doseEnd + 20, Math.min(48, Math.round(totalSec * 0.27)))
  );
  const mainPourEnd = Math.min(
    totalSec - 15,
    Math.max(bloomEnd + 18, Math.round(totalSec * 0.62))
  );
  const bloomSpan = bloomEnd - doseEnd;
  const mainSpan = mainPourEnd - bloomEnd;
  const finalSpan = totalSec - mainPourEnd;

  const bloomPourSec = Math.max(5, Math.min(11, Math.round(bloomSpan * 0.3)));
  const mainPourSec = Math.max(8, Math.round(mainSpan * 0.6));
  const finalPourSec = Math.max(8, Math.round(finalSpan * 0.35));

  return [
    {
      id: 'm1',
      stepNumber: 1,
      title: 'Step 1: Add Coffee Grounds',
      titleTr: 'Adım 1: Kahveyi Ekle',
      phaseSubtitle: 'Coffee Dosing',
      phaseSubtitleTr: 'Önce Kahve',
      targetWeightGrams: 0,
      pourAmountGrams: 0,
      startSec: 0,
      endSec: doseEnd,
      cue: `Add ${coffeeRounded}g of medium-fine coffee into the rinsed V60 filter, level the bed, and tare the scale to 0g.`,
      cueTr: `Islatılmış V60 filtresine önce ${coffeeRounded} g orta-ince kahveyi dökün, yatağı düzleyin ve tartıyı sıfırlayın (dara).`,
      stageKind: 'dose_coffee',
    },
    {
      id: 'm2',
      stepNumber: 2,
      title: 'Step 2: Wet & Bloom',
      titleTr: 'Adım 2: Islatma ve Bloom',
      phaseSubtitle: 'Degassing Bloom',
      phaseSubtitleTr: 'Gaz Salınımı (Bloom)',
      targetWeightGrams: bloomTarget,
      pourAmountGrams: bloomTarget,
      startSec: doseEnd,
      endSec: bloomEnd,
      // Pour bloom water in ~10s, then park kettle on coaster to visibly bloom & drip!
      pourDurationSec: bloomPourSec,
      waitDurationSec: Math.max(0, bloomSpan - bloomPourSec),
      pourEndSec: doseEnd + bloomPourSec,
      cue: 'Saturate all grounds evenly with hot water, then pause and let CO₂ bloom gently.',
      cueTr: 'Tüm kahve yatağını eşitçe ıslatın, ardından durup CO₂ gaz salınımını (bloom) bekleyin.',
      stageKind: 'pour_water',
    },
    {
      id: 'm3',
      stepNumber: 3,
      title: 'Step 3: Main Spiral Pour',
      titleTr: 'Adım 3: Ana Dairesel Döküş',
      phaseSubtitle: 'Continuous Extraction',
      phaseSubtitleTr: 'Ana Döküş',
      targetWeightGrams: midTarget,
      pourAmountGrams: Math.max(0, round1(midTarget - bloomTarget)),
      startSec: bloomEnd,
      endSec: mainPourEnd,
      // Pour for ~60% of stage then let slurry settle briefly before final top-up
      pourDurationSec: mainPourSec,
      waitDurationSec: Math.max(0, mainSpan - mainPourSec),
      pourEndSec: bloomEnd + mainPourSec,
      cue: 'Pour in slow concentric spirals from center outward, keeping clear of the paper edges.',
      cueTr: 'Kağıt kenarına değdirmeden merkezden dışa doğru yavaş dairesel hareketlerle dökün.',
      stageKind: 'pour_water',
    },
    {
      id: 'm4',
      stepNumber: 4,
      title: 'Step 4: Final Pour & Drawdown',
      titleTr: 'Adım 4: Son Döküş ve Süzülme',
      phaseSubtitle: 'Flat Bed Finish',
      phaseSubtitleTr: 'Tamamlama ve Süzülme',
      targetWeightGrams: waterRounded,
      pourAmountGrams: Math.max(0, round1(waterRounded - midTarget)),
      startSec: mainPourEnd,
      endSec: totalSec,
      // Top up during first ~35% of stage, then park kettle for authentic clean drawdown!
      pourDurationSec: finalPourSec,
      waitDurationSec: Math.max(0, finalSpan - finalPourSec),
      pourEndSec: mainPourEnd + finalPourSec,
      cue: 'Top up steadily to final target weight, then park the kettle for a clean drawdown to a flat bed.',
      cueTr: 'Hedef su ağırlığına kadar merkezden tamamlayın, ardından temiz süzülme için bekleyin.',
      stageKind: 'pour_water',
    },
  ];
}

export function createSessionConfig(params: {
  title: string;
  subtitle: string;
  methodId: string;
  methodLabel: string;
  dripperType?: string;
  coffeeGrams: number;
  waterGrams: number;
  tempC: number;
  grindLabel: string;
  grindDetail: string;
  roastName: string;
  targetDurationSec?: number;
  pourSequence?: PourSequence;
  pourSequenceId?: string;
  lang?: 'en' | 'tr';
  cupCount?: number;
}): ActiveSessionConfig {
  const ratioNum = params.waterGrams / Math.max(1, params.coffeeGrams);
  const waterClean = round2(params.waterGrams);
  const equipmentKind = normalizeEquipmentKind(params.methodId, params.dripperType);
  const safeCupCount =
    params.cupCount !== undefined && Number.isFinite(params.cupCount) && params.cupCount > 1
      ? Math.round(params.cupCount)
      : 1;
  const baseSequence = resolvePourSequence(
    equipmentKind,
    params.pourSequence,
    params.pourSequenceId
  );
  const resolvedSequence = scalePourSequenceForCups(baseSequence, safeCupCount);
  const sequenceTotalSec = getSequenceTotalDurationSec(resolvedSequence);
  const finalDurationSec =
    params.targetDurationSec !== undefined && params.targetDurationSec > 0
      ? Math.round(params.targetDurationSec)
      : sequenceTotalSec;

  const milestones = compileSequenceToMilestones(
    resolvedSequence,
    params.coffeeGrams,
    waterClean,
    finalDurationSec
  );

  return {
    id: `session_${Date.now()}`,
    title: params.title,
    subtitle: params.subtitle,
    methodId: params.methodId,
    methodLabel: params.methodLabel,
    equipmentKind,
    coffeeGrams: round1(params.coffeeGrams),
    waterGrams: waterClean,
    ratioText: `${round1(params.coffeeGrams)}g : ${formatWaterAmount(waterClean)}g`,
    tempC: params.tempC,
    tempLabel: `${params.tempC}°C (${celsiusToFahrenheit(params.tempC)}°F)`,
    grindLabel: params.grindLabel,
    grindDetail:
      params.grindDetail && !/μm|um\b/i.test(params.grindDetail)
        ? `${params.grindDetail} • ${formatRatio(ratioNum)}`
        : formatRatio(ratioNum),
    roastName: params.roastName,
    targetDurationSec: milestones[milestones.length - 1]?.endSec || finalDurationSec,
    milestones,
    pourSequenceName:
      params.lang === 'tr' ? resolvedSequence.nameTr : resolvedSequence.nameEn,
    pourSequence: resolvedSequence,
    ...(safeCupCount > 1 && { cupCount: safeCupCount }),
  };
}

export interface ActiveStepSubPhaseState {
  subPhase: BrewStepSubPhase;
  isBloomWait: boolean;
  phaseElapsedSec: number;
  phaseDurationSec: number;
  phaseRemainingSec: number;
  phaseProgressPct: number;
}

export function isBloomMilestone(
  step?: Pick<BrewMilestone, 'id' | 'title' | 'phaseSubtitle'>
): boolean {
  if (!step) return false;
  return /bloom|ön demleme|degassing/i.test(
    `${step.id} ${step.title} ${step.phaseSubtitle}`
  );
}

/**
 * Computes exact sub-phase state for the currently active milestone:
 * - For `pour_water` steps with a pour/wait split, distinguishes `'pouring'` (`[startSec, pourEndSec)`)
 *   from `'waiting'` (`[pourEndSec, endSec)`).
 * - For non-pour steps, returns `'active'` spanning `[startSec, endSec)`.
 */
export function resolveActiveStepSubPhase(params: {
  hasStarted: boolean;
  isComplete: boolean;
  activeStep:
    | Pick<
        BrewMilestone,
        | 'id'
        | 'title'
        | 'phaseSubtitle'
        | 'stageKind'
        | 'startSec'
        | 'endSec'
        | 'pourDurationSec'
        | 'waitDurationSec'
        | 'pourEndSec'
      >
    | undefined;
  elapsedSec: number;
}): ActiveStepSubPhaseState {
  const { hasStarted, isComplete, activeStep, elapsedSec } = params;
  if (isComplete) {
    return {
      subPhase: 'complete',
      isBloomWait: false,
      phaseElapsedSec: 0,
      phaseDurationSec: 0,
      phaseRemainingSec: 0,
      phaseProgressPct: 100,
    };
  }
  if (!hasStarted || !activeStep) {
    return {
      subPhase: 'idle',
      isBloomWait: false,
      phaseElapsedSec: 0,
      phaseDurationSec: 0,
      phaseRemainingSec: 0,
      phaseProgressPct: 0,
    };
  }

  const totalStepSpan = Math.max(1, activeStep.endSec - activeStep.startSec);

  if (activeStep.stageKind === 'pour_water') {
    const pourDur =
      activeStep.pourDurationSec !== undefined
        ? Math.max(1, activeStep.pourDurationSec)
        : totalStepSpan;
    const pourEnd =
      activeStep.pourEndSec !== undefined
        ? activeStep.pourEndSec
        : Math.min(activeStep.endSec, activeStep.startSec + pourDur);
    const waitDur =
      activeStep.waitDurationSec !== undefined
        ? Math.max(0, activeStep.waitDurationSec)
        : Math.max(0, activeStep.endSec - pourEnd);

    if (waitDur > 0 && elapsedSec >= pourEnd) {
      const waitElapsed = Math.max(0, Math.min(waitDur, elapsedSec - pourEnd));
      return {
        subPhase: 'waiting',
        isBloomWait: isBloomMilestone(activeStep),
        phaseElapsedSec: waitElapsed,
        phaseDurationSec: waitDur,
        phaseRemainingSec: Math.max(0, activeStep.endSec - elapsedSec),
        phaseProgressPct: Math.min(100, Math.max(0, (waitElapsed / Math.max(1, waitDur)) * 100)),
      };
    }

    const activePourDur = Math.max(1, pourEnd - activeStep.startSec);
    const pourElapsed = Math.max(0, Math.min(activePourDur, elapsedSec - activeStep.startSec));
    return {
      subPhase: 'pouring',
      isBloomWait: false,
      phaseElapsedSec: pourElapsed,
      phaseDurationSec: activePourDur,
      phaseRemainingSec: Math.max(0, pourEnd - elapsedSec),
      phaseProgressPct: Math.min(100, Math.max(0, (pourElapsed / activePourDur) * 100)),
    };
  }

  const stepElapsed = Math.max(0, Math.min(totalStepSpan, elapsedSec - activeStep.startSec));
  return {
    subPhase: 'active',
    isBloomWait: false,
    phaseElapsedSec: stepElapsed,
    phaseDurationSec: totalStepSpan,
    phaseRemainingSec: Math.max(0, activeStep.endSec - elapsedSec),
    phaseProgressPct: Math.min(100, Math.max(0, (stepElapsed / totalStepSpan) * 100)),
  };
}

export function deriveBrewVisualPhase(params: {
  hasStarted: boolean;
  isReady: boolean;
  isRunning: boolean;
  activeStep:
    | Pick<BrewMilestone, 'pourAmountGrams' | 'targetWeightGrams' | 'stageKind' | 'pourEndSec'>
    | undefined;
  currentWeight: number;
  elapsedSec?: number;
}): BrewVisualPhase {
  if (params.isReady) return 'ready';
  if (!params.hasStarted) return 'idle';
  if (!params.isRunning || !params.activeStep) return 'waiting';

  const kind = params.activeStep.stageKind;
  if (kind === 'add_ice') return 'adding_ice';
  if (kind === 'bypass_water') return 'bypass_water';
  if (kind === 'serve_cup') return 'serving';
  if (kind === 'dose_coffee') return 'dosing';
  if (getAgitationKindFromStage(kind)) return 'agitating';
  if (kind === 'release' || kind === 'plunge') return 'draining';
  if (kind === 'steep') return 'waiting';

  if (
    kind === 'pour_water' &&
    params.elapsedSec !== undefined &&
    params.activeStep.pourEndSec !== undefined
  ) {
    return params.elapsedSec < params.activeStep.pourEndSec ? 'pouring' : 'waiting';
  }

  if (
    params.activeStep.pourAmountGrams > 0 &&
    params.currentWeight < params.activeStep.targetWeightGrams
  ) {
    return 'pouring';
  }
  return 'waiting';
}

export interface SessionScaleState {
  displayWeightGrams: number;
  isTaredAfterDose: boolean;
  isJustTared: boolean;
}

type ScaleMilestone = Pick<BrewMilestone, 'stageKind' | 'targetWeightGrams'> &
  Partial<Pick<BrewMilestone, 'targetVessel' | 'pourAmountGrams' | 'amountGrams'>>;

function isCarafeScaleAddition(step: ScaleMilestone): boolean {
  return (
    (step.stageKind === 'add_ice' || step.stageKind === 'bypass_water') &&
    step.targetVessel !== 'cup'
  );
}

function sumOffScaleCarafeBefore(milestones: ScaleMilestone[], endIdx: number): number {
  let sum = 0;
  for (let i = 0; i < endIdx; i++) {
    if (isCarafeScaleAddition(milestones[i])) {
      const prev = i > 0 ? milestones[i - 1].targetWeightGrams : 0;
      sum += Math.max(0, milestones[i].targetWeightGrams - prev);
    }
  }
  return sum;
}

/**
 * Resolves the live digital scale reading with automatic post-dosing taring across all brew methods:
 * - Before starting: 0g.
 * - During a `dose_coffee` step: displays the coffee dose (plus any water already in the vessel for Water-First).
 * - Immediately after any `dose_coffee` step: tares the scale to 0g relative to the pre-dose weight,
 *   so Coffee-First pours count from 0g → target and Water-First immersion steps reset cleanly to 0g.
 * - For Clever Dripper (`equipment === 'clever'`): excludes off-scale carafe ice/bypass while Clever is on
 *   the scale, and shows continuous carafe contents when Carafe is on the scale (carafe ice/bypass, release, serve).
 */
export function resolveSessionScaleState(params: {
  hasStarted: boolean;
  milestones: ScaleMilestone[];
  activeStepIdx: number;
  currentWeight: number;
  coffeeGrams: number;
  equipment?: BrewEquipmentKind;
}): SessionScaleState {
  const { hasStarted, milestones, activeStepIdx, currentWeight, coffeeGrams, equipment } = params;
  if (!hasStarted || milestones.length === 0) {
    return {
      displayWeightGrams: 0,
      isTaredAfterDose: false,
      isJustTared: false,
    };
  }

  const clampedIdx = Math.min(Math.max(0, activeStepIdx), milestones.length - 1);
  const activeStep = milestones[clampedIdx];

  let offScaleCarafeWeight = 0;
  if (equipment === 'clever') {
    const kind = activeStep.stageKind;
    const isCleverStep =
      kind === 'pour_water' ||
      kind === 'dose_coffee' ||
      kind === 'stir' ||
      kind === 'swirl' ||
      kind === 'steep';
    const hasCompletedReleaseBefore = milestones
      .slice(0, clampedIdx)
      .some((m) => m.stageKind === 'release');
    const carafeOnScale =
      !isCleverStep &&
      (kind === 'release' ||
        kind === 'serve_cup' ||
        isCarafeScaleAddition(activeStep) ||
        hasCompletedReleaseBefore);
    if (carafeOnScale) {
      return {
        displayWeightGrams: Math.max(0, round2(currentWeight)),
        isTaredAfterDose: false,
        isJustTared: false,
      };
    }
    offScaleCarafeWeight = sumOffScaleCarafeBefore(milestones, clampedIdx);
  }

  const vesselWeight = Math.max(0, round2(currentWeight - offScaleCarafeWeight));

  if (activeStep.stageKind === 'dose_coffee') {
    const rawWeight =
      vesselWeight <= 0 ? coffeeGrams : round1(vesselWeight + coffeeGrams);
    return {
      displayWeightGrams: Math.max(0, rawWeight),
      isTaredAfterDose: false,
      isJustTared: false,
    };
  }

  let lastDoseIdx = -1;
  for (let i = clampedIdx - 1; i >= 0; i--) {
    if (milestones[i].stageKind === 'dose_coffee') {
      lastDoseIdx = i;
      break;
    }
  }

  if (lastDoseIdx >= 0) {
    const offScaleBeforeDose =
      equipment === 'clever' ? sumOffScaleCarafeBefore(milestones, lastDoseIdx) : 0;
    const waterAtTare = Math.max(0, (milestones[lastDoseIdx].targetWeightGrams || 0) - offScaleBeforeDose);
    const taredWeight = Math.max(0, round2(vesselWeight - waterAtTare));
    return {
      displayWeightGrams: taredWeight,
      isTaredAfterDose: true,
      isJustTared: clampedIdx === lastDoseIdx + 1,
    };
  }

  return {
    displayWeightGrams: Math.max(0, round2(vesselWeight)),
    isTaredAfterDose: false,
    isJustTared: false,
  };
}

export interface ComputedBrewTickState {
  stepIndex: number;
  currentWeightGrams: number;
  isComplete: boolean;
}

export function getBrewElapsedSec(baseElapsedSec: number, startedAtMs: number | null, nowMs: number): number {
  if (startedAtMs === null) return baseElapsedSec;
  // Accumulate at wall-clock millisecond precision to avoid floating-point drift.
  return (Math.round(baseElapsedSec * 1000) + nowMs - startedAtMs) / 1000;
}

/**
 * Deterministically resolves the active step index, simulated scale water weight,
 * and completion flag for any elapsed second—including multi-second jumps after
 * the browser tab or phone screen returns from the background.
 */
export function computeBrewStateAtElapsedSec(params: {
  elapsedSec: number;
  milestones: BrewMilestone[];
  targetDurationSec: number;
  waterGrams: number;
}): ComputedBrewTickState {
  const { elapsedSec, milestones, targetDurationSec, waterGrams } = params;
  if (milestones.length === 0) {
    return {
      stepIndex: 0,
      currentWeightGrams: elapsedSec >= targetDurationSec ? waterGrams : 0,
      isComplete: elapsedSec >= targetDurationSec,
    };
  }

  if (elapsedSec >= targetDurationSec) {
    return {
      stepIndex: milestones.length - 1,
      currentWeightGrams: milestones[milestones.length - 1]?.targetWeightGrams ?? waterGrams,
      isComplete: true,
    };
  }

  let stepIndex = 0;
  for (let i = 0; i < milestones.length; i++) {
    if (elapsedSec >= milestones[i].startSec) {
      stepIndex = i;
    } else {
      break;
    }
  }

  const step = milestones[stepIndex];
  const prevTarget = stepIndex > 0 ? milestones[stepIndex - 1].targetWeightGrams : 0;

  const isCarafeIce = step.stageKind === 'add_ice' && step.targetVessel !== 'cup';
  const addsScaleWater = step.stageKind === 'pour_water' ||
    (step.stageKind === 'bypass_water' && step.targetVessel !== 'cup');
  if ((addsScaleWater && step.pourAmountGrams > 0) || (isCarafeIce && step.targetWeightGrams > prevTarget)) {
    const pourDur = isCarafeIce
      ? Math.max(1, step.endSec - step.startSec)
      : Math.max(1, step.pourDurationSec ?? Math.max(1, step.endSec - step.startSec));
    const pourEnd = isCarafeIce ? step.endSec : (step.pourEndSec ?? step.startSec + pourDur);
    if (elapsedSec >= pourEnd) {
      return {
        stepIndex,
        currentWeightGrams: step.targetWeightGrams,
        isComplete: false,
      };
    }
    const frac = Math.max(0, Math.min(1, (elapsedSec - step.startSec) / pourDur));
    const nextWeight = round2(prevTarget + (step.targetWeightGrams - prevTarget) * frac);
    return {
      stepIndex,
      currentWeightGrams: Math.min(step.targetWeightGrams, nextWeight),
      isComplete: false,
    };
  }

  return {
    stepIndex,
    currentWeightGrams: prevTarget,
    isComplete: false,
  };
}

export interface VesselVisualState {
  carafeHasIce: boolean;
  carafeIceAddCount: number;
  cupHasIce: boolean;
  cupIceAddCount: number;
  cupVisible: boolean;
  hasServedCup: boolean;
  cupFillProgress: number;
  carafeBypassAddedMl: number;
  cupBypassAddedMl: number;
  carafeServedFraction: number;
  hasCompletedRelease: boolean;
  hasCompletedPlunge: boolean;
  dripperShouldPark: boolean;
  activeTargetVessel: BrewTargetVessel | null;
  activeStepProgress: number;
  cupCount: 0 | 1 | 2;
  cups: [CupVisualState, CupVisualState];
  activeCupIndex: 0 | 1 | null;
  carafeIceGrams: number;
  cleverCarafeOnScale: boolean;
}

function createEmptyCupState(): CupVisualState {
  return {
    visible: false,
    hasIce: false,
    iceAddCount: 0,
    iceGrams: 0,
    servedMl: 0,
    bypassAddedMl: 0,
    fillProgress: 0,
    scaleWeightGrams: 0,
    scaleLabel: 'READY',
  };
}

/** Replay the sequence so skipping, rewinding and resuming all yield the same vessel contents. */
export function computeVesselVisualState(params: {
  milestones: BrewMilestone[];
  activeStepIdx: number;
  elapsedSec: number;
  hasStarted: boolean;
  isComplete: boolean;
  brewWaterGrams: number;
  equipment?: BrewEquipmentKind;
  requestedCups?: number;
}): VesselVisualState {
  const { milestones, activeStepIdx, elapsedSec, hasStarted, isComplete, brewWaterGrams, equipment, requestedCups } = params;
  const cups: [CupVisualState, CupVisualState] = [createEmptyCupState(), createEmptyCupState()];
  const state: VesselVisualState = {
    carafeHasIce: false, carafeIceAddCount: 0, cupHasIce: false, cupIceAddCount: 0,
    cupVisible: false, hasServedCup: false, cupFillProgress: 0,
    carafeBypassAddedMl: 0, cupBypassAddedMl: 0, carafeServedFraction: 0,
    hasCompletedRelease: false, hasCompletedPlunge: false, dripperShouldPark: false,
    activeTargetVessel: null, activeStepProgress: 0,
    cupCount: 0, cups, activeCupIndex: null, carafeIceGrams: 0,
    cleverCarafeOnScale: equipment !== 'clever',
  };
  if (!hasStarted || milestones.length === 0) return state;
  state.dripperShouldPark = isComplete;
  state.activeStepProgress = isComplete ? 1 : 0;

  let serveCount = 0;
  let cupIceCount = 0;
  let cupBypassCount = 0;
  let hasAnyCupStep = false;
  let plannedPourWater = 0;
  let plannedCarafeBypass = 0;
  let plannedCarafeIce = 0;
  for (const step of milestones) {
    const kind = step.stageKind;
    const target = kind === 'serve_cup' ? 'cup'
      : kind === 'add_ice' || kind === 'bypass_water' ? step.targetVessel ?? 'carafe' : null;
    if (target === 'cup') hasAnyCupStep = true;
    if (kind === 'serve_cup') serveCount++;
    else if (kind === 'add_ice') {
      if (target === 'cup') cupIceCount++;
      else plannedCarafeIce += step.amountGrams ?? 0;
    } else if (kind === 'bypass_water') {
      const amt = step.amountGrams ?? step.pourAmountGrams;
      if (target === 'cup') cupBypassCount++;
      else plannedCarafeBypass += amt;
    } else if (kind === 'pour_water' || (!kind && step.pourAmountGrams > 0)) {
      plannedPourWater += step.pourAmountGrams;
    }
  }
  const plannedBrewedMl = Math.min(brewWaterGrams, plannedPourWater);
  const totalPlannedCarafeYieldMl = plannedBrewedMl + plannedCarafeBypass + (plannedBrewedMl > 0 ? plannedCarafeIce : 0);
  const plannedCupCount: 1 | 2 = hasAnyCupStep && (serveCount >= 2 || totalPlannedCarafeYieldMl > CUP_CAPACITY_ML || (requestedCups ?? 1) >= 2) ? 2 : 1;

  let servingsLeft = serveCount;
  let serveIdx = 0;
  let cupIceIdx = 0;
  let cupBypassIdx = 0;
  let totalServedMl = 0;
  let brewedMl = 0;
  let postBrewPark = false;
  let activeCupIndex: 0 | 1 | null = null;
  let activeKind: BrewMilestone['stageKind'] | undefined;
  const last = isComplete ? milestones.length - 1 : Math.max(0, Math.min(activeStepIdx, milestones.length - 1));

  for (let i = 0; i <= last; i++) {
    const step = milestones[i];
    const kind = step.stageKind;
    const active = !isComplete && i === last;
    const progress = active
      ? Math.max(0, Math.min(1, (elapsedSec - step.startSec) / Math.max(1, step.endSec - step.startSec)))
      : 1;
    const target = kind === 'serve_cup' ? 'cup'
      : kind === 'add_ice' || kind === 'bypass_water' ? step.targetVessel ?? 'carafe' : null;
    if (active) {
      state.activeStepProgress = progress;
      state.activeTargetVessel = target;
      activeKind = kind;
    }
    if (target === 'cup') state.cupVisible = true;
    if (kind === 'release' && progress === 1) state.hasCompletedRelease = true;
    if (kind === 'plunge' && progress === 1) state.hasCompletedPlunge = true;
    if (kind === 'pour_water' || (!kind && step.pourAmountGrams > 0)) {
      brewedMl = Math.min(brewWaterGrams, brewedMl + step.pourAmountGrams * progress);
      postBrewPark = false;
    }
    if (kind === 'add_ice') {
      const iceAmt = step.amountGrams ?? 0;
      if (target === 'cup') {
        state.cupIceAddCount++;
        if (plannedCupCount === 2 && cupIceCount === 1) {
          const p0 = Math.min(1, progress * 2);
          const p1 = Math.max(0, (progress - 0.5) * 2);
          cups[0].iceAddCount++;
          cups[0].iceGrams += (iceAmt / 2) * p0;
          if (progress >= 0.5) {
            cups[1].iceAddCount++;
            cups[1].iceGrams += (iceAmt / 2) * p1;
          }
          if (active) activeCupIndex = progress < 0.5 ? 0 : 1;
        } else {
          const cIdx = (plannedCupCount === 2 ? cupIceIdx % 2 : 0) as 0 | 1;
          cups[cIdx].iceAddCount++;
          cups[cIdx].iceGrams += iceAmt * progress;
          if (active) activeCupIndex = cIdx;
          cupIceIdx++;
        }
      } else {
        state.carafeIceAddCount++;
        state.carafeIceGrams += iceAmt * progress;
      }
    }
    if (kind === 'bypass_water') {
      const added = step.amountGrams ?? step.pourAmountGrams;
      if (target === 'cup') {
        if (plannedCupCount === 2 && cupBypassCount === 1) {
          const p0 = Math.min(1, progress * 2);
          const p1 = Math.max(0, (progress - 0.5) * 2);
          cups[0].bypassAddedMl += (added / 2) * p0;
          cups[1].bypassAddedMl += (added / 2) * p1;
          if (active) activeCupIndex = progress < 0.5 ? 0 : 1;
        } else {
          const cIdx = (plannedCupCount === 2 ? cupBypassIdx % 2 : 0) as 0 | 1;
          cups[cIdx].bypassAddedMl += added * progress;
          if (active) activeCupIndex = cIdx;
          cupBypassIdx++;
        }
      } else {
        state.carafeBypassAddedMl += added * progress;
      }
    }
    if (kind === 'serve_cup') {
      const transferableCarafe = brewedMl + state.carafeBypassAddedMl + (brewedMl > 0 ? state.carafeIceGrams : 0);
      const available = Math.max(0, transferableCarafe - totalServedMl);
      if (plannedCupCount === 2 && serveCount === 1) {
        const half = available / 2;
        const p0 = Math.min(1, progress * 2);
        const p1 = Math.max(0, (progress - 0.5) * 2);
        const space0 = Math.max(0, CUP_CAPACITY_ML - cups[0].servedMl - cups[0].bypassAddedMl);
        const space1 = Math.max(0, CUP_CAPACITY_ML - cups[1].servedMl - cups[1].bypassAddedMl);
        const add0 = Math.min(half, space0) * p0;
        const add1 = Math.min(half, space1) * p1;
        cups[0].servedMl += add0;
        cups[1].servedMl += add1;
        totalServedMl += add0 + add1;
        if (active) activeCupIndex = progress < 0.5 ? 0 : 1;
      } else {
        const cIdx = (plannedCupCount === 2 ? serveIdx % 2 : 0) as 0 | 1;
        const space = Math.max(0, CUP_CAPACITY_ML - cups[cIdx].servedMl - cups[cIdx].bypassAddedMl);
        const targetPerServe = servingsLeft > 0 ? available / servingsLeft : available;
        const add = Math.min(targetPerServe, space) * progress;
        cups[cIdx].servedMl += add;
        totalServedMl += add;
        if (active) activeCupIndex = cIdx;
        serveIdx++;
      }
      servingsLeft--;
      state.hasServedCup = true;
    }
    if (kind === 'serve_cup' || (target === 'carafe' && brewedMl > 0)) postBrewPark = true;
    if (active && target === 'carafe') state.dripperShouldPark = true;
  }

  state.dripperShouldPark ||= postBrewPark;
  state.carafeHasIce = state.carafeIceAddCount > 0;
  state.carafeIceGrams = round2(state.carafeIceGrams);
  state.cupHasIce = state.cupIceAddCount > 0;
  state.cupCount = state.cupVisible ? plannedCupCount : 0;
  state.activeCupIndex = isComplete ? null : activeCupIndex;

  for (let idx = 0; idx < 2; idx++) {
    const cup = cups[idx];
    cup.visible = state.cupVisible && idx < state.cupCount;
    cup.hasIce = cup.iceAddCount > 0;
    cup.iceGrams = round2(cup.iceGrams);
    cup.servedMl = round2(cup.servedMl);
    cup.bypassAddedMl = round2(cup.bypassAddedMl);
    cup.fillProgress = calculateVesselFillRatio(cup.servedMl + cup.bypassAddedMl, CUP_CAPACITY_ML);
    cup.scaleWeightGrams = round2(cup.iceGrams + cup.servedMl + cup.bypassAddedMl);
    if (isComplete) {
      cup.scaleLabel = 'DONE';
    } else if (activeCupIndex === idx) {
      cup.scaleLabel =
        activeKind === 'add_ice' ? 'ICE'
        : activeKind === 'bypass_water' ? 'BYPASS'
        : activeKind === 'serve_cup' ? 'SERVE'
        : 'READY';
    } else {
      cup.scaleLabel = cup.servedMl > 0 ? 'DONE' : 'READY';
    }
  }

  state.cupBypassAddedMl = round2(cups[0].bypassAddedMl + cups[1].bypassAddedMl);
  state.cupFillProgress = state.cupCount === 2
    ? (cups[0].fillProgress + cups[1].fillProgress) / 2
    : cups[0].fillProgress;

  const totalCarafeVolume = brewedMl + state.carafeBypassAddedMl + (brewedMl > 0 ? state.carafeIceGrams : 0);
  state.carafeServedFraction = totalCarafeVolume > 0 ? Math.min(0.96, totalServedMl / totalCarafeVolume) : 0;

  if (equipment === 'clever') {
    if (isComplete) {
      state.cleverCarafeOnScale = true;
    } else {
      const activeStep = milestones[last];
      const kind = activeStep.stageKind;
      const isCleverStep =
        kind === 'pour_water' ||
        kind === 'dose_coffee' ||
        kind === 'stir' ||
        kind === 'swirl' ||
        kind === 'steep';
      if (isCleverStep) {
        state.cleverCarafeOnScale = false;
      } else if (
        kind === 'release' ||
        kind === 'serve_cup' ||
        ((kind === 'add_ice' || kind === 'bypass_water') && state.activeTargetVessel === 'carafe')
      ) {
        state.cleverCarafeOnScale = true;
      } else {
        state.cleverCarafeOnScale = state.hasCompletedRelease;
      }
    }
  } else {
    state.cleverCarafeOnScale = true;
  }

  return state;
}

const MS_PER_DAY = 86_400_000;

/** Formats a local calendar date offset by `daysAgo` as YYYY-MM-DD. */
export function toIsoDateOffset(daysAgo: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Math.max(0, Math.floor(daysAgo)));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Computes rested days from an ISO YYYY-MM-DD roast date, falling back to `fallbackDays`. */
export function getRestedDaysFromRoastDate(
  roastDate?: string,
  fallbackDays = 0,
  now = new Date()
): number {
  if (roastDate) {
    const match = roastDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      const roastUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const diffDays = Math.floor((todayUtc - roastUtc) / MS_PER_DAY);
      return Math.max(0, diffDays);
    }
  }
  return Math.max(0, Math.round(fallbackDays));
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/** Formats a Date as `DD.MM.YYYY` (e.g. `09.12.2026`). */
export function formatBrewDate(date: Date): string {
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Formats a Date as `DD.MM.YYYY · HH:mm` (e.g. `09.12.2026 · 10:15`). */
export function formatBrewDateTime(date: Date): string {
  return `${formatBrewDate(date)} · ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Returns a local Date offset by `daysAgo` days at `hours:minutes`. */
export function createBrewDateOffset(
  daysAgo: number,
  hours: number,
  minutes: number,
  now = new Date()
): Date {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - Math.max(0, Math.floor(daysAgo)),
    hours,
    minutes,
    0,
    0
  );
}

const LEGACY_RELATIVE_DATE_RE =
  /^(just now|today|yesterday|\d+\s+days?\s+ago|az önce|bugün|dün|\d+\s+gün\s+önce)\b/i;

export function isLegacyRelativeDateLabel(label?: string): boolean {
  return Boolean(label && LEGACY_RELATIVE_DATE_RE.test(label.trim()));
}

function parseClockTime(text: string): { hours: number; minutes: number } | null {
  const m = text.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!m) return null;
  let hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes > 59) return null;
  const meridiem = m[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  if (hours > 23) return null;
  return { hours, minutes };
}

function parseLegacyRelativeDate(label: string, now: Date): Date | null {
  const trimmed = label.trim();
  if (!LEGACY_RELATIVE_DATE_RE.test(trimmed)) return null;

  let daysAgo = 0;
  const daysMatch = trimmed.match(/^(\d+)\s+(?:days?\s+ago|gün\s+önce)/i);
  if (daysMatch) {
    daysAgo = parseInt(daysMatch[1], 10);
  } else if (/^(yesterday|dün)\b/i.test(trimmed)) {
    daysAgo = 1;
  }

  const clock = parseClockTime(trimmed);
  if (clock) {
    return createBrewDateOffset(daysAgo, clock.hours, clock.minutes, now);
  }
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    now.getHours(),
    now.getMinutes(),
    0,
    0
  );
}

function parseFormattedBrewDate(label: string): Date | null {
  const m = label
    .trim()
    .match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s*[·•-]\s*(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const year = parseInt(m[3], 10);
  const hours = m[4] ? parseInt(m[4], 10) : 0;
  const minutes = m[5] ? parseInt(m[5], 10) : 0;
  const d = new Date(year, month, day, hours, minutes, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Resolves a BrewLogEntry's canonical ISO timestamp and formatted calendar labels
 * (`DD.MM.YYYY · HH:mm` for log cards and `DD.MM.YYYY` for 1:1 printable stickers).
 */
export function resolveBrewLogDates(
  entry: { id?: string; brewedAt?: string; dateLabel?: string; dateLabelTr?: string },
  now = new Date()
): { brewedAt: string; dateTimeLabel: string; stickerDateLabel: string } {
  let resolved: Date | null = null;

  if (entry.brewedAt) {
    const parsed = new Date(entry.brewedAt);
    if (!Number.isNaN(parsed.getTime())) {
      resolved = parsed;
    }
  }

  if (!resolved && entry.id) {
    const idMatch = entry.id.match(/^log_(\d{13})$/);
    if (idMatch) {
      const fromId = new Date(Number(idMatch[1]));
      if (!Number.isNaN(fromId.getTime())) {
        resolved = fromId;
      }
    }
  }

  if (!resolved) {
    for (const candidate of [entry.dateLabel, entry.dateLabelTr]) {
      if (!candidate) continue;
      const fromRel = parseLegacyRelativeDate(candidate, now);
      if (fromRel) {
        resolved = fromRel;
        break;
      }
    }
  }

  if (!resolved) {
    for (const candidate of [entry.dateLabel, entry.dateLabelTr]) {
      if (!candidate) continue;
      const fromFormatted = parseFormattedBrewDate(candidate);
      if (fromFormatted) {
        resolved = fromFormatted;
        break;
      }
    }
  }

  const finalDate = resolved ?? now;
  return {
    brewedAt: finalDate.toISOString(),
    dateTimeLabel: formatBrewDateTime(finalDate),
    stickerDateLabel: formatBrewDate(finalDate),
  };
}

export type SceneAmbianceMode = 'morning' | 'evening';

export interface SceneAmbiancePreset {
  mode: SceneAmbianceMode;
  bgHex: number;
  bgCss: string;
  exposure: number;
  envIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPosition: readonly [number, number, number];
  rimColor: number;
  rimIntensity: number;
  cafeAccentIntensity: number;
}

const MORNING_AMBIANCE: SceneAmbiancePreset = {
  mode: 'morning',
  bgHex: 0xefe9df,
  bgCss: '#efe9df',
  exposure: 1.16,
  envIntensity: 1.0,
  hemiSky: 0xf4f8ff,
  hemiGround: 0x8a7059,
  hemiIntensity: 0.96,
  keyColor: 0xfff6e8,
  keyIntensity: 2.05,
  keyPosition: [4.8, 7.6, 4.4],
  rimColor: 0xffd7a8,
  rimIntensity: 0.78,
  cafeAccentIntensity: 0,
};

const EVENING_AMBIANCE: SceneAmbiancePreset = {
  mode: 'evening',
  bgHex: 0x261d17,
  bgCss: '#261d17',
  exposure: 1.04,
  envIntensity: 0.42,
  hemiSky: 0x5c4230,
  hemiGround: 0x1c130e,
  hemiIntensity: 0.65,
  keyColor: 0xffb86c,
  keyIntensity: 2.15,
  keyPosition: [3.2, 6.2, 3.8],
  rimColor: 0xff8c42,
  rimIntensity: 1.35,
  cafeAccentIntensity: 1.4,
};

/** Resolves bright morning vs warm evening cafe-bar 3D lighting from local clock hour. */
export function resolveSceneAmbiance(hourOrDate: number | Date = new Date()): SceneAmbiancePreset {
  const hour = typeof hourOrDate === 'number' ? hourOrDate : hourOrDate.getHours();
  const isDaytime = hour >= 6 && hour < 19;
  return isDaytime ? MORNING_AMBIANCE : EVENING_AMBIANCE;
}
