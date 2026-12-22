import { isProduction } from "../whatsapp/sendGuard.js";

// Project Firebase dipakai bersama staging/lokal & production. Di luar production,
// pointer baris eduwisata disimpan di dokumen terpisah supaya tidak memajukan pointer prod
// (kalau maju, notifikasi reservasi production hilang tanpa jejak).
export function eduwisataStateDocId(appEnv: string | undefined): string {
  return isProduction(appEnv) ? "eduwisata_state" : "eduwisata_state_dev";
}
