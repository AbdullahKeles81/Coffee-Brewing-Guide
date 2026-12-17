// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import App from '../App.tsx';
import { RecipeShareModal } from '../components/RecipeShareModal.tsx';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES } from '../data/initialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type { BrewStageKind } from '../types/brew.ts';
import { validateSyncPayload } from '../../worker/validation.ts';
import { createDefaultStepForKind, getSequenceTotalDurationSec } from './pourSequences.ts';
import {
  buildRecipeShareUrl, encodeSharedRecipePayload, formatRecipeShareText, materializeSharedRecipe,
  parseSharedRecipeFromHashOrText as parse, recipeFromBrewLog,
} from './recipeShare.ts';

const recipe = INITIAL_RECIPES[0];
const labels = TRANSLATIONS.en.sharing;

test('all built-ins stay compact and accept full URL, hash and raw code', () => {
  for (const source of INITIAL_RECIPES) {
    const code = encodeSharedRecipePayload(source);
    const url = buildRecipeShareUrl(source, 'https://brew.example/');
    expect(code).toMatch(/^r1\.[\w-]+$/);
    expect(url).toBe('https://brew.example/#share=' + code);
    expect(url.length).toBeLessThan(520);
    for (const text of [url, new URL(url).hash, '  ' + code + '\n']) {
      expect(parse(text)).toMatchObject({
        title: source.title, desc: source.desc, dose: source.dose, points: source.points,
        method: source.method, pourSequence: source.pourSequence,
      });
    }
  }
  expect(buildRecipeShareUrl(recipe, 'null')).toMatch(/^https:\/\/brew\.kelesa\.dev\//);
});

test('custom steps preserve Turkish labels, cues, vessel targets, weights and timing', () => {
  const kinds: BrewStageKind[] = [
    'add_ice', 'dose_coffee', 'pour_water', 'swirl', 'stir', 'break_crust', 'steep',
    'release', 'plunge', 'bypass_water', 'serve_cup',
  ];
  const steps = kinds.map(kind => createDefaultStepForKind(kind, 'v60', 'cup'));
  steps[0].amountGrams = 73.5;
  steps[2].waterPct = 100;
  steps[3].labelTr = 'Ölçülü çalkala';
  steps[3].cueTr = 'Yavaşça çevir ☕';
  const input = { ...recipe, title: 'İğde çiçeği 🌸', pourSequence: { ...recipe.pourSequence!, steps } };
  const url = buildRecipeShareUrl(input);
  const data = parse(url)!;
  expect(data.title).toBe(input.title);
  expect(data.pourSequence.steps.map(({ id, ...rest }) => rest)).toEqual(steps.map(({ id, ...rest }) => rest));
  const summary = formatRecipeShareText(data, url, 'tr');
  expect(summary).toContain('Ölçülü çalkala');
  expect(summary).toContain('73.5 g');
  expect(summary).toContain('300g / 14s');
  expect(summary.endsWith(url)).toBe(true);
});

test('adding ice to a preset keeps its bilingual cues compact', () => {
  const pourSequence = recipe.pourSequence!;
  const steps = [createDefaultStepForKind('add_ice', 'v60'), ...pourSequence.steps];
  const url = buildRecipeShareUrl({ ...recipe, pourSequence: { ...pourSequence, steps } });
  expect(url.length).toBeLessThan(750);
  expect(parse(url)?.pourSequence.steps[2].cueTr).toBe(steps[2].cueTr);
});

test('log sharing uses extraction water, recorded time and brew metadata', () => {
  const log = { ...INITIAL_LOGS[0], pourSequence: recipe.pourSequence, finalWaterGrams: 310 };
  const data = parse(encodeSharedRecipePayload(recipeFromBrewLog(log, INITIAL_DRIPPERS, 'en')))!;
  expect(data).toMatchObject({
    coffeeName: log.coffeeName, score: log.score, brewNotes: log.notes,
    dose: '15g / 240g', ratio: log.ratio, temp: '93°C', grind: log.grind,
  });
  expect(getSequenceTotalDurationSec(data.pourSequence)).toBe(log.durationSec);
  expect(recipeFromBrewLog(log, [], 'tr').brewNotes).toBe(log.notesTr);
});

function modifiedCode(changes: Record<string, unknown>) {
  const code = encodeSharedRecipePayload(recipe);
  const payload = JSON.parse(Buffer.from(code.slice(3), 'base64url').toString());
  return 'r1.' + Buffer.from(JSON.stringify({ ...payload, ...changes })).toString('base64url');
}

test('rejects malformed codes, unsupported versions, invalid numeric fields and steps', () => {
  for (const raw of ['', '#admin', '#share=', 'r1.e30', 'r1._w', '#share=r2.abc', 'bad#share=' + encodeSharedRecipePayload(recipe),
    'https://example.com/#share=r1.!!', encodeSharedRecipePayload(recipe).slice(0, -3)]) {
    expect(parse(raw)).toBeNull();
  }
  for (const changes of [
    { v: 2 }, { t: '  ' }, { m: 1 }, { e: 'unknown' }, { e: 'clever' }, { g: {} }, { p: null },
    { p: '9' }, { f: false }, { c: '999°C' }, { w: '20' }, { r: 'ratio' }, { n: [] },
    { q: 'missing' }, { s: [] }, { q: undefined, s: [['xx', 20]] }, { q: undefined, s: [['pw', 20, '90', 10]] },
    { q: undefined, s: [['ai', 20, 50, 2]] }, { q: undefined, s: [['sw', 20, [{}]]] },
  ]) expect(parse(modifiedCode(changes))).toBeNull();
});

test('clamps imported values, maps unavailable brewers and passes worker sync validation', () => {
  const data = parse(modifiedCode({
    t: 'Ş'.repeat(300), m: 'x'.repeat(250), e: 'clever', p: 999, q: undefined,
    s: [['dc', -50], ['pw', 999999, 120, -5]],
  }))!;
  expect(data.method.length).toBe(128);
  expect(data.title.length).toBe(200);
  expect(data.points).toBe(10);
  expect(data.pourSequence.steps[0].durationSec).toBe(1);
  expect(data.pourSequence.steps[1]).toMatchObject({ durationSec: 3600, waterPct: 100, pourDurationSec: 1 });
  const saved = materializeSharedRecipe({ ...data, title: 'a'.repeat(300), points: NaN }, INITIAL_DRIPPERS, 'en');
  expect(saved.id).toMatch(/^r_shared_/);
  expect(saved.id.length).toBeLessThanOrEqual(128);
  expect(saved.method).toBe('clever');
  expect(saved.title.length).toBe(200);
  expect(Number.isFinite(saved.points)).toBe(true);
  expect(validateSyncPayload({
    prefs: { lang: 'en', tempUnit: 'C', activeDripperId: saved.method, activeRoastId: '' },
    recipes: [saved], drippers: [], roasts: [], logs: [],
  }).ok).toBe(true);
  const installed = { ...INITIAL_DRIPPERS[1], id: 'my_device', name: 'My Clever' };
  const other = materializeSharedRecipe({ ...data, methodLabel: installed.name }, [...INITIAL_DRIPPERS, installed], 'tr');
  expect(other.method).toBe('my_device');
  expect(other.id).not.toBe(saved.id);
});

async function mount(element: ReactElement) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', () => {});
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    localStorage.clear();
    history.replaceState(null, '', '/');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  await act(async () => root.render(element));
  const click = async (label: string) => {
    const button = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent?.trim() === label || b.getAttribute('aria-label') === label);
    expect(button, label).toBeDefined();
    await act(async () => button!.click());
  };
  return { container, click };
}

