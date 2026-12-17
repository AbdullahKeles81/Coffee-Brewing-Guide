import { isValidPhotoUrl, MAX_BODY_BYTES, validateSyncPayload } from '../../worker/validation.ts';
import { DESIGN_ASSETS, migrateLegacyAssetUrl } from '../data/assets.ts';
import { INITIAL_DRIPPERS, INITIAL_ROASTS } from '../data/initialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type {
  BrewLogEntry, DripperMethod, Language, PourSequence, Recipe, RoastProfile,
} from '../types/brew.ts';
import { canonicalTimestamp, mergeAchievementStates, normalizeAchievementState } from './achievements.ts';
import { isLegacyRelativeDateLabel, resolveBrewLogDates } from './brewMath.ts';
import {
  emptyPendingDeletes, splitSyncPayload, type CloudPourSequenceMap, type CloudVaultSnapshot,
} from './cloudSync.ts';
import { migrateLegacyBrewData } from './recipeMigration.ts';

export const MAX_BACKUP_BYTES = 5_000_000;
export const collections = ['roasts', 'drippers', 'recipes', 'logs'] as const;
export type Collection = typeof collections[number];
type Row = CloudVaultSnapshot[Collection][number];
type RecordData = Record<string, unknown>;
const encoder = new TextEncoder();

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('invalid_backup_format');
}

