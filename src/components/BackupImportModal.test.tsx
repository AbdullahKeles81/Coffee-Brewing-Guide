// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import App from '../App.tsx';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { createEmptyAchievementState } from '../lib/achievements.ts';
import {
  emptyPendingDeletes, generateVaultKey, readPendingDeletes, readPendingEdits, readStoredVaultKey,
  savePendingDeletes, saveStoredVaultKey, type CloudVaultSnapshot,
} from '../lib/cloudSync.ts';

const t = TRANSLATIONS.en.backupImport;
const now = '2026-01-15T00:00:00.000Z';
function backup(): CloudVaultSnapshot {
  return {
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: INITIAL_ROASTS[0].id, activeDripperId: 'v60', selectedRecipes: {} },
    roasts: [...INITIAL_ROASTS], drippers: INITIAL_DRIPPERS, recipes: INITIAL_RECIPES,
    logs: INITIAL_LOGS, achievements: createEmptyAchievementState(), pourSequences: {},
  };
}

const extra = { ...INITIAL_ROASTS[0], id: 'restored', name: 'New coffee' };
const conflict = { ...INITIAL_ROASTS[0], name: 'Changed coffee' };
const file = { ...backup(), roasts: [extra, conflict] };

async function mount(mode: 'local' | 'connected' | 'offline' | 'missing' | 'error') {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', () => {});
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(mode !== 'offline');
  const key = generateVaultKey();
  if (mode !== 'local') saveStoredVaultKey(key);
  if (mode === 'offline') savePendingDeletes({ ...emptyPendingDeletes(), roasts: ['restored', 'other'] });
  const remote = backup();
  const calls: RequestInit[] = [];
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    calls.push(init);
    if (mode === 'missing') return Response.json({ error: 'vault_not_found' }, { status: 404 });
    if (mode === 'error') throw new Error('unreachable');
    return Response.json({ ok: true, updatedAt: now, ...remote });
  });
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    localStorage.clear();
    online.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  await act(async () => root.render(<App />));
  function button(label: string) {
    const found = Array.from(container.querySelectorAll('button')).find(b =>
      b.getAttribute('aria-label') === label || b.textContent?.trim() === label);
    if (!found) throw new Error('Missing button ' + label);
    return found;
  }
  async function click(label: string) {
    await act(async () => button(label).click());
  }
  async function upload(data: unknown) {
    const input = container.querySelector<HTMLInputElement>('input[type=file][accept=".json,application/json"]')!;
    const blob = new File([JSON.stringify(data)], 'backup.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [blob] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  }
  const checkbox = (label: string) => container.querySelector<HTMLInputElement>(`input[type=checkbox][aria-label="${label}"]`)!;
  const readRoasts = () => JSON.parse(localStorage.getItem('drip_ratio_roasts_v1')!) as CloudVaultSnapshot['roasts'];
  const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  await click(TRANSLATIONS.en.baristaProfile);
  expect(button('Export JSON')).toBeTruthy();
  await click('Import JSON');
  calls.length = 0;
  return { key, calls, container, remote, button, click, upload, checkbox, readRoasts, flush };
}

test('inspects the connected vault, shows live field differences and pushes just selected rows', async () => {
  const { calls, key, container, remote, click, button, upload, checkbox, readRoasts, flush } = await mount('connected');
  remote.roasts[0] = { ...INITIAL_ROASTS[0], name: 'Live coffee' };
  await upload(file);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ method: 'GET', headers: { 'X-Vault-Key': key } });
  const dialog = container.querySelector('dialog')!;
  expect(dialog.textContent).toContain(t.found);
  expect(dialog.textContent).toContain(new Date(now).toLocaleString('en'));
  expect(dialog.querySelector('dd')?.textContent).toBe('Live coffee→Changed coffee');
  expect(checkbox(extra.name).checked).toBe(true);
  expect(checkbox(conflict.name).checked).toBe(false);
  await act(async () => checkbox(extra.name).click());
  expect(button('Import Selected (0)').disabled).toBe(true);
  await act(async () => checkbox(conflict.name).click());
  expect(checkbox(conflict.name).checked).toBe(true);
  await click(t.include);
  expect(button('Import Selected (2)').disabled).toBe(false);
  await click(t.clearAll);
  expect(button('Import Selected (0)').disabled).toBe(true);
  await click(t.newOnly);
  await click('Import Selected (1)');
  expect(readRoasts().map(r => r.name)).toContain('Live coffee');
  expect(readRoasts().map(r => r.name)).toContain(extra.name);
  expect(readRoasts().map(r => r.name)).not.toContain(conflict.name);
  expect(container.querySelector('dialog')).toBeNull();
  expect(container.querySelector('[role=status]')?.textContent).toContain('1 new');
  expect(container.querySelector('[role=alert]')).toBeNull();
  await click(t.dismiss);
  await flush();
  expect(calls.map(r => r.method)).toEqual(['GET', 'PUT']);
  expect(JSON.parse(String(calls[1].body))).toMatchObject({
    roasts: [extra], drippers: [], logs: [], recipes: [], prefsChanged: false,
  });
});

test.each(['missing', 'error'] as const)('uses local data on %s cloud response', async mode => {
  const { container, calls, upload, click, readRoasts } = await mount(mode);
  await upload(file);
  expect(calls.map(r => r.method)).toEqual(['GET']);
  expect(container.querySelector('dialog')?.textContent).toContain(mode === 'missing' ? t.not_found : t.error);
  await click('Import Selected (1)');
  expect(readRoasts()).toContainEqual(extra);
});

