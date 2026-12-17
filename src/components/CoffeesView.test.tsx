// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import App from '../App.tsx';
import { INITIAL_DRIPPERS, INITIAL_LOGS, INITIAL_RECIPES, INITIAL_ROASTS } from '../data/initialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { createEmptyAchievementState } from '../lib/achievements.ts';
import { toIsoDateOffset } from '../lib/brewMath.ts';
import { generateVaultKey, saveStoredVaultKey } from '../lib/cloudSync.ts';

const roastKey = 'drip_ratio_active_roast_v1';
const dripperKey = 'drip_ratio_active_dripper_v1';
const [ethiopia, colombia, kenya] = INITIAL_ROASTS;
const t = TRANSLATIONS.en;

async function mountApp() {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const scroll = vi.fn();
  vi.stubGlobal('scrollTo', scroll);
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
  const render = () => act(async () => root.render(<StrictMode><App /></StrictMode>));
  const reload = async () => {
    await act(async () => root.render(null));
    await render();
  };
  const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  await render();
  await flush();
  scroll.mockClear();
  return { container, scroll, reload, flush };
}

function button(scope: ParentNode, label: string) {
  const match = Array.from(scope.querySelectorAll('button')).find(node =>
    node.getAttribute('aria-label') === label || node.textContent?.trim() === label);
  if (!match) throw new Error(`Missing button: ${label}`);
  return match;
}

async function click(scope: ParentNode, label: string) {
  await act(async () => button(scope, label).click());
}

async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function card(scope: ParentNode, name: string) {
  const match = Array.from(scope.querySelectorAll('article')).find(article => article.getAttribute('aria-label') === name);
  if (!match) throw new Error(`Missing coffee: ${name}`);
  return match;
}

test('quick switching preserves the rail and scroll, and restores both selections after a reload', async () => {
  localStorage.setItem('drip_ratio_logs_v1', JSON.stringify([{ ...INITIAL_LOGS[0], id: 'personal', isDemo: false }]));
  const { container, reload, scroll, flush } = await mountApp();
  const rail = () => container.querySelector('[role="group"][aria-label="My Coffees"]')!;
  const original = rail();
  const pills = original.querySelectorAll('button');
  expect(pills).toHaveLength(INITIAL_ROASTS.length);
  expect(Array.from(pills).every(pill => pill.type === 'button' && !pill.form)).toBe(true);
  expect(container.textContent).toContain(t.dialIn.prompt);
  original.scrollLeft = 120;
  await act(async () => pills[1].click());
  await flush();
  expect(rail()).toBe(original);
  expect(rail().scrollLeft).toBe(120);
  expect(pills[1].getAttribute('aria-pressed')).toBe('true');
  expect(container.querySelector('main h3')?.textContent).toBe(colombia.name);
  expect(container.textContent).toContain(t.firstCoffeeBrew);
  expect(scroll).not.toHaveBeenCalled();
  expect(localStorage.getItem(roastKey)).toBe(colombia.id);

  const dripper = () => Array.from(container.querySelectorAll('button[aria-pressed]'))
    .find(node => node.querySelector('h4')?.textContent === INITIAL_DRIPPERS[1].name) as HTMLButtonElement;
  await act(async () => dripper().click());
  expect(localStorage.getItem(dripperKey)).toBe(INITIAL_DRIPPERS[1].id);
  await reload();
  expect(rail().querySelector('[aria-pressed="true"]')?.textContent).toContain(colombia.name);
  expect(dripper().getAttribute('aria-pressed')).toBe('true');
});

test('stale local selections fall back to the first coffee and V60', async () => {
  localStorage.setItem(roastKey, 'removed');
  localStorage.setItem(dripperKey, 'removed');
  localStorage.setItem('drip_ratio_roasts_v1', '[]');
  localStorage.setItem('drip_ratio_drippers_v2', '[]');
  await mountApp();
  expect(localStorage.getItem(roastKey)).toBe(ethiopia.id);
  expect(localStorage.getItem(dripperKey)).toBe('v60');
});

test('pending offline edits take precedence over older local selections', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  onTestFinished(() => { online.mockRestore(); });
  saveStoredVaultKey(generateVaultKey());
  const { container, reload } = await mountApp();
  const pills = container.querySelectorAll<HTMLButtonElement>('[aria-label="My Coffees"] button');
  const dripper = Array.from(container.querySelectorAll('button')).find(node =>
    node.querySelector('h4')?.textContent === INITIAL_DRIPPERS[1].name)!;
  await act(async () => {
    pills[1].click();
    dripper.click();
  });
  localStorage.setItem(roastKey, ethiopia.id);
  localStorage.setItem(dripperKey, 'v60');
  await reload();
  expect(localStorage.getItem(roastKey)).toBe(colombia.id);
  expect(localStorage.getItem(dripperKey)).toBe(INITIAL_DRIPPERS[1].id);
});