function record(value: unknown): RecordData {
  requireValid(value && typeof value === 'object' && !Array.isArray(value));
  return value as RecordData;
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function id(value: unknown) {
  const key = text(value);
  // Truncating an ID could overwrite an unrelated item.
  requireValid(key.trim() && key.length <= 128);
  return key;
}

function name(value: unknown) {
  const label = text(value).slice(0, 200);
  requireValid(label.trim());
  return label;
}

function numeric(value: unknown, fallback = 0) {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function photo(value: unknown) {
  const url = migrateLegacyAssetUrl(text(value));
  return url && isValidPhotoUrl(url) ? url : undefined;
}

function notes(value: unknown) {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function strings<K extends string>(obj: RecordData, keys: K[]) {
  return Object.fromEntries(keys.map(k => [k, text(obj[k])])) as Record<K, string>;
}

function optionalStrings<K extends string>(obj: RecordData, keys: K[]) {
  return Object.fromEntries(keys.filter(k => typeof obj[k] === 'string').map(k => [k, obj[k]])) as Partial<Record<K, string>>;
}

function sequence(value: unknown, equipment?: string): PourSequence | undefined {
  if (value == null) return;
  const seq = record(value);
  const kind = equipment ?? seq.equipment;
  requireValid(kind === 'v60' || kind === 'clever' || kind === 'frenchpress');
  requireValid(Array.isArray(seq.steps));
  const steps = seq.steps.map(raw => {
    const step = record(raw);
    const stage = step.stageKind;
    requireValid(stage === 'dose_coffee' || stage === 'pour_water' || stage === 'swirl' || stage === 'stir' ||
      stage === 'break_crust' || stage === 'steep' || stage === 'release' || stage === 'plunge' ||
      stage === 'add_ice' || stage === 'bypass_water' || stage === 'serve_cup');
    const vessel = step.targetVessel;
    requireValid(vessel === undefined || vessel === 'carafe' || vessel === 'cup');
    const result: PourSequence['steps'][number] = {
      id: id(step.id), stageKind: stage, targetVessel: vessel,
      ...strings(step, ['labelEn', 'labelTr', 'cueEn', 'cueTr']),
      durationSec: numeric(step.durationSec),
    };
    for (const key of ['pourDurationSec', 'waitDurationSec', 'waterPct', 'amountGrams'] as const) {
      if (step[key] != null) result[key] = numeric(step[key]);
    }
    return result;
  });
  return {
    id: id(seq.id), equipment: kind, steps,
    ...strings(seq, ['nameEn', 'nameTr', 'shortTagEn', 'shortTagTr']),
    isCustom: typeof seq.isCustom === 'boolean' ? seq.isCustom : undefined,
  };
}

function roast(r: RecordData): RoastProfile {
  return {
    id: id(r.id), name: name(r.name), photoUrl: photo(r.photoUrl) ?? DESIGN_ASSETS.beansCupping,
    ...strings(r, ['originNote', 'process', 'varietal', 'roastLevel']),
    ...optionalStrings(r, ['originNoteTr', 'roastDate']),
    restedDays: numeric(r.restedDays), tastingNotes: notes(r.tastingNotes),
    tastingNotesTr: Array.isArray(r.tastingNotesTr) ? notes(r.tastingNotesTr) : undefined,
  };
}

function dripper(r: RecordData): DripperMethod {
  const grind = r.grind;
  return {
    id: id(r.id), name: name(r.name), photoUrl: photo(r.photoUrl),
    ...strings(r, ['type', 'description', 'ratioNote', 'tempNote', 'grindNote', 'flowTitle', 'flowNote', 'iconName']),
    ...optionalStrings(r, ['descriptionTr', 'ratioNoteTr', 'flowTitleTr', 'flowNoteTr']),
    ratioVal: numeric(r.ratioVal, 15), tempC: numeric(r.tempC, 93),
    baseWaterMl: numeric(r.baseWaterMl, 300), targetDurationSec: numeric(r.targetDurationSec, 180),
    grind: grind === 'Fine' || grind === 'Med-Fine' || grind === 'Med-Coarse' || grind === 'Coarse' ? grind : 'Medium',
    isCustom: typeof r.isCustom === 'boolean' ? r.isCustom : undefined,
  };
}

function recipe(r: RecordData): Recipe {
  return {
    id: id(r.id), method: id(r.method), title: name(r.title), points: numeric(r.points), saved: r.saved === true,
    ...strings(r, ['tag', 'desc', 'ratio', 'dose', 'grind', 'grindNote', 'time', 'timeNote', 'temp']),
    ...optionalStrings(r, ['tagTr', 'titleTr', 'descTr', 'timeNoteTr', 'tempTr', 'pourSequenceId']),
    pourSequence: sequence(r.pourSequence),
  };
}

function log(r: RecordData, now: Date): BrewLogEntry {
  const key = id(r.id);
  const brewedAt = canonicalTimestamp(r.brewedAt);
  const dateLabel = text(r.dateLabel);
  const dateLabelTr = text(r.dateLabelTr) || undefined;
  const resolved = resolveBrewLogDates({ id: key, brewedAt, dateLabel, dateLabelTr }, now);
  const legacy = !brewedAt || !dateLabel || isLegacyRelativeDateLabel(dateLabel) || isLegacyRelativeDateLabel(dateLabelTr);
  return {
    id: key, coffeeName: name(r.coffeeName), methodId: id(r.methodId),
    ...strings(r, ['methodLabel', 'durationLabel', 'tds', 'notes', 'grind', 'ratio']),
    ...optionalStrings(r, ['notesTr', 'pourSequenceName', 'pourSequenceNameTr']),
    brewedAt: resolved.brewedAt, dateLabel: legacy ? resolved.dateTimeLabel : dateLabel,
    dateLabelTr: legacy ? resolved.dateTimeLabel : dateLabelTr,
    durationSec: numeric(r.durationSec), score: numeric(r.score),
    coffeeGrams: numeric(r.coffeeGrams), waterGrams: numeric(r.waterGrams), tempC: numeric(r.tempC),
    targetDurationSec: r.targetDurationSec == null ? undefined : numeric(r.targetDurationSec),
    finalWaterGrams: r.finalWaterGrams == null ? undefined : numeric(r.finalWaterGrams),
    isDemo: typeof r.isDemo === 'boolean' ? r.isDemo : undefined,
    tasteTag: r.tasteTag === 'sour' || r.tasteTag === 'balanced' || r.tasteTag === 'bitter' ? r.tasteTag : undefined,
    strengthTag: r.strengthTag === 'weak' || r.strengthTag === 'ideal' || r.strengthTag === 'strong' ? r.strengthTag : undefined,
    pourSequence: sequence(r.pourSequence),
  };
}

function rows<T extends Row>(raw: unknown, normalize: (item: RecordData) => T): T[] {
  requireValid(Array.isArray(raw));
  const unique = new Map<string, T>();
  for (const value of raw) {
    const row = normalize(record(value));
    unique.set(row.id, row);
  }
  return [...unique.values()];
}

export function parseBackupJsonFile(rawText: string): CloudVaultSnapshot {
  if (rawText.length > MAX_BACKUP_BYTES || encoder.encode(rawText).length > MAX_BACKUP_BYTES) {
    throw new Error('file_too_large');
  }
  let raw: unknown;
  try { raw = JSON.parse(rawText); } catch { throw new Error('invalid_json'); }
  const obj = record(raw);
  requireValid(obj.app === undefined || obj.app === 'Drip & Ratio');
  const prefs = record(obj.prefs ?? {});
  const now = new Date(canonicalTimestamp(obj.exportedAt) ?? Date.now());
  const roasts = rows(obj.roasts, roast);
  const drippers = rows(obj.drippers, dripper);
  const logs = rows(obj.logs, row => log(row, now));
  const legacyPourSequences: CloudPourSequenceMap = {};
  for (const [key, value] of Object.entries(record(obj.pourSequences ?? {}))) {
    requireValid(key === 'v60' || key === 'clever' || key === 'frenchpress');
    legacyPourSequences[key] = sequence(value, key);
  }
  const selectedRecipeByMethod = Object.fromEntries(Object.entries(record(prefs.selectedRecipes ?? {}))
    .filter(([k, v]) => k.trim() && k.length <= 128 && text(v).trim() && text(v).length <= 128)
    .slice(0, 50).map(([k, v]) => [k, text(v)]));
  const migrated = migrateLegacyBrewData({
    recipes: rows(obj.recipes, recipe), drippers, legacyPourSequences, selectedRecipeByMethod,
  });
  const recipes = migrated.recipes.map(r => ({ ...r, title: name(r.title) }));
  const achievements = normalizeAchievementState(obj.achievements);
  if (!roasts.length && !drippers.length && !recipes.length && !logs.length &&
      JSON.stringify(achievements) === JSON.stringify(normalizeAchievementState(null))) {
    throw new Error('empty_backup');
  }
  const snapshot: CloudVaultSnapshot = {
    roasts, drippers, recipes, logs, achievements,
    prefs: {
      lang: prefs.lang === 'tr' ? 'tr' : 'en', tempUnit: prefs.tempUnit === 'F' ? 'F' : 'C',
      activeRoastId: text(prefs.activeRoastId).slice(0, 128) || roasts[0]?.id || '',
      activeDripperId: text(prefs.activeDripperId).trim().slice(0, 128) || drippers[0]?.id || 'v60',
      selectedRecipes: migrated.selectedRecipeByMethod,
    },
  };
  // Large collections can span several requests. A single row still has to fit.
  for (const chunk of splitSyncPayload(snapshot)) {
    requireValid(encoder.encode(JSON.stringify(chunk)).length <= MAX_BODY_BYTES && validateSyncPayload(chunk).ok);
  }
  return snapshot;
}

export interface FieldChange { field: string; before: string; after: string }

function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]]));
  });
}

