import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  isbn TEXT NOT NULL,
  total_copies INTEGER NOT NULL CHECK (total_copies >= 1),
  available_copies INTEGER NOT NULL CHECK (available_copies >= 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS borrow_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id),
  reader_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'borrowed', 'rejected', 'returned')),
  created_at TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  due_date TEXT,
  returned_at TEXT,
  reject_reason TEXT,
  renew_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_borrow_reader ON borrow_records(reader_id);
CREATE INDEX IF NOT EXISTS idx_borrow_book ON borrow_records(book_id);
`;

export function openDatabase(dbPath: string): DB {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}