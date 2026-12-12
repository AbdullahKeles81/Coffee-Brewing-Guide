// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { BrewMusicController } from './lib/brewMusicPlayer.ts';
import App from './App.tsx';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from './data/initialData.ts';
import { generateVaultKey, saveStoredVaultKey } from './lib/cloudSync.ts';
import { createEmptyAchievementState } from './lib/achievements.ts';
import { TRANSLATIONS } from './i18n/translations.ts';

async function mountApp(delayPull?: Promise<void>) {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('scrollTo', () => {});
  const requests: RequestInit[] = [];
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    requests.push(init);
    if (init.method === 'GET') await delayPull;
    if (init.method === 'PUT') return Response.json({ error: 'vault_not_found' }, { status: 404 });
    return Response.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      prefs: { lang: 'en', tempUnit: 'C', activeRoastId: INITIAL_ROASTS[0].id, activeDripperId: 'v60', selectedRecipes: {} },
      roasts: INITIAL_ROASTS, drippers: INITIAL_DRIPPERS, recipes: INITIAL_RECIPES, logs: INITIAL_LOGS,
      achievements: createEmptyAchievementState(),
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
  return { container, requests, click, flush };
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
