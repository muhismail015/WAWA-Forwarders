// Daftar saluran tujuan diambil dari env NEXT_PUBLIC_CHANNELS (JSON, dibaca saat build),
// supaya lokal/staging hanya menampilkan channel DEV dan production menampilkan channel prod.
// Format: [{"channel_jid":"123@newsletter","name":"Nama Channel"}]

export type Channel = { channel_jid: string; name: string };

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
