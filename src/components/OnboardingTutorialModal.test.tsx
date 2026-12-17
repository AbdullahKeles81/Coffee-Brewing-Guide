// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import App from '../App.tsx';
import { INITIAL_RECIPES } from '../data/initialData.ts';
import { TUTORIAL_BONUS_RECIPES, TUTORIAL_STEPS } from '../data/tutorialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { parseDurationToSeconds } from '../lib/brewMath.ts';
import {
  emptyPendingDeletes, generateVaultKey, readPendingDeletes, readPendingEdits, savePendingDeletes, saveStoredVaultKey,
} from '../lib/cloudSync.ts';
import { compileSequenceToMilestones } from '../lib/pourSequences.ts';
import type { Recipe } from '../types/brew.ts';
import { validateSyncPayload } from '../../worker/validation.ts';

const seen = 'drip_ratio_tutorial_seen_v1';
const storedRecipes = 'drip_ratio_recipes_v2';
const readRecipes = () => JSON.parse(localStorage.getItem(storedRecipes)!) as Recipe[];
const en = TRANSLATIONS.en;

async function mount() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', () => {});
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    localStorage.clear();
    history.replaceState(null, '', '/');
    online.mockRestore();
    vi.unstubAllGlobals();
  });
  const render = () => act(async () => root.render(<StrictMode><App /></StrictMode>));
  await render();
  const reload = async () => {
    await act(async () => root.render(null));
    await render();
  };
  const dialog = () => container.querySelector<HTMLDialogElement>('[role="dialog"][aria-labelledby="tutorial-title"]');
  const button = (label: string) => {
    const node = Array.from(container.querySelectorAll('button')).find(el =>
      el.textContent?.trim() === label || el.getAttribute('aria-label') === label);
    if (!node) throw new Error('Missing button ' + label);
    return node;
  };
  const click = async (label: string) => { await act(async () => button(label).click()); };
  const jump = async (n: number) => {
    await act(async () => dialog()!.querySelectorAll<HTMLButtonElement>('nav button')[n - 1].click());
  };
  const reopen = async () => {
    await click(en.baristaProfile);
    await click(en.tutorial.open);
    expect(container.querySelector('#profileModalTitle')).toBeNull();
  };
  return { container, reload, dialog, button, click, jump, reopen };
}

test.each(['skip', 'finish', 'escape', 'backdrop', 'close'] as const)('first launch remembers %s across remounts', async action => {
  const { dialog, click, reload, jump } = await mount();
  expect(dialog()?.getAttribute('aria-modal')).toBe('true');
  expect(dialog()?.textContent).toContain('1 / 8');
  expect(localStorage.getItem(seen)).toBeNull();
  if (action === 'finish') {
    await jump(8);
    await click('Finish Tour');
  } else if (action === 'escape') {
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  } else if (action === 'backdrop') {
    await act(async () => dialog()!.click());
  } else {
    await click(action === 'skip' ? 'Skip Tour' : en.tutorial.closeAria);
  }
  expect(dialog()).toBeNull();
  expect(localStorage.getItem(seen)).toBe('1');
  // Isolate the flag from the app's automatically persisted defaults.
  localStorage.clear();
  localStorage.setItem(seen, '1');
  await reload();
  expect(dialog()).toBeNull();
});

test.each(['#share=example', '#admin', 'vault', 'drip_ratio_logs_v1', 'drip_ratio_roasts_v1', storedRecipes])(
  'skips automatic onboarding for %s', async source => {
    if (source.startsWith('#')) history.replaceState(null, '', source);
    else if (source === 'vault') saveStoredVaultKey(generateVaultKey());
    else localStorage.setItem(source, '[]');
    const { dialog, container } = await mount();
    if (source === '#admin') await act(async () => { await vi.dynamicImportSettled(); });
    if (source.startsWith('#share=')) expect(container.textContent).toContain(en.sharing.importLink);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(seen)).toBeNull();
  },
);

