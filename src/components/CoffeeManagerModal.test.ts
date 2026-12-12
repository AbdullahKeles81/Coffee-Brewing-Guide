import { test, expect } from 'vitest';
import { localizedTastingNotes } from './CoffeeManagerModal.tsx';

const original = { tastingNotes: ['Berry'], tastingNotesTr: ['Orman meyvesi'] };

test('editing Turkish notes preserves the English original', () => {
  expect(localizedTastingNotes('tr', ['Bal'], original)).toEqual({ ...original, tastingNotesTr: ['Bal'] });
});

test('editing English notes preserves the Turkish translation', () => {
  expect(localizedTastingNotes('en', ['Honey'], original)).toEqual({ ...original, tastingNotes: ['Honey'] });
});

test('new Turkish profiles retain a fallback and English profiles need no translation', () => {
  expect(localizedTastingNotes('tr', ['Bal'], null)).toEqual({ tastingNotes: ['Bal'], tastingNotesTr: ['Bal'] });
  expect(localizedTastingNotes('en', ['Honey'], null).tastingNotesTr).toBeUndefined();
});
