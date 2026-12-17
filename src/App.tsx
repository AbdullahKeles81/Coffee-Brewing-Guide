import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { OnboardingTutorialModal } from './components/OnboardingTutorialModal.tsx';
import { RECIPE_LIMIT } from './data/tutorialData.ts';
import { BackupImportModal, type CloudInspection } from './components/BackupImportModal.tsx';
import { applyBackupImportSelection, type ImportSelection } from './lib/backupImport.ts';
import { BrewHomeView } from './components/BrewHomeView.tsx';
import { CoffeesView } from './components/CoffeesView.tsx';
import { RatioCalculatorView } from './components/RatioCalculatorView.tsx';
import { FilterRecipesView } from './components/FilterRecipesView.tsx';
import { SharedRecipeImportModal } from './components/SharedRecipeImportModal.tsx';
import { ActiveBrewSessionView } from './components/ActiveBrewSessionView.tsx';
import { BrewLogView } from './components/BrewLogView.tsx';
import { AchievementToast } from './components/AchievementToast.tsx';
import {
  ACHIEVEMENT_CATALOG, createEmptyAchievementState, mergeAchievementStates, normalizeAchievementState,
  recordBloomSkippedAchievement, recordBrewLoggedAchievement, recordCustomRecipeBuiltAchievement,
  recordStickerDownloadedAchievement, recordTimerStartedAchievement,
} from './lib/achievements.ts';
import type { AchievementId, AchievementState } from './types/brew.ts';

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
  isLegacyRelativeDateLabel,
  normalizeEquipmentKind,
  parseDosePair,
  parseDurationToSeconds,
  parseRatioString,
  resolveBrewLogDates,
  round2,
} from './lib/brewMath.ts';
import { findLatestRealLogForBrew, getLogTargetDurationSec, isDemoBrewLog } from './lib/dialInAssistant.ts';
import {
  getSequenceTotalDurationSec,
  POUR_SEQUENCE_PRESETS,
  resolvePourSequence,
} from './lib/pourSequences.ts';
import {
  createStarterRecipeForDripper,
  migrateLegacyBrewData,
} from './lib/recipeMigration.ts';
import {
  getEnabledTipsByPlacement,
  getLocalizedRecipeFields,
  mergeBuiltInTips,
} from './lib/baristaGuides.ts';
import {
  acknowledgeDeletes,
  buildCloudDelta,
  hasPendingDeletes,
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
  readPendingEdits,
  savePendingEdits,
  restoreSyncBaseline,
  mergeCloudChanges,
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
  tutorialSeen: 'drip_ratio_tutorial_seen_v1',
  achievements: 'drip_ratio_achievements_v1',
  lang: 'drip_ratio_lang',
  roasts: 'drip_ratio_roasts_v1',
  activeRoastId: 'drip_ratio_active_roast_v1',
  activeDripperId: 'drip_ratio_active_dripper_v1',
  drippers: 'drip_ratio_drippers_v2',
  recipes: 'drip_ratio_recipes_v2',
  logs: 'drip_ratio_logs_v1',
  tips: 'drip_ratio_tips_v2',
  tempUnit: 'drip_ratio_temp_unit_v1',
  selectedRecipes: 'drip_ratio_selected_recipes_v1',
  migrationFlag: 'drip_ratio_recipes_migrated_v3',
  legacySequences: 'drip_ratio_sequences_v1',
} as const;

function readStorageString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = readStorageString(key);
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
          isDemo: true,
          targetDurationSec: item.targetDurationSec ?? fresh.targetDurationSec,
          dateLabelTr: item.dateLabelTr ?? fresh.dateLabelTr,
          notesTr: item.notesTr ?? fresh.notesTr,
          pourSequenceNameTr: item.pourSequenceNameTr ?? fresh.pourSequenceNameTr,
        };
    const migrated = {
      ...base,
      notes: migrateSeparatorText(base.notes) || base.notes,
      notesTr: migrateSeparatorText(base.notesTr),
    };
    if (
      !migrated.brewedAt ||
      isLegacyRelativeDateLabel(migrated.dateLabel) ||
      isLegacyRelativeDateLabel(migrated.dateLabelTr)
    ) {
      const resolvedDates = resolveBrewLogDates(migrated);
      return {
        ...migrated,
        brewedAt: resolvedDates.brewedAt,
        dateLabel: resolvedDates.dateTimeLabel,
        dateLabelTr: resolvedDates.dateTimeLabel,
      };
    }
    return migrated;
  });
}

