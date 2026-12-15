// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { FilterRecipesView } from './FilterRecipesView.tsx';
import { StickerStudioModal } from './StickerStudioModal.tsx';
import * as imageCompress from '../lib/imageCompress.ts';
import * as stickerCanvas from '../lib/stickerCanvas.ts';
import * as dialIn from '../lib/dialInAssistant.ts';
import { INITIAL_LOGS } from '../data/initialData.ts';
import { BrewLogView } from './BrewLogView.tsx';
import { INITIAL_DRIPPERS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { createEmptyAchievementState } from '../lib/achievements.ts';
import type { BrewLogEntry, Recipe, RoastProfile } from '../types/brew.ts';

async function mountElement(element: React.ReactElement) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });
  await act(async () => root.render(element));
  return container;
}

const CUSTOM_COFFEE_PHOTO = 'data:image/jpeg;base64,/9j/customCoffeePhotoTestPayload';

const GUATEMALA_ROAST: RoastProfile = {
  ...INITIAL_ROASTS[0],
  id: 'roast_guatemala',
  name: 'Guatamala Arabica SHP EP',
  process: 'Washed',
  tastingNotes: ['Caramel', 'Citrus'],
  tastingNotesTr: ['Karamel', 'Narenciye'],
  photoUrl: CUSTOM_COFFEE_PHOTO,
};

describe('FilterRecipesView editing & sticker photo', () => {
  test('edit recipe modal supports saving changes as a new recipe without overwriting original', async () => {
    const savedCalls: Array<{ recipe: Recipe; isEdit: boolean }> = [];
    const recipe = INITIAL_RECIPES[0];

    const container = await mountElement(
      <FilterRecipesView
        lang="tr"
        t={TRANSLATIONS.tr}
        recipes={[recipe]}
        drippers={INITIAL_DRIPPERS}
        activeRoast={GUATEMALA_ROAST}
        onSaveRecipe={(saved, isEdit) => savedCalls.push({ recipe: saved, isEdit })}
        onDeleteRecipe={() => {}}
        onToggleBookmark={() => {}}
        onAdjustPoints={() => {}}
        onBrewRecipe={() => {}}
      />
    );

    const editBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith(TRANSLATIONS.tr.editRecipe)
    );
    expect(editBtn).toBeTruthy();
    await act(async () => editBtn!.click());

    const titleInput = container.querySelector('#recipeTitleInput') as HTMLInputElement;
    expect(titleInput).toBeTruthy();

    // Update title via React-compatible native setter
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(titleInput, 'Özel Guatemala V60');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const saveAsNewBtn = container.querySelector(
      '[data-testid="recipe-modal-save-as-new-btn"]'
    ) as HTMLButtonElement;
    expect(saveAsNewBtn).toBeTruthy();
    expect(saveAsNewBtn.textContent?.trim()).toBe(TRANSLATIONS.tr.saveAsNewRecipeBtn);

    await act(async () => saveAsNewBtn.click());

    expect(savedCalls).toHaveLength(1);
    expect(savedCalls[0].isEdit).toBe(false);
    expect(savedCalls[0].recipe.id).not.toBe(recipe.id);
    expect(savedCalls[0].recipe.title).toBe('Özel Guatemala V60');
    expect(savedCalls[0].recipe.titleTr).toBe('Özel Guatemala V60');
  });

  test('edit recipe modal still updates existing recipe when Update Recipe is clicked', async () => {
    const savedCalls: Array<{ recipe: Recipe; isEdit: boolean }> = [];
    const recipe = INITIAL_RECIPES[0];

    const container = await mountElement(
      <FilterRecipesView
        lang="tr"
        t={TRANSLATIONS.tr}
        recipes={[recipe]}
        drippers={INITIAL_DRIPPERS}
        activeRoast={GUATEMALA_ROAST}
        onSaveRecipe={(saved, isEdit) => savedCalls.push({ recipe: saved, isEdit })}
        onDeleteRecipe={() => {}}
        onToggleBookmark={() => {}}
        onAdjustPoints={() => {}}
        onBrewRecipe={() => {}}
      />
    );

    const editBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith(TRANSLATIONS.tr.editRecipe)
    );
    await act(async () => editBtn!.click());

    const updateBtn = container.querySelector(
      '[data-testid="recipe-modal-update-btn"]'
    ) as HTMLButtonElement;
    expect(updateBtn).toBeTruthy();
    await act(async () => updateBtn.click());

    expect(savedCalls).toHaveLength(1);
    expect(savedCalls[0].isEdit).toBe(true);
    expect(savedCalls[0].recipe.id).toBe(recipe.id);
  });

  test('StickerStudioModal opened from FilterRecipesView uses activeRoast photo and shows its preset button', async () => {
    const container = await mountElement(
      <FilterRecipesView
        lang="tr"
        t={TRANSLATIONS.tr}
        recipes={[INITIAL_RECIPES[0]]}
        drippers={INITIAL_DRIPPERS}
        activeRoast={GUATEMALA_ROAST}
        onSaveRecipe={() => {}}
        onDeleteRecipe={() => {}}
        onToggleBookmark={() => {}}
        onAdjustPoints={() => {}}
        onBrewRecipe={() => {}}
      />
    );

    const stickerBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith(TRANSLATIONS.tr.viewSticker)
    );
    expect(stickerBtn).toBeTruthy();
    await act(async () => stickerBtn!.click());

    const previewImg = container.querySelector(
      '[data-testid="sticker-preview-roaster"] img'
    ) as HTMLImageElement;
    expect(previewImg?.getAttribute('src')).toBe(CUSTOM_COFFEE_PHOTO);

    const presetBtn = container.querySelector(
      '[data-testid="sticker-coffee-photo-preset"] img'
    ) as HTMLImageElement;
    expect(presetBtn?.getAttribute('src')).toBe(CUSTOM_COFFEE_PHOTO);
  });

  test('StickerStudioModal opened from BrewLogView resolves matching coffee photo from roasts', async () => {
    const logEntry: BrewLogEntry = {
      id: 'log_guatemala_1',
      score: 8.9,
      coffeeName: 'Guatamala Arabica SHP EP',
      methodId: 'v60',
      methodLabel: 'Hario V60',
      dateLabel: '13.12.2026',
      durationSec: 208,
      durationLabel: '03:28',
      coffeeGrams: 20,
      waterGrams: 300,
      tempC: 93,
      tds: '1.38%',
      notes: 'Hafif tatlı biraz seyreltik; Çamurlu bir kahve yatağı Sonraki 35 klik olur',
      grind: 'Molent-30',
      ratio: '1:15.0',
    };

    const container = await mountElement(
      <BrewLogView
        lang="tr"
        t={TRANSLATIONS.tr}
        tempUnit="C"
        logs={[logEntry]}
        roasts={[INITIAL_ROASTS[0], GUATEMALA_ROAST]}
        activeRoast={INITIAL_ROASTS[0]}
        achievements={createEmptyAchievementState()}
        onAddLog={() => {}}
        onDeleteLog={() => {}}
        onReplayLog={() => {}}
      />
    );

    const stickerBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith(TRANSLATIONS.tr.viewSticker)
    );
    expect(stickerBtn).toBeTruthy();
    await act(async () => stickerBtn!.click());

    const previewImg = container.querySelector(
      '[data-testid="sticker-preview-roaster"] img'
    ) as HTMLImageElement;
    expect(previewImg?.getAttribute('src')).toBe(CUSTOM_COFFEE_PHOTO);

    // Defaults to Card mode without Story wrapper, and switches cleanly to IG Story 9:16
    expect(container.querySelector('[data-testid="sticker-preview-story"]')).toBeNull();
    const storyToggle = container.querySelector(
      '[data-testid="sticker-layout-story"]'
    ) as HTMLButtonElement;
    expect(storyToggle).toBeTruthy();
    await act(async () => storyToggle.click());
    expect(container.querySelector('[data-testid="sticker-preview-story"]')).not.toBeNull();
  });
});

