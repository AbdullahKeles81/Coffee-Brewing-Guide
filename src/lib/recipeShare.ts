import type {
  BrewEquipmentKind, BrewLogEntry, BrewStageKind, DripperMethod, Language,
  PourSequence, PourSequenceStep, Recipe,
} from '../types/brew.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { localizeGrind } from './baristaGuides.ts';
import { formatTime, normalizeEquipmentKind, parseDosePair } from './brewMath.ts';
import { deriveRecipeFromBrewLog } from './dialInAssistant.ts';
import {
  areSequenceStepsEqual, compileSequenceToMilestones, createDefaultStepForKind,
  deriveRecipeStepMeta, getPresetById, isVesselAddition, POUR_SEQUENCE_PRESETS,
  resolvePourSequence, resolveStepPourAndWaitDurations,
} from './pourSequences.ts';

export type SharedRecipeInput = Pick<Recipe,
  'method' | 'title' | 'tag' | 'desc' | 'ratio' | 'dose' | 'grind' | 'temp' | 'points' |
  'pourSequence' | 'pourSequenceId'
> & {
  equipment?: BrewEquipmentKind;
  methodLabel?: string;
  coffeeName?: string;
  score?: number;
  brewNotes?: string;
};

export type SharedRecipeData = SharedRecipeInput & {
  equipment: BrewEquipmentKind;
  pourSequence: PourSequence;
};

const codes: Record<BrewStageKind, string> = {
  dose_coffee: 'dc', pour_water: 'pw', swirl: 'sw', stir: 'sp', break_crust: 'bc',
  steep: 'st', release: 'rl', plunge: 'pl', add_ice: 'ai', bypass_water: 'bw', serve_cup: 'sc',
};
const stages = new Map(Object.entries(codes).map(([kind, code]) => [code, kind as BrewStageKind]));
const equipmentNames = { v60: 'V60', clever: 'Clever Dripper', frenchpress: 'French Press' };
const maxCodeLength = 65536;
const maxSteps = 100;
const maxSeconds = 3600;
const stepText = ['labelEn', 'labelTr', 'cueEn', 'cueTr'] as const;

function sameInstructions(a: PourSequenceStep, b: PourSequenceStep) {
  return a.stageKind === b.stageKind && stepText.every(key => a[key] === b[key]);
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid recipe share');
}

function clean(value: unknown, limit: number, required = true): string {
  check(typeof value === 'string');
  const result = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim().slice(0, limit).replace(/[\ud800-\udbff]$/, '');
  check(!required || result.length > 0);
  return result;
}

function bounded(value: unknown, min: number, max: number) {
  check(typeof value === 'number' && Number.isFinite(value));
  return Math.max(min, Math.min(max, value));
}

export function resolveShareSequence(input: SharedRecipeInput) {
  const equipment = input.equipment ?? input.pourSequence?.equipment ?? normalizeEquipmentKind(input.method);
  return resolvePourSequence(equipment, input.pourSequence, input.pourSequenceId);
}

// A preset supplies the bilingual labels and cues for unchanged steps, even if
// the sender adjusted their timing. Only exact matches can omit the steps.
function packSequence(sequence: PourSequence) {
  const { equipment, steps } = sequence;
  const presets = POUR_SEQUENCE_PRESETS.filter(p => p.equipment === equipment);
  const preset = presets.find(p => p.steps.length === steps.length &&
    steps.every((step, i) => sameInstructions(step, p.steps[i])));
  if (preset && areSequenceStepsEqual(steps, preset.steps)) return { q: preset.id };

  const s = steps.map((step, i) => {
    const base = preset?.steps[i] ?? createDefaultStepForKind(step.stageKind, equipment, step.targetVessel);
    const timing = resolveStepPourAndWaitDurations(step);
    const row: unknown[] = [codes[step.stageKind], timing.totalDurationSec];
    if (step.stageKind === 'pour_water') row.push(step.waterPct ?? 0, timing.pourDurationSec);
    if (isVesselAddition(step.stageKind)) row.push(step.amountGrams ?? base.amountGrams, step.targetVessel === 'cup' ? 1 : 0);
    if (!sameInstructions(step, base)) {
      // Adding or reordering a step shouldn't embed a whole preset's bilingual cues.
      const source = presets.find(p => p.steps.some(s => sameInstructions(step, s)));
      row.push(source
        ? source.id + ':' + source.steps.findIndex(s => sameInstructions(step, s))
        : stepText.map(key => step[key] === base[key] ? null : step[key]));
    }
    return row;
  });
  return { q: preset?.id, s };
}

