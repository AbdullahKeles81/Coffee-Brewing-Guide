// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { BrewMusicController } from './lib/brewMusicPlayer.ts';
import App from './App.tsx';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from './data/initialData.ts';
import { generateVaultKey, readPendingEdits, readPendingDeletes, saveStoredVaultKey } from './lib/cloudSync.ts';
import { createEmptyAchievementState } from './lib/achievements.ts';
import { TRANSLATIONS } from './i18n/translations.ts';

async function mountApp(delayPull?: Promise<void>, acceptWrites = false) {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', () => {});
  const requests: RequestInit[] = [];
  const remote = {
    prefs: { lang: 'en', tempUnit: 'C', activeRoastId: INITIAL_ROASTS[0].id, activeDripperId: 'v60', selectedRecipes: {} },
    roasts: INITIAL_ROASTS, drippers: INITIAL_DRIPPERS, recipes: INITIAL_RECIPES, logs: INITIAL_LOGS,
    achievements: createEmptyAchievementState(),
  };
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    requests.push(init);
    if (init.method === 'GET') await delayPull;
    if (!acceptWrites && init.method === 'PUT') return Response.json({ error: 'vault_not_found' }, { status: 404 });
    if (init.method === 'PUT') return Response.json({
      ok: true, updatedAt: new Date().toISOString(), achievements: JSON.parse(String(init.body)).achievements,
    });
    return Response.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      ...remote,
    });
  });
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  await act(async () => root.render(<StrictMode><App /></StrictMode>));
  const click = async (label: string) => {
    const button = Array.from(container.querySelectorAll('button')).find((element) =>
      element.getAttribute('aria-label') === label || element.textContent?.trim() === label);
    if (!button) throw new Error(`Missing button: ${label}`);
    await act(async () => button.click());
  };
  const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  const reload = async () => {
    await act(async () => root.render(null));
    await act(async () => root.render(<StrictMode><App /></StrictMode>));
  };
  return { container, requests, click, flush, reload, remote };
}

test('StrictMode loads a stored vault once, omits hydration writes and displays a PUT 404', async () => {
  saveStoredVaultKey(generateVaultKey());
  const { requests, click, flush, container } = await mountApp();
  await flush();
  expect(requests.map((request) => request.method)).toEqual(['GET']);
  await click('TR');
  await flush();
  expect(requests.map((request) => request.method)).toEqual(['GET', 'PUT']);
  expect(JSON.parse(String(requests[1].body))).toMatchObject({
    prefs: { lang: 'tr' }, roasts: [], drippers: [], recipes: [], logs: [],
  });
  expect(container.textContent).toContain(TRANSLATIONS.tr.cloudSyncErrorNotFound);
});

test('enabling sync creates the vault without fetching it again', async () => {
  const { requests, click, flush } = await mountApp();
  await click(TRANSLATIONS.en.baristaProfile);
  await click(TRANSLATIONS.en.cloudSyncEnableBtn);
  await flush();
  expect(requests.map((request) => request.method)).toEqual(['POST']);
});

test('connecting to a vault makes one GET without echoing the snapshot', async () => {
  const { requests, click, flush, container } = await mountApp();
  await click(TRANSLATIONS.en.baristaProfile);
  const input = container.querySelector<HTMLInputElement>('#cloudSyncCodeInput')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, generateVaultKey());
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click(TRANSLATIONS.en.cloudSyncConnectBtn);
  await flush();
  expect(requests.map((request) => request.method)).toEqual(['GET']);
});

test('a failed WebGL renderer leaves the timer in 2D with a fresh StrictMode music controller', async () => {
  const { container } = await mountApp();
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const subscribe = vi.spyOn(BrewMusicController.prototype, 'subscribe');
  const dispose = vi.spyOn(BrewMusicController.prototype, 'dispose');
  onTestFinished(() => { vi.restoreAllMocks(); });
  const start = Array.from(container.querySelectorAll('button')).find((button) =>
    button.textContent?.includes(TRANSLATIONS.en.startBrewRoutine))!;
  await act(async () => {
    start.click();
    await import('./components/BrewRitual3DCanvas.tsx');
  });
  await act(async () => { await vi.dynamicImportSettled(); });
  expect(context).toHaveBeenCalled();
  expect(errors.mock.calls.flat().join(' ')).toContain('WebGL');
  expect(container.querySelector('[data-testid="scene-3d-toggle"]')?.getAttribute('aria-pressed')).toBe('false');
  expect(container.textContent).toContain(TRANSLATIONS.en.totalElapsed);
  expect(subscribe).toHaveBeenCalledTimes(2);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(subscribe.mock.contexts[0]).not.toBe(subscribe.mock.contexts[1]);
});

test('a late initial pull cannot overwrite an edit made before the first debounce', async () => {
  saveStoredVaultKey(generateVaultKey());
  let release!: () => void;
  const { requests, click, flush } = await mountApp(new Promise<void>((resolve) => { release = resolve; }));
  await click('TR');
  await act(async () => release());
  await flush();
  expect(requests.map((request) => request.method)).toEqual(['GET', 'PUT']);
  expect(JSON.parse(String(requests[1].body)).prefs.lang).toBe('tr');
});

