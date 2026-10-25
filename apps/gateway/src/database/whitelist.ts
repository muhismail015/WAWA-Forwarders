// database/whitelist.ts
import db from "./sqlite.js";
import { CONFIG } from "../config/index.js";

// Super admin dari env SUPER_ADMIN_NUM, tidak disimpan di DB
export function isSuperAdmin(number: string): boolean {
  return CONFIG.SUPER_ADMIN_NUMBERS.includes(number);
}

// Fungsi untuk mengecek apakah suatu nomor terdaftar di whitelist
export function isWhitelisted(number: string): boolean {
  if (isSuperAdmin(number)) return true;

  const row = db
    .prepare("SELECT 1 FROM wa_whitelist WHERE number = ?")
    .get(number);
  return !!row;
}

// Fungsi untuk menambah nomor ke whitelist
export function addWhitelist(number: string) {
  return db
    .prepare(
      "INSERT OR IGNORE INTO wa_whitelist (number, added_at) VALUES (?, ?)",
    )
    .run(number, Date.now());
}

// Fungsi untuk menghapus nomor dari whitelist
export function removeWhitelist(number: string) {
  return db.prepare("DELETE FROM wa_whitelist WHERE number = ?").run(number);
}

// Fungsi untuk melihat semua daftar whitelist
export function getAllWhitelist() {
  return db.prepare("SELECT number FROM wa_whitelist").all() as {
    number: string;
  }[];
}