function display(key: string, value: unknown, lang: Language, source: CloudVaultSnapshot): string {
  const t = TRANSLATIONS[lang].backupImport;
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? t.yes : t.no;
  if (Array.isArray(value)) return value.join(', ') || '—';
  if (key === 'photoUrl') return String(value).startsWith('data:') ? t.uploaded : String(value).split('/').pop()!;
  if (key === 'pourSequence') {
    const seq = value as PourSequence;
    const title = lang === 'tr' ? seq.nameTr : seq.nameEn;
    const steps = seq.steps.map(step => {
      const timing = step.pourDurationSec != null && step.waitDurationSec != null
        ? step.pourDurationSec + 's + ' + step.waitDurationSec + 's'
        : step.durationSec + 's';
      const amount = step.amountGrams == null ? '' : step.amountGrams + ' g';
      const percentage = step.waterPct == null ? '' : step.waterPct + '%';
      return [lang === 'tr' ? step.labelTr : step.labelEn, timing, amount, percentage].filter(Boolean).join(' ');
    });
    return [title, seq.steps.length + ' ' + t.steps, ...steps].filter(Boolean).join(' · ');
  }
  if (key === 'lang') return value === 'tr' ? 'Türkçe' : 'English';
  if (key === 'activeRoastId') return source.roasts.find(r => r.id === value)?.name ?? String(value);
  if (['activeDripperId', 'method', 'methodId'].includes(key)) return source.drippers.find(d => d.id === value)?.name ?? String(value);
  if (key === 'selectedRecipes') {
    return Object.entries(value as Record<string, string>).map(([method, recipeId]) =>
      [display('method', method, lang, source), source.recipes.find(r => r.id === recipeId)?.title ?? recipeId].join(' · ')
    ).join(', ') || '—';
  }
  if (key === 'tasteTag' || key === 'strengthTag') {
    const tags = TRANSLATIONS[lang].dialIn.tags;
    return tags[value as keyof typeof tags] ?? String(value);
  }
  const units: Record<string, string> = {
    tempC: ' °C', durationSec: ' s', targetDurationSec: ' s', baseWaterMl: ' ml',
    coffeeGrams: ' g', waterGrams: ' g', finalWaterGrams: ' g',
  };
  return String(value) + (units[key] ?? '');
}

