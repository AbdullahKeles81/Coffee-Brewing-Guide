import type {
  AchievementState,
  BrewEquipmentKind,
  BrewLogEntry,
  DripperMethod,
  Language,
  PourSequence,
  Recipe,
  RoastProfile,
} from '../types/brew.ts';
import {
  compressDataUrlToLimit,
  MAX_CLOUD_PHOTO_DATA_URL_LENGTH,
} from './imageCompress.ts';

export const VAULT_KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const VAULT_KEY_LENGTH = 25;
const VAULT_KEY_BODY_REGEX = new RegExp(`^[${VAULT_KEY_ALPHABET}]{${VAULT_KEY_LENGTH}}$`);

const VAULT_STORAGE_KEYS = {
  vaultKey: 'drip_ratio_vault_key_v1',
  lastSyncedAt: 'drip_ratio_sync_meta_v1',
  pendingEdits: 'drip_ratio_pending_edits_v1',
  pendingDeletes: 'drip_ratio_pending_deletes_v1',
} as const;

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudVaultPrefs {
  lang: Language;
  tempUnit: 'C' | 'F';
  activeRoastId: string;
  activeDripperId: string;
  selectedRecipes?: Record<string, string>;
}

export interface CloudDeletedIds {
  roasts: string[];
  drippers: string[];
  recipes: string[];
  logs: string[];
}

export type CloudPourSequenceMap = Partial<Record<BrewEquipmentKind, PourSequence>>;

export interface CloudVaultSnapshot {
  achievements?: AchievementState;
  prefs: CloudVaultPrefs;
  roasts: RoastProfile[];
  drippers: DripperMethod[];
  recipes: Recipe[];
  logs: BrewLogEntry[];
  pourSequences?: CloudPourSequenceMap;
}

export interface CloudSyncResponse extends CloudVaultSnapshot {
  ok: boolean;
  updatedAt: string;
}

export class CloudSyncError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.name = 'CloudSyncError';
    this.code = code;
    this.status = status;
  }
}

export function generateVaultKey(): string {
  const bytes = new Uint8Array(VAULT_KEY_LENGTH);
  crypto.getRandomValues(bytes);
  let body = '';
  for (let i = 0; i < VAULT_KEY_LENGTH; i += 1) {
    body += VAULT_KEY_ALPHABET[bytes[i] % VAULT_KEY_ALPHABET.length];
  }
  return `DRIP-${body.slice(0, 5)}-${body.slice(5, 10)}-${body.slice(10, 15)}-${body.slice(15, 20)}-${body.slice(20, 25)}`;
}

export function normalizeVaultKey(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (cleaned.startsWith('DRIP')) {
    cleaned = cleaned.slice(4);
  }
  if (!VAULT_KEY_BODY_REGEX.test(cleaned)) {
    return null;
  }
  const groups: string[] = [];
  for (let i = 0; i < VAULT_KEY_LENGTH; i += 5) {
    groups.push(cleaned.slice(i, i + 5));
  }
  return `DRIP-${groups.join('-')}`;
}

export function isValidVaultKey(raw: string): boolean {
  return normalizeVaultKey(raw) !== null;
}

export function emptyPendingDeletes(): CloudDeletedIds {
  return { roasts: [], drippers: [], recipes: [], logs: [] };
}

export function hasPendingDeletes(deletes: CloudDeletedIds): boolean {
  return (
    deletes.roasts.length > 0 ||
    deletes.drippers.length > 0 ||
    deletes.recipes.length > 0 ||
    deletes.logs.length > 0
  );
}

