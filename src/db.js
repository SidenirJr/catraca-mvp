import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('participant','organizer')), created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, organizer_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
  starts_at INTEGER NOT NULL, location TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity >= 1), price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
  created_at INTEGER NOT NULL, cancelled_at INTEGER);
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, event_id TEXT NOT NULL REFERENCES events(id),
  user_id TEXT REFERENCES users(id), buyer_email TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('storefront','partner')),
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','declined','cancelled','refunded')),
  price_cents INTEGER NOT NULL, checked_in INTEGER NOT NULL DEFAULT 0, checked_in_at INTEGER,
  gateway_outcome TEXT NOT NULL CHECK (gateway_outcome IN ('approved','declined')),
  gateway_due_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tickets_event_status ON tickets(event_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_status_due ON tickets(status, gateway_due_at);
`;

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

// BEGIN IMMEDIATE toma o lock de escrita antes de ler: base da garantia de R07 entre conexões.
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
