// Perintah .rep di grup admin. Huruf besar/kecil bebas (.rep, .REP, .Rep) dan harus di awal pesan.
const REP_PREFIX = /^\s*\.rep(?=\s|$)/i;

export function isRepCommand(text: string | undefined | null): boolean {
  return REP_PREFIX.test(text ?? "");
}

// Format: ".rep <pesan>" dengan tanda tangan opsional di akhir: " &Nama&" (default "admin").
export function parseRep(text: string) {
  const match = text.match(/^\s*\.rep\s+([\s\S]*?)(?:\s&(.+?)&)?\s*$/i);

  if (!match) return null;

  return {
    message: match[1]!.trim(),
    admin: match[2]?.trim() || "admin",
  };
}