function bootstrapLocalRecipesState(drippers: DripperMethod[]) {
  const rawRecipes = readStorage<Recipe[] | null>(STORAGE_KEYS.recipes, null);
  const storedRecipes = rawRecipes ? normalizeRecipesList(rawRecipes) : INITIAL_RECIPES;
  const storedSelected = readStorage<Record<string, string>>(STORAGE_KEYS.selectedRecipes, {});
  const legacySeqs = readStorage<Partial<Record<BrewEquipmentKind, PourSequence>> | null>(
    STORAGE_KEYS.legacySequences,
    null
  );
  let alreadyMigrated = false;
  try {
    alreadyMigrated = window.localStorage.getItem(STORAGE_KEYS.migrationFlag) === '1';
  } catch {
    // ignore
  }

  return migrateLegacyBrewData({
    recipes: storedRecipes,
    drippers,
    legacyPourSequences: legacySeqs,
    selectedRecipeByMethod: storedSelected,
    seedMissingBuiltIns: !alreadyMigrated || rawRecipes === null,
  });
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    return readStorageString(STORAGE_KEYS.lang) === 'tr' ? 'tr' : 'en';
  });

  const [tempUnit, setTempUnit] = useState<'C' | 'F'>(() => {
    return readStorageString(STORAGE_KEYS.tempUnit) === 'F' ? 'F' : 'C';
  });

  const [pendingEdits] = useState(() => readStoredVaultKey() ? readPendingEdits() : null);
  const [activeTab, setActiveTab] = useState<TabId>('brew');
  const [importCode, setImportCode] = useState<string | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(() =>
    readStorageString(STORAGE_KEYS.tutorialSeen) !== '1' &&
    !readStoredVaultKey() &&
    !readStorageString(STORAGE_KEYS.roasts) &&
    !readStorageString(STORAGE_KEYS.logs) &&
    !readStorageString(STORAGE_KEYS.recipes) &&
    !window.location.hash.startsWith('#share=') && window.location.hash !== '#admin'
  );
  const [backupOpen, setBackupOpen] = useState(false);
  const [importSummary, setImportSummary] = useState('');
  const [lastImportId, setLastImportId] = useState('');
  const [roasts, setRoasts] = useState<RoastProfile[]>(() => {
    const saved = readStorage<RoastProfile[]>(STORAGE_KEYS.roasts, []);
    return normalizeRoastsList(Array.isArray(saved) && saved.length ? saved : INITIAL_ROASTS);
  });
  const [activeRoastId, setActiveRoastId] = useState(() => {
    const saved = readStorageString(STORAGE_KEYS.activeRoastId);
    return roasts.find(r => r.id === pendingEdits?.activeRoastId)?.id ||
      roasts.find(r => r.id === saved)?.id || roasts[0]?.id || INITIAL_ROASTS[0].id;
  });
  const [drippers, setDrippers] = useState<DripperMethod[]>(() => {
    const saved = readStorage<DripperMethod[]>(STORAGE_KEYS.drippers, []);
    return normalizeDrippersList(Array.isArray(saved) && saved.length ? saved : INITIAL_DRIPPERS);
  });
  const [activeDripperId, setActiveDripperId] = useState(() => {
    const saved = readStorageString(STORAGE_KEYS.activeDripperId);
    return drippers.find(d => d.id === pendingEdits?.activeDripperId)?.id ||
      drippers.find(d => d.id === saved)?.id || 'v60';
  });
  const [initialBootstrap] = useState(() => bootstrapLocalRecipesState(drippers));
  const [selectedRecipeByMethod, setSelectedRecipeByMethod] = useState<Record<string, string>>(
    () => initialBootstrap.selectedRecipeByMethod
  );
  const [cups, setCups] = useState<number>(1);
  const [recipes, setRecipes] = useState<Recipe[]>(() => initialBootstrap.recipes);
  const [logs, setLogs] = useState<BrewLogEntry[]>(() =>
    normalizeLogsList(readStorage<BrewLogEntry[]>(STORAGE_KEYS.logs, INITIAL_LOGS))
  );
  const [tips, setTips] = useState<BrewTip[]>(() =>
    mergeBuiltInTips(readStorage<BrewTip[]>(STORAGE_KEYS.tips, INITIAL_TIPS), INITIAL_TIPS)
  );
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);
  const [sessionPreviousLog, setSessionPreviousLog] = useState<BrewLogEntry | null>(null);
  const [achievements, setAchievements] = useState(() =>
    normalizeAchievementState(readStorage<unknown>(STORAGE_KEYS.achievements, null))
  );
  const [storageError, setStorageError] = useState(false);
  const failedStorageKeysRef = useRef<Set<string>>(new Set());

  const trackStorageResult = useCallback((key: string, ok: boolean) => {
    if (!ok) {
      failedStorageKeysRef.current.add(key);
      setStorageError(true);
    } else if (failedStorageKeysRef.current.delete(key) && failedStorageKeysRef.current.size === 0) {
      setStorageError(false);
    }
  }, []);

  const persistStorage = useCallback(
    (key: string, value: string): boolean => {
      const ok = safeWriteStorage(key, value);
      trackStorageResult(key, ok);
      return ok;
    },
    [trackStorageResult]
  );

  const closeTutorial = useCallback(() => {
    persistStorage(STORAGE_KEYS.tutorialSeen, '1');
    setTutorialOpen(false);
  }, [persistStorage]);

  const persistPendingDeletes = useCallback(
    (deletes: CloudDeletedIds) => {
      trackStorageResult('pendingDeletes', savePendingDeletes(deletes));
    },
    [trackStorageResult]
  );

  const achievementsRef = useRef(achievements);
  const [achievementQueue, setAchievementQueue] = useState<AchievementId[]>([]);
  const achievementResetVersion = useRef(0);

  const updateAchievements = useCallback(({ state, newlyUnlocked }: {
    state: AchievementState;
    newlyUnlocked: AchievementId[];
  }) => {
    if (state !== achievementsRef.current) {
      achievementsRef.current = state;
      setAchievements(state);
      persistStorage(STORAGE_KEYS.achievements, JSON.stringify(state));
    }
    if (newlyUnlocked.length) setAchievementQueue((queue) => [...queue, ...newlyUnlocked]);
  }, [persistStorage]);
  const dismissAchievement = useCallback(() => setAchievementQueue((queue) => queue.slice(1)), []);

  // Cloud Sync (Zero-PII D1 Vault)
  const [vaultKey, setVaultKey] = useState<string | null>(() => readStoredVaultKey());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    readStoredVaultKey() ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced') : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readLastSyncedAt());
  const [syncError, setSyncError] = useState<string | null>(null);

  const skipNextInitialPullRef = useRef(false);
  const hydrationVersionRef = useRef(0);
  const syncQueueRef = useRef(Promise.resolve());
  const [initialDeletes] = useState(readPendingDeletes);
  const pendingDeletesRef = useRef<CloudDeletedIds>(initialDeletes);
  const pendingReplaceAllRef = useRef(pendingEdits?.replaceAll ?? false);
  const pendingClearLegacySequencesRef = useRef(
    initialBootstrap.didMigrateLegacySequences || !!pendingEdits?.clearLegacyPourSequences
  );

  useEffect(() => {
    if (activeSession) return;
    const frameId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [activeTab, activeSession]);
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash.startsWith('#share=') || window.location.hash === '#admin') {
        setTutorialOpen(false);
      }
      setImportCode(window.location.hash.startsWith('#share=') ? window.location.hash : null);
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
    persistStorage(STORAGE_KEYS.lang, lang);
  }, [lang, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.tempUnit, tempUnit);
  }, [tempUnit, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.roasts, JSON.stringify(roasts));
  }, [roasts, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.activeRoastId, activeRoastId);
  }, [activeRoastId, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.activeDripperId, activeDripperId);
  }, [activeDripperId, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.drippers, JSON.stringify(drippers));
  }, [drippers, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.logs, JSON.stringify(logs));
  }, [logs, persistStorage]);

  useEffect(() => {
    persistStorage(STORAGE_KEYS.tips, JSON.stringify(tips));
  }, [tips, persistStorage]);

  useEffect(() => {
    const savedRecipes = persistStorage(STORAGE_KEYS.recipes, JSON.stringify(recipes));
    const savedSelection = persistStorage(STORAGE_KEYS.selectedRecipes, JSON.stringify(selectedRecipeByMethod));
    if (savedRecipes && savedSelection && persistStorage(STORAGE_KEYS.migrationFlag, '1')) {
      try { window.localStorage.removeItem(STORAGE_KEYS.legacySequences); } catch { /* storage unavailable */ }
    }
  }, [recipes, selectedRecipeByMethod, persistStorage]);

  const buildCloudSnapshot = useCallback(
    (): CloudVaultSnapshot => ({
      prefs: {
        lang,
        tempUnit,
        activeRoastId,
        activeDripperId,
        selectedRecipes: selectedRecipeByMethod,
      },
      roasts,
      drippers,
      recipes,
      logs,
      achievements,
      pourSequences: {},
    }),
    [lang, tempUnit, activeRoastId, activeDripperId, selectedRecipeByMethod, roasts, drippers, recipes, logs, achievements]
  );

  const hydratedRef = useRef<CloudVaultSnapshot | null>(null);
  const initialBuildRef = useRef<typeof buildCloudSnapshot | null>(buildCloudSnapshot);
  const latestSnapshotRef = useRef(buildCloudSnapshot());
  const syncedSnapshotRef = useRef<CloudVaultSnapshot | null>(null);
  syncedSnapshotRef.current ??= restoreSyncBaseline(latestSnapshotRef.current, pendingEdits);
  const pullRequiredRef = useRef(!!vaultKey);
  const persistQueue = useCallback(() => {
    trackStorageResult(
      'pendingEdits',
      savePendingEdits(
        latestSnapshotRef.current,
        syncedSnapshotRef.current!,
        pendingReplaceAllRef.current,
        pendingClearLegacySequencesRef.current
      )
    );
  }, [trackStorageResult]);

  useEffect(() => {
    latestSnapshotRef.current = buildCloudSnapshot();
    if (vaultKey) persistQueue();
  }, [buildCloudSnapshot, vaultKey, persistQueue]);

  const prepareRemoteSnapshot = useCallback(
    (remote: CloudVaultSnapshot, preserveEdits: boolean) => {
      const deleted = pendingDeletesRef.current;
      const hasLegacySequences = Boolean(remote.pourSequences && Object.keys(remote.pourSequences).length);
      const missingSelectedPrefs = !remote.prefs.selectedRecipes;
      const drippers = remote.drippers.length ? normalizeDrippersList(remote.drippers) : INITIAL_DRIPPERS;
      const migrated = migrateLegacyBrewData({
        recipes: normalizeRecipesList(remote.recipes),
        deletedRecipeIds: deleted.recipes,
        drippers,
        legacyPourSequences: remote.pourSequences,
        selectedRecipeByMethod: remote.prefs.selectedRecipes ?? {},
        // A modern backup can intentionally restore an empty recipe collection.
        seedMissingBuiltIns: hasLegacySequences || missingSelectedPrefs,
      });
      const mergedAchievements = mergeAchievementStates(achievementsRef.current, remote.achievements);
      const normalized = {
        prefs: { ...remote.prefs, selectedRecipes: migrated.selectedRecipeByMethod },
        roasts: remote.roasts.length ? normalizeRoastsList(remote.roasts) : INITIAL_ROASTS,
        drippers, recipes: migrated.recipes,
        logs: normalizeLogsList(remote.logs),
        achievements: mergedAchievements.state,
      };
      const next = preserveEdits
        ? mergeCloudChanges(normalized, latestSnapshotRef.current, syncedSnapshotRef.current!, deleted)
        : normalized;
      if (!next.roasts.length) next.roasts = INITIAL_ROASTS.filter(row => !deleted.roasts.includes(row.id));
      if (!next.drippers.length) next.drippers = INITIAL_DRIPPERS.filter(row => !deleted.drippers.includes(row.id));
      const prefs = { ...next.prefs };
      if (!next.roasts.some(row => row.id === prefs.activeRoastId)) {
        prefs.activeRoastId = next.roasts[0]?.id ?? '';
      }
      if (!next.drippers.some(row => row.id === prefs.activeDripperId)) {
        prefs.activeDripperId = next.drippers[0]?.id ?? 'v60';
      }
      if (prefs.selectedRecipes && deleted.recipes.length) {
        const removed = new Set(deleted.recipes);
        prefs.selectedRecipes = Object.fromEntries(
          Object.entries(prefs.selectedRecipes).filter(([, id]) => !removed.has(id))
        );
      }
      next.prefs = prefs;
      const migrate = hasLegacySequences || migrated.didMigrateLegacySequences || missingSelectedPrefs;
      const baseline = {
        ...normalized,
        prefs: migrate ? remote.prefs : normalized.prefs,
        recipes: migrate ? remote.recipes : normalized.recipes,
        achievements: mergedAchievements.changedComparedToRemote ? remote.achievements : mergedAchievements.state,
      };
      return { next, baseline, migrate, mergedAchievements };
    },
    []
  );

  const commitSnapshot = useCallback(
    (next: CloudVaultSnapshot, newlyUnlocked: AchievementId[] = []) => {
      const { prefs } = next;
      setLang(prefs.lang);
      setTempUnit(prefs.tempUnit);
      setRoasts(next.roasts);
      setActiveRoastId(prefs.activeRoastId);
      setDrippers(next.drippers);
      setActiveDripperId(prefs.activeDripperId);
      setRecipes(next.recipes);
      setSelectedRecipeByMethod(prefs.selectedRecipes ?? {});
      setLogs(next.logs);
      updateAchievements({ state: next.achievements ?? achievementsRef.current, newlyUnlocked });
      latestSnapshotRef.current = next;
    },
    [updateAchievements]
  );

  const applyRemoteSnapshot = useCallback(
    (remote: CloudVaultSnapshot, preserveEdits: boolean) => {
      const { next, baseline, migrate, mergedAchievements } = prepareRemoteSnapshot(remote, preserveEdits);
      pendingClearLegacySequencesRef.current = migrate;
      syncedSnapshotRef.current = baseline;
      commitSnapshot(next, mergedAchievements.newlyUnlocked);
      if (preserveEdits) hydratedRef.current = next;
    },
    [commitSnapshot, prepareRemoteSnapshot]
  );

  // Serialize GET + merge + PUT with automatic writes. Read the latest local
  // data after the GET so edits made during a slow request are included too.
  const performSync = useCallback((targetKey: string, forcePull: boolean) => {
    const version = hydrationVersionRef.current;
    const resetVersion = achievementResetVersion.current;
    const stale = () => version !== hydrationVersionRef.current || resetVersion !== achievementResetVersion.current;
    const sync = async () => {
      if (stale()) return;
      if (!navigator.onLine) {
        pullRequiredRef.current = true;
        setSyncStatus('offline');
        return;
      }
      const pull = forcePull || pullRequiredRef.current;
      try {
        if (pull) {
          pullRequiredRef.current = true;
          setSyncStatus('syncing');
          setSyncError(null);
          const remote = await fetchCloudVault(targetKey);
          if (stale()) return;
          // A confirmed offline reset replaces the entire vault, including achievements.
          if (!pendingReplaceAllRef.current) applyRemoteSnapshot(remote, true);
          pullRequiredRef.current = false;
          setLastSyncedAt(remote.updatedAt);
          saveLastSyncedAt(remote.updatedAt);
        }
        const snapshot = latestSnapshotRef.current;
        const replaceAll = pendingReplaceAllRef.current;
        const clearLegacyPourSequences = pendingClearLegacySequencesRef.current;
        const sentDeletes = pendingDeletesRef.current;
        const delta = buildCloudDelta(snapshot, syncedSnapshotRef.current!);
        if (!replaceAll && !clearLegacyPourSequences && !hasPendingDeletes(sentDeletes) && !delta.hasChanges) {
          if (pull) setSyncStatus('synced');
          return;
        }
        setSyncStatus('syncing');
        setSyncError(null);
        const res = await pushCloudVault(targetKey, replaceAll ? snapshot : delta.snapshot, sentDeletes, {
          prefsChanged: replaceAll || delta.prefsChanged, replaceAll, clearLegacyPourSequences,
        });
        if (stale()) return;
        syncedSnapshotRef.current = { ...snapshot, achievements: res.achievements ?? snapshot.achievements };
        if (res.achievements) {
          const current = achievementsRef.current;
          const merged = mergeAchievementStates(current, res.achievements);
          if (JSON.stringify(normalizeAchievementState(merged.state)) !== JSON.stringify(normalizeAchievementState(current))) {
            updateAchievements({
              state: merged.state,
              newlyUnlocked: ACHIEVEMENT_CATALOG.filter(({ id }) => merged.state.unlocked[id] && !current.unlocked[id])
                .map(({ id }) => id),
            });
          }
        }
        pendingDeletesRef.current = acknowledgeDeletes(pendingDeletesRef.current, sentDeletes);
        persistPendingDeletes(pendingDeletesRef.current);
        pendingReplaceAllRef.current = false;
        pendingClearLegacySequencesRef.current = false;
        persistQueue();
        setLastSyncedAt(res.updatedAt);
        saveLastSyncedAt(res.updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        if (stale()) return;
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setSyncError(err instanceof CloudSyncError ? err.code : 'request_failed');
      }
    };
    syncQueueRef.current = syncQueueRef.current.then(sync, sync);
    return syncQueueRef.current;
  }, [applyRemoteSnapshot, persistPendingDeletes, persistQueue, updateAchievements]);

  useEffect(() => {
    if (!vaultKey) return;
    const refresh = () => { void performSync(vaultKey, true); };
    if (!skipNextInitialPullRef.current) refresh();
    else pullRequiredRef.current = false;
    skipNextInitialPullRef.current = false;
    window.addEventListener('online', refresh);
    return () => {
      hydrationVersionRef.current++;
      window.removeEventListener('online', refresh);
    };
  }, [vaultKey, performSync]);

  useEffect(() => {
    if (!vaultKey) return;
    // A restored vault always starts with its own pull, even in StrictMode.
    if (initialBuildRef.current === buildCloudSnapshot && pullRequiredRef.current) return;
    initialBuildRef.current = null;
    // The pull already attempted its merged delta. Hydration alone should never
    // schedule another PUT, even if that first attempt was rejected.
    const hydrated = hydratedRef.current;
    hydratedRef.current = null;
    if (hydrated && !buildCloudDelta(latestSnapshotRef.current, hydrated).hasChanges) return;
    const timerId = window.setTimeout(() => void performSync(vaultKey, false), 900);
    return () => window.clearTimeout(timerId);
  }, [vaultKey, buildCloudSnapshot, performSync]);

  const t = TRANSLATIONS[lang];
  const activeRoast = roasts.find((r) => r.id === activeRoastId) || roasts[0] || INITIAL_ROASTS[0];
  const activeDripper = drippers.find((d) => d.id === activeDripperId) || drippers[0];

  const calculatorAdviceTip = tips.find((tip) => tip.placement === 'calculator_advice') || null;
  const homeFlowTip = tips.find((tip) => tip.placement === 'home_flow') || null;
  const recipesCuratorTips = getEnabledTipsByPlacement(tips, 'recipes_curator');
  const recipesTasteTips = getEnabledTipsByPlacement(tips, 'recipes_taste');
  const customTips = tips.filter((tip) => tip.placement === 'custom');

  const handleSaveRoast = (roast: RoastProfile, isEdit: boolean) => {
    setRoasts((prev) =>
      isEdit ? prev.map((r) => (r.id === roast.id ? roast : r)) : [roast, ...prev]
    );
    setActiveRoastId(roast.id);
  };

  const handleDeleteRoast = (id: string) => {
    if (roasts.length <= 1 || !roasts.some((roast) => roast.id === id)) return;
    const next = roasts.filter((roast) => roast.id !== id);
    setRoasts(next);
    if (activeRoastId === id) setActiveRoastId(next[0].id);
    if (vaultKey) {
      pendingDeletesRef.current = {
        ...pendingDeletesRef.current,
        roasts: Array.from(new Set([...pendingDeletesRef.current.roasts, id])),
      };
      persistPendingDeletes(pendingDeletesRef.current);
    }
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
    const starterRecipe = createStarterRecipeForDripper(newDripper);
    setDrippers((prev) => [...prev, newDripper]);
    setRecipes((prev) => [starterRecipe, ...prev]);
    setSelectedRecipeByMethod((prev) => ({ ...prev, [newDripper.id]: starterRecipe.id }));
    setActiveDripperId(newDripper.id);
  };

  const startSession = (cfg: ActiveSessionConfig, reference?: BrewLogEntry) => {
    setSessionPreviousLog(reference && !isDemoBrewLog(reference)
      ? reference
      : findLatestRealLogForBrew(logs, cfg.roastName, cfg.methodId));
    setActiveSession(cfg);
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
        cupCount,
      });
      startSession({ ...cfg, recipeKey: recipe.id });
      return;
    }

    const totalWater = dripper.baseWaterMl * cupCount;
    const dose = calculateDoseForYield(totalWater, dripper.ratioVal);
    const resolvedSeq = sequence || resolvePourSequence(equip);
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
      cupCount,
    });
    startSession(cfg);
  };

  const handleStartFromCalculator = (
    dripper: DripperMethod,
    doseGrams: number,
    waterGrams: number,
    ratio: number,
    sequence: PourSequence,
    recipe?: Recipe | null
  ) => {
    const localizedRecipe = recipe ? getLocalizedRecipeFields(recipe, lang) : null;
    const tempMatch = recipe?.temp.match(/(\d{2,3})/);
    const tempC = tempMatch ? parseInt(tempMatch[1], 10) : dripper.tempC;
    const cfg = createSessionConfig({
      title: localizedRecipe ? localizedRecipe.title : dripper.name,
      subtitle: localizedRecipe ? `${dripper.name} · 1:${ratio.toFixed(1)}` : `1:${ratio.toFixed(1)}`,
      methodId: dripper.id,
      methodLabel: dripper.name,
      dripperType: dripper.type,
      coffeeGrams: doseGrams,
      waterGrams: round2(waterGrams),
      tempC,
      grindLabel: recipe ? recipe.grind : dripper.grind,
      grindDetail: recipe ? recipe.grindNote : dripper.grindNote,
      roastName: activeRoast.name,
      targetDurationSec: getSequenceTotalDurationSec(sequence),
      pourSequence: sequence,
      lang,
    });
    startSession({ ...cfg, recipeKey: recipe?.id });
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
    startSession({ ...cfg, recipeKey: recipe.id });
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
    const targetDurationSec = getLogTargetDurationSec(entry);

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
      targetDurationSec,
      pourSequence: resolvedSeq,
      lang,
    });
    startSession(
      {
        ...cfg,
        targetDurationSec: Number.isFinite(targetDurationSec) && targetDurationSec > 0 ? targetDurationSec : cfg.targetDurationSec,
        fromDemoLog: isDemoBrewLog(entry),
      },
      entry
    );
  };

  const handleSaveRecipe = (recipe: Recipe, isEdit: boolean) => {
    setRecipes((prev) =>
      isEdit ? prev.map((r) => (r.id === recipe.id ? recipe : r)) : [recipe, ...prev]
    );
    if (!isEdit) {
      setSelectedRecipeByMethod((prev) => ({ ...prev, [recipe.method]: recipe.id }));
    }
  };

  const addTutorialRecipe = (recipe: Recipe) => {
    // A previously removed bonus can be added back with the same stable ID.
    const pending = pendingDeletesRef.current;
    if (vaultKey && pending.recipes.includes(recipe.id)) {
      pendingDeletesRef.current = { ...pending, recipes: pending.recipes.filter(id => id !== recipe.id) };
      persistPendingDeletes(pendingDeletesRef.current);
      const base = syncedSnapshotRef.current!;
      syncedSnapshotRef.current = { ...base, recipes: base.recipes.filter(row => row.id !== recipe.id) };
    }
    setRecipes(current => current.length >= RECIPE_LIMIT || current.some(row => row.id === recipe.id)
      ? current : [recipe, ...current]);
  };

  const closeImport = () => {
    setImportCode(null);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const importRecipe = (recipe: Recipe, brew: boolean) => {
    handleSaveRecipe(recipe, false);
    closeImport();
    // Reset any method filter that would hide the newly imported card.
    setLastImportId(recipe.id);
    setActiveTab('recipes');
    if (brew) handleBrewRecipe(recipe);
    else setActiveSession(null);
  };

  const handleDeleteRecipe = (id: string) => {
    const target = recipes.find((recipe) => recipe.id === id);
    if (!target) return;
    if (vaultKey) {
      pendingDeletesRef.current = {
        ...pendingDeletesRef.current,
        recipes: Array.from(new Set([...pendingDeletesRef.current.recipes, id])),
      };
      persistPendingDeletes(pendingDeletesRef.current);
    }
    const next = recipes.filter((recipe) => recipe.id !== id);
    setRecipes(next);
    const fallback = next.find((recipe) => recipe.method === target.method);
    setSelectedRecipeByMethod((sel) => {
      if (sel[target.method] !== id) return sel;
      const updated = { ...sel };
      if (fallback) updated[target.method] = fallback.id;
      else delete updated[target.method];
      return updated;
    });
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

  const handleAddLog = (entry: BrewLogEntry) => {
    updateAchievements(recordBrewLoggedAchievement(achievementsRef.current, entry, [entry, ...logs]));
    setLogs((prev) => [entry, ...prev]);
  };

  const handleFinishSessionAndLog = (entry: BrewLogEntry) => {
    handleAddLog(entry);
    setActiveSession(null);
    setActiveTab('log');
  };

  const handleCustomRecipeBuilt = () =>
    updateAchievements(recordCustomRecipeBuiltAchievement(achievementsRef.current));
  const handleStickerDownloaded = ({ usedCustomPhoto }: { usedCustomPhoto: boolean }) =>
    updateAchievements(recordStickerDownloadedAchievement(achievementsRef.current, usedCustomPhoto));

  const handleResetDemoData = () => {
    achievementResetVersion.current += 1;
    updateAchievements({ state: createEmptyAchievementState(), newlyUnlocked: [] });
    setAchievementQueue([]);
    if (vaultKey) {
      pendingDeletesRef.current = emptyPendingDeletes();
      persistPendingDeletes(pendingDeletesRef.current);
      pendingReplaceAllRef.current = true;
      pendingClearLegacySequencesRef.current = true;
    }
    setRoasts(INITIAL_ROASTS);
    setActiveRoastId(INITIAL_ROASTS[0].id);
    setDrippers(INITIAL_DRIPPERS);
    setActiveDripperId('v60');
    setRecipes(INITIAL_RECIPES);
    setSelectedRecipeByMethod({});
    setLogs(INITIAL_LOGS);
    setTips(INITIAL_TIPS);
    setCups(1);
    setActiveSession(null);
  };

  const handleEnableCloudSync = async (): Promise<void> => {
    const newKey = generateVaultKey();
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const snapshot = buildCloudSnapshot();
      const res = await createCloudVault(newKey, snapshot);
      hydrationVersionRef.current += 1;
      syncedSnapshotRef.current = snapshot;
      pendingClearLegacySequencesRef.current = false;
      saveStoredVaultKey(newKey);
      saveLastSyncedAt(res.updatedAt);
      pendingDeletesRef.current = emptyPendingDeletes();
      persistPendingDeletes(pendingDeletesRef.current);
      skipNextInitialPullRef.current = true;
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
      persistPendingDeletes(pendingDeletesRef.current);
      skipNextInitialPullRef.current = true;
      hydrationVersionRef.current++;
      pendingReplaceAllRef.current = false;
      applyRemoteSnapshot(remote, false);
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
    hydrationVersionRef.current += 1;
    skipNextInitialPullRef.current = false;
    clearStoredVaultKey();
    pendingDeletesRef.current = emptyPendingDeletes();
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
    await performSync(vaultKey, true);
  };

  const handleExportBackup = () => {
    exportBackupJson(buildCloudSnapshot());
  };

  // Retain the server baseline separately from the preview, which also contains
  // unsent device edits. Inspection alone must never acknowledge those edits.
  const deviceSnapshot = useMemo(buildCloudSnapshot, [buildCloudSnapshot]);
  const [inspections] = useState(() =>
    new WeakMap<CloudVaultSnapshot, Pick<ReturnType<typeof prepareRemoteSnapshot>, 'baseline' | 'migrate'>>()
  );
  const handleInspectCloudForImport = async (code?: string): Promise<CloudInspection> => {
    const targetKey = normalizeVaultKey(code ?? vaultKey ?? '');
    if (!targetKey) return { status: 'invalid_code', errorCode: 'invalid_vault_key' };
    if (!navigator.onLine) return { status: 'offline' };
    try {
      const remote = await fetchCloudVault(targetKey);
      const { updatedAt } = remote;
      if (targetKey !== vaultKey) {
        const migrated = migrateLegacyBrewData({
          recipes: remote.recipes, drippers: remote.drippers, legacyPourSequences: remote.pourSequences,
          selectedRecipeByMethod: remote.prefs.selectedRecipes,
        });
        return { status: 'found', updatedAt, snapshot: {
          ...remote, recipes: migrated.recipes, logs: normalizeLogsList(remote.logs),
          roasts: normalizeRoastsList(remote.roasts), drippers: normalizeDrippersList(remote.drippers),
          prefs: { ...remote.prefs, selectedRecipes: migrated.selectedRecipeByMethod },
        } };
      }
      if (pendingReplaceAllRef.current) return { status: 'found', updatedAt, snapshot: latestSnapshotRef.current };
      const { next, baseline, migrate } = prepareRemoteSnapshot(remote, true);
      inspections.set(next, { baseline, migrate });
      return { status: 'found', updatedAt, snapshot: next };
    } catch (err) {
      const errorCode = err instanceof CloudSyncError ? err.code : 'request_failed';
      if (errorCode === 'invalid_vault_key') return { status: 'invalid_code', errorCode };
      if (errorCode === 'vault_not_found' || (err instanceof CloudSyncError && err.status === 404)) {
        return { status: 'not_found', errorCode };
      }
      return { status: navigator.onLine ? 'error' : 'offline', errorCode };
    }
  };

  const handleApplyBackupImport = (
    incoming: CloudVaultSnapshot, selection: ImportSelection, inspectedCloudSnapshot?: CloudVaultSnapshot,
  ) => {
    const prepared = inspectedCloudSnapshot && inspections.get(inspectedCloudSnapshot);
    const { snapshot, importedIds, stats } = applyBackupImportSelection(
      inspectedCloudSnapshot ?? latestSnapshotRef.current, incoming, selection,
    );
    if (vaultKey) {
      if (selection.replaceMissingItems) {
        // An older in-flight PUT must not acknowledge the new restore.
        hydrationVersionRef.current++;
        pendingDeletesRef.current = emptyPendingDeletes();
        pendingReplaceAllRef.current = true;
        pendingClearLegacySequencesRef.current = true;
      } else {
        if (prepared) {
          syncedSnapshotRef.current = prepared.baseline;
          pendingClearLegacySequencesRef.current ||= prepared.migrate;
        }
        // A delete may already be in flight. Re-send a restored row even if
        // its contents are identical to the last acknowledged copy.
        const pending = pendingDeletesRef.current;
        if (hasPendingDeletes(pending)) {
          const base = syncedSnapshotRef.current!;
          const revived = (key: keyof CloudDeletedIds, id: string) =>
            pending[key].includes(id) && importedIds[key].includes(id);
          syncedSnapshotRef.current = {
            ...base,
            roasts: base.roasts.filter(row => !revived('roasts', row.id)),
            drippers: base.drippers.filter(row => !revived('drippers', row.id)),
            recipes: base.recipes.filter(row => !revived('recipes', row.id)),
            logs: base.logs.filter(row => !revived('logs', row.id)),
          };
          pendingDeletesRef.current = acknowledgeDeletes(pending, importedIds);
        }
      }
      persistPendingDeletes(pendingDeletesRef.current);
    }
    hydratedRef.current = null;
    commitSnapshot(snapshot);
    if (vaultKey) persistQueue();
    setBackupOpen(false);
    setImportSummary(TRANSLATIONS[snapshot.prefs.lang].backupImport.summary(
      stats.added, stats.updated, stats.removed, stats.settings,
    ));
  };

  return (
    <AppShell
      activeTab={activeTab}
      roastsCount={roasts.length}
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
      onOpenTutorial={() => setTutorialOpen(true)}
      onOpenImportBackup={() => { setImportSummary(''); setBackupOpen(true); }}
      storageError={storageError}
      onDismissStorageError={() => setStorageError(false)}
    >
      {activeSession ? (
        <ActiveBrewSessionView
          key={activeSession.id}
          session={activeSession}
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          previousLog={sessionPreviousLog}
          onSaveDerivedRecipe={(recipe) => handleSaveRecipe(recipe, false)}
          onFinishAndLog={handleFinishSessionAndLog}
          onTimerStarted={() => {
            if (!activeSession.fromDemoLog) {
              updateAchievements(recordTimerStartedAchievement(
                achievementsRef.current, activeSession.methodId,
                activeSession.recipeKey ?? activeSession.pourSequence?.id ?? 'default',
              ));
            }
          }}
          onBloomSkipped={() => {
            if (!activeSession.fromDemoLog) updateAchievements(recordBloomSkippedAchievement(achievementsRef.current));
          }}
        />
      ) : activeTab === 'brew' ? (
        <BrewHomeView
          onOpenCoffees={() => setActiveTab('coffees')}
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
          logs={logs}
          latestLog={logs[0] || null}
          homeFlowTip={homeFlowTip}
          customTips={customTips}
          onStartBrew={handleStartFromHome}
          onReplayLog={handleReplayLog}
          onOpenHistory={() => setActiveTab('log')}
        />
      ) : activeTab === 'coffees' ? (
        <CoffeesView
          lang={lang}
          t={t}
          roasts={roasts}
          logs={logs}
          activeRoastId={activeRoastId}
          onSelectRoast={setActiveRoastId}
          onSaveRoast={handleSaveRoast}
          onDeleteRoast={handleDeleteRoast}
          onBackToBrew={() => setActiveTab('brew')}
        />
      ) : activeTab === 'calculator' ? (
        <RatioCalculatorView
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          drippers={drippers}
          activeDripperId={activeDripperId}
          onSelectDripper={setActiveDripperId}
          recipes={recipes}
          selectedRecipeId={selectedRecipeByMethod[activeDripper.id]}
          onSelectRecipe={(methodId, recipeId) =>
            setSelectedRecipeByMethod((prev) => ({ ...prev, [methodId]: recipeId }))
          }
          onSaveRecipe={handleSaveRecipe}
          onCustomRecipeBuilt={handleCustomRecipeBuilt}
          adviceTip={calculatorAdviceTip}
          onStartFromCalculator={handleStartFromCalculator}
        />
      ) : activeTab === 'recipes' ? (
        <FilterRecipesView
          key={lastImportId}
          onImportRecipe={() => setImportCode('')}
          lang={lang}
          t={t}
          recipes={recipes}
          drippers={drippers}
          activeRoast={activeRoast}
          curatorTips={recipesCuratorTips}
          tasteTips={recipesTasteTips}
          onSaveRecipe={handleSaveRecipe}
          onCustomRecipeBuilt={handleCustomRecipeBuilt}
          onStickerDownloaded={handleStickerDownloaded}
          onDeleteRecipe={handleDeleteRecipe}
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
          drippers={drippers}
          lang={lang}
          t={t}
          tempUnit={tempUnit}
          logs={logs}
          roasts={roasts}
          activeRoast={activeRoast}
          achievements={achievements}
          onStickerDownloaded={handleStickerDownloaded}
          onSaveDerivedRecipe={(recipe) => handleSaveRecipe(recipe, false)}
          onAddLog={handleAddLog}
          onDeleteLog={(id) => {
            if (vaultKey) {
              pendingDeletesRef.current = {
                ...pendingDeletesRef.current,
                logs: Array.from(new Set([...pendingDeletesRef.current.logs, id])),
              };
              persistPendingDeletes(pendingDeletesRef.current);
            }
            setLogs((prev) => prev.filter((l) => l.id !== id));
          }}
          onReplayLog={handleReplayLog}
        />
      )}
      {backupOpen && (
        <BackupImportModal lang={lang} vaultKey={vaultKey} current={deviceSnapshot}
          onInspectCloud={handleInspectCloudForImport} onApply={handleApplyBackupImport}
          onClose={() => setBackupOpen(false)} />
      )}
      {importSummary && (
        <div role="status" className="fixed z-[65] top-20 left-1/2 -translate-x-1/2 w-[92%] max-w-md flex items-center gap-3 rounded-xl bg-primary text-on-primary p-4 shadow-lg text-sm">
          <span className="flex-1">{importSummary}</span>
          <button type="button" aria-label={t.backupImport.dismiss} className="text-xl px-2"
            onClick={() => setImportSummary('')}>×</button>
        </div>
      )}
      {tutorialOpen && importCode === null && (
        <OnboardingTutorialModal lang={lang} onChangeLang={setLang} recipes={recipes} onAddRecipe={addTutorialRecipe}
          onClose={closeTutorial} onNavigate={activeSession ? undefined : setActiveTab} />
      )}
      {importCode !== null && (
        <SharedRecipeImportModal key={`import-${importCode}`} initialCode={importCode} lang={lang}
          recipes={recipes} drippers={drippers} onSave={importRecipe} onClose={closeImport} />
      )}
      {achievementQueue[0] && (
        <AchievementToast id={achievementQueue[0]} lang={lang} t={t} onDismiss={dismissAchievement} />
      )}
    </AppShell>
  );
}
