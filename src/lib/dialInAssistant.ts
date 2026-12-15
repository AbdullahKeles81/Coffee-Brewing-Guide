import { TRANSLATIONS } from '../i18n/translations.ts';
import type {
  BrewEquipmentKind, BrewLogEntry, BrewStrengthTag, BrewTasteTag, Language, PourSequenceStep, Recipe,
} from '../types/brew.ts';
import { formatTime, normalizeEquipmentKind } from './brewMath.ts';
import {
  allocateStepDurations, cloneSequence, getSequenceTotalDurationSec, normalizePourPercentages,
  resolvePourSequence, resolveStepPourAndWaitDurations,
} from './pourSequences.ts';

export const DEMO_LOG_IDS = new Set(['log_1', 'log_2', 'log_3']);

export function isDemoBrewLog(entry: Pick<BrewLogEntry, 'id' | 'isDemo'>): boolean {
  return entry.isDemo === true || DEMO_LOG_IDS.has(entry.id);
}

export function requiresManualDrawdownCheck(equipment: BrewEquipmentKind): boolean {
  return equipment === 'v60' || equipment === 'clever';
}

export function getLogTargetDurationSec(entry: BrewLogEntry): number {
  const target = entry.targetDurationSec;
  if (target !== undefined && Number.isFinite(target) && target > 0) return target;
  return entry.pourSequence ? getSequenceTotalDurationSec(entry.pourSequence) : entry.durationSec;
}

function timestamp(entry: BrewLogEntry): number {
  return Date.parse(entry.brewedAt ?? '');
}

export function findLatestRealLogForBrew(
  logs: BrewLogEntry[], coffeeName: string, methodId: string, excludeId?: string
): BrewLogEntry | null {
  const name = coffeeName.trim().toLowerCase();
  let latest: BrewLogEntry | null = null;
  for (const log of logs) {
    if (isDemoBrewLog(log) || log.id === excludeId || log.methodId !== methodId ||
        log.coffeeName.trim().toLowerCase() !== name) continue;
    if (!latest || timestamp(log) > timestamp(latest)) latest = log;
  }
  return latest;
}

/** Index previous brews once, preserving list-order fallback for undated legacy logs. */
export function buildPreviousLogIndex(logs: BrewLogEntry[]): Map<string, BrewLogEntry | null> {
  type Row = { log: BrewLogEntry; index: number; firstEarlier: number; time: number };
  const buckets = new Map<string, Row[]>();
  const previous = new Map<string, BrewLogEntry | null>();
  logs.forEach((log, index) => {
    previous.set(log.id, null);
    if (isDemoBrewLog(log)) return;
    const key = JSON.stringify([log.methodId, log.coffeeName.trim().toLowerCase()]);
    const rows = buckets.get(key) ?? [];
    rows.push({ log, index, firstEarlier: Infinity, time: timestamp(log) });
    buckets.set(key, rows);
  });

  for (const rows of buckets.values()) {
    // For dated entries, equal timestamps never count as previous. Stable sorting
    // keeps the first list entry as the winner when older timestamps tie.
    const dated = rows.filter(row => Number.isFinite(row.time)).sort((a, b) => a.time - b.time);
    let firstEarlier = Infinity;
    for (let i = 0, prior: Row | undefined; i < dated.length;) {
      const first = dated[i];
      let nextFirst = firstEarlier;
      while (i < dated.length && dated[i].time === first.time) {
        const row = dated[i++];
        previous.set(row.log.id, prior?.log ?? null);
        nextFirst = Math.min(nextFirst, row.index);
        // An undated candidate only wins if it precedes all eligible dated rows.
        row.firstEarlier = firstEarlier;
      }
      firstEarlier = nextFirst;
      prior = first;
    }
    let undated: Row | undefined;
    let latest: Row | undefined;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!Number.isFinite(row.time)) {
        const next = rows[i + 1];
        previous.set(row.log.id, next && !Number.isFinite(next.time) ? next.log : latest?.log ?? null);
        undated = row;
      } else {
        if (undated && undated.index < row.firstEarlier) previous.set(row.log.id, undated.log);
        if (!latest || row.time >= latest.time) latest = row;
      }
    }
  }
  return previous;
}

