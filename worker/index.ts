import { MAX_BODY_BYTES, parseVaultAchievements, type VaultSyncPayload, validateSyncPayload } from './validation.ts';
import { hashVaultKey, normalizeVaultKey } from './vaultCrypto.ts';
import type { AchievementState } from '../src/types/brew.ts';
import { evaluateAchievements, mergeAchievementStates } from '../src/lib/achievements.ts';

interface VaultRow {
  id: string;
  lang: string;
  temp_unit: string;
  active_roast_id: string | null;
  active_dripper_id: string;
  selected_recipes_json?: string | null;
  achievements_json: string;
  updated_at: string;
}

interface PayloadRow {
  payload_json: string;
}

interface SequenceRow {
  equipment: string;
  payload_json: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return jsonTextResponse(JSON.stringify(body), status);
}

function jsonTextResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  });
}

function logEvent(event: string, meta?: Record<string, string | number | boolean>): void {
  // Zero-PII structured log: never record IPs, headers, vault keys, or user content.
  console.log(JSON.stringify({ event, ...meta, ts: new Date().toISOString() }));
}

async function readBoundedJson(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: 'empty_body' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder().decode(merged);
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: 'invalid_json' };
  }
}

async function resolveVaultId(request: Request): Promise<string | null> {
  const rawKey = request.headers.get('X-Vault-Key');
  if (!rawKey) return null;
  const normalized = normalizeVaultKey(rawKey);
  if (!normalized) return null;
  return hashVaultKey(normalized);
}

function buildUpsertStatements(
  db: Env['DB'],
  vaultId: string,
  payload: VaultSyncPayload,
  now: string
): D1PreparedStatement[] {
  const stmts: D1PreparedStatement[] = [];

  if (payload.replaceAll) {
    stmts.push(
      db.prepare('DELETE FROM roasts WHERE vault_id = ?').bind(vaultId),
      db.prepare('DELETE FROM drippers WHERE vault_id = ?').bind(vaultId),
      db.prepare('DELETE FROM recipes WHERE vault_id = ?').bind(vaultId),
      db.prepare('DELETE FROM brew_logs WHERE vault_id = ?').bind(vaultId),
      db.prepare('DELETE FROM pour_sequences WHERE vault_id = ?').bind(vaultId)
    );
  }

  for (const roast of payload.roasts) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO roasts (id, vault_id, name, roast_date, payload_json, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL)
           ON CONFLICT(vault_id, id) DO UPDATE SET
             name = excluded.name,
             roast_date = excluded.roast_date,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             deleted_at = NULL
           WHERE roasts.deleted_at IS NOT NULL OR roasts.payload_json <> excluded.payload_json`
        )
        .bind(roast.id, vaultId, roast.name, roast.roastDate ?? null, JSON.stringify(roast), now)
    );
  }

  for (const dripper of payload.drippers) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO drippers (id, vault_id, is_custom, payload_json, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, NULL)
           ON CONFLICT(vault_id, id) DO UPDATE SET
             is_custom = excluded.is_custom,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             deleted_at = NULL
           WHERE drippers.deleted_at IS NOT NULL OR drippers.payload_json <> excluded.payload_json`
        )
        .bind(dripper.id, vaultId, dripper.isCustom ? 1 : 0, JSON.stringify(dripper), now)
    );
  }

  for (const recipe of payload.recipes) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO recipes (id, vault_id, method, saved, points, payload_json, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
           ON CONFLICT(vault_id, id) DO UPDATE SET
             method = excluded.method,
             saved = excluded.saved,
             points = excluded.points,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             deleted_at = NULL
           WHERE recipes.deleted_at IS NOT NULL OR recipes.payload_json <> excluded.payload_json`
        )
        .bind(
          recipe.id,
          vaultId,
          recipe.method,
          recipe.saved ? 1 : 0,
          recipe.points,
          JSON.stringify(recipe),
          now
        )
    );
  }

  for (const entry of payload.logs) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO brew_logs (id, vault_id, score, coffee_name, method_id, duration_sec, payload_json, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
           ON CONFLICT(vault_id, id) DO UPDATE SET
             score = excluded.score,
             coffee_name = excluded.coffee_name,
             method_id = excluded.method_id,
             duration_sec = excluded.duration_sec,
             payload_json = excluded.payload_json,
             created_at = excluded.created_at,
             updated_at = excluded.updated_at,
             deleted_at = NULL
           WHERE brew_logs.deleted_at IS NOT NULL OR brew_logs.payload_json <> excluded.payload_json OR brew_logs.created_at <> excluded.created_at`
        )
        .bind(
          entry.id,
          vaultId,
          entry.score,
          entry.coffeeName,
          entry.methodId,
          Math.round(entry.durationSec),
          JSON.stringify(entry),
          entry.brewedAt,
          now
        )
    );
  }

  if (payload.clearLegacyPourSequences) {
    stmts.push(db.prepare('DELETE FROM pour_sequences WHERE vault_id = ?').bind(vaultId));
  } else if (payload.pourSequences) {
    for (const [equipment, seq] of Object.entries(payload.pourSequences)) {
      if (!seq) continue;
      stmts.push(
        db
          .prepare(
            `INSERT INTO pour_sequences (vault_id, equipment, payload_json, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(vault_id, equipment) DO UPDATE SET
               payload_json = excluded.payload_json,
               updated_at = excluded.updated_at
             WHERE pour_sequences.payload_json <> excluded.payload_json`
          )
          .bind(vaultId, equipment, JSON.stringify(seq), now)
      );
    }
  }

  if (payload.deletedIds) {
    for (const id of payload.deletedIds.roasts ?? []) {
      stmts.push(
        db
          .prepare('UPDATE roasts SET deleted_at = ?, updated_at = ? WHERE vault_id = ? AND id = ? AND deleted_at IS NULL')
          .bind(now, now, vaultId, id)
      );
    }
    for (const id of payload.deletedIds.drippers ?? []) {
      stmts.push(
        db
          .prepare('UPDATE drippers SET deleted_at = ?, updated_at = ? WHERE vault_id = ? AND id = ? AND deleted_at IS NULL')
          .bind(now, now, vaultId, id)
      );
    }
    for (const id of payload.deletedIds.recipes ?? []) {
      stmts.push(
        db
          .prepare('UPDATE recipes SET deleted_at = ?, updated_at = ? WHERE vault_id = ? AND id = ? AND deleted_at IS NULL')
          .bind(now, now, vaultId, id)
      );
    }
    for (const id of payload.deletedIds.logs ?? []) {
      stmts.push(
        db
          .prepare('UPDATE brew_logs SET deleted_at = ?, updated_at = ? WHERE vault_id = ? AND id = ? AND deleted_at IS NULL')
          .bind(now, now, vaultId, id)
      );
    }
  }

  return stmts;
}

// D1 filters malformed rows with json_valid before we splice stored JSON into
// the response. In particular, never materialize large photo strings as JS objects.
function jsonArray(rows: PayloadRow[]): string {
  return '[' + rows.map(row => row.payload_json).join(',') + ']';
}

function readVaultAchievements(json: string): AchievementState | undefined {
  try {
    return parseVaultAchievements(JSON.parse(json));
  } catch {
    return undefined;
  }
}

const ACHIEVEMENT_CAS =
  'UPDATE vaults SET achievements_json = ?, updated_at = ? WHERE id = ? AND achievements_json = ? RETURNING id';

async function mergeVaultAchievements(
  db: Env['DB'], vaultId: string, incoming: AchievementState, now: Date,
): Promise<AchievementState> {
  // Compare and swap so concurrent PUTs cannot overwrite each other's progress.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const row = await db.prepare('SELECT achievements_json FROM vaults WHERE id = ?')
      .bind(vaultId).first<Pick<VaultRow, 'achievements_json'>>();
    if (!row) break;
    const remote = readVaultAchievements(row.achievements_json);
    const { state, changedComparedToRemote } = mergeAchievementStates(incoming, remote, now);
    if (remote && !changedComparedToRemote) return state;
    const updated = await db.prepare(ACHIEVEMENT_CAS)
      .bind(JSON.stringify(state), now.toISOString(), vaultId, row.achievements_json)
      .first<{ id: string }>();
    if (updated) return state;
  }
  throw new Error('achievement_sync_conflict');
}

