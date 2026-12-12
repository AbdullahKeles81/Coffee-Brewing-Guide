import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  cycleIndex,
  getDailyNoteIndex,
  getEnabledTipsByPlacement,
  getLocalizedLogFields,
  getLocalizedRecipeFields,
  localizeDripperType,
  localizeGrind,
  localizeProcess,
  localizeRoastLevel,
  mergeBuiltInTips,
} from './baristaGuides.ts';
import { INITIAL_LOGS, INITIAL_RECIPES, INITIAL_TIPS } from '../data/initialData.ts';
import { migrateLegacyAssetUrl } from '../data/assets.ts';
import type { BrewTip } from '../types/brew.ts';

test('curated Daily Barista Notes and Dial-In Taste Guides meet high quantity & bilingual quality bar', () => {
  const curatorNotes = getEnabledTipsByPlacement(INITIAL_TIPS, 'recipes_curator');
  const tasteGuides = getEnabledTipsByPlacement(INITIAL_TIPS, 'recipes_taste');

  assert.ok(curatorNotes.length >= 12, `Expected >= 12 Daily Barista Notes, got ${curatorNotes.length}`);
  assert.ok(tasteGuides.length >= 10, `Expected >= 10 Dial-In Taste Guides, got ${tasteGuides.length}`);

  for (const note of curatorNotes) {
    assert.ok(note.titleEn.trim().length >= 8, `Missing EN title on ${note.id}`);
    assert.ok(note.titleTr.trim().length >= 8, `Missing TR title on ${note.id}`);
    assert.ok(note.bodyEn.trim().length >= 80, `EN body too short on ${note.id}`);
    assert.ok(note.bodyTr.trim().length >= 80, `TR body too short on ${note.id}`);
    assert.ok(note.categoryEn && note.categoryTr, `Missing category on ${note.id}`);
    assert.notEqual(note.titleEn, note.titleTr, `Untranslated title on ${note.id}`);
  }

  for (const guide of tasteGuides) {
    assert.ok(guide.titleEn.trim().length >= 6, `Missing EN title on ${guide.id}`);
    assert.ok(guide.titleTr.trim().length >= 6, `Missing TR title on ${guide.id}`);
    assert.ok(guide.bodyEn.trim().length >= 60, `EN body too short on ${guide.id}`);
    assert.ok(guide.bodyTr.trim().length >= 60, `TR body too short on ${guide.id}`);
    assert.ok(guide.categoryEn && guide.categoryTr, `Missing category on ${guide.id}`);
    assert.ok(guide.actionEn && guide.actionTr, `Missing actionable dial-in cue on ${guide.id}`);
    assert.notEqual(guide.titleEn, guide.titleTr, `Untranslated title on ${guide.id}`);
  }
});

test('getDailyNoteIndex and cycleIndex rotate deterministically and wrap cleanly', () => {
  assert.equal(getDailyNoteIndex(0), 0);
  const jan1 = getDailyNoteIndex(12, new Date('2026-01-01T10:00:00Z'));
  const jan2 = getDailyNoteIndex(12, new Date('2026-01-02T10:00:00Z'));
  assert.equal((jan1 + 1) % 12, jan2);

  assert.equal(cycleIndex(0, -1, 12), 11);
  assert.equal(cycleIndex(11, 1, 12), 0);
  assert.equal(cycleIndex(5, 1, 12), 6);
  assert.equal(cycleIndex(3, 1, 0), 0);
});

test('mergeBuiltInTips upgrades older stored tips while preserving user toggles and custom tips', () => {
  const oldStored: BrewTip[] = [
    {
      id: 'tip_home_flow',
      placement: 'home_flow',
      titleEn: 'Custom Flow Title',
      titleTr: 'Özel Akış Başlığı',
      bodyEn: 'Custom body',
      bodyTr: 'Özel içerik',
      enabled: false,
      updatedAt: '2026-01-01',
    },
    {
      id: 'tip_user_custom_1',
      placement: 'custom',
      titleEn: 'My Custom Reminder',
      titleTr: 'Kendi Notum',
      bodyEn: 'Rinse filter with hot water.',
      bodyTr: 'Filtreyi sıcak suyla durulayın.',
      enabled: true,
      updatedAt: '2026-01-01',
    },
  ];

  const merged = mergeBuiltInTips(oldStored, INITIAL_TIPS);
  assert.equal(merged.length, INITIAL_TIPS.length + 1);

  const flowTip = merged.find((t) => t.id === 'tip_home_flow');
  assert.equal(flowTip?.enabled, false);
  assert.equal(flowTip?.titleTr, 'Özel Akış Başlığı');

  const customTip = merged.find((t) => t.id === 'tip_user_custom_1');
  assert.ok(customTip, 'User custom tip must be preserved');

  const mergedCurators = getEnabledTipsByPlacement(merged, 'recipes_curator');
  assert.equal(mergedCurators.length, 12);
});

test('Turkish specialty coffee localization helpers translate grind, brewer, process, roast, recipes, and logs', () => {
  assert.equal(localizeGrind('Med-Fine', 'tr'), 'Orta-İnce');
  assert.equal(localizeGrind('Coarse', 'tr'), 'Kalın');
  assert.equal(localizeGrind('Med-Fine', 'en'), 'Med-Fine');

  assert.equal(localizeDripperType('Flat Bed', 'tr'), 'Düz Taban');
  assert.equal(localizeDripperType('Steep & Release', 'tr'), 'Daldırma ve Süzme');
  assert.equal(localizeDripperType('Hybrid', 'tr'), 'Hibrit');

  assert.equal(localizeProcess('Washed', 'tr'), 'Yıkanmış');
  assert.equal(localizeProcess('Honey', 'tr'), 'Honey (Bal)');
  assert.equal(localizeRoastLevel('Light Nordic', 'tr'), 'Nordic Açık Kavrum');
  assert.equal(localizeRoastLevel('Medium Roast', 'tr'), 'Orta Kavrum');

  for (const recipe of INITIAL_RECIPES) {
    const tr = getLocalizedRecipeFields(recipe, 'tr');
    assert.ok(recipe.titleTr && recipe.descTr && recipe.tagTr && recipe.timeNoteTr);
    assert.equal(tr.title, recipe.titleTr);
    assert.equal(tr.desc, recipe.descTr);
    assert.notEqual(tr.grind, 'Medium');
  }

  for (const log of INITIAL_LOGS) {
    const tr = getLocalizedLogFields(log, 'tr');
    assert.ok(log.dateLabelTr && log.notesTr);
    assert.equal(tr.dateLabel, log.dateLabelTr);
    assert.equal(tr.notes, log.notesTr);
  }
});

test('migrateLegacyAssetUrl rewrites old /src/assets/images paths while preserving current and data URLs', () => {
  assert.equal(
    migrateLegacyAssetUrl('/src/assets/images/coffee_beans_cupping_1796628292388.jpg'),
    '/images/coffee_beans_cupping_1796628292388.jpg'
  );
  assert.equal(
    migrateLegacyAssetUrl('/images/coffee_beans_cupping_1796628292388.jpg'),
    '/images/coffee_beans_cupping_1796628292388.jpg'
  );
  assert.equal(
    migrateLegacyAssetUrl('data:image/jpeg;base64,abc123'),
    'data:image/jpeg;base64,abc123'
  );
  assert.equal(migrateLegacyAssetUrl(undefined), undefined);
});
