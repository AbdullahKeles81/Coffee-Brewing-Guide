import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { INITIAL_LOGS } from '../data/initialData.ts';
import type { BrewLogEntry, Language } from '../types/brew.ts';
import { createSessionConfig, parseDurationToSeconds } from './brewMath.ts';
import {
  analyzeBrewDelta, buildPreBrewPrompt, deriveRecipeFromBrewLog, findLatestRealLogForBrew,
  buildPreviousLogIndex, findPreviousRealLogForEntry, getLogTargetDurationSec, isDemoBrewLog,
  requiresManualDrawdownCheck, shouldSuggestRecipeDerivation,
} from './dialInAssistant.ts';
import { getDefaultSequenceForEquipment, getSequenceTotalDurationSec } from './pourSequences.ts';

const makeLog = (overrides: Partial<BrewLogEntry> = {}): BrewLogEntry => ({
  id: 'real', score: 8.2, coffeeName: 'Example Coffee', methodId: 'v60', methodLabel: 'V60',
  dateLabel: '', durationSec: 180, durationLabel: '03:00', targetDurationSec: 180,
  coffeeGrams: 15, waterGrams: 250, tempC: 93, tds: '', notes: '', grind: 'Medium',
  ratio: '1:16.7', ...overrides,
});

test('demo logs and flagged copies are excluded, including legacy built-in IDs', () => {
  assert.deepEqual(INITIAL_LOGS.map(({ isDemo, targetDurationSec }) => [isDemo, targetDurationSec]),
    [[true, 180], [true, 180], [true, 240]]);
  const real = makeLog({ score: 9, durationSec: 215 });
  const demos = INITIAL_LOGS.map(({ id }) => makeLog({ ...real, id }));
  demos.push(makeLog({ ...real, id: 'imported-demo', isDemo: true }));
  for (const demo of demos) {
    assert.equal(isDemoBrewLog(demo), true);
    assert.equal(findPreviousRealLogForEntry([demo, real], demo), null);
    assert.equal(analyzeBrewDelta(demo, real, 'tr'), null);
    assert.equal(analyzeBrewDelta(real, demo, 'en'), null);
    assert.equal(shouldSuggestRecipeDerivation(demo), false);
  }
  assert.equal(findLatestRealLogForBrew(demos, real.coffeeName, real.methodId), null);
  assert.equal(findLatestRealLogForBrew([...demos, real], ' example COFFEE ', 'v60'), real);
});

test('V60 and Clever require manual confirmation, French Press finishes on time', () => {
  assert.equal(requiresManualDrawdownCheck('v60'), true);
  assert.equal(requiresManualDrawdownCheck('clever'), true);
  assert.equal(requiresManualDrawdownCheck('frenchpress'), false);
});

test('manual journal timing accepts brews under a minute', () => {
  assert.equal(parseDurationToSeconds('00:27', 1), 27);
  assert.equal(parseDurationToSeconds('00:00', 1), 1);
  assert.equal(parseDurationToSeconds('00:27'), 60);
});

test('replay preserves the stored target, with sequence and actual fallbacks for legacy logs', () => {
  const sequence = getDefaultSequenceForEquipment('v60');
  const entry = makeLog({ durationSec: 260, targetDurationSec: 177, pourSequence: sequence });
  const replay = createSessionConfig({
    title: 'Replay', subtitle: entry.coffeeName, methodId: entry.methodId, methodLabel: entry.methodLabel,
    coffeeGrams: entry.coffeeGrams, waterGrams: entry.waterGrams, tempC: entry.tempC,
    grindLabel: entry.grind, grindDetail: '', roastName: entry.coffeeName,
    targetDurationSec: getLogTargetDurationSec(entry), pourSequence: sequence, lang: 'en',
  });
  assert.equal(replay.targetDurationSec, 177);
  assert.equal(replay.milestones.at(-1)?.endSec, 177);
  for (const targetDurationSec of [undefined, 0, -5, NaN, Infinity]) {
    assert.equal(getLogTargetDurationSec({ ...entry, targetDurationSec }), getSequenceTotalDurationSec(sequence));
  }
  assert.equal(getLogTargetDurationSec({ ...entry, targetDurationSec: undefined, pourSequence: undefined }), 260);
});

test('log lookup uses timestamps and falls back to journal order for undated logs', () => {
  const dated = (id: string, day: string) => makeLog({ id, brewedAt: `2026-11-${day}T07:00:00Z` });
  const oldest = dated('oldest', '01');
  const previous = dated('previous', '03');
  const equal = dated('equal', '05');
  const entry = dated('current', '05');
  const newer = dated('newer', '06');
  const differentCoffee = { ...newer, id: 'coffee', coffeeName: 'Another Coffee' };
  const differentMethod = { ...newer, id: 'method', methodId: 'clever' };
  const logs = [oldest, entry, equal, newer, differentCoffee, differentMethod, previous];
  assert.equal(findLatestRealLogForBrew(logs, entry.coffeeName, entry.methodId), newer);
  assert.equal(findLatestRealLogForBrew(logs, entry.coffeeName, entry.methodId, newer.id), entry);
  assert.equal(findPreviousRealLogForEntry(logs, entry), previous);
  assert.equal(findPreviousRealLogForEntry(logs, oldest), null);
  const legacy = makeLog({ id: 'legacy' });
  assert.equal(findPreviousRealLogForEntry([entry, legacy, previous], entry), legacy);
  assert.equal(findPreviousRealLogForEntry([legacy, entry], entry), null);
});