test('hydrating a vault over different local selections makes just one GET and no PUT', async () => {
  localStorage.setItem(roastKey, colombia.id);
  localStorage.setItem(dripperKey, INITIAL_DRIPPERS[1].id);
  saveStoredVaultKey(generateVaultKey());
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
    requests.push(init.method!);
    return Response.json({
      ok: true, updatedAt: new Date().toISOString(),
      prefs: { lang: 'en', tempUnit: 'C', activeRoastId: kenya.id, activeDripperId: 'v60', selectedRecipes: {} },
      roasts: INITIAL_ROASTS, drippers: INITIAL_DRIPPERS, recipes: INITIAL_RECIPES, logs: INITIAL_LOGS,
      achievements: createEmptyAchievementState(),
    });
  });
  await mountApp();
  expect(requests).toEqual(['GET']);
  expect(localStorage.getItem(roastKey)).toBe(kenya.id);
  expect(localStorage.getItem(dripperKey)).toBe('v60');
});

test.each(['en', 'tr'] as const)('home and profile open the shelf with four primary and bottom tabs (%s)', async lang => {
  localStorage.setItem('drip_ratio_lang', lang);
  const { container } = await mountApp();
  const labels = TRANSLATIONS[lang];
  const checkNav = () => {
    for (const nav of ['Bottom navigation', 'Primary navigation']) {
      const items = container.querySelectorAll(`nav[aria-label="${nav}"] button`);
      expect(Array.from(items, item => item.textContent?.trim())).toEqual([
        labels.navBrew, labels.navCalculator, labels.navRecipes, labels.navLog,
      ]);
    }
  };
  checkNav();
  await click(container, labels.allCoffeesBtn);
  expect(container.querySelector('h1')?.textContent).toBe(labels.headerCoffees);
  checkNav();
  await click(container, `← ${labels.navBrew}`);
  await click(container, labels.baristaProfile);
  const shortcut = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'))
    .find(node => node.textContent?.includes(labels.myCoffeesLabel))!;
  expect(shortcut.textContent).toContain(String(INITIAL_ROASTS.length));
  await act(async () => shortcut.click());
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(container.querySelector('main h2')?.textContent).toBe(labels.myCoffeesLabel);
  checkNav();
  if (lang === 'tr') {
    await click(container, 'Çift Yıkanmış');
    expect(container.querySelectorAll('article')).toHaveLength(1);
    expect(card(container, kenya.name).textContent).toContain('Frenk Üzümü');
  }
});

test('the profile shortcut closes an active brew session before opening the shelf', async () => {
  localStorage.setItem('drip_ratio_show_3d_v1', 'false');
  const { container } = await mountApp();
  const start = Array.from(container.querySelectorAll('button')).find(node =>
    node.textContent?.includes(t.startBrewRoutine))!;
  await act(async () => start.click());
  expect(container.querySelector('h1')?.textContent).toBe(t.headerSession);
  await click(container, t.baristaProfile);
  const shortcut = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'))
    .find(node => node.textContent?.includes(t.myCoffeesLabel))!;
  await act(async () => shortcut.click());
  expect(container.querySelector('h1')?.textContent).toBe(t.headerCoffees);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(container.querySelectorAll('[aria-label="Bottom navigation"] button')).toHaveLength(4);
});

