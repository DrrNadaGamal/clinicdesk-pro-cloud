// Storage for the sync server. SQLite through node:sqlite, one file, no dependencies.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function openDb(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS clinics (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id), email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL, role TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      clinic_id TEXT NOT NULL REFERENCES clinics(id), store TEXT NOT NULL, rec_id TEXT NOT NULL,
      data TEXT NOT NULL, updated_at INTEGER NOT NULL, rev INTEGER NOT NULL, device TEXT, deleted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (clinic_id, store, rec_id)
    );
    CREATE INDEX IF NOT EXISTS records_rev ON records (clinic_id, rev);
    CREATE TABLE IF NOT EXISTS wa_config (
      clinic_id TEXT PRIMARY KEY REFERENCES clinics(id), phone_number_id TEXT NOT NULL, waba_id TEXT,
      verify_token TEXT, token TEXT NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS wa_messages (
      id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id), to_phone TEXT NOT NULL,
      template TEXT NOT NULL, lang TEXT, body TEXT, status TEXT NOT NULL, wa_id TEXT, error TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS wa_messages_clinic ON wa_messages (clinic_id, created_at);
  `);
  return db;
}

export function nextRev(db, clinicId) {
  db.prepare('UPDATE clinics SET rev = rev + 1 WHERE id = ?').run(clinicId);
  return db.prepare('SELECT rev FROM clinics WHERE id = ?').get(clinicId).rev;
}
