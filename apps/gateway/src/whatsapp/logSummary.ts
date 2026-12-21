// Ringkasan satu baris untuk log pesan masuk. Sengaja TANPA isi pesan, nama,
// caption, atau kunci media: log Dokploy tidak boleh berisi data pribadi.
export function summarizeMessage(msg: any): string {
  const key = msg?.key ?? {};
  const type = Object.keys(msg?.message ?? {})[0] ?? "-";
  const arah = key.fromMe ? "keluar" : "masuk";
  const dari = key.participant ? ` dari ${key.participant}` : "";
  return `📩 [${arah}] ${type} di ${key.remoteJid ?? "-"}${dari} (id ${key.id ?? "-"})`;
}
