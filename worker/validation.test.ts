import test from 'node:test';
import assert from 'node:assert/strict';
import { hashVaultKey, normalizeVaultKey } from './vaultCrypto.ts';
import { MAX_PHOTO_DATA_URL_LENGTH, validateSyncPayload } from './validation.ts';

test('hashVaultKey produces deterministic 64-char hex digest that never exposes plaintext', async () => {
  const key = normalizeVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQR');
  assert.ok(key);
  const hash1 = await hashVaultKey(key);
  const hash2 = await hashVaultKey(key);
  assert.equal(hash1, hash2);
  assert.match(hash1, /^[0-9a-f]{64}$/);
  assert.equal(hash1.includes('01234'), false);
});

test('validateSyncPayload accepts valid snapshot and rejects oversized photos or invalid prefs', () => {
  const valid = validateSyncPayload({
    prefs: {
      lang: 'tr',
      tempUnit: 'C',
      activeRoastId: 'ethiopia_yirgacheffe',
      activeDripperId: 'v60',
    },
    roasts: [
      {
        id: 'ethiopia_yirgacheffe',
        name: 'Ethiopia Yirgacheffe',
        originNote: 'Washed, Heirloom',
        process: 'Washed',
        varietal: 'Heirloom',
        roastLevel: 'Light Roast',
        restedDays: 8,
        tastingNotes: ['Bergamot'],
        photoUrl: '/images/coffee_beans_cupping_1796628292388.jpg',
      },
    ],
    drippers: [
      {
        id: 'v60',
        name: 'Hario V60',
        type: 'Conical',
        description: 'Conical dripper',
        ratioVal: 15,
        ratioNote: '1:15',
        tempC: 93,
        tempNote: '93C',
        grind: 'Med-Fine',
        grindNote: '',
        baseWaterMl: 300,
        targetDurationSec: 180,
        flowTitle: 'Spiral',
        flowNote: 'Pour gently',
        iconName: 'filter_vintage',
      },
    ],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(valid.ok, true);

  const badLang = validateSyncPayload({
    prefs: { lang: 'de', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(badLang.ok, false);

  const oversizedPhoto = validateSyncPayload({
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: 'x', activeDripperId: 'v60' },
    roasts: [
      {
        id: 'r1',
        name: 'Test',
        photoUrl: `data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO_DATA_URL_LENGTH + 1)}`,
      },
    ],
    drippers: [],
    recipes: [],
    logs: [],
    pourSequences: {},
  });
  assert.equal(oversizedPhoto.ok, false);
  if (!oversizedPhoto.ok) {
    assert.equal(oversizedPhoto.error, 'photo_too_large');
  }

  const unifiedNoLegacy = validateSyncPayload({
    prefs: {
      lang: 'tr',
      tempUnit: 'C',
      activeRoastId: 'ethiopia_yirgacheffe',
      activeDripperId: 'v60',
      selectedRecipes: { v60: 'r_v60_hoffmann' },
    },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
    clearLegacyPourSequences: true,
  });
  assert.equal(unifiedNoLegacy.ok, true);
  if (unifiedNoLegacy.ok) {
    assert.deepEqual(unifiedNoLegacy.data.prefs.selectedRecipes, { v60: 'r_v60_hoffmann' });
    assert.equal(unifiedNoLegacy.data.clearLegacyPourSequences, true);
  }

  const invalidSelectedRecipes = validateSyncPayload({
    prefs: {
      lang: 'en',
      tempUnit: 'C',
      activeRoastId: 'x',
      activeDripperId: 'v60',
      selectedRecipes: { v60: '' },
    },
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
  });
  assert.equal(invalidSelectedRecipes.ok, false);
});