function setOnline(initial: boolean) {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(initial);
  onTestFinished(() => { online.mockRestore(); });
  return (value: boolean) => online.mockReturnValue(value);
}

test.each(['en', 'tr'] as const)('reset requires explicit confirmation and warns connected users (%s)', async lang => {
  saveStoredVaultKey(generateVaultKey());
  const { container, requests, click, flush } = await mountApp(undefined, true);
  if (lang === 'tr') await click('TR');
  await flush();
  requests.length = 0;
  const t = TRANSLATIONS[lang];
  await click(t.baristaProfile);
  await click(t.resetDemoDataBtn);
  const dialog = container.querySelector('[role="alertdialog"]')!;
  expect(dialog.textContent).toContain(t.resetConfirmBody);
  expect(dialog.textContent).toContain(t.resetCloudWarning);
  await click(t.cancel);
  await flush();
  expect(requests).toHaveLength(0);
  await click(t.resetDemoDataBtn);
  await click(t.resetConfirmBtn);
  await flush();
  expect(requests.map(r => r.method)).toEqual(['PUT']);
  expect(JSON.parse(String(requests[0].body))).toMatchObject({ replaceAll: true, achievements: createEmptyAchievementState() });
  expect(container.querySelector('[role="alertdialog"]')).toBeNull();
});

test('local reset omits the cloud warning and Escape preserves personal data', async () => {
  localStorage.setItem('drip_ratio_logs_v1', '[]');
  const { container, click } = await mountApp();
  const t = TRANSLATIONS.en;
  await click(t.baristaProfile);
  await click(t.resetDemoDataBtn);
  const dialog = container.querySelector('[role="alertdialog"]')!;
  expect(dialog.textContent).not.toContain(t.resetCloudWarning);
  await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(localStorage.getItem('drip_ratio_logs_v1')).toBe('[]');
  await click(t.resetDemoDataBtn);
  await click(t.resetConfirmBtn);
  expect(JSON.parse(localStorage.getItem('drip_ratio_logs_v1')!)).toHaveLength(INITIAL_LOGS.length);
});

test('an offline log, deletion and preference survive a reload before debounce and merge with another device', async () => {
  const online = setOnline(false);
  saveStoredVaultKey(generateVaultKey());
  const { requests, click, flush, reload, remote } = await mountApp(undefined, true);
  const t = TRANSLATIONS.en;
  await click(t.navLog);
  await click(t.deleteEntry + ' ' + INITIAL_LOGS[0].coffeeName);
  await click(t.logNewBrew);
  await click(t.saveLogEntry);
  await click('TR');
  expect(requests).toHaveLength(0);
  const dirty = readPendingEdits()!;
  expect(dirty.ids.logs).toHaveLength(1);
  expect(readPendingDeletes().logs).toEqual([INITIAL_LOGS[0].id]);
  remote.logs = [{ ...INITIAL_LOGS[1], id: 'remote' }, INITIAL_LOGS[0]];
  remote.prefs.tempUnit = 'F';
  online(true);
  await reload();
  await flush();
  expect(requests.map(r => r.method)).toEqual(['GET', 'PUT']);
  const body = JSON.parse(String(requests[1].body));
  expect(body.prefs).toMatchObject({ lang: 'tr', tempUnit: 'F' });
  expect(body.logs).toHaveLength(1);
  expect(body.logs[0].id).toBe(dirty.ids.logs[0]);
  expect(body.deletedIds.logs).toEqual([INITIAL_LOGS[0].id]);
  expect(JSON.parse(localStorage.getItem('drip_ratio_logs_v1')!).map((l: { id: string }) => l.id))
    .toEqual([dirty.ids.logs[0], 'remote']);
  expect(readPendingEdits()).toBeNull();
  expect(readPendingDeletes().logs).toEqual([]);
});

test('Sync Now pulls without echoing clean rows and merges unsent edits before PUT', async () => {
  saveStoredVaultKey(generateVaultKey());
  const { requests, click, flush, remote } = await mountApp(undefined, true);
  remote.logs = [{ ...INITIAL_LOGS[1], id: 'otherDevice' }];
  await click(TRANSLATIONS.en.baristaProfile);
  await click(TRANSLATIONS.en.cloudSyncSyncNowBtn);
  await flush();
  expect(requests.map(r => r.method)).toEqual(['GET', 'GET']);
  expect(localStorage.getItem('drip_ratio_logs_v1')).toContain('otherDevice');
  await click('TR');
  remote.prefs.tempUnit = 'F';
  remote.logs = [];
  await click(TRANSLATIONS.tr.cloudSyncSyncNowBtn);
  await flush();
  expect(requests.map(r => r.method)).toEqual(['GET', 'GET', 'GET', 'PUT']);
  expect(JSON.parse(String(requests[3].body))).toMatchObject({
    logs: [], recipes: [], drippers: [], roasts: [], prefs: { lang: 'tr', tempUnit: 'F' },
  });
  expect(localStorage.getItem('drip_ratio_logs_v1')).toBe('[]');
});

