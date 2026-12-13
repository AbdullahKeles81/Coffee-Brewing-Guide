// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { FilterRecipesView } from './FilterRecipesView.tsx';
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