export function readStoredVaultKey(): string | null {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEYS.vaultKey);
    return raw ? normalizeVaultKey(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredVaultKey(vaultKey: string): void {
  try {
    // Never replay another vault's queued deletes or a confirmed reset here.
    if (readStoredVaultKey() !== vaultKey) {
      window.localStorage.removeItem(VAULT_STORAGE_KEYS.pendingEdits);
      window.localStorage.removeItem(VAULT_STORAGE_KEYS.pendingDeletes);
    }
    window.localStorage.setItem(VAULT_STORAGE_KEYS.vaultKey, vaultKey);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredVaultKey(): void {
  try {
    window.localStorage.removeItem(VAULT_STORAGE_KEYS.vaultKey);
    window.localStorage.removeItem(VAULT_STORAGE_KEYS.lastSyncedAt);
    window.localStorage.removeItem(VAULT_STORAGE_KEYS.pendingDeletes);
    window.localStorage.removeItem(VAULT_STORAGE_KEYS.pendingEdits);
  } catch {
    // ignore storage errors
  }
}

export function readLastSyncedAt(): string | null {
  try {
    return window.localStorage.getItem(VAULT_STORAGE_KEYS.lastSyncedAt);
  } catch {
    return null;
  }
}

export function saveLastSyncedAt(isoTimestamp: string): void {
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEYS.lastSyncedAt, isoTimestamp);
  } catch {
    // ignore
  }
}

export function readPendingDeletes(): CloudDeletedIds {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEYS.pendingDeletes);
    if (!raw) return emptyPendingDeletes();
    const parsed = JSON.parse(raw) as Partial<CloudDeletedIds>;
    return {
      roasts: Array.isArray(parsed.roasts) ? parsed.roasts : [],
      drippers: Array.isArray(parsed.drippers) ? parsed.drippers : [],
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return emptyPendingDeletes();
  }
}

export function savePendingDeletes(deletes: CloudDeletedIds): boolean {
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEYS.pendingDeletes, JSON.stringify(deletes));
    return true;
  } catch {
    return false;
  }
}

async function requestVaultApi<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  vaultKey: string,
  body?: unknown
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: {
      'X-Vault-Key': vaultKey,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let parsed: { error?: string } & Record<string, unknown> = {};
  try {
    parsed = (await response.json()) as { error?: string } & Record<string, unknown>;
  } catch {
    // non-JSON response
  }

  if (!response.ok) {
    throw new CloudSyncError(parsed.error || 'request_failed', response.status);
  }

  return parsed as unknown as T;
}

export async function sanitizeSnapshotForCloud(
  snapshot: CloudVaultSnapshot
): Promise<CloudVaultSnapshot> {
  const roasts = await Promise.all(
    snapshot.roasts.map(async (roast) => {
      if (
        !roast.photoUrl.startsWith('data:image/') ||
        roast.photoUrl.length <= MAX_CLOUD_PHOTO_DATA_URL_LENGTH
      ) {
        return roast;
      }
      return {
        ...roast,
        photoUrl: await compressDataUrlToLimit(roast.photoUrl, MAX_CLOUD_PHOTO_DATA_URL_LENGTH),
      };
    })
  );

  const drippers = await Promise.all(
    snapshot.drippers.map(async (dripper) => {
      if (
        !dripper.photoUrl ||
        !dripper.photoUrl.startsWith('data:image/') ||
        dripper.photoUrl.length <= MAX_CLOUD_PHOTO_DATA_URL_LENGTH
      ) {
        return dripper;
      }
      return {
        ...dripper,
        photoUrl: await compressDataUrlToLimit(dripper.photoUrl, MAX_CLOUD_PHOTO_DATA_URL_LENGTH),
      };
    })
  );

  return {
    ...snapshot,
    roasts,
    drippers,
  };
}

export const MAX_SYNC_CHUNK_BYTES = 1_000_000;
export const SYNC_CHUNK_LIMITS = {
  roasts: 100,
  drippers: 50,
  recipes: 200,
  logs: 500,
} as const;

export type SyncPayloadChunk = {
  prefs: CloudVaultPrefs;
  prefsChanged?: boolean;
  achievements?: AchievementState;
  roasts: RoastProfile[];
  drippers: DripperMethod[];
  recipes: Recipe[];
  logs: BrewLogEntry[];
  pourSequences?: CloudPourSequenceMap;
  deletedIds?: Partial<CloudDeletedIds>;
  replaceAll?: boolean;
  clearLegacyPourSequences?: boolean;
};

