import { isProduction, normalizeJid } from "../whatsapp/sendGuard.js";

// Sheet reservasi eduwisata production (data pelanggan asli). Dipakai hanya di production
// bila EDUWISATA_SPREADSHEET_ID kosong, supaya production tidak perlu env tambahan.
export const PROD_EDUWISATA_SPREADSHEET_ID = "1Ujmt38PkFGqUtK5cPXnpc8ZEjqEJ_IdOr7fFeQ_u3tw";

/**
 * ID spreadsheet eduwisata yang dibaca gateway.
 * - EDUWISATA_SPREADSHEET_ID diisi: selalu dipakai (staging: salinan sheet berisi data contoh).
 * - Kosong + production: sheet production.
 * - Kosong + selain production: null = eduwisata non-aktif, tidak pernah membaca sheet asli.
 */
export function resolveEduwisataSpreadsheetId(
  appEnv: string | undefined,
  envId: string | undefined,
): string | null {
  const id = envId?.trim();
  if (id) return id;
  return isProduction(appEnv) ? PROD_EDUWISATA_SPREADSHEET_ID : null;
}

/**
 * Alasan eduwisata tidak boleh jalan karena grup tujuannya, atau null bila aman.
 * Di luar production grup tujuan wajib grup dev (ada di DEV_ALLOWED_JIDS), supaya
 * salah isi env tidak pernah membuat staging membaca sheet lalu mengirim ke grup production.
 * Lapis kedua di atas sendGuard: kalau ini ditolak, sheet bahkan tidak dibaca.
 */
export function eduwisataTargetProblem(
  appEnv: string | undefined,
  targetJid: string | undefined,
  allowed: Set<string>,
): string | null {
  const jid = targetJid?.trim();
  if (!jid) return "EDUWISATA_JID kosong";
  if (isProduction(appEnv)) return null;
  if (!allowed.has(normalizeJid(jid))) {
    return "EDUWISATA_JID bukan grup dev (tidak ada di DEV_ALLOWED_JIDS)";
  }
  return null;
}
