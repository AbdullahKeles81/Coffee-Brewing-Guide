import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateVaultKey,
  isValidVaultKey,
  normalizeVaultKey,
} from './cloudSync.ts';

test('generateVaultKey produces valid canonical DRIP keys with high uniqueness', () => {
  const keys = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const key = generateVaultKey();
    assert.match(key, /^DRIP(-[0-9A-HJKMNP-TV-Z]{5}){5}$/);
    assert.equal(isValidVaultKey(key), true);
    keys.add(key);
  }
  assert.equal(keys.size, 20);
});

test('normalizeVaultKey handles lowercase, spaces, missing hyphens, and optional DRIP prefix', () => {
  const key = generateVaultKey();
  const compact = key.replace(/^DRIP-/, '').replace(/-/g, '').toLowerCase();
  assert.equal(normalizeVaultKey(compact), key);
  assert.equal(normalizeVaultKey(`  ${key.toLowerCase()}  `), key);
  assert.equal(normalizeVaultKey(key.replace(/-/g, ' ')), key);
});

test('normalizeVaultKey and isValidVaultKey reject invalid characters and lengths', () => {
  assert.equal(normalizeVaultKey(''), null);
  assert.equal(normalizeVaultKey('DRIP-12345'), null);
  // Crockford Base32 excludes I, L, O, U
  assert.equal(normalizeVaultKey('DRIP-IIIII-LLLLL-OOOOO-UUUUU-12345'), null);
  assert.equal(isValidVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQR'), true);
  assert.equal(isValidVaultKey('DRIP-01234-56789-ABCDE-FGHJK-MNPQ'), false);
});