test('shelf KPIs, scores and most recent method use trimmed case-insensitive coffee names', async () => {
  localStorage.setItem('drip_ratio_logs_v1', JSON.stringify([
    { ...INITIAL_LOGS[0], coffeeName: `  ${colombia.name.toUpperCase()} `, score: 8, brewedAt: '2025-01-01T00:00:00Z' },
    { ...INITIAL_LOGS[1], coffeeName: colombia.name, score: 9, brewedAt: '2025-02-01T00:00:00Z' },
  ]));
  const { container } = await mountApp();
  await click(container, t.allCoffeesBtn);
  const values = (scope: ParentNode) => Array.from(scope.querySelectorAll('dd'), node => node.textContent);
  expect(values(container.querySelector('main dl')!)).toEqual(['3', ethiopia.name, colombia.name]);
  expect(values(card(container, colombia.name))).toEqual(['2', '8.5', INITIAL_LOGS[1].methodLabel]);
  expect(values(card(container, kenya.name))).toEqual(['0', '—', '—']);
  await click(card(container, kenya.name), t.setActiveCoffee);
  expect(values(container.querySelector('main dl')!)[1]).toBe(kenya.name);
  expect(button(card(container, kenya.name), 'Active ✓').disabled).toBe(true);
  expect(localStorage.getItem(roastKey)).toBe(kenya.id);
  await click(card(container, colombia.name), `${t.brewWithThis} →`);
  expect(container.querySelector('main h3')?.textContent).toBe(colombia.name);
  expect(localStorage.getItem(roastKey)).toBe(colombia.id);
});

test('coffee search covers both languages and combines with the process filter and reset', async () => {
  const { container } = await mountApp();
  await click(container, t.allCoffeesBtn);
  const search = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  for (const query of ['paraíso', 'Pink Bourbon', 'thermal', 'termal', 'hibiscus', 'ŞEKER']) {
    await typeInto(search, query);
    expect(container.querySelectorAll('article')).toHaveLength(1);
    expect(card(container, colombia.name)).toBeTruthy();
  }
  await click(container, 'Double Washed');
  expect(container.textContent).toContain(t.noCoffeesFound);
  await click(container, t.resetCoffeeFilters);
  expect(search.value).toBe('');
  expect(container.querySelectorAll('article')).toHaveLength(3);
  await click(container, 'Washed');
  expect(container.querySelectorAll('article')).toHaveLength(2);
});

test('freshness uses roast dates at both ends of the peak window', async () => {
  localStorage.setItem('drip_ratio_roasts_v1', JSON.stringify([3, 4, 28, 29].map(days => ({
    ...ethiopia, id: String(days), name: `Lot ${days}`, roastDate: toIsoDateOffset(days),
  }))));
  const { container } = await mountApp();
  expect(container.textContent).toContain('Degassing · 3 days');
  await click(container, t.allCoffeesBtn);
  expect(card(container, 'Lot 3').textContent).toContain('Degassing · 3 days');
  expect(card(container, 'Lot 4').textContent).toContain('Peak · 4 days');
  expect(card(container, 'Lot 28').textContent).toContain('Peak · 28 days');
  expect(card(container, 'Lot 29').textContent).toContain('Rested · 29 days');
});

test('add, edit and confirm or cancel deletion, including the last-coffee guard', async () => {
  localStorage.setItem('drip_ratio_roasts_v1', JSON.stringify([ethiopia]));
  const { container } = await mountApp();
  await click(container, t.allCoffeesBtn);
  const editName = async (name: string) => {
    await typeInto(container.querySelector<HTMLInputElement>('#coffeeNameInput')!, name);
    await click(container, t.saveCoffeeBtn);
  };
  await click(container, '+ New Coffee');
  await editName('Costa Rica');
  await click(card(container, 'Costa Rica'), 'Edit Costa Rica');
  await editName('Costa Rica Tarrazú');
  const coffee = card(container, 'Costa Rica Tarrazú');
  await click(coffee, 'Delete Costa Rica Tarrazú');
  await click(coffee, t.cancel);
  expect(container.querySelectorAll('article')).toHaveLength(2);
  await click(coffee, 'Delete Costa Rica Tarrazú');
  await click(coffee, t.deleteCoffeeConfirm);
  expect(container.querySelectorAll('article')).toHaveLength(1);
  expect(localStorage.getItem(roastKey)).toBe(ethiopia.id);
  expect(container.querySelector('[aria-label="Delete Ethiopia Yirgacheffe"]')).toBeNull();
});

test('home editor asks before deleting and preserves edits when deletion is canceled', async () => {
  const { container } = await mountApp();
  await click(container, `Edit ${ethiopia.name}`);
  const dialog = container.querySelector('[role="dialog"]')!;
  const name = dialog.querySelector<HTMLInputElement>('#coffeeNameInput')!;
  await typeInto(name, 'Draft');
  await click(dialog, `Delete ${ethiopia.name}`);
  await click(dialog, t.cancel);
  expect(name.value).toBe('Draft');
  await click(dialog, `Delete ${ethiopia.name}`);
  await click(dialog, t.deleteCoffeeConfirm);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(localStorage.getItem(roastKey)).toBe(colombia.id);
});
