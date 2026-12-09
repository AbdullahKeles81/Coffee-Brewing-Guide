import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { BrewHomeView } from './components/BrewHomeView.tsx';
import { RatioCalculatorView } from './components/RatioCalculatorView.tsx';
import { FilterRecipesView } from './components/FilterRecipesView.tsx';
import { ActiveBrewSessionView } from './components/ActiveBrewSessionView.tsx';
import { BrewLogView } from './components/BrewLogView.tsx';

const AdminPanelView = lazy(() =>
  import('./components/AdminPanelView.tsx').then((m) => ({ default: m.AdminPanelView }))
);
import { DESIGN_ASSETS, migrateLegacyAssetUrl } from './data/assets.ts';
import {
  INITIAL_DRIPPERS,
  INITIAL_LOGS,
  INITIAL_RECIPES,
  INITIAL_ROASTS,
  INITIAL_TIPS,
} from './data/initialData.ts';
import { TRANSLATIONS } from './i18n/translations.ts';
import {
  calculateDoseForYield,
  createSessionConfig,
  normalizeEquipmentKind,
  parseDosePair,
  parseDurationToSeconds,
  parseRatioString,
  round2,
} from './lib/brewMath.ts';
import {
  getDefaultSequenceForEquipment,
  getSequenceTotalDurationSec,
  POUR_SEQUENCE_PRESETS,
  resolvePourSequence,
} from './lib/pourSequences.ts';
import {
  getEnabledTipsByPlacement,
  getLocalizedRecipeFields,
  mergeBuiltInTips,
} from './lib/baristaGuides.ts';
import {
  clearStoredVaultKey,
  CloudSyncError,
  type CloudDeletedIds,
  type CloudVaultSnapshot,
  createCloudVault,
  emptyPendingDeletes,
  exportBackupJson,
  fetchCloudVault,
  generateVaultKey,
  normalizeVaultKey,
  pushCloudVault,
  readLastSyncedAt,
  readPendingDeletes,
  readStoredVaultKey,
  saveLastSyncedAt,
  savePendingDeletes,
  saveStoredVaultKey,
  type SyncStatus,
  deleteCloudVault,
} from './lib/cloudSync.ts';
import type {
  ActiveSessionConfig,
  BrewEquipmentKind,
  BrewLogEntry,
  BrewTip,
  DripperMethod,
  Language,
  PourSequence,
  Recipe,
  RoastProfile,
  TabId,
} from './types/brew.ts';

const STORAGE_KEYS = {
  lang: 'drip_ratio_lang',
  roasts: 'drip_ratio_roasts_v1',
  drippers: 'drip_ratio_drippers_v2',
  recipes: 'drip_ratio_recipes_v2',
  logs: 'drip_ratio_logs_v1',
  tips: 'drip_ratio_tips_v2',
  tempUnit: 'drip_ratio_temp_unit_v1',
  sequences: 'drip_ratio_sequences_v1',
} as const;

type SequenceMap = Record<BrewEquipmentKind, PourSequence>;