function changes(before: object, after: object, lang: Language, current: CloudVaultSnapshot, incoming: CloudVaultSnapshot) {
  const t = TRANSLATIONS[lang].backupImport;
  const aliases: Record<string, string> = {
    ratioVal: 'ratio', tempC: 'temp', description: 'desc', methodId: 'method',
  };
  const result: FieldChange[] = [];
  const from = before as RecordData;
  const to = after as RecordData;
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const a = from[key];
    const b = to[key];
    if (a === b || canonical(a) === canonical(b)) continue;
    const base = key.replace(/Tr$/, '');
    const label = t.fields[(aliases[base] ?? base) as keyof typeof t.fields] ?? base;
    const left = display(key, a, lang, current);
    const right = display(key, b, lang, incoming);
    result.push({
      field: label + (key === base ? '' : ' (TR)'), before: left,
      after: right === left ? right + ' · ' + t.changed : right,
    });
  }
  return result;
}

export function computeBackupDiff(current: CloudVaultSnapshot, incoming: CloudVaultSnapshot, lang: Language) {
  const summary = { added: 0, modified: 0, unchanged: 0, onlyInCurrent: 0 };
  function compare<T extends Row>(existing: T[], incomingRows: T[]) {
    const remaining = new Map(existing.map(row => [row.id, row]));
    const added: T[] = [];
    const modified: Array<{ item: T; changes: FieldChange[] }> = [];
    let unchangedCount = 0;
    for (const item of incomingRows) {
      const previous = remaining.get(item.id);
      remaining.delete(item.id);
      if (!previous) added.push(item);
      else {
        const fields = changes(previous, item, lang, current, incoming);
        if (fields.length) modified.push({ item, changes: fields });
        else unchangedCount++;
      }
    }
    summary.added += added.length;
    summary.modified += modified.length;
    summary.unchanged += unchangedCount;
    summary.onlyInCurrent += remaining.size;
    return { added, modified, unchangedCount, onlyInCurrent: [...remaining.values()] };
  }
  const groups = {
    roasts: compare(current.roasts, incoming.roasts),
    drippers: compare(current.drippers, incoming.drippers),
    recipes: compare(current.recipes, incoming.recipes),
    logs: compare(current.logs, incoming.logs),
  };
  const prefs = changes(
    { ...current.prefs, selectedRecipes: current.prefs.selectedRecipes ?? {} },
    { ...incoming.prefs, selectedRecipes: incoming.prefs.selectedRecipes ?? {} },
    lang, current, incoming,
  );
  const local = normalizeAchievementState(current.achievements);
  const imported = normalizeAchievementState(incoming.achievements);
  const baseline = mergeAchievementStates(local).state;
  const merged = mergeAchievementStates(local, imported).state;
  const hasNewProgress = Object.keys(imported.unlocked).some(key => !Object.hasOwn(local.unlocked, key)) ||
    canonical(merged.counters) !== canonical(baseline.counters);
  return {
    ...groups, prefs, achievements: { hasNewProgress }, summary,
    hasAnyDifferences: !!(summary.added || summary.modified || summary.onlyInCurrent || prefs.length || hasNewProgress),
  };
}