test('opening a shared link during the tour leaves only the import dialog', async () => {
  const { dialog, container, click } = await mount();
  expect(dialog()).toBeTruthy();
  await act(async () => {
    history.replaceState(null, '', '#share=example');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  expect(dialog()).toBeNull();
  expect(container.textContent).toContain(en.sharing.importLink);
  await click(en.sharing.closeImport);
  expect(dialog()).toBeNull();
});

test.each(['en', 'tr'] as const)('navigates every topic and restarts at the map from preferences (%s)', async lang => {
  localStorage.setItem('drip_ratio_lang', lang);
  const t = TRANSLATIONS[lang];
  const { dialog, click, jump, container } = await mount();
  await click(t.tutorial.next);
  expect(dialog()?.textContent).toContain('2 / 8');
  await click(t.tutorial.back);
  expect(dialog()?.textContent).toContain('1 / 8');
  expect(dialog()?.querySelectorAll('nav button')).toHaveLength(8);
  for (let i = 0; i < 8; i++) {
    await jump(i + 1);
    expect(dialog()?.querySelector('h2')?.textContent).toBe(TUTORIAL_STEPS[i][lang].title);
    expect(dialog()?.textContent).toContain((i + 1) + ' / 8');
    expect(dialog()?.querySelector('[role="alert"], [role="alertdialog"]')).toBeNull();
    for (const btn of dialog()!.querySelectorAll('button')) {
      expect(['Cancel', 'Close', 'Log', 'Recipes', 'Brew', 'Start Brew Routine', 'TR', 'EN', 'Export JSON', 'Dismiss', 'Connect'])
        .not.toContain(btn.textContent?.trim());
    }
  }
  await click(t.tutorial.skip);
  await click(t.baristaProfile);
  await click(t.tutorial.open);
  expect(container.querySelector('#profileModalTitle')).toBeNull();
  expect(dialog()?.textContent).toContain('1 / 8');
  await jump(4);
  await click(TUTORIAL_STEPS[3].shortcut![lang]);
  expect(dialog()).toBeNull();
  expect(container.querySelector('button[aria-current="page"]')?.textContent?.trim()).toBe(t.navCalculator);
});

test('first-time visitors can switch to Turkish without leaving their topic', async () => {
  const { jump, click, dialog } = await mount();
  await jump(3);
  await click('Türkçe');
  expect(dialog()?.textContent).toContain('3 / 8');
  expect(dialog()?.textContent).toContain('Japon Buzlu V60');
  await click('+ Tariflerime Ekle');
  expect(dialog()?.textContent).toContain('Eklendi ✓');
  expect(localStorage.getItem('drip_ratio_lang')).toBe('tr');
  expect(localStorage.getItem(seen)).toBeNull();
});

test('shows four live recipes across methods and saves each bonus only once, even after reload', async () => {
  const custom = { ...INITIAL_RECIPES[0], id: 'personal', title: 'My Sunday brew', desc: 'Honey notes' };
  localStorage.setItem(storedRecipes, JSON.stringify([custom, ...INITIAL_RECIPES]));
  const { reopen, jump, dialog, button, click, reload } = await mount();
  await reopen();
  await jump(3);
  const samples = dialog()!.querySelectorAll('section:first-of-type article');
  expect(samples).toHaveLength(4);
  for (const value of [custom.title, custom.ratio, custom.dose, custom.time, custom.desc]) {
    expect(samples[0].textContent).toContain(value);
  }
  for (const method of ['clever', 'frenchpress']) {
    expect(dialog()?.textContent).toContain(INITIAL_RECIPES.find(row => row.method === method)!.title);
  }
  for (const recipe of TUTORIAL_BONUS_RECIPES) {
    const add = button('+ Add to My Recipes');
    expect(add.closest('article')?.textContent).toContain(recipe.title);
    await act(async () => { add.click(); add.click(); });
    expect(add.disabled).toBe(true);
    expect(add.textContent).toBe('Added ✓');
    expect(readRecipes().filter(row => row.id === recipe.id)).toHaveLength(1);
  }
  await click('Skip Tour');
  await reload();
  await reopen();
  await jump(3);
  expect(dialog()?.querySelectorAll('article button:disabled')).toHaveLength(2);
  expect(readRecipes()).toHaveLength(INITIAL_RECIPES.length + 3);
});

test('the last available slot disables further additions without triggering an alert', async () => {
  const recipes = Array.from({ length: 199 }, (_, i) => ({ ...INITIAL_RECIPES[0], id: 'existing_' + i }));
  localStorage.setItem(storedRecipes, JSON.stringify(recipes));
  localStorage.setItem('drip_ratio_recipes_migrated_v3', '1');
  const { reopen, jump, click, dialog, button } = await mount();
  await reopen();
  await jump(3);
  await click(en.tutorial.add);
  expect(button(en.tutorial.add).disabled).toBe(true);
  expect(dialog()?.textContent).toContain(en.tutorial.full);
  expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
  expect(readRecipes()).toHaveLength(200);
});

test('restoring a bonus offline cancels only its own pending cloud deletion', async () => {
  const id = TUTORIAL_BONUS_RECIPES[0].id;
  saveStoredVaultKey(generateVaultKey());
  savePendingDeletes({ ...emptyPendingDeletes(), recipes: [id, 'another_recipe'] });
  const { reopen, jump, click } = await mount();
  await reopen();
  await jump(3);
  await click(en.tutorial.add);
  expect(readPendingDeletes().recipes).toEqual(['another_recipe']);
  expect(readPendingEdits()?.ids.recipes).toContain(id);
});

test('bonus recipes sync and compile to timed, bilingual pours with the intended scale targets', () => {
  const recipes = TUTORIAL_BONUS_RECIPES;
  expect(validateSyncPayload({
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: '', activeDripperId: 'v60' },
    recipes, roasts: [], logs: [], drippers: [],
  }).ok).toBe(true);
  expect(recipes).toMatchObject([
    { id: 'r_tutorial_iced_v60', dose: '20g / 180g', ratio: '1:9.0', temp: '93°C' },
    { id: 'r_tutorial_sweet_v60', dose: '15g / 240g', ratio: '1:16.0', temp: '92°C' },
  ]);
  for (const [i, recipe] of recipes.entries()) {
    expect(recipe).toMatchObject({ method: 'v60', saved: true, grind: 'Med-Fine' });
    const sequence = recipe.pourSequence!;
    const steps = compileSequenceToMilestones(sequence, i ? 15 : 20, i ? 240 : 180);
    const pours = steps.filter(step => step.stageKind === 'pour_water');
    expect(pours.map(step => step.pourAmountGrams)).toEqual(i ? [60, 180] : [45, 135]);
    expect(pours[1].targetWeightGrams).toBe(i ? 240 : 300);
    expect(steps.at(-1)?.endSec).toBe(parseDurationToSeconds(recipe.time));
    expect(sequence.steps.every(s => s.labelEn && s.labelTr && s.cueEn && s.cueTr)).toBe(true);
    if (!i) {
      expect(steps[0]).toMatchObject({ stageKind: 'add_ice', targetVessel: 'carafe', amountGrams: 120 });
      expect(steps.at(-1)?.stageKind).toBe('serve_cup');
    }
  }
});