export function findPreviousRealLogForEntry(logs: BrewLogEntry[], entry: BrewLogEntry): BrewLogEntry | null {
  if (isDemoBrewLog(entry)) return null;
  const entryIndex = logs.findIndex((log) => log.id === entry.id);
  const entryTime = timestamp(entry);
  const earlier = logs.filter((log, index) => {
    const logTime = timestamp(log);
    return Number.isFinite(entryTime) && Number.isFinite(logTime)
      ? logTime < entryTime
      : entryIndex >= 0 && index > entryIndex;
  });
  return findLatestRealLogForBrew(earlier, entry.coffeeName, entry.methodId, entry.id);
}

export interface PreBrewPrompt {
  headline: string;
  advice: string;
  badgeText: string;
  deviationSec: number;
  lastScore: number;
  tasteTag?: BrewTasteTag;
  strengthTag?: BrewStrengthTag;
  tone: 'positive' | 'adjust' | 'neutral';
}

export function buildPreBrewPrompt(
  lastLog: BrewLogEntry, currentTargetDurationSec: number, lang: Language
): PreBrewPrompt {
  const t = TRANSLATIONS[lang].dialIn;
  const { score: lastScore, tasteTag, strengthTag } = lastLog;
  const deviationSec = lastLog.durationSec - (lastLog.targetDurationSec ?? currentTargetDurationSec);
  const magnitude = Math.abs(deviationSec);
  const badgeText = t.signedSeconds(deviationSec);
  const base = { headline: t.prompt, badgeText, deviationSec, lastScore, tasteTag, strengthTag };
  if (lastScore >= 9 && magnitude >= 20) {
    return { ...base, advice: t.greatShift, tone: 'positive' };
  }
  if (lastScore >= 9 && tasteTag !== 'sour' && tasteTag !== 'bitter' && magnitude < 20) {
    return { ...base, advice: t.keepSetup, tone: 'positive' };
  }

  const advice: string[] = [];
  // Explicit taste feedback takes precedence when timing and taste point in opposite directions.
  if (tasteTag === 'bitter' || (tasteTag !== 'sour' && deviationSec >= 15)) {
    advice.push(deviationSec >= 15 ? t.slow(badgeText) : t.coarser);
    if (tasteTag === 'bitter') advice.push(t.bitterAdvice);
  } else if (tasteTag === 'sour' || deviationSec <= -15) {
    advice.push(deviationSec <= -15 ? t.fast(badgeText) : t.finer);
    if (tasteTag === 'sour') advice.push(t.sourAdvice);
  }
  if (strengthTag === 'weak') advice.push(t.weakAdvice);
  if (strengthTag === 'strong') advice.push(t.strongAdvice);
  return { ...base, advice: advice.join(' ') || t.neutral, tone: advice.length ? 'adjust' : 'neutral' };
}

export interface BrewDeltaAnalysis {
  scoreDelta: number;
  previousAbsDeviationSec: number;
  currentAbsDeviationSec: number;
  targetImprovementSec: number;
  durationDeltaSec: number;
  trend: 'closer' | 'further' | 'steady';
  summary: string;
}

export function analyzeBrewDelta(
  currentLog: BrewLogEntry, previousLog: BrewLogEntry | null, lang: Language
): BrewDeltaAnalysis | null {
  if (!previousLog || isDemoBrewLog(currentLog) || isDemoBrewLog(previousLog)) return null;
  const t = TRANSLATIONS[lang].dialIn;
  const scoreDelta = Number((currentLog.score - previousLog.score).toFixed(1)) || 0;
  const previousAbsDeviationSec = Math.abs(previousLog.durationSec - getLogTargetDurationSec(previousLog));
  const currentAbsDeviationSec = Math.abs(currentLog.durationSec - getLogTargetDurationSec(currentLog));
  const targetImprovementSec = previousAbsDeviationSec - currentAbsDeviationSec;
  const durationDeltaSec = currentLog.durationSec - previousLog.durationSec;
  const trend = targetImprovementSec > 0 ? 'closer' : targetImprovementSec < 0 ? 'further' : 'steady';
  const timing = trend === 'steady' ? t.steady : t[trend](Math.abs(targetImprovementSec));
  const summary = `${timing} · ${t.score} ${scoreDelta > 0 ? '+' : ''}${scoreDelta.toFixed(1)}`;
  return { scoreDelta, previousAbsDeviationSec, currentAbsDeviationSec, targetImprovementSec, durationDeltaSec, trend, summary };
}