test('offline selective merge clears only the restored pending deletion and persists its edit', async () => {
  const { container, calls, upload, click, readRoasts } = await mount('offline');
  await upload(file);
  expect(container.textContent).toContain(t.offline);
  expect(container.textContent).toContain(t.retry);
  await click('Import Selected (1)');
  expect(readRoasts()).toContainEqual(extra);
  expect(readRoasts()[0].name).toBe(INITIAL_ROASTS[0].name);
  expect(readPendingDeletes().roasts).toEqual(['other']);
  expect(readPendingEdits()?.ids.roasts).toEqual(['restored']);
  expect(readPendingEdits()?.replaceAll).toBe(false);
  expect(calls).toEqual([]);
});

test('full restore persists explicit cloud replacement even while offline', async () => {
  const { container, calls, upload, click, checkbox, readRoasts } = await mount('offline');
  await upload(file);
  await click(t.include);
  await act(async () => checkbox(t.restore).click());
  expect(container.textContent).toContain(t.cloudWarning);
  await click('Import Selected (4)');
  expect(readRoasts()).toEqual([extra, conflict]);
  expect(readPendingDeletes()).toEqual(emptyPendingDeletes());
  expect(readPendingEdits()).toMatchObject({ replaceAll: true, clearLegacyPourSequences: true });
  expect(calls).toEqual([]);
});

test('manual code check is read-only and cannot turn a device conflict into an automatic overwrite', async () => {
  const { container, key, calls, remote, upload, click, checkbox, readRoasts } = await mount('local');
  remote.roasts = [extra, conflict];
  await upload(file);
  expect(container.textContent).toContain(t.local);
  expect(calls).toEqual([]);
  const input = container.querySelector<HTMLInputElement>('input[placeholder^="DRIP"]')!;
  async function check(code: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, code);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(t.check);
  }
  await check('invalid');
  expect(container.textContent).toContain(t.invalid_code);
  expect(calls).toEqual([]);
  await check(key.toLowerCase());
  expect(calls[0]).toMatchObject({ method: 'GET', headers: { 'X-Vault-Key': key } });
  await click(t.compare);
  expect(container.textContent).toContain(t.matchesCloud);
  expect(container.querySelector('dialog')?.textContent).not.toContain(t.apply);
  await click(t.back);
  expect(checkbox(conflict.name).checked).toBe(false);
  await click('Import Selected (1)');
  expect(readRoasts()[0].name).toBe(INITIAL_ROASTS[0].name);
  expect(readStoredVaultKey()).toBeNull();
  expect(calls).toHaveLength(1);
});

test('bad files never trigger inspection and a matching backup has no import action', async () => {
  const { container, calls, upload } = await mount('connected');
  await upload({});
  expect(container.textContent).toContain(t.invalid_backup_format);
  expect(calls).toHaveLength(0);
  await upload(backup());
  expect(container.textContent).toContain(t.matches);
  expect(container.querySelector('dialog')?.textContent).not.toContain(t.apply);
});

test('unsent preference edits survive inspection and sync alongside the selected coffee', async () => {
  const { container, calls, upload, click, flush } = await mount('connected');
  await click(t.close);
  await click(TRANSLATIONS.en.baristaProfile);
  await click('°F');
  await click(t.button);
  await upload(file);
  expect(container.querySelector('dialog')?.textContent).toContain('F→C');
  await click('Import Selected (1)');
  await flush();
  expect(JSON.parse(String(calls[1].body))).toMatchObject({ prefs: { tempUnit: 'F' }, roasts: [extra] });
});

test('a cloud refresh during review requires rechecking a newly created conflict', async () => {
  const { container, remote, upload, click, checkbox } = await mount('connected');
  await upload(file);
  expect(checkbox(extra.name).checked).toBe(true);
  remote.roasts.push({ ...extra, name: 'Edited elsewhere' });
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(container.querySelector('dialog')?.textContent).not.toContain(t.apply);
  await click(t.refresh);
  expect(checkbox(extra.name).checked).toBe(false);
  expect(container.querySelector('dialog')?.textContent).toContain('Edited elsewhere→New coffee');
});

test('a full restore can intentionally leave recipes empty across subsequent pulls', async () => {
  const { remote, calls, upload, click, checkbox, flush } = await mount('connected');
  await upload({ ...backup(), recipes: [] });
  await act(async () => checkbox(t.restore).click());
  await click(`Import Selected (${INITIAL_RECIPES.length})`);
  await flush();
  expect(JSON.parse(String(calls[1].body))).toMatchObject({
    replaceAll: true, clearLegacyPourSequences: true, recipes: [],
  });
  remote.recipes = [];
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(localStorage.getItem('drip_ratio_recipes_v2')).toBe('[]');
});

test('preferences require opt-in, badges merge by default, and the summary follows the imported language', async () => {
  const { container, upload, click } = await mount('local');
  const incoming = backup();
  incoming.prefs.lang = 'tr';
  incoming.achievements!.counters.stickerDownloads = 3;
  await upload(incoming);
  const boxes = container.querySelectorAll<HTMLInputElement>('dialog input[type=checkbox]');
  expect(boxes[0].checked).toBe(false);
  expect(boxes[1].checked).toBe(true);
  await act(async () => boxes[0].click());
  await click('Import Selected (2)');
  expect(localStorage.getItem('drip_ratio_lang')).toBe('tr');
  expect(JSON.parse(localStorage.getItem('drip_ratio_achievements_v1')!).counters.stickerDownloads).toBe(3);
  const tr = TRANSLATIONS.tr;
  expect(container.querySelector('[role=status]')?.textContent).toContain(tr.backupImport.summary(0, 0, 0, 2));
  await click(tr.baristaProfile);
  await click('JSON Yükle');
  await upload(incoming);
  expect(container.textContent).toContain(tr.backupImport.matches);
});