const promptCases: {
  overrides: Partial<BrewLogEntry>; en: RegExp; tr: RegExp; tone?: 'positive' | 'adjust' | 'neutral';
}[] = [
  { overrides: { durationSec: 225 }, en: /\+45s slow drawdown.*slightly coarser/, tr: /\+45 sn yavaş süzülme.*kalınlaştır/ },
  { overrides: { durationSec: 155 }, en: /-25s fast drawdown.*slightly finer/, tr: /-25 sn hızlı süzülme.*incelt/ },
  { overrides: { durationSec: 165, tasteTag: 'sour' }, en: /slightly finer.*hotter water/, tr: /incelt.*sıcak su/ },
  { overrides: { durationSec: 195, tasteTag: 'bitter' }, en: /slightly coarser.*gentler extraction/i, tr: /kalınlaştır.*hafif bir ekstraksiyon/i },
  { overrides: { tasteTag: 'sour' }, en: /slightly finer/, tr: /incelt/ },
  { overrides: { tasteTag: 'bitter' }, en: /slightly coarser/, tr: /kalınlaştır/ },
  { overrides: { strengthTag: 'weak' }, en: /less water/, tr: /daha az su/ },
  { overrides: { strengthTag: 'strong' }, en: /more water/, tr: /daha fazla su/ },
  { overrides: { score: 9, durationSec: 199 }, en: /Keep your current setup/, tr: /Mevcut ayarlarla/, tone: 'positive' },
  { overrides: { score: 9, durationSec: 200 }, en: /9\+.*save its timing/, tr: /9\+.*reçete/, tone: 'positive' },
  { overrides: { durationSec: 194 }, en: /Repeat your setup/, tr: /Aynı ayarlarla/, tone: 'neutral' },
];

for (const lang of ['en', 'tr'] as const satisfies Language[]) {
  test(`pre-brew prompts cover timing, taste, strength and great brews in ${lang}`, () => {
    for (const { overrides, tone, ...localized } of promptCases) {
      const entry = makeLog(overrides);
      const prompt = buildPreBrewPrompt(entry, 240, lang);
      assert.match(prompt.advice, localized[lang]);
      assert.equal(prompt.tone, tone ?? 'adjust');
      assert.equal(prompt.lastScore, entry.score);
      assert.equal(prompt.tasteTag, entry.tasteTag);
      assert.equal(prompt.strengthTag, entry.strengthTag);
      assert.equal(prompt.deviationSec, entry.durationSec - 180);
    }
    const legacy = buildPreBrewPrompt(makeLog({ targetDurationSec: undefined, durationSec: 205 }), 220, lang);
    assert.equal(legacy.deviationSec, -15);
    assert.equal(legacy.badgeText, lang === 'en' ? '-15s' : '-15 sn');
  });
}

test('delta uses both original targets, rounds score changes and reports all timing trends', () => {
  const previous = makeLog({ durationSec: 210, score: 8.15 });
  const current = makeLog({ durationSec: 168, score: 8.76 });
  assert.equal(analyzeBrewDelta(current, null, 'en'), null);
  assert.deepEqual(analyzeBrewDelta(current, previous, 'en'), {
    scoreDelta: 0.6, previousAbsDeviationSec: 30, currentAbsDeviationSec: 12, targetImprovementSec: 18,
    durationDeltaSec: -42, trend: 'closer', summary: '18s closer to target · Score +0.6',
  });
  assert.equal(analyzeBrewDelta(current, previous, 'tr')?.summary, 'Hedef süreye 18 sn daha yaklaştın · Puan +0.6');
  const further = analyzeBrewDelta(makeLog({ durationSec: 210, targetDurationSec: 175, score: 7.8 }), previous, 'en');
  assert.equal(further?.trend, 'further');
  assert.equal(further?.durationDeltaSec, 0);
  assert.equal(further?.summary, '5s further from target · Score -0.4');
  const steady = analyzeBrewDelta(makeLog({ durationSec: 150, score: 8.15 }), previous, 'tr');
  assert.equal(steady?.trend, 'steady');
  assert.equal(steady?.summary, 'Hedef süreye uzaklık aynı · Puan 0.0');
});

test('recipe suggestions require 9+ and at least 20 seconds of deviation in either direction', () => {
  for (const seconds of [-21, -20, -19, 0, 19, 20, 21]) {
    const entry = makeLog({ score: 9, durationSec: 180 + seconds });
    assert.equal(shouldSuggestRecipeDerivation(entry), Math.abs(seconds) >= 20);
    assert.equal(shouldSuggestRecipeDerivation({ ...entry, score: 8.9 }), false);
    assert.equal(shouldSuggestRecipeDerivation(entry, 15), Math.abs(seconds) >= 15);
  }
  assert.equal(shouldSuggestRecipeDerivation(makeLog({ score: 10, durationSec: 250, targetDurationSec: undefined })), false);
});