function unpackStep(row: unknown, equipment: BrewEquipmentKind, template?: PourSequenceStep) {
  check(Array.isArray(row));
  const kind = stages.get(row[0]);
  check(kind && (!template || template.stageKind === kind));
  const step = template ? { ...template } : createDefaultStepForKind(kind, equipment);
  step.durationSec = Math.round(bounded(row[1], 1, maxSeconds));
  let size = 2;
  if (kind === 'pour_water') {
    step.waterPct = bounded(row[2], 0, 100);
    step.pourDurationSec = Math.round(bounded(row[3], 1, step.durationSec));
    step.waitDurationSec = step.durationSec - step.pourDurationSec;
    size = 4;
  } else if (isVesselAddition(kind)) {
    step.amountGrams = bounded(row[2], 0, 3000);
    check(row[3] === 0 || row[3] === 1);
    step.targetVessel = row[3] === 1 ? 'cup' : 'carafe';
    size = 4;
  }
  check(row.length === size || row.length === size + 1);
  if (row.length > size) {
    const overrides = row[size];
    if (typeof overrides === 'string') {
      const match = /^([\w-]+):(\d+)$/.exec(overrides);
      check(match);
      const source = getPresetById(match[1]);
      const original = source?.steps[Number(match[2])];
      check(source?.equipment === equipment && original?.stageKind === kind);
      for (const key of stepText) step[key] = original[key];
      return step;
    }
    check(Array.isArray(overrides) && overrides.length === stepText.length);
    stepText.forEach((key, i) => {
      if (overrides[i] !== null) step[key] = clean(overrides[i], i < 2 ? 150 : 500, false) || step[key];
    });
  }
  return step;
}