const utf8Encoder = new TextEncoder();

function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).byteLength;
}

function jsonByteLength(value: unknown): number {
  return utf8ByteLength(JSON.stringify(value));
}

export function splitSyncPayload(
  snapshot: CloudVaultSnapshot,
  options?: {
    deletedIds?: CloudDeletedIds;
    prefsChanged?: boolean;
    replaceAll?: boolean;
    clearLegacyPourSequences?: boolean;
    maxBytes?: number;
    maxLogs?: number;
  }
): SyncPayloadChunk[] {
  const maxBytes = Math.max(1, options?.maxBytes ?? MAX_SYNC_CHUNK_BYTES);
  const maxLogs = Math.max(1, options?.maxLogs ?? SYNC_CHUNK_LIMITS.logs);
  const del = options?.deletedIds;
  const hasDeletes = Boolean(del && hasPendingDeletes(del));

  const fullBody: SyncPayloadChunk = {
    prefs: snapshot.prefs,
    ...(snapshot.achievements !== undefined ? { achievements: snapshot.achievements } : {}),
    roasts: snapshot.roasts,
    drippers: snapshot.drippers,
    recipes: snapshot.recipes,
    logs: snapshot.logs,
    ...(snapshot.pourSequences !== undefined ? { pourSequences: snapshot.pourSequences } : {}),
    ...(options?.prefsChanged === false ? { prefsChanged: false } : {}),
    ...(hasDeletes ? { deletedIds: del } : {}),
    ...(options?.replaceAll ? { replaceAll: true } : {}),
    ...(options?.clearLegacyPourSequences ? { clearLegacyPourSequences: true } : {}),
  };

  const countsWithinLimit =
    snapshot.roasts.length <= SYNC_CHUNK_LIMITS.roasts &&
    snapshot.drippers.length <= SYNC_CHUNK_LIMITS.drippers &&
    snapshot.recipes.length <= SYNC_CHUNK_LIMITS.recipes &&
    snapshot.logs.length <= maxLogs &&
    (!del ||
      (del.roasts.length <= SYNC_CHUNK_LIMITS.roasts &&
        del.drippers.length <= SYNC_CHUNK_LIMITS.drippers &&
        del.recipes.length <= SYNC_CHUNK_LIMITS.recipes &&
        del.logs.length <= maxLogs));

  if (countsWithinLimit && jsonByteLength(fullBody) <= maxBytes) {
    return [fullBody];
  }

  const makeChunk = (isFirst: boolean): SyncPayloadChunk => ({
    prefs: snapshot.prefs,
    ...(isFirst && snapshot.achievements !== undefined ? { achievements: snapshot.achievements } : {}),
    roasts: [],
    drippers: [],
    recipes: [],
    logs: [],
    ...(isFirst && snapshot.pourSequences !== undefined ? { pourSequences: snapshot.pourSequences } : {}),
    ...(isFirst
      ? options?.prefsChanged === false
        ? { prefsChanged: false }
        : {}
      : { prefsChanged: false }),
    ...(isFirst && options?.replaceAll ? { replaceAll: true } : {}),
    ...(isFirst && options?.clearLegacyPourSequences ? { clearLegacyPourSequences: true } : {}),
  });

  const chunks: SyncPayloadChunk[] = [];
  let current = makeChunk(true);
  let currentBytes = jsonByteLength(current);
  let currentItemCount = 0;

  const flush = () => {
    chunks.push(current);
    current = makeChunk(false);
    currentBytes = jsonByteLength(current);
    currentItemCount = 0;
  };

  const collectionLimits: Array<[keyof CloudDeletedIds, number]> = [
    ['roasts', SYNC_CHUNK_LIMITS.roasts],
    ['drippers', SYNC_CHUNK_LIMITS.drippers],
    ['recipes', SYNC_CHUNK_LIMITS.recipes],
    ['logs', maxLogs],
  ];

  for (const [key, limit] of collectionLimits) {
    for (const item of snapshot[key]) {
      const itemBytes = utf8ByteLength(JSON.stringify(item));
      const sep = current[key].length > 0 ? 1 : 0;
      if (
        currentItemCount > 0 &&
        (current[key].length >= limit || currentBytes + sep + itemBytes > maxBytes)
      ) {
        flush();
      }
      const nextSep = current[key].length > 0 ? 1 : 0;
      (current[key] as Array<typeof item>).push(item);
      currentBytes += nextSep + itemBytes;
      currentItemCount += 1;
    }
  }

  if (hasDeletes && del) {
    for (const [key, limit] of collectionLimits) {
      for (const id of del[key]) {
        const idBytes = utf8ByteLength(JSON.stringify(id));
        const existingArr = current.deletedIds?.[key];
        const existingLen = existingArr?.length ?? 0;
        let wrapperDelta = 0;
        if (!current.deletedIds) {
          wrapperDelta =
            utf8ByteLength(',"deletedIds":') + utf8ByteLength(JSON.stringify({ [key]: [] }));
        } else if (!existingArr) {
          wrapperDelta = 1 + utf8ByteLength(JSON.stringify(key)) + 3;
        }
        const sep = existingLen > 0 ? 1 : 0;
        if (
          currentItemCount > 0 &&
          (existingLen >= limit || currentBytes + wrapperDelta + sep + idBytes > maxBytes)
        ) {
          flush();
        }
        if (!current.deletedIds) {
          currentBytes +=
            utf8ByteLength(',"deletedIds":') + utf8ByteLength(JSON.stringify({ [key]: [] }));
          current.deletedIds = { [key]: [] };
        } else if (!current.deletedIds[key]) {
          currentBytes += 1 + utf8ByteLength(JSON.stringify(key)) + 3;
          current.deletedIds[key] = [];
        }
        const arr = current.deletedIds![key]!;
        const nextSep = arr.length > 0 ? 1 : 0;
        arr.push(id);
        currentBytes += nextSep + idBytes;
        currentItemCount += 1;
      }
    }
  }

  chunks.push(current);
  return chunks;
}