test('manual log typing rerenders only the form and preserves its draft across cancel', async () => {
  const history = vi.spyOn(dialIn, 'buildPreviousLogIndex');
  const analyze = vi.spyOn(dialIn, 'analyzeBrewDelta');
  onTestFinished(() => { vi.restoreAllMocks(); });
  const t = TRANSLATIONS.en;
  const container = await mountElement(<BrewLogView t={t} lang="en" tempUnit="C" logs={INITIAL_LOGS}
    achievements={createEmptyAchievementState()} onAddLog={vi.fn()} onDeleteLog={vi.fn()} onReplayLog={vi.fn()} />);
  const open = () => act(async () => {
    Array.from(container.querySelectorAll('button')).find(b => b.textContent === t.logNewBrew)!.click();
  });
  await open();
  expect(history).toHaveBeenCalledTimes(1);
  analyze.mockClear();
  const input = container.querySelector<HTMLInputElement>('#logCoffeeInput')!;
  for (const value of ['K', 'Ke', 'Kenya']) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  expect(analyze).not.toHaveBeenCalled();
  await act(async () => Array.from(container.querySelectorAll('button')).find(b => b.textContent === t.cancel)!.click());
  await open();
  expect(container.querySelector<HTMLInputElement>('#logCoffeeInput')?.value).toBe('Kenya');
  expect(history).toHaveBeenCalledTimes(1);
});

test('Sticker Studio bounds camera uploads once and ignores a slow upload after choosing a preset', async () => {
  const compress = vi.spyOn(imageCompress, 'compressImageFileToDataUrl').mockResolvedValue(CUSTOM_COFFEE_PHOTO);
  const download = vi.spyOn(stickerCanvas, 'exportStickerToImage').mockResolvedValue(true);
  onTestFinished(() => { vi.restoreAllMocks(); });
  const t = TRANSLATIONS.en;
  const container = await mountElement(<StickerStudioModal recipe={INITIAL_RECIPES[0]} methodLabel="V60"
    t={t} onClose={vi.fn()} />);
  const input = container.querySelector<HTMLInputElement>('#stickerPhotoInput')!;
  const file = new File(['camera'], 'photo.jpg', { type: 'image/jpeg' });
  Object.defineProperty(input, 'files', { value: [file] });
  const upload = () => act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await upload();
  expect(compress).toHaveBeenCalledWith(file, expect.objectContaining({ maxEdge: 1000 }));
  const button = Array.from(container.querySelectorAll('button')).find(b => b.textContent === t.prepareSticker)!;
  await act(async () => button.click());
  expect(download.mock.calls[0][0].photoSrc).toBe(CUSTOM_COFFEE_PHOTO);
  expect(download.mock.calls[0][0].previewPhoto?.src).toBe(CUSTOM_COFFEE_PHOTO);
  expect(compress).toHaveBeenCalledTimes(1);
  let finish!: (src: string) => void;
  compress.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await upload();
  expect(button.disabled).toBe(true);
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Use cupping beans photo"]')!.click());
  await act(async () => finish(CUSTOM_COFFEE_PHOTO));
  expect(button.disabled).toBe(false);
  expect(container.querySelector('img[src="' + CUSTOM_COFFEE_PHOTO + '"]')).toBeNull();
  compress.mockRejectedValueOnce(new Error('image_too_large'));
  await upload();
  expect(container.textContent).toContain(t.stickerPhotoError);
});
