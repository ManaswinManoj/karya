// SQLite for local runs (node:sqlite). Every table that holds customer data has workspace_id,
// and every query in this codebase filters on it. Production swaps this for Postgres + RLS.
import { DatabaseSync } from 'node:sqlite';

export type DB = DatabaseSync;

export function openDb(file = process.env.KARYA_DB ?? 'karya.db'): DB {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, tokens REAL NOT NULL, at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'trial', industry TEXT, settings TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pw_hash TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS members (user_id TEXT NOT NULL REFERENCES users(id), workspace_id TEXT NOT NULL REFERENCES workspaces(id), role TEXT NOT NULL DEFAULT 'owner', PRIMARY KEY (user_id, workspace_id));
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, provider TEXT NOT NULL, status TEXT NOT NULL, label TEXT, secret_enc TEXT, demo INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_used_at TEXT, UNIQUE(workspace_id, provider));
  CREATE TABLE IF NOT EXISTS byok_keys (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, provider TEXT NOT NULL, key_enc TEXT NOT NULL, last4 TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(workspace_id, provider));
  CREATE TABLE IF NOT EXISTS automations (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, template_id TEXT NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', autonomy INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}', approvals INTEGER NOT NULL DEFAULT 0, edits INTEGER NOT NULL DEFAULT 0, rejections INTEGER NOT NULL DEFAULT 0, webhook_secret TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, automation_id TEXT NOT NULL, status TEXT NOT NULL, state TEXT NOT NULL, cost_usd REAL NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, resume_at INTEGER, test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS runs_ws ON runs(workspace_id, created_at);
  CREATE INDEX IF NOT EXISTS runs_status ON runs(status, resume_at);
  CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, run_id TEXT NOT NULL, automation_id TEXT NOT NULL, node_id TEXT NOT NULL, draft TEXT NOT NULL, reason TEXT NOT NULL, risk TEXT NOT NULL DEFAULT 'low', context TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'pending', final_text TEXT, reject_reason TEXT, decided_by TEXT, created_at TEXT NOT NULL, decided_at TEXT);
  CREATE INDEX IF NOT EXISTS approvals_ws ON approvals(workspace_id, status);
  CREATE TABLE IF NOT EXISTS brand (workspace_id TEXT PRIMARY KEY, profile TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS brand_history (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, version INTEGER NOT NULL, profile TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS brand_candidates (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, rule TEXT NOT NULL, signals INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'candidate', created_at TEXT NOT NULL, UNIQUE(workspace_id, kind, value));
  CREATE TABLE IF NOT EXISTS knowledge_docs (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, source TEXT NOT NULL, chars INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS chunks (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, doc_id TEXT NOT NULL REFERENCES knowledge_docs(id) ON DELETE CASCADE, text TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, run_id TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, key_hash TEXT UNIQUE NOT NULL, prefix TEXT NOT NULL, label TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, run_id TEXT, channel TEXT NOT NULL, to_addr TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS audio_files (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, path TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS audio_ws ON audio_files (workspace_id, created_at);
  CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, user_id TEXT NOT NULL, provider TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, workspace_id TEXT NOT NULL, email TEXT, role TEXT NOT NULL DEFAULT 'member', created_by TEXT NOT NULL, created_at INTEGER NOT NULL, accepted_at INTEGER);
  CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER);
  CREATE TABLE IF NOT EXISTS idempotency (workspace_id TEXT NOT NULL, key TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (workspace_id, key));
  `);
  // Columns added after the first release (safe to run on every start).
  for (const sql of ['ALTER TABLE runs ADD COLUMN claimed_by TEXT']) { try { db.exec(sql); } catch { /* already there */ } }
  return db;
}

export const now = () => new Date().toISOString();