async function putSyncChunk(
  vaultKey: string,
  chunk: SyncPayloadChunk
): Promise<{ ok: boolean; updatedAt: string; achievements?: AchievementState }> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestVaultApi<{ ok: boolean; updatedAt: string; achievements?: AchievementState }>(
        '/api/sync',
        'PUT',
        vaultKey,
        chunk
      );
    } catch (error) {
      if (
        !(error instanceof CloudSyncError) ||
        error.status !== 409 ||
        error.code !== 'achievement_sync_conflict' ||
        attempt >= 2
      ) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
    }
  }
}

export async function createCloudVault(
  vaultKey: string,
  snapshot: CloudVaultSnapshot
): Promise<{ ok: boolean; updatedAt: string }> {
  const prepared = await sanitizeSnapshotForCloud(snapshot);
  const chunks = splitSyncPayload(prepared);
  const created = await requestVaultApi<{ ok: boolean; updatedAt: string }>(
    '/api/vault',
    'POST',
    vaultKey,
    chunks[0]
  );
  let updatedAt = created.updatedAt;
  if (chunks.length > 1) {
    try {
      for (const chunk of chunks.slice(1)) {
        const res = await putSyncChunk(vaultKey, chunk);
        updatedAt = res.updatedAt;
      }
    } catch (err) {
      await deleteCloudVault(vaultKey).catch(() => {});
      throw err;
    }
  }
  return { ok: true, updatedAt };
}

export async function fetchCloudVault(vaultKey: string): Promise<CloudSyncResponse> {
  return requestVaultApi<CloudSyncResponse>('/api/sync', 'GET', vaultKey);
}

// React updates the collections immutably. Compare by ID so reordering and
// rebuilding equivalent objects do not send entire lists (or their photos).
function changedRows<T extends { id: string }>(current: T[], previous: T[]): T[] {
  if (current === previous) return [];
  const byId = new Map(previous.map((row) => [row.id, row]));
  return current.filter((row) => {
    const old = byId.get(row.id);
    return !old || (old !== row && JSON.stringify(old) !== JSON.stringify(row));
  });
}

export function buildCloudDelta(current: CloudVaultSnapshot, previous: CloudVaultSnapshot) {
  const prefsChanged = JSON.stringify(current.prefs) !== JSON.stringify(previous.prefs);
  const snapshot: CloudVaultSnapshot = {
    // Keep prefs in the wire format for older Workers. New Workers ignore stale prefs.
    prefs: current.prefs,
    roasts: changedRows(current.roasts, previous.roasts),
    drippers: changedRows(current.drippers, previous.drippers),
    recipes: changedRows(current.recipes, previous.recipes),
    logs: changedRows(current.logs, previous.logs),
  };
  if (JSON.stringify(current.achievements) !== JSON.stringify(previous.achievements)) {
    snapshot.achievements = current.achievements;
  }
  const hasChanges = prefsChanged || !!snapshot.achievements ||
    !!(snapshot.roasts.length || snapshot.drippers.length || snapshot.recipes.length || snapshot.logs.length);
  return { snapshot, prefsChanged, hasChanges };
}

// The actual rows (including photos) already live in the app's local storage.
// Keep only enough information to reconstruct the unsent delta after a reload.
interface PendingEdits {
  ids: CloudDeletedIds;
  previousPrefs?: CloudVaultPrefs;
  activeRoastId: string;
  activeDripperId: string;
  achievements: boolean;
  replaceAll: boolean;
  clearLegacyPourSequences: boolean;
}

export function readPendingEdits(): PendingEdits | null {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEYS.pendingEdits);
    if (!raw) return null;
    const edits: PendingEdits = JSON.parse(raw);
    for (const key of Object.keys(emptyPendingDeletes()) as (keyof CloudDeletedIds)[]) {
      if (!Array.isArray(edits.ids[key]) || !edits.ids[key].every(id => typeof id === 'string')) return null;
    }
    if (typeof edits.activeRoastId !== 'string' || typeof edits.activeDripperId !== 'string' ||
        typeof edits.replaceAll !== 'boolean' || typeof edits.clearLegacyPourSequences !== 'boolean') return null;
    return edits;
  } catch {
    return null;
  }
}

export function savePendingEdits(
  current: CloudVaultSnapshot, previous: CloudVaultSnapshot, replaceAll: boolean, clearLegacyPourSequences: boolean
): boolean {
  const { snapshot, prefsChanged, hasChanges } = buildCloudDelta(current, previous);
  try {
    if (!hasChanges && !replaceAll && !clearLegacyPourSequences) {
      window.localStorage.removeItem(VAULT_STORAGE_KEYS.pendingEdits);
      return true;
    }
    const ids = emptyPendingDeletes();
    for (const key of Object.keys(ids) as (keyof CloudDeletedIds)[]) {
      ids[key] = snapshot[key].map(row => row.id);
    }
    const edits: PendingEdits = {
      ids, previousPrefs: prefsChanged ? previous.prefs : undefined,
      activeRoastId: current.prefs.activeRoastId, activeDripperId: current.prefs.activeDripperId,
      achievements: !!snapshot.achievements, replaceAll, clearLegacyPourSequences,
    };
    window.localStorage.setItem(VAULT_STORAGE_KEYS.pendingEdits, JSON.stringify(edits));
    return true;
  } catch {
    // Keep the in-memory queue available when storage is unavailable.
    return false;
  }
}

export function restoreSyncBaseline(current: CloudVaultSnapshot, edits: PendingEdits | null): CloudVaultSnapshot {
  if (!edits) return current;
  const clean = <T extends { id: string }>(rows: T[], ids: string[]) => {
    if (!ids.length) return rows;
    const dirty = new Set(ids);
    return rows.filter(row => !dirty.has(row.id));
  };
  return {
    prefs: edits.previousPrefs ?? current.prefs,
    roasts: clean(current.roasts, edits.ids.roasts),
    drippers: clean(current.drippers, edits.ids.drippers),
    recipes: clean(current.recipes, edits.ids.recipes),
    logs: clean(current.logs, edits.ids.logs),
    achievements: edits.achievements ? undefined : current.achievements,
  };
}