function createDefaultSequenceMap(): SequenceMap {
  return {
    v60: getDefaultSequenceForEquipment('v60'),
    clever: getDefaultSequenceForEquipment('clever'),
    frenchpress: getDefaultSequenceForEquipment('frenchpress'),
  };
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[storage] Failed to persist "${key}":`, err);
    return false;
  }
}

function migrateSeparatorText(text?: string): string | undefined {
  if (!text) return text;
  if (!/[·•]/.test(text)) return text;
  return text.replace(/\s*[·•]\s*/g, ', ').replace(/,\s*,+/g, ', ').trim();
}

function migrateNoteArray(items?: string[]): string[] | undefined {
  if (!items) return items;
  return items
    .flatMap((item) => item.split(/[·•]+/))
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeRoastsList(items: RoastProfile[]): RoastProfile[] {
  const builtInMap = new Map(INITIAL_ROASTS.map((r) => [r.id, r]));
  return items.map((item) => ({
    ...item,
    originNote: migrateSeparatorText(item.originNote) || item.originNote,
    originNoteTr: migrateSeparatorText(item.originNoteTr),
    tastingNotes: migrateNoteArray(item.tastingNotes) || item.tastingNotes,
    tastingNotesTr: migrateNoteArray(item.tastingNotesTr),
    photoUrl:
      migrateLegacyAssetUrl(item.photoUrl) ||
      builtInMap.get(item.id)?.photoUrl ||
      DESIGN_ASSETS.beansCupping,
  }));
}

function normalizeDrippersList(items: DripperMethod[]): DripperMethod[] {
  return items.map((item) => ({
    ...item,
    photoUrl: migrateLegacyAssetUrl(item.photoUrl),
  }));
}

function normalizeRecipesList(items: Recipe[]): Recipe[] {
  const builtInMap = new Map(INITIAL_RECIPES.map((r) => [r.id, r]));
  return items.map((item) => {
    const fresh = builtInMap.get(item.id);
    if (!fresh) return item;
    return {
      ...item,
      tagTr: item.tagTr ?? fresh.tagTr,
      titleTr: item.titleTr ?? fresh.titleTr,
      descTr: item.descTr ?? fresh.descTr,
      timeNoteTr: item.timeNoteTr ?? fresh.timeNoteTr,
      tempTr: item.tempTr ?? fresh.tempTr,
    };
  });
}

function normalizeLogsList(items: BrewLogEntry[]): BrewLogEntry[] {
  const builtInMap = new Map(INITIAL_LOGS.map((l) => [l.id, l]));
  return items.map((item) => {
    const fresh = builtInMap.get(item.id);
    const base = !fresh
      ? item
      : {
          ...item,
          dateLabelTr: item.dateLabelTr ?? fresh.dateLabelTr,
          notesTr: item.notesTr ?? fresh.notesTr,
          pourSequenceNameTr: item.pourSequenceNameTr ?? fresh.pourSequenceNameTr,
        };
    return {
      ...base,
      notes: migrateSeparatorText(base.notes) || base.notes,
      notesTr: migrateSeparatorText(base.notesTr),
    };
  });
}

function normalizeSequenceMap(saved: Partial<SequenceMap>): SequenceMap {
  return {
    v60: resolvePourSequence('v60', saved.v60),
    clever: resolvePourSequence('clever', saved.clever),
    frenchpress: resolvePourSequence('frenchpress', saved.frenchpress),
  };
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.lang);
      if (saved === 'en' || saved === 'tr') return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [tempUnit, setTempUnit] = useState<'C' | 'F'>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.tempUnit);
      if (saved === 'C' || saved === 'F') return saved;
    } catch {
      // ignore
    }
    return 'C';
  });

  const [activeTab, setActiveTab] = useState<TabId>('brew');
  const [roasts, setRoasts] = useState<RoastProfile[]>(() =>
    normalizeRoastsList(readStorage<RoastProfile[]>(STORAGE_KEYS.roasts, INITIAL_ROASTS))
  );
  const [activeRoastId, setActiveRoastId] = useState<string>(
    () => readStorage<RoastProfile[]>(STORAGE_KEYS.roasts, INITIAL_ROASTS)[0]?.id || INITIAL_ROASTS[0].id
  );
  const [drippers, setDrippers] = useState<DripperMethod[]>(() =>
    normalizeDrippersList(readStorage<DripperMethod[]>(STORAGE_KEYS.drippers, INITIAL_DRIPPERS))
  );
  const [activeDripperId, setActiveDripperId] = useState<string>('v60');
  const [selectedRecipeByMethod, setSelectedRecipeByMethod] = useState<Record<string, string>>({});
  const [cups, setCups] = useState<number>(1);
  const [recipes, setRecipes] = useState<Recipe[]>(() =>
    normalizeRecipesList(readStorage<Recipe[]>(STORAGE_KEYS.recipes, INITIAL_RECIPES))
  );
  const [logs, setLogs] = useState<BrewLogEntry[]>(() =>
    normalizeLogsList(readStorage<BrewLogEntry[]>(STORAGE_KEYS.logs, INITIAL_LOGS))
  );
  const [tips, setTips] = useState<BrewTip[]>(() =>
    mergeBuiltInTips(readStorage<BrewTip[]>(STORAGE_KEYS.tips, INITIAL_TIPS), INITIAL_TIPS)
  );
  const [pourSequencesByEquipment, setPourSequencesByEquipment] = useState<SequenceMap>(() =>
    normalizeSequenceMap(readStorage<Partial<SequenceMap>>(STORAGE_KEYS.sequences, {}))
  );
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);

  // Cloud Sync (Zero-PII D1 Vault)
  const [vaultKey, setVaultKey] = useState<string | null>(() => readStoredVaultKey());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    readStoredVaultKey() ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced') : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readLastSyncedAt());
  const [syncError, setSyncError] = useState<string | null>(null);

  const isHydratingFromCloudRef = useRef(false);
  const hasMountedSyncRef = useRef(false);
  const pendingDeletesRef = useRef<CloudDeletedIds>(readPendingDeletes());
  const pendingPushRef = useRef(false);
  const pendingReplaceAllRef = useRef(false);

  useEffect(() => {
    if (activeSession) return;
    const frameId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [activeTab, activeSession]);
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#admin') {
        setActiveSession(null);
        setActiveTab('admin');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    safeWriteStorage(STORAGE_KEYS.lang, lang);
  }, [lang]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.tempUnit, tempUnit);
  }, [tempUnit]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.roasts, JSON.stringify(roasts));
  }, [roasts]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.drippers, JSON.stringify(drippers));
  }, [drippers]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.recipes, JSON.stringify(recipes));
  }, [recipes]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.logs, JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.tips, JSON.stringify(tips));
  }, [tips]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.sequences, JSON.stringify(pourSequencesByEquipment));
  }, [pourSequencesByEquipment]);

  const buildCloudSnapshot = useCallback(
    (): CloudVaultSnapshot => ({
      prefs: {
        lang,
        tempUnit,
        activeRoastId,
        activeDripperId,
      },
      roasts,
      drippers,
      recipes,
      logs,
      pourSequences: pourSequencesByEquipment,
    }),
    [lang, tempUnit, activeRoastId, activeDripperId, roasts, drippers, recipes, logs, pourSequencesByEquipment]
  );

  const applyRemoteSnapshot = useCallback((remote: CloudVaultSnapshot) => {
    isHydratingFromCloudRef.current = true;
    setLang(remote.prefs.lang);
    setTempUnit(remote.prefs.tempUnit);

    const nextRoasts = remote.roasts.length > 0 ? normalizeRoastsList(remote.roasts) : INITIAL_ROASTS;
    setRoasts(nextRoasts);
    const hasActiveRoast = nextRoasts.some((r) => r.id === remote.prefs.activeRoastId);
    setActiveRoastId(hasActiveRoast ? remote.prefs.activeRoastId : nextRoasts[0]?.id || INITIAL_ROASTS[0].id);

    const nextDrippers =
      remote.drippers.length > 0 ? normalizeDrippersList(remote.drippers) : INITIAL_DRIPPERS;
    setDrippers(nextDrippers);
    const hasActiveDripper = nextDrippers.some((d) => d.id === remote.prefs.activeDripperId);
    setActiveDripperId(hasActiveDripper ? remote.prefs.activeDripperId : nextDrippers[0]?.id || 'v60');

    setRecipes(remote.recipes.length > 0 ? normalizeRecipesList(remote.recipes) : INITIAL_RECIPES);
    setLogs(normalizeLogsList(remote.logs));
    setPourSequencesByEquipment(normalizeSequenceMap(remote.pourSequences));

    window.setTimeout(() => {
      isHydratingFromCloudRef.current = false;
    }, 0);
  }, []);

  const performCloudPush = useCallback(
    async (targetKey: string, snapshot: CloudVaultSnapshot, replaceAll = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        pendingPushRef.current = true;
        if (replaceAll) pendingReplaceAllRef.current = true;
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const res = await pushCloudVault(targetKey, snapshot, pendingDeletesRef.current, {
          replaceAll,
        });
        pendingDeletesRef.current = emptyPendingDeletes();
        savePendingDeletes(pendingDeletesRef.current);
        pendingPushRef.current = false;
        pendingReplaceAllRef.current = false;
        setLastSyncedAt(res.updatedAt);
        saveLastSyncedAt(res.updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          pendingPushRef.current = true;
          if (replaceAll) pendingReplaceAllRef.current = true;
          setSyncStatus('offline');
          return;
        }
        setSyncStatus('error');
        setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
      }
    },
    []
  );

  // Initial background pull when vaultKey is already stored
  useEffect(() => {
    if (!vaultKey) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');
    fetchCloudVault(vaultKey)
      .then((remote) => {
        if (cancelled) return;
        applyRemoteSnapshot(remote);
        setLastSyncedAt(remote.updatedAt);
        saveLastSyncedAt(remote.updatedAt);
        setSyncStatus('synced');
        setSyncError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setSyncStatus('offline');
          return;
        }
        setSyncStatus('error');
        setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
      });

    return () => {
      cancelled = true;
    };
  }, [vaultKey, applyRemoteSnapshot]);

  // Debounced cloud push on local edits
  useEffect(() => {
    if (!vaultKey) return;
    if (!hasMountedSyncRef.current) {
      hasMountedSyncRef.current = true;
      return;
    }
    if (isHydratingFromCloudRef.current) return;

    const snapshot = buildCloudSnapshot();
    const timerId = window.setTimeout(() => {
      void performCloudPush(vaultKey, snapshot, pendingReplaceAllRef.current);
    }, 900);

    return () => window.clearTimeout(timerId);
  }, [vaultKey, buildCloudSnapshot, performCloudPush]);

  // Flush queued changes when coming back online
  useEffect(() => {
    const handleOnline = () => {
      if (!vaultKey || !pendingPushRef.current) return;
      void performCloudPush(vaultKey, buildCloudSnapshot(), pendingReplaceAllRef.current);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [vaultKey, buildCloudSnapshot, performCloudPush]);

  const t = TRANSLATIONS[lang];
  const activeRoast = roasts.find((r) => r.id === activeRoastId) || roasts[0] || INITIAL_ROASTS[0];
  const activeDripper = drippers.find((d) => d.id === activeDripperId) || drippers[0];
  const activeEquipment = normalizeEquipmentKind(activeDripper.id, activeDripper.type);
  const activePourSequence = pourSequencesByEquipment[activeEquipment];

  const calculatorAdviceTip = tips.find((tip) => tip.placement === 'calculator_advice') || null;
  const homeFlowTip = tips.find((tip) => tip.placement === 'home_flow') || null;
  const recipesCuratorTips = getEnabledTipsByPlacement(tips, 'recipes_curator');
  const recipesTasteTips = getEnabledTipsByPlacement(tips, 'recipes_taste');
  const customTips = tips.filter((tip) => tip.placement === 'custom');

  const handleChangePourSequence = (equipment: BrewEquipmentKind, nextSequence: PourSequence) => {
    setPourSequencesByEquipment((prev) => ({
      ...prev,
      [equipment]: nextSequence,
    }));
  };

  const handleSaveRoast = (roast: RoastProfile, isEdit: boolean) => {
    setRoasts((prev) =>
      isEdit ? prev.map((r) => (r.id === roast.id ? roast : r)) : [roast, ...prev]
    );
    setActiveRoastId(roast.id);
  };

  const handleDeleteRoast = (id: string) => {
    setRoasts((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((r) => r.id !== id);
      if (activeRoastId === id && next[0]) {
        setActiveRoastId(next[0].id);
      }
      if (vaultKey) {
        pendingDeletesRef.current = {
          ...pendingDeletesRef.current,
          roasts: Array.from(new Set([...pendingDeletesRef.current.roasts, id])),
        };
        savePendingDeletes(pendingDeletesRef.current);
      }
      return next;
    });
  };

  const handleSaveTip = (tip: BrewTip, isEdit: boolean) => {
    setTips((prev) =>
      isEdit ? prev.map((item) => (item.id === tip.id ? tip : item)) : [...prev, tip]
    );
  };

  const handleToggleTip = (id: string) => {
    setTips((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  };

  const handleDeleteTip = (id: string) => {
    setTips((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetTips = () => {
    setTips(INITIAL_TIPS);
  };

  const handleAddCustomDripper = (newDripper: DripperMethod) => {
    setDrippers((prev) => [...prev, newDripper]);
    setActiveDripperId(newDripper.id);
  };

  const handleStartFromHome = (
    dripper: DripperMethod,
    cupCount: number,
    sequence?: PourSequence,
    recipe?: Recipe | null
  ) => {
    const equip = normalizeEquipmentKind(dripper.id, dripper.type);
    if (recipe) {
      const dosePair = parseDosePair(recipe.dose);
      const ratioNum = parseRatioString(recipe.ratio);
      const baseWater = dosePair ? dosePair.water : dripper.baseWaterMl;
      const totalWater = round2(baseWater * cupCount);
      const dose = dosePair
        ? Math.round(dosePair.coffee * cupCount * 10) / 10
        : calculateDoseForYield(totalWater, ratioNum);
      const tempMatch = recipe.temp.match(/(\d{2,3})/);
      const tempC = tempMatch ? parseInt(tempMatch[1], 10) : dripper.tempC;
      const resolvedSeq =
        sequence ||
        resolvePourSequence(equip, recipe.pourSequence, recipe.pourSequenceId, recipe.id);
      const subtitle =
        cupCount === 1 ? dripper.name : `${dripper.name} · ${cupCount} ${t.cupPlural}`;

      const localizedRecipe = getLocalizedRecipeFields(recipe, lang);
      const cfg = createSessionConfig({
        title: localizedRecipe.title,
        subtitle,
        methodId: dripper.id,
        methodLabel: dripper.name,
        dripperType: dripper.type,
        coffeeGrams: dose,
        waterGrams: totalWater,
        tempC,
        grindLabel: recipe.grind,
        grindDetail: '',
        roastName: activeRoast.name,
        targetDurationSec: getSequenceTotalDurationSec(resolvedSeq),
        pourSequence: resolvedSeq,
        lang,
      });
      setActiveSession(cfg);
      return;
    }

    const totalWater = dripper.baseWaterMl * cupCount;
    const dose = calculateDoseForYield(totalWater, dripper.ratioVal);
    const resolvedSeq = sequence || pourSequencesByEquipment[equip];
    const subtitle =
      cupCount === 1
        ? lang === 'tr'
          ? 'Tek Fincan'
          : 'Single Cup'
        : `${cupCount} ${t.cupPlural}`;

    const cfg = createSessionConfig({
      title: dripper.name,
      subtitle,
      methodId: dripper.id,
      methodLabel: dripper.name,
      dripperType: dripper.type,
      coffeeGrams: dose,
      waterGrams: totalWater,
      tempC: dripper.tempC,
      grindLabel: dripper.grind,
      grindDetail: '',
      roastName: activeRoast.name,
      targetDurationSec: getSequenceTotalDurationSec(resolvedSeq),
      pourSequence: resolvedSeq,
      lang,
    });
    setActiveSession(cfg);
  };

  const handleStartFromCalculator = (
    dripper: DripperMethod,
    doseGrams: number,
    waterGrams: number,
    ratio: number,
    sequence: PourSequence
  ) => {
    const cfg = createSessionConfig({
      title: dripper.name,
      subtitle: `1:${ratio.toFixed(1)}`,
      methodId: dripper.id,
      methodLabel: dripper.name,
      dripperType: dripper.type,
      coffeeGrams: doseGrams,
      waterGrams: round2(waterGrams),
      tempC: dripper.tempC,
      grindLabel: dripper.grind,
      grindDetail: dripper.grindNote,
      roastName: activeRoast.name,
      targetDurationSec: getSequenceTotalDurationSec(sequence),
      pourSequence: sequence,
      lang,
    });
    setActiveSession(cfg);
  };

  const handleBrewRecipe = (recipe: Recipe) => {
    const dosePair = parseDosePair(recipe.dose);
    const ratioNum = parseRatioString(recipe.ratio);
    const waterGrams = dosePair ? dosePair.water : 300;
    const coffeeGrams = dosePair ? dosePair.coffee : calculateDoseForYield(waterGrams, ratioNum);
    const tempMatch = recipe.temp.match(/(\d{2,3})/);
    const tempC = tempMatch ? parseInt(tempMatch[1], 10) : 93;
    const matchedDripper = drippers.find((d) => d.id === recipe.method);
    const equip = normalizeEquipmentKind(recipe.method, matchedDripper?.type);
    const resolvedSeq = resolvePourSequence(
      equip,
      recipe.pourSequence,
      recipe.pourSequenceId,
      recipe.id
    );
    const durationSec = recipe.pourSequence
      ? getSequenceTotalDurationSec(resolvedSeq)
      : parseDurationToSeconds(recipe.time);

    const localizedRecipe = getLocalizedRecipeFields(recipe, lang);
    const cfg = createSessionConfig({
      title: localizedRecipe.title,
      subtitle: matchedDripper ? matchedDripper.name : localizedRecipe.tag,
      methodId: recipe.method,
      methodLabel: matchedDripper ? matchedDripper.name : recipe.method.toUpperCase(),
      dripperType: matchedDripper?.type,
      coffeeGrams,
      waterGrams,
      tempC,
      grindLabel: recipe.grind,
      grindDetail: recipe.grindNote,
      roastName: activeRoast.name,
      targetDurationSec: durationSec,
      pourSequence: resolvedSeq,
      lang,
    });
    setActiveSession(cfg);
  };

  const handleReplayLog = (entry: BrewLogEntry) => {
    const matchedDripper = drippers.find((d) => d.id === entry.methodId);
    const equip = normalizeEquipmentKind(entry.methodId, matchedDripper?.type);
    const matchedPresetByName = entry.pourSequenceName
      ? POUR_SEQUENCE_PRESETS.find(
          (p) =>
            p.equipment === equip &&
            (p.nameEn === entry.pourSequenceName || p.nameTr === entry.pourSequenceName)
        )
      : undefined;
    const resolvedSeq = resolvePourSequence(
      equip,
      entry.pourSequence,
      matchedPresetByName?.id
    );

    const cfg = createSessionConfig({
      title: entry.methodLabel,
      subtitle: entry.coffeeName,
      methodId: entry.methodId,
      methodLabel: entry.methodLabel,
      dripperType: matchedDripper?.type,
      coffeeGrams: entry.coffeeGrams,
      waterGrams: entry.waterGrams,
      tempC: entry.tempC,
      grindLabel: entry.grind,
      grindDetail: entry.ratio,
      roastName: entry.coffeeName,
      targetDurationSec: entry.pourSequence
        ? getSequenceTotalDurationSec(resolvedSeq)
        : entry.durationSec || getSequenceTotalDurationSec(resolvedSeq),
      pourSequence: resolvedSeq,
      lang,
    });
    setActiveSession(cfg);
  };

  const handleSaveRecipe = (recipe: Recipe, isEdit: boolean) => {
    setRecipes((prev) =>
      isEdit ? prev.map((r) => (r.id === recipe.id ? recipe : r)) : [recipe, ...prev]
    );
    if (!isEdit) {
      setSelectedRecipeByMethod((prev) => ({ ...prev, [recipe.method]: recipe.id }));
    }
  };

  const handleToggleBookmark = (id: string) => {
    setRecipes((prev) => prev.map((r) => (r.id === id ? { ...r, saved: !r.saved } : r)));
  };

  const handleAdjustPoints = (id: string, delta: number) => {
    setRecipes((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = Math.min(10, Math.max(1, Math.round((r.points + delta) * 10) / 10));
        return { ...r, points: next };
      })
    );
  };

  const handleFinishSessionAndLog = (entry: BrewLogEntry) => {
    setLogs((prev) => [entry, ...prev]);
    setActiveSession(null);
    setActiveTab('log');
  };

  const handleResetDemoData = () => {
    if (vaultKey) {
      pendingReplaceAllRef.current = true;
    }
    setRoasts(INITIAL_ROASTS);
    setActiveRoastId(INITIAL_ROASTS[0].id);
    setDrippers(INITIAL_DRIPPERS);
    setActiveDripperId('v60');
    setRecipes(INITIAL_RECIPES);
    setLogs(INITIAL_LOGS);
    setTips(INITIAL_TIPS);
    setPourSequencesByEquipment(createDefaultSequenceMap());
    setCups(1);
    setActiveSession(null);
  };

  const handleEnableCloudSync = async (): Promise<void> => {
    const newKey = generateVaultKey();
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await createCloudVault(newKey, buildCloudSnapshot());
      saveStoredVaultKey(newKey);
      saveLastSyncedAt(res.updatedAt);
      pendingDeletesRef.current = emptyPendingDeletes();
      savePendingDeletes(pendingDeletesRef.current);
      hasMountedSyncRef.current = true;
      setVaultKey(newKey);
      setLastSyncedAt(res.updatedAt);
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('local');
      setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
    }
  };

  const handleConnectCloudSync = async (rawCode: string): Promise<boolean> => {
    const normalized = normalizeVaultKey(rawCode);
    if (!normalized) {
      setSyncError('invalid_vault_key');
      return false;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const remote = await fetchCloudVault(normalized);
      saveStoredVaultKey(normalized);
      saveLastSyncedAt(remote.updatedAt);
      pendingDeletesRef.current = emptyPendingDeletes();
      savePendingDeletes(pendingDeletesRef.current);
      hasMountedSyncRef.current = true;
      applyRemoteSnapshot(remote);
      setVaultKey(normalized);
      setLastSyncedAt(remote.updatedAt);
      setSyncStatus('synced');
      return true;
    } catch (err) {
      setSyncStatus(vaultKey ? 'error' : 'local');
      setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
      return false;
    }
  };

  const handleDisconnectDevice = () => {
    clearStoredVaultKey();
    pendingDeletesRef.current = emptyPendingDeletes();
    pendingPushRef.current = false;
    pendingReplaceAllRef.current = false;
    setVaultKey(null);
    setLastSyncedAt(null);
    setSyncError(null);
    setSyncStatus('local');
  };

  const handleDeleteCloudVault = async (): Promise<boolean> => {
    if (!vaultKey) return false;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await deleteCloudVault(vaultKey);
      handleDisconnectDevice();
      return true;
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
      return false;
    }
  };

  const handleSyncNow = async () => {
    if (!vaultKey) return;
    await performCloudPush(vaultKey, buildCloudSnapshot(), pendingReplaceAllRef.current);
  };

  const handleExportBackup = () => {
    exportBackupJson(buildCloudSnapshot());
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
      }}
      lang={lang}
      onChangeLang={setLang}
      t={t}
      isSessionMode={Boolean(activeSession)}
      onExitSession={() => setActiveSession(null)}
      onResetData={handleResetDemoData}
      tempUnit={tempUnit}
      onChangeTempUnit={setTempUnit}
      vaultKey={vaultKey}
      syncStatus={syncStatus}
      lastSyncedAt={lastSyncedAt}
      syncError={syncError}
      onEnableCloudSync={handleEnableCloudSync}
      onConnectCloudSync={handleConnectCloudSync}
      onDisconnectDevice={handleDisconnectDevice}
      onDeleteCloudVault={handleDeleteCloudVault}
      onSyncNow={handleSyncNow}
      onExportBackup={handleExportBackup}
    >
      {activeSession ? (
        <ActiveBrewSessionView
          session={activeSession}
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          onFinishAndLog={handleFinishSessionAndLog}
        />
      ) : activeTab === 'brew' ? (
        <BrewHomeView
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          roasts={roasts}
          activeRoastId={activeRoastId}
          onSelectRoast={setActiveRoastId}
          onSaveRoast={handleSaveRoast}
          onDeleteRoast={handleDeleteRoast}
          drippers={drippers}
          activeDripperId={activeDripperId}
          onSelectDripper={setActiveDripperId}
          onAddCustomDripper={handleAddCustomDripper}
          recipes={recipes}
          selectedRecipeId={selectedRecipeByMethod[activeDripper.id]}
          onSelectRecipe={(recipeId) =>
            setSelectedRecipeByMethod((prev) => ({ ...prev, [activeDripper.id]: recipeId }))
          }
          onOpenRecipes={() => setActiveTab('recipes')}
          cups={cups}
          onChangeCups={setCups}
          latestLog={logs[0] || null}
          homeFlowTip={homeFlowTip}
          customTips={customTips}
          onStartBrew={handleStartFromHome}
          onReplayLog={handleReplayLog}
          onOpenHistory={() => setActiveTab('log')}
        />
      ) : activeTab === 'calculator' ? (
        <RatioCalculatorView
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          drippers={drippers}
          activeDripperId={activeDripperId}
          onSelectDripper={setActiveDripperId}
          pourSequencesByEquipment={pourSequencesByEquipment}
          onChangePourSequence={handleChangePourSequence}
          adviceTip={calculatorAdviceTip}
          onStartFromCalculator={handleStartFromCalculator}
        />
      ) : activeTab === 'recipes' ? (
        <FilterRecipesView
          lang={lang}
          t={t}
          recipes={recipes}
          drippers={drippers}
          curatorTips={recipesCuratorTips}
          tasteTips={recipesTasteTips}
          onSaveRecipe={handleSaveRecipe}
          onToggleBookmark={handleToggleBookmark}
          onAdjustPoints={handleAdjustPoints}
          onBrewRecipe={handleBrewRecipe}
        />
      ) : activeTab === 'admin' ? (
        <Suspense
          fallback={
            <div className="px-4 sm:px-6 py-10 text-center font-mono text-xs uppercase tracking-widest text-on-surface-variant">
              Loading...
            </div>
          }
        >
          <AdminPanelView
            tips={tips}
            lang={lang}
            t={t}
            onSaveTip={handleSaveTip}
            onToggleTip={handleToggleTip}
            onDeleteTip={handleDeleteTip}
            onResetTips={handleResetTips}
          />
        </Suspense>
      ) : (
        <BrewLogView
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          logs={logs}
          onAddLog={(entry) => setLogs((prev) => [entry, ...prev])}
          onDeleteLog={(id) => {
            if (vaultKey) {
              pendingDeletesRef.current = {
                ...pendingDeletesRef.current,
                logs: Array.from(new Set([...pendingDeletesRef.current.logs, id])),
              };
              savePendingDeletes(pendingDeletesRef.current);
            }
            setLogs((prev) => prev.filter((l) => l.id !== id));
          }}
          onReplayLog={handleReplayLog}
        />
      )}
    </AppShell>
  );
}