test('share modal renders inline QR and supports clipboard and native share', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText }, share });
  const { container, click } = await mount(createElement(RecipeShareModal, { input: recipe, lang: 'en', onClose: vi.fn() }));
  const url = buildRecipeShareUrl(recipe);
  expect(container.querySelector('[role="img"] svg path')).toBeTruthy();
  expect(container.querySelector('input')?.value).toBe(url);
  await click(labels.copyLink);
  expect(writeText).toHaveBeenCalledWith(url);
  expect(container.textContent).toContain(labels.copied);
  await click(labels.copyText);
  expect(writeText).toHaveBeenCalledWith(formatRecipeShareText(recipe, url, 'en'));
  await click(labels.native);
  expect(share).toHaveBeenCalledWith({ title: recipe.title, url });
});

test('links that exceed QR capacity remain available to copy', async () => {
  const input = { ...recipe, desc: 'ç'.repeat(1000) };
  const { container } = await mount(createElement(RecipeShareModal, { input, lang: 'tr', onClose: vi.fn() }));
  expect(container.textContent).toContain(TRANSLATIONS.tr.sharing.qrError);
  expect(parse(container.querySelector('input')!.value)?.desc).toBe(input.desc);
});

test('App previews a hash on mount, saves a separate recipe and preserves path and search', async () => {
  history.replaceState(null, '', '/app?lang=en#share=' + encodeSharedRecipePayload(recipe));
  const { container, click } = await mount(createElement(App));
  expect(container.querySelector('dialog')?.textContent).toContain(recipe.title);
  expect(container.textContent).toContain(labels.duplicate);
  await click(labels.save);
  expect(location.hash).toBe('');
  expect(location.pathname + location.search).toBe('/app?lang=en');
  expect(container.querySelector('dialog')).toBeNull();
  expect(container.querySelector('[data-testid="recipes-list"] article')?.textContent).toContain(recipe.title);
  const stored = JSON.parse(localStorage.getItem('drip_ratio_recipes_v2')!);
  expect(stored.length).toBe(INITIAL_RECIPES.length + 1);
  expect(stored[0].id).toMatch(/^r_shared_/);
  await click(labels.shareRecipe + ' ' + recipe.title);
  expect(container.querySelector('[role="img"] svg')).toBeTruthy();
});