test('V60 derivation adds or trims final wait while preserving the pour rhythm and source', () => {
  const sequence = getDefaultSequenceForEquipment('v60');
  const original = structuredClone(sequence);
  const last = sequence.steps.at(-1)!;
  const baseDuration = getSequenceTotalDurationSec(sequence);
  const entry = makeLog({ score: 9.4, pourSequence: sequence, durationSec: baseDuration + 37 });
  const extended = deriveRecipeFromBrewLog(entry, 'en');
  const trimmed = deriveRecipeFromBrewLog({ ...entry, durationSec: baseDuration - 20 }, 'tr');
  const scaled = deriveRecipeFromBrewLog({ ...entry, durationSec: 22 }, 'en');
  assert.equal(extended.pourSequence?.isCustom, true);
  assert.notEqual(extended.id, trimmed.id);
  assert.notEqual(extended.pourSequence?.id, sequence.id);
  assert.deepEqual(extended.pourSequence?.steps.slice(0, -1), sequence.steps.slice(0, -1));
  assert.equal(extended.pourSequence?.steps.at(-1)?.pourDurationSec, last.pourDurationSec);
  assert.equal(extended.pourSequence?.steps.at(-1)?.waitDurationSec, last.waitDurationSec! + 37);
  assert.equal(trimmed.pourSequence?.steps.at(-1)?.waitDurationSec, last.waitDurationSec! - 20);
  assert.equal(getSequenceTotalDurationSec(extended.pourSequence!), baseDuration + 37);
  assert.equal(getSequenceTotalDurationSec(trimmed.pourSequence!), baseDuration - 20);
  assert.equal(getSequenceTotalDurationSec(scaled.pourSequence!), 22);
  assert.equal(scaled.pourSequence?.steps.at(-1)?.waitDurationSec, 0);
  assert.equal(extended.dose, '15g / 250g');
  assert.equal(extended.points, 9.4);
  assert.equal(extended.saved, true);
  assert.match(trimmed.descTr ?? '', /demlemenin/);
  assert.deepEqual(sequence, original);
});

test('Clever and French Press adjust release or steep before scaling other steps', () => {
  for (const [equipment, stage] of [['clever', 'release'], ['frenchpress', 'steep']] as const) {
    const sequence = getDefaultSequenceForEquipment(equipment);
    const originalStage = sequence.steps.find((step) => step.stageKind === stage)!;
    const base = getSequenceTotalDurationSec(sequence);
    for (const [actual, expected] of [[base + 22, base + 22], [base - 20, base - 20], [20, 20], [1, 15]]) {
      const recipe = deriveRecipeFromBrewLog(makeLog({ methodId: equipment, durationSec: actual }), 'tr');
      const adjusted = recipe.pourSequence!;
      assert.equal(adjusted.equipment, equipment);
      assert.equal(getSequenceTotalDurationSec(adjusted), expected);
      assert.deepEqual(adjusted.steps.map((step) => step.stageKind), sequence.steps.map((step) => step.stageKind));
      if (actual >= base - 20) {
        assert.equal(adjusted.steps.find((step) => step.id === originalStage.id)?.durationSec,
          originalStage.durationSec + actual - base);
      }
    }
  }
});

test('a heavily shortened custom sequence still has the exact representable total', () => {
  const base = getDefaultSequenceForEquipment('v60');
  const pour = base.steps.find((step) => step.stageKind === 'pour_water')!;
  const steps = Array.from({ length: 19 }, (_, index) => ({ ...pour, id: String(index) }));
  const entry = makeLog({ durationSec: 3, pourSequence: { ...base, steps } });
  const recipe = deriveRecipeFromBrewLog(entry, 'en');
  assert.equal(getSequenceTotalDurationSec(recipe.pourSequence!), 15);
  const waterPct = recipe.pourSequence!.steps.reduce((sum, step) => sum + (step.waterPct ?? 0), 0);
  assert.ok(Math.abs(waterPct - 100) < 0.001);
});

test('indexed history matches legacy comparisons with ties, invalid dates, demo rows and mixed methods', () => {
  const logs = Array.from({ length: 120 }, (_, i) => makeLog({
    id: String(i), isDemo: i % 13 === 0, methodId: i % 3 ? 'v60' : 'clever',
    coffeeName: i % 7 === 0 ? 'Other' : i % 2 ? ' Example COFFEE ' : 'example coffee',
    brewedAt: i % 5 ? new Date((i * 11 % 17) * 1000).toISOString() : i % 2 ? undefined : 'invalid',
  }));
  const parse = vi.spyOn(Date, 'parse');
  const index = buildPreviousLogIndex(logs);
  const calls = parse.mock.calls.length;
  parse.mockRestore();
  assert.equal(calls, logs.filter(log => !log.isDemo).length);
  for (const log of logs) assert.equal(index.get(log.id), findPreviousRealLogForEntry(logs, log));
});