test('a confirmed offline reset survives restart and a rejected write until reconnect', async () => {
  const online = setOnline(false);
  saveStoredVaultKey(generateVaultKey());
  const { requests, click, reload, remote } = await mountApp();
  await click(TRANSLATIONS.en.baristaProfile);
  await click(TRANSLATIONS.en.resetDemoDataBtn);
  await click(TRANSLATIONS.en.resetConfirmBtn);
  await reload();
  remote.logs = [{ ...INITIAL_LOGS[0], id: 'stale' }];
  remote.achievements.counters.totalRealBrews = 99;
  online(true);
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(requests.map(r => r.method)).toEqual(['GET', 'PUT']);
  const body = JSON.parse(String(requests[1].body));
  expect(body.replaceAll).toBe(true);
  expect(body.achievements.counters.totalRealBrews).toBe(0);
  expect(body.logs).toHaveLength(INITIAL_LOGS.length);
  expect(readPendingEdits()?.replaceAll).toBe(true);
  await click(TRANSLATIONS.en.baristaProfile);
  await click(TRANSLATIONS.en.cloudSyncDisconnectBtn);
  expect(readPendingEdits()).toBeNull();
});

test('a failed offline recipe upload stays queued across restarts and only pushes the edited row', async () => {
  const online = setOnline(false);
  saveStoredVaultKey(generateVaultKey());
  const { requests, container, click, reload, remote } = await mountApp();
  await click(TRANSLATIONS.en.navRecipes);
  const adjust = container.querySelector<HTMLButtonElement>('[aria-label^="Decrease score for"]')!;
  await act(async () => adjust.click());
  const [id] = readPendingEdits()!.ids.recipes;
  const edited = INITIAL_RECIPES.find(row => row.id === id)!;
  const other = INITIAL_RECIPES.find(row => row.id !== id)!;
  remote.recipes = remote.recipes.map(row => row.id === other.id ? { ...row, title: 'Remote change' } : row);
  online(true);
  await reload();
  expect(requests.map(r => r.method)).toEqual(['GET', 'PUT']);
  const body = JSON.parse(String(requests[1].body));
  expect(body.recipes).toHaveLength(1);
  expect(body.recipes[0]).toMatchObject({ id: edited.id, points: edited.points - 0.5 });
  expect(localStorage.getItem('drip_ratio_recipes_v2')).toContain('Remote change');
  expect(readPendingEdits()?.ids.recipes).toEqual([id]);
  await reload();
  expect(JSON.parse(String(requests[3].body)).recipes).toEqual(body.recipes);
});

test('an acknowledgement cannot clear a newer edit that arrived during a PUT', async () => {
  saveStoredVaultKey(generateVaultKey());
  const { click, flush } = await mountApp(undefined, true);
  let finish!: () => void;
  const delayed = new Promise<void>(resolve => { finish = resolve; });
  const writes: RequestInit[] = [];
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    writes.push(init);
    await delayed;
    return Response.json({ ok: true, updatedAt: new Date().toISOString() });
  });
  await click('TR');
  await flush();
  await click(TRANSLATIONS.tr.navLog);
  await click(TRANSLATIONS.tr.logNewBrew);
  await click(TRANSLATIONS.tr.saveLogEntry);
  await act(async () => finish());
  expect(readPendingEdits()?.ids.logs).toHaveLength(1);
  await flush();
  expect(writes).toHaveLength(2);
  expect(JSON.parse(String(writes[1].body)).logs).toHaveLength(1);
  expect(readPendingEdits()).toBeNull();
});

test('shows a visible storage quota alert when localStorage fails, allows dismissing, and re-alerts on subsequent failures', async () => {
  const { container, click } = await mountApp();
  const originalSetItem = Storage.prototype.setItem;
  let shouldFail = true;
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key: string,
    value: string
  ) {
    if (shouldFail && key === 'drip_ratio_logs_v1') {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    }
    return originalSetItem.call(this, key, value);
  });
  onTestFinished(() => {
    spy.mockRestore();
  });

  const t = TRANSLATIONS.en;
  await click(t.navLog);
  await click(t.logNewBrew);
  await click(t.saveLogEntry);

  const alert = container.querySelector('[role="alert"]');
  expect(alert).not.toBeNull();
  expect(alert!.textContent).toContain(t.storageWarningBody);
  expect(alert!.textContent).toContain(t.storageWarningExportBtn);

  await click(t.storageWarningDismissBtn);
  expect(container.querySelector('[role="alert"]')).toBeNull();

  await vi.advanceTimersByTimeAsync(1);
  await click(t.logNewBrew);
  await click(t.saveLogEntry);
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(t.storageWarningBody);

  shouldFail = false;
});