export function shouldSuggestRecipeDerivation(entry: BrewLogEntry, deviationThresholdSec = 20): boolean {
  return !isDemoBrewLog(entry) && entry.score >= 9 &&
    Math.abs(entry.durationSec - getLogTargetDurationSec(entry)) >= deviationThresholdSec;
}

function resizePour(step: PourSequenceStep, pour: number, wait: number): PourSequenceStep {
  return { ...step, durationSec: pour + wait, pourDurationSec: pour, waitDurationSec: wait };
}

export function deriveRecipeFromBrewLog(entry: BrewLogEntry, _lang: Language): Recipe {
  const equipment = entry.pourSequence?.equipment ?? normalizeEquipmentKind(entry.methodId, entry.methodLabel);
  const sequence = entry.pourSequence?.steps.length
    ? resolvePourSequence(equipment, entry.pourSequence)
    : cloneSequence(resolvePourSequence(equipment));
  const target = Math.max(15, Math.round(entry.durationSec));
  const id = `derived_${(typeof crypto !== 'undefined' ? crypto.randomUUID?.() : undefined) ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
  let steps = sequence.steps;
  if (steps.length > target) {
    // Every stored step needs at least one second. Keep the extraction steps first.
    const priority = steps.map((step, index) => ({ index, pour: step.stageKind === 'pour_water' }));
    const keep = new Set(priority.sort((a, b) => Number(b.pour) - Number(a.pour))
      .slice(0, target).map(({ index }) => index));
    steps = normalizePourPercentages(steps.filter((_, index) => keep.has(index)));
  }
  const drawdownIndex = steps.reduce((last, step, index) =>
    step.stageKind === 'pour_water' || step.stageKind === 'release' || step.stageKind === 'steep'
      ? index : last, steps.length - 1);
  const drawdown = steps[drawdownIndex];
  const timing = resolveStepPourAndWaitDurations(drawdown);
  const change = target - getSequenceTotalDurationSec({ ...sequence, steps });
  steps = steps.map((step, index) => {
    if (index !== drawdownIndex) return step;
    return step.stageKind === 'pour_water'
      ? resizePour(step, timing.pourDurationSec, Math.max(0, timing.waitDurationSec + change))
      : { ...step, durationSec: Math.max(1, timing.totalDurationSec + change) };
  });
  const total = getSequenceTotalDurationSec({ ...sequence, steps });
  if (total !== target) {
    const timings = steps.map(resolveStepPourAndWaitDurations);
    const durations = allocateStepDurations(timings.map((step) => step.totalDurationSec), target, total);
    steps = steps.map((step, index) => {
      const duration = durations[index];
      if (step.stageKind !== 'pour_water') return { ...step, durationSec: duration };
      const timing = timings[index];
      const pour = Math.max(1, Math.round(duration * timing.pourDurationSec / timing.totalDurationSec));
      return resizePour(step, pour, duration - pour);
    });
  }
  const time = formatTime(entry.durationSec);
  const title = `${entry.coffeeName} · ${time}`;
  const en = TRANSLATIONS.en.dialIn;
  const tr = TRANSLATIONS.tr.dialIn;
  return {
    id, method: entry.methodId, title, titleTr: title,
    tag: en.derivedTag, tagTr: tr.derivedTag,
    desc: en.derivedDescription(time), descTr: tr.derivedDescription(time),
    ratio: entry.ratio, dose: `${entry.coffeeGrams}g / ${entry.waterGrams}g`,
    grind: entry.grind, grindNote: '', time, timeNote: en.actual, timeNoteTr: tr.actual,
    temp: `${entry.tempC}°C`, points: entry.score, saved: true,
    pourSequence: {
      ...sequence, id: `${id}_sequence`, isCustom: true, steps,
      nameEn: title, nameTr: title,
      shortTagEn: en.derivedTag,
      shortTagTr: tr.derivedTag,
    },
  };
}
