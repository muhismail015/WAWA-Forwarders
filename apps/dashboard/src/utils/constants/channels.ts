// Daftar saluran tujuan diambil dari env NEXT_PUBLIC_CHANNELS (JSON, dibaca saat build),
// supaya lokal/staging hanya menampilkan channel DEV dan production menampilkan channel prod.
// Format: [{"channel_jid":"123@newsletter","name":"Nama Channel"}]

// photo: foto profil saluran. Saat ini hanya saluran contoh di /preview yang punya.
export type Channel = { channel_jid: string; name: string; photo?: string };

// Saluran contoh untuk mode preview /preview (design.md §16 / P26). JID-nya sengaja bukan JID asli.
export const DEMO_CHANNELS: Channel[] = [
  { channel_jid: "preview-kajian-pagi@newsletter", name: "Kajian Pagi", photo: "/demo/kajian-pagi.svg" },
  { channel_jid: "preview-kabar-komunitas@newsletter", name: "Kabar Komunitas", photo: "/demo/kabar-komunitas.svg" },
];

export function parseChannels(raw: string | undefined): Channel[] {
  if (!raw?.trim()) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error("[channels] NEXT_PUBLIC_CHANNELS bukan JSON yang valid");
    return [];
  }
  if (!Array.isArray(data)) return [];

  return data.flatMap((item) => {
    const jid = typeof item?.channel_jid === "string" ? item.channel_jid.trim() : "";
    if (!jid.endsWith("@newsletter")) return [];
    const name = typeof item?.name === "string" && item.name.trim() ? item.name.trim() : jid;
    return [{ channel_jid: jid, name }];
  });
}

const CHANNELS = parseChannels(process.env.NEXT_PUBLIC_CHANNELS);

export default CHANNELS;