function toBase64Url(binary: string) {
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeSharedRecipePayload(input: SharedRecipeInput): string {
  const sequence = resolveShareSequence(input);
  const json = JSON.stringify({
    v: 1, m: input.method, e: sequence.equipment,
    l: input.method !== sequence.equipment ? input.methodLabel : undefined,
    t: input.title.slice(0, 200), a: input.tag.slice(0, 100) || undefined, d: input.desc.slice(0, 1000) || undefined,
    r: input.ratio, w: input.dose, g: input.grind, c: input.temp, p: input.points,
    b: input.coffeeName, f: input.score, n: input.brewNotes?.slice(0, 1000) || undefined,
    ...packSequence(sequence),
  });
  let binary = '';
  for (const byte of new TextEncoder().encode(json)) binary += String.fromCharCode(byte);
  return 'r1.' + toBase64Url(binary);
}

export function buildRecipeShareUrl(input: SharedRecipeInput, origin?: string): string {
  let base = 'https://brew.kelesa.dev';
  try {
    const url = new URL(origin ?? window.location.origin);
    if (url.protocol === 'https:' || url.protocol === 'http:') base = url.origin;
  } catch { /* Local files and non-browser clients use the public app. */ }
  return base + '/#share=' + encodeSharedRecipePayload(input);
}

export function parseSharedRecipeFromHashOrText(raw: string): SharedRecipeData | null {
  try {
    let code = raw.trim();
    if (/^https?:\/\//i.test(code)) {
      const url = new URL(code);
      check(url.hash.startsWith('#share='));
      code = url.hash;
    }
    code = code.replace(/^#share=/, '');
    check(code.length <= maxCodeLength && /^r1\.[\w-]+$/.test(code));
    const encoded = code.slice(3);
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    check(toBase64Url(binary) === encoded);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const obj: Record<string, unknown> = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    check(obj?.v === 1);
    const equipment = obj.e;
    check(equipment === 'v60' || equipment === 'clever' || equipment === 'frenchpress');
    const method = clean(obj.m, 128);
    check(!Object.hasOwn(equipmentNames, method) || equipment === method);
    const title = clean(obj.t, 200);
    const tag = obj.a === undefined ? '' : clean(obj.a, 100, false);
    const dose = clean(obj.w, 64);
    const pair = parseDosePair(dose);
    check(/^\d+(?:[.,]\d+)?\s*g?\s*[/→:]\s*\d+(?:[.,]\d+)?\s*(?:g|ml)?$/.test(dose) &&
      pair && pair.coffee <= 500 && pair.water <= 10000);
    const ratio = clean(obj.r, 24);
    const ratioValue = Number(ratio.split(':')[1]?.replace(',', '.'));
    check(/^1\s*:\s*\d+(?:[.,]\d+)?$/.test(ratio) && ratioValue > 0 && ratioValue <= 100);
    const temp = clean(obj.c, 100);
    const degrees = temp.match(/\d+/);
    check(!degrees || Number(degrees[0]) <= 100);
    const grind = clean(obj.g, 100);
    check(!Object.hasOwn(Object.prototype, grind.toLowerCase()));
    const preset = obj.q === undefined ? undefined : getPresetById(clean(obj.q, 128));
    check(obj.q === undefined || preset?.equipment === equipment);
    let pourSequence = preset;
    if (obj.s !== undefined) {
      check(Array.isArray(obj.s) && obj.s.length > 0 && obj.s.length <= maxSteps);
      check(!preset || preset.steps.length === obj.s.length);
      pourSequence = {
        id: 'shared', equipment, isCustom: true,
        nameEn: title, nameTr: title, shortTagEn: tag, shortTagTr: tag,
        steps: obj.s.map((row: unknown, i: number) => unpackStep(row, equipment, preset?.steps[i])),
      };
    }
    check(pourSequence);
    return {
      method, equipment, title, tag, dose, ratio, temp, pourSequence,
      desc: obj.d === undefined ? '' : clean(obj.d, 1000, false),
      grind, points: bounded(obj.p, 1, 10),
      methodLabel: obj.l === undefined ? equipmentNames[equipment] : clean(obj.l, 200),
      coffeeName: obj.b === undefined ? undefined : clean(obj.b, 200),
      score: obj.f === undefined ? undefined : bounded(obj.f, 1, 10),
      brewNotes: obj.n === undefined ? undefined : clean(obj.n, 1000, false),
    };
  } catch {
    return null;
  }
}

export function recipeFromBrewLog(entry: BrewLogEntry, drippers: DripperMethod[], lang: Language): SharedRecipeInput {
  const dripper = drippers.find(d => d.id === entry.methodId);
  const equipment = entry.pourSequence?.equipment ?? normalizeEquipmentKind(entry.methodId, dripper?.type ?? entry.methodLabel);
  const namedPreset = POUR_SEQUENCE_PRESETS.find(p => p.equipment === equipment &&
    (p.nameEn === entry.pourSequenceName || p.nameTr === entry.pourSequenceNameTr));
  const pourSequence = resolvePourSequence(equipment, entry.pourSequence, namedPreset?.id);
  const recipe = deriveRecipeFromBrewLog({ ...entry, pourSequence }, lang);
  return {
    ...recipe, equipment, methodLabel: dripper?.name || entry.methodLabel,
    tag: TRANSLATIONS[lang].sharing.fromLog, desc: '',
    coffeeName: entry.coffeeName, score: entry.score,
    brewNotes: lang === 'tr' && entry.notesTr ? entry.notesTr : entry.notes,
  };
}

export function sharedMethodId(data: SharedRecipeData, drippers: DripperMethod[]) {
  const compatible = drippers.filter(d => d.id.trim() && d.id.length <= 128 &&
    normalizeEquipmentKind(d.id, d.type) === data.equipment);
  return (compatible.find(d => d.id === data.method) ??
    compatible.find(d => d.name === data.methodLabel) ??
    compatible.find(d => d.id === data.equipment) ?? compatible[0])?.id ?? data.equipment;
}

export function materializeSharedRecipe(data: SharedRecipeData, existingDrippers: DripperMethod[], lang: Language): Recipe {
  const id = `r_shared_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const meta = deriveRecipeStepMeta(data.pourSequence);
  return {
    id, method: sharedMethodId(data, existingDrippers), title: clean(data.title, 200),
    tag: data.tag || TRANSLATIONS[lang].sharing.sharedRecipe, desc: data.desc || data.brewNotes || '',
    ratio: data.ratio, dose: data.dose, grind: data.grind, grindNote: '', temp: data.temp,
    points: Number.isFinite(data.points) ? bounded(data.points, 1, 10) : 9, saved: true,
    time: meta.timeLabel, timeNote: meta.shortTagEn, timeNoteTr: meta.shortTagTr,
    pourSequence: data.pourSequence.isCustom ? { ...data.pourSequence, id: id + '_sequence' } : data.pourSequence,
    pourSequenceId: data.pourSequence.isCustom ? undefined : data.pourSequence.id,
  };
}

export function shareTimeline(input: SharedRecipeInput, lang: Language) {
  const pair = parseDosePair(input.dose);
  const steps = compileSequenceToMilestones(resolveShareSequence(input), pair?.coffee ?? 20, pair?.water ?? 300);
  const t = TRANSLATIONS[lang].sharing;
  return steps.map(step => {
    const label = (lang === 'tr' ? step.titleTr : step.title).replace(/^[^:]+: /, '');
    const detail = step.stageKind === 'pour_water'
      ? ` · ${step.pourAmountGrams}g / ${step.pourDurationSec}s` +
        (step.waitDurationSec ? ` · ${t.wait} ${step.waitDurationSec}s` : '')
      : ` · ${step.endSec - step.startSec}s`;
    return formatTime(step.startSec) + '  ' + label + detail;
  });
}

export function formatRecipeShareText(input: SharedRecipeInput, shareUrl: string, lang: Language): string {
  const t = TRANSLATIONS[lang];
  const sequence = resolveShareSequence(input);
  return [
    input.title,
    `${t.brewerLabel}: ${input.methodLabel || equipmentNames[sequence.equipment]} · ${deriveRecipeStepMeta(sequence).timeLabel}`,
    `${t.ratioLabel}: ${input.ratio} · ${t.doseWaterLabel}: ${input.dose}`,
    `${t.grind}: ${localizeGrind(input.grind, lang)} · ${t.tempLabel}: ${input.temp}`,
    '', ...shareTimeline(input, lang), '', shareUrl,
  ].join('\n');
}
