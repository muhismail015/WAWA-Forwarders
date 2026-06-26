import Database from "better-sqlite3";
import fs from "fs";
import type { Database as BetterSqlite3Database } from "better-sqlite3";

fs.mkdirSync("data", { recursive: true });

const db: BetterSqlite3Database = new Database("data/session.db");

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

export default db;