function mergeRows<T extends { id: string }>(remote: T[], changes: T[], deletes: string[]): T[] {
  const removed = new Set(deletes);
  const pending = new Map(changes.filter(row => !removed.has(row.id)).map(row => [row.id, row]));
  const rows = remote.filter(row => !removed.has(row.id)).map(row => {
    const edit = pending.get(row.id);
    pending.delete(row.id);
    return edit ?? row;
  });
  return [...pending.values(), ...rows];
}

export function mergeCloudChanges(
  remote: CloudVaultSnapshot, local: CloudVaultSnapshot, previous: CloudVaultSnapshot, deleted: CloudDeletedIds
): CloudVaultSnapshot {
  const { snapshot } = buildCloudDelta(local, previous);
  const prefs = { ...remote.prefs };
  for (const key of ['lang', 'tempUnit', 'activeRoastId', 'activeDripperId'] as const) {
    if (local.prefs[key] !== previous.prefs[key]) Object.assign(prefs, { [key]: local.prefs[key] });
  }
  const before = previous.prefs.selectedRecipes ?? {};
  const after = local.prefs.selectedRecipes ?? {};
  const selected = { ...prefs.selectedRecipes };
  for (const method of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[method] === after[method]) continue;
    if (after[method]) selected[method] = after[method];
    else delete selected[method];
    prefs.selectedRecipes = selected;
  }
  return {
    ...remote, prefs,
    roasts: mergeRows(remote.roasts, snapshot.roasts, deleted.roasts),
    drippers: mergeRows(remote.drippers, snapshot.drippers, deleted.drippers),
    recipes: mergeRows(remote.recipes, snapshot.recipes, deleted.recipes),
    logs: mergeRows(remote.logs, snapshot.logs, deleted.logs),
  };
}

export function acknowledgeDeletes(pending: CloudDeletedIds, sent: CloudDeletedIds): CloudDeletedIds {
  const remaining = emptyPendingDeletes();
  for (const key of Object.keys(remaining) as (keyof CloudDeletedIds)[]) {
    const acknowledged = new Set(sent[key]);
    remaining[key] = pending[key].filter((id) => !acknowledged.has(id));
  }
  return remaining;
}

export async function pushCloudVault(
  vaultKey: string,
  snapshot: CloudVaultSnapshot,
  deletedIds?: CloudDeletedIds,
  options?: { prefsChanged?: boolean; replaceAll?: boolean; clearLegacyPourSequences?: boolean }
): Promise<{ ok: boolean; updatedAt: string; achievements?: AchievementState }> {
  const prepared = await sanitizeSnapshotForCloud(snapshot);
  const chunks = splitSyncPayload(prepared, {
    deletedIds,
    prefsChanged: options?.prefsChanged,
    replaceAll: options?.replaceAll,
    clearLegacyPourSequences: options?.clearLegacyPourSequences,
  });
  let achievements: AchievementState | undefined;
  let updatedAt = '';
  for (let i = 0; i < chunks.length; i += 1) {
    const res = await putSyncChunk(vaultKey, chunks[i]);
    if (i === 0 && res.achievements) {
      achievements = res.achievements;
    }
    updatedAt = res.updatedAt;
  }
  return {
    ok: true,
    updatedAt,
    ...(achievements ? { achievements } : {}),
  };
}

export async function deleteCloudVault(vaultKey: string): Promise<{ ok: boolean; deleted: boolean }> {
  return requestVaultApi<{ ok: boolean; deleted: boolean }>('/api/vault', 'DELETE', vaultKey);
}

export function exportBackupJson(snapshot: CloudVaultSnapshot): void {
  const payload = {
    app: 'Drip & Ratio',
    exportedAt: new Date().toISOString(),
    ...snapshot,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `drip-and-ratio-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