export type BackupDiff = ReturnType<typeof computeBackupDiff>;
export type ImportSelection = Record<Collection, Set<string>> & {
  applyPrefs: boolean;
  mergeAchievements: boolean;
  replaceMissingItems: boolean;
};

export function createDefaultImportSelection(diff: BackupDiff): ImportSelection {
  return {
    roasts: new Set(diff.roasts.added.map(item => item.id)),
    drippers: new Set(diff.drippers.added.map(item => item.id)),
    recipes: new Set(diff.recipes.added.map(item => item.id)),
    logs: new Set(diff.logs.added.map(item => item.id)),
    applyPrefs: false, mergeAchievements: diff.achievements.hasNewProgress, replaceMissingItems: false,
  };
}

export function applyBackupImportSelection(
  current: CloudVaultSnapshot, incoming: CloudVaultSnapshot, selection: ImportSelection,
) {
  const importedIds = emptyPendingDeletes();
  const stats = { added: 0, updated: 0, removed: 0, settings: Number(selection.applyPrefs) + Number(selection.mergeAchievements) };
  function merge<T extends Row>(key: Collection, existing: T[], candidates: T[], fallback?: T) {
    const prior = new Map(existing.map(row => [row.id, row]));
    const result = new Map(selection.replaceMissingItems ? [] : prior);
    for (const row of candidates) {
      if (!selection.replaceMissingItems && !selection[key].has(row.id)) continue;
      const old = prior.get(row.id);
      // Identical rows have no checkbox and always survive a full restore.
      if (old && canonical(old) === canonical(row)) {
        result.set(row.id, old);
      } else if (selection[key].has(row.id)) {
        result.set(row.id, row);
        importedIds[key].push(row.id);
        if (old) stats.updated++;
        else stats.added++;
      }
    }
    if (fallback && !result.size) {
      const first = existing[0] ?? fallback;
      result.set(first.id, first);
    }
    stats.removed += existing.filter(item => !result.has(item.id)).length;
    return [...result.values()];
  }
  const roasts = merge('roasts', current.roasts, incoming.roasts, INITIAL_ROASTS[0]);
  const drippers = merge('drippers', current.drippers, incoming.drippers, INITIAL_DRIPPERS[0]);
  const recipes = merge('recipes', current.recipes, incoming.recipes);
  const logs = merge('logs', current.logs, incoming.logs);
  const prefs = { ...(selection.applyPrefs ? incoming : current).prefs };
  if (!roasts.some(r => r.id === prefs.activeRoastId)) prefs.activeRoastId = roasts[0].id;
  if (!drippers.some(d => d.id === prefs.activeDripperId)) prefs.activeDripperId = drippers[0].id;
  prefs.selectedRecipes = Object.fromEntries(Object.entries(prefs.selectedRecipes ?? {}).filter(([method, id]) =>
    drippers.some(d => d.id === method) && recipes.some(r => r.id === id && r.method === method)));
  const achievements = selection.mergeAchievements
    ? mergeAchievementStates(normalizeAchievementState(current.achievements), incoming.achievements).state
    : current.achievements;
  const snapshot: CloudVaultSnapshot = { prefs, roasts, drippers, recipes, logs, achievements, pourSequences: {} };
  return { snapshot, importedIds, stats };
}
