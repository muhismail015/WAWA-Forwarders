import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import type { Database as BetterSqlite3Database } from "better-sqlite3";

// Di Docker DATA_DIR=/data (volume persisten). Lokal default ke ./data.
const DATA_DIR = process.env.DATA_DIR || "data";
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, "session.db");

const db: BetterSqlite3Database = new Database(DB_PATH);

db.exec(`
CREATE TABLE IF NOT EXISTS wa_creds (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wa_keys (
    category TEXT NOT NULL,
    key_id TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY(category, key_id)
);

CREATE TABLE IF NOT EXISTS wa_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wa_message_id TEXT UNIQUE,
  user_jid TEXT,
  name TEXT,
  number TEXT,
  original_text TEXT,
  group_message TEXT,
  raw_msg TEXT,
  timestamp INTEGER
);

CREATE TABLE IF NOT EXISTS wa_whitelist (
    number TEXT PRIMARY KEY,
    added_at INTEGER
);
`);

// Normalisasi data whitelist lama yang tersimpan sebagai JID penuh
// (628xx@s.whatsapp.net) menjadi nomor saja, sesuai format isWhitelisted().
db.exec(`
INSERT OR IGNORE INTO wa_whitelist (number, added_at)
  SELECT substr(number, 1, instr(number, '@') - 1), added_at
  FROM wa_whitelist WHERE number LIKE '%@%';
DELETE FROM wa_whitelist WHERE number LIKE '%@%';
`);

export default db;
