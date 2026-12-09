import type { D1Database } from './env.ts';

export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS vaults (
    id TEXT PRIMARY KEY,
    lang TEXT NOT NULL DEFAULT 'tr',
    temp_unit TEXT NOT NULL DEFAULT 'C',
    active_roast_id TEXT,
    active_dripper_id TEXT NOT NULL DEFAULT 'v60',
    selected_recipes_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS roasts (
    id TEXT NOT NULL,
    vault_id TEXT NOT NULL,
    name TEXT NOT NULL,
    roast_date TEXT,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (vault_id, id),
    FOREIGN KEY (vault_id) REFERENCES vaults(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS drippers (
    id TEXT NOT NULL,
    vault_id TEXT NOT NULL,
    is_custom INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (vault_id, id),
    FOREIGN KEY (vault_id) REFERENCES vaults(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS recipes (
    id TEXT NOT NULL,
    vault_id TEXT NOT NULL,
    method TEXT NOT NULL,
    saved INTEGER NOT NULL DEFAULT 0,
    points REAL NOT NULL DEFAULT 9.0,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (vault_id, id),
    FOREIGN KEY (vault_id) REFERENCES vaults(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS brew_logs (
    id TEXT NOT NULL,
    vault_id TEXT NOT NULL,
    score REAL NOT NULL,
    coffee_name TEXT NOT NULL,
    method_id TEXT NOT NULL,
    duration_sec INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (vault_id, id),
    FOREIGN KEY (vault_id) REFERENCES vaults(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS pour_sequences (
    vault_id TEXT NOT NULL,
    equipment TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (vault_id, equipment),
    FOREIGN KEY (vault_id) REFERENCES vaults(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_brew_logs_vault_created
    ON brew_logs (vault_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_roasts_vault_updated
    ON roasts (vault_id, updated_at DESC)`,
];

let schemaVerified = false;

/**
 * Ensures D1 tables exist before running queries, allowing zero-step
 * auto-provisioning on Cloudflare Workers Builds without manual CLI migrations.
 */
export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaVerified) return;
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  const cols = await db.prepare('PRAGMA table_info(vaults)').all<{ name: string }>();
  const hasSelectedRecipes = cols.results?.some((c) => c.name === 'selected_recipes_json');
  if (!hasSelectedRecipes) {
    await db
      .prepare("ALTER TABLE vaults ADD COLUMN selected_recipes_json TEXT NOT NULL DEFAULT '{}'")
      .run();
  }
  schemaVerified = true;
}