test('App handles hash changes, dismissal, pasted codes and inline validation', async () => {
  const { container, click } = await mount(createElement(App));
  const setHash = async (hash: string) => act(async () => {
    history.replaceState(null, '', '/' + hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await setHash('#share=' + encodeSharedRecipePayload(recipe));
  await click(labels.closeImport);
  expect(location.hash).toBe('');
  await click(TRANSLATIONS.en.navRecipes);
  await click(labels.importLink);
  await click(labels.preview);
  expect(container.querySelector('dialog [role="alert"]')?.textContent).toBe(labels.invalid);
  const log = recipeFromBrewLog(INITIAL_LOGS[0], INITIAL_DRIPPERS, 'en');
  container.querySelector('textarea')!.value = encodeSharedRecipePayload(log);
  await click(labels.preview);
  expect(container.querySelector('dialog')?.textContent).toContain(log.brewNotes);
  await setHash('#admin');
  await act(async () => { await vi.dynamicImportSettled(); });
  expect(container.querySelector('dialog')).toBeNull();
  expect(container.querySelector('[data-testid="admin-tips-list"]')).toBeTruthy();
});

test('Save & Brew Now launches the imported recipe and clears the hash', async () => {
  localStorage.setItem('drip_ratio_show_3d_v1', 'false');
  const title = 'New shared brew';
  history.replaceState(null, '', '/#share=' + encodeSharedRecipePayload({ ...recipe, title }));
  const { container, click } = await mount(createElement(App));
  await click(labels.brew);
  expect(location.hash).toBe('');
  expect(container.querySelector('[data-testid="session-header-title"]')?.textContent).toContain(title);
  expect(JSON.parse(localStorage.getItem('drip_ratio_recipes_v2')!)[0].title).toBe(title);
});

test('log cards share brew metadata and omit unsupported native share', async () => {
  const { container, click } = await mount(createElement(App));
  await click(TRANSLATIONS.en.navLog);
  await click(labels.shareLog + ' ' + INITIAL_LOGS[0].coffeeName);
  const dialog = container.querySelector('dialog')!;
  expect(dialog.textContent).not.toContain(labels.native);
  expect(dialog.textContent).toContain(labels.logNotice);
  expect(parse(dialog.querySelector('input')!.value)?.coffeeName).toBe(INITIAL_LOGS[0].coffeeName);
});