async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method.toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    await env.DB.prepare('SELECT selected_recipes_json, achievements_json FROM vaults LIMIT 0').all();
    return jsonResponse({ ok: true, db: 'd1', timestamp: new Date().toISOString() });
  }

  const limiter = pathname === '/api/vault' && method === 'POST' ? env.VAULT_CREATE_LIMIT
    : pathname === '/api/sync' && method === 'PUT' ? env.SYNC_WRITE_LIMIT : null;
  if (limiter) {
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    if (!(await limiter.limit({ key })).success) {
      return jsonResponse({ error: 'rate_limited' }, 429);
    }
  }

  const vaultId = await resolveVaultId(request);
  if (!vaultId) {
    return jsonResponse({ error: 'invalid_vault_key' }, 401);
  }

  if (pathname === '/api/vault' && method === 'POST') {
    const existing = await env.DB.prepare('SELECT id FROM vaults WHERE id = ?').bind(vaultId).first();
    if (existing) {
      return jsonResponse({ error: 'vault_exists' }, 409);
    }

    const bodyResult = await readBoundedJson(request);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status);
    }
    const validated = validateSyncPayload(bodyResult.data);
    if (!validated.ok) {
      return jsonResponse({ error: validated.error }, 400);
    }

    const now = new Date().toISOString();
    const { prefs, achievements } = validated.data;
    const stmts: D1PreparedStatement[] = [
      env.DB.prepare(
        `INSERT INTO vaults (id, lang, temp_unit, active_roast_id, active_dripper_id, selected_recipes_json, achievements_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        vaultId,
        prefs.lang,
        prefs.tempUnit,
        prefs.activeRoastId,
        prefs.activeDripperId,
        JSON.stringify(prefs.selectedRecipes ?? {}),
        JSON.stringify(achievements ? evaluateAchievements(achievements, new Date(now)).state : {}),
        now,
        now
      ),
      ...buildUpsertStatements(env.DB, vaultId, validated.data, now),
    ];

    await env.DB.batch(stmts);
    logEvent('vault_created', {
      roasts: validated.data.roasts.length,
      recipes: validated.data.recipes.length,
      logs: validated.data.logs.length,
    });
    return jsonResponse({ ok: true, created: true, updatedAt: now }, 201);
  }

  if (pathname === '/api/sync' && method === 'GET') {
    const results = await env.DB.batch([
      env.DB.prepare(
        'SELECT id, lang, temp_unit, active_roast_id, active_dripper_id, selected_recipes_json, achievements_json, updated_at FROM vaults WHERE id = ?'
      ).bind(vaultId),
      env.DB.prepare('SELECT payload_json FROM roasts WHERE vault_id = ? AND deleted_at IS NULL AND json_valid(payload_json)').bind(vaultId),
      env.DB.prepare('SELECT payload_json FROM drippers WHERE vault_id = ? AND deleted_at IS NULL AND json_valid(payload_json)').bind(vaultId),
      env.DB.prepare('SELECT payload_json FROM recipes WHERE vault_id = ? AND deleted_at IS NULL AND json_valid(payload_json)').bind(vaultId),
      env.DB.prepare(
        'SELECT payload_json FROM brew_logs WHERE vault_id = ? AND deleted_at IS NULL AND json_valid(payload_json) ORDER BY created_at DESC'
      ).bind(vaultId),
      env.DB.prepare('SELECT equipment, payload_json FROM pour_sequences WHERE vault_id = ? AND json_valid(payload_json)').bind(vaultId),
    ]);

    const vaultRow = (results[0].results[0] as unknown as VaultRow | undefined) ?? null;
    if (!vaultRow) {
      return jsonResponse({ error: 'vault_not_found' }, 404);
    }

    const sequences = (results[5].results as unknown as SequenceRow[])
      .map(row => `${JSON.stringify(row.equipment)}:${row.payload_json}`);

    let selectedRecipes: Record<string, string> | undefined;
    if (vaultRow.selected_recipes_json) {
      try {
        const parsed = JSON.parse(vaultRow.selected_recipes_json) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          selectedRecipes = parsed as Record<string, string>;
        }
      } catch {
        // Ignore malformed selected_recipes_json
      }
    }

    const achievements = readVaultAchievements(vaultRow.achievements_json);
    const metadata = JSON.stringify({
      ok: true,
      updatedAt: vaultRow.updated_at,
      ...(achievements ? { achievements } : {}),
      prefs: {
        lang: vaultRow.lang === 'tr' ? 'tr' : 'en',
        tempUnit: vaultRow.temp_unit === 'F' ? 'F' : 'C',
        activeRoastId: vaultRow.active_roast_id ?? '',
        activeDripperId: vaultRow.active_dripper_id || 'v60',
        ...(selectedRecipes ? { selectedRecipes } : {}),
      },
    });
    const collections = ['roasts', 'drippers', 'recipes', 'logs'].map((name, i) =>
      `"${name}":${jsonArray(results[i + 1].results as unknown as PayloadRow[])}`
    );
    collections.push(`"pourSequences":{${sequences.join(',')}}`);
    return jsonTextResponse(`${metadata.slice(0, -1)},${collections.join(',')}}`);
  }

  if (pathname === '/api/sync' && method === 'PUT') {
    const existing = await env.DB.prepare(
      'SELECT lang, temp_unit, active_roast_id, active_dripper_id, selected_recipes_json, achievements_json FROM vaults WHERE id = ?'
    ).bind(vaultId).first<VaultRow>();
    if (!existing) return jsonResponse({ error: 'vault_not_found' }, 404);

    const bodyResult = await readBoundedJson(request);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status);
    }
    const validated = validateSyncPayload(bodyResult.data);
    if (!validated.ok) {
      return jsonResponse({ error: validated.error }, 400);
    }

    const now = new Date().toISOString();
    const { prefs, achievements, replaceAll } = validated.data;
    const resetAchievements = replaceAll && achievements !== undefined;
    let mergedAchievements: AchievementState | undefined;
    let casIndex = -1;
    const stmts = buildUpsertStatements(env.DB, vaultId, validated.data, now);
    const selected = JSON.stringify(prefs.selectedRecipes ?? {});
    const writePrefs = replaceAll || (validated.data.prefsChanged !== false && (
      prefs.lang !== existing.lang || prefs.tempUnit !== existing.temp_unit ||
      prefs.activeRoastId !== existing.active_roast_id || prefs.activeDripperId !== existing.active_dripper_id ||
      selected !== existing.selected_recipes_json
    ));
    if (writePrefs) {
      stmts.push(env.DB.prepare(
        `UPDATE vaults SET lang = ?, temp_unit = ?, active_roast_id = ?, active_dripper_id = ?,
          selected_recipes_json = ?, updated_at = ? WHERE id = ?`
      ).bind(prefs.lang, prefs.tempUnit, prefs.activeRoastId, prefs.activeDripperId, selected, now, vaultId));
    }
    if (resetAchievements) {
      mergedAchievements = evaluateAchievements(achievements, new Date(now)).state;
      stmts.push(env.DB.prepare('UPDATE vaults SET achievements_json = ? WHERE id = ?')
        .bind(JSON.stringify(mergedAchievements), vaultId));
    } else if (achievements) {
      const remote = readVaultAchievements(existing.achievements_json);
      const merged = mergeAchievementStates(achievements, remote, new Date(now));
      mergedAchievements = merged.state;
      if (!remote || merged.changedComparedToRemote) {
        casIndex = stmts.length;
        stmts.push(env.DB.prepare(ACHIEVEMENT_CAS)
          .bind(JSON.stringify(merged.state), now, vaultId, existing.achievements_json));
      }
    }
    if (stmts.length) {
      const results = await env.DB.batch(stmts);
      const casUpdated = casIndex >= 0 && results[casIndex].results.length > 0;
      if (casIndex >= 0 && !casUpdated && achievements) {
        mergedAchievements = await mergeVaultAchievements(env.DB, vaultId, achievements, new Date(now));
      }
      // Prefs and successful achievement writes already update the timestamp.
      if (!writePrefs && !casUpdated && results.some(({ meta }) => meta.changes > 0)) {
        await env.DB.prepare('UPDATE vaults SET updated_at = ? WHERE id = ? AND updated_at < ?')
          .bind(now, vaultId, now).run();
      }
    }
    logEvent('vault_synced', {
      roasts: validated.data.roasts.length,
      recipes: validated.data.recipes.length,
      logs: validated.data.logs.length,
    });
    return jsonResponse({
      ok: true,
      updatedAt: now,
      ...(mergedAchievements ? { achievements: mergedAchievements } : {}),
    });
  }

  if (pathname === '/api/vault' && method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM roasts WHERE vault_id = ?').bind(vaultId),
      env.DB.prepare('DELETE FROM drippers WHERE vault_id = ?').bind(vaultId),
      env.DB.prepare('DELETE FROM recipes WHERE vault_id = ?').bind(vaultId),
      env.DB.prepare('DELETE FROM brew_logs WHERE vault_id = ?').bind(vaultId),
      env.DB.prepare('DELETE FROM pour_sequences WHERE vault_id = ?').bind(vaultId),
      env.DB.prepare('DELETE FROM vaults WHERE id = ?').bind(vaultId),
    ]);
    logEvent('vault_deleted');
    return jsonResponse({ ok: true, deleted: true });
  }

  return jsonResponse({ error: 'not_found' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'internal_error';
        if (message === 'achievement_sync_conflict') return jsonResponse({ error: message }, 409);
        logEvent('api_error', { message });
        return jsonResponse({ error: 'internal_error' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
