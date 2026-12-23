// .cmd / .help: daftar perintah bot di grup admin. Lewat commandGate, jadi hanya jalan
// di grup admin untuk nomor whitelist (klien di chat pribadi tidak mendapat balasan).

export const HELP_TEXT = [
  "📖 *Daftar Perintah Bot*",
  "Hanya di grup admin, untuk nomor yang ada di whitelist. Huruf besar/kecil bebas.",
  "",
  "*💬 Balas pengirim*",
  "*.rep <pesan> &Nama&*",
  "Reply pesan terusan, lalu tulis balasannya. Bot mengirimnya ke pengirim asli dengan tanda tangan nama (tanpa &Nama& tertulis \"admin\"). Untuk foto, video, dan dokumen, tulis .rep di caption. Voice note, lokasi, dan kontak cukup di-reply tanpa .rep.",
  "Tanda: ⏳ sedang dikirim, ✅ terkirim, ❌ gagal (disertai keterangan).",
  "Contoh: .rep Baik kak, pesanan diproses besok &Ismail&",
  "",
  "*👥 Whitelist*",
  "*.wladd @tag* atau *.wladd 628xxx*",
  "Izinkan nomor memakai perintah bot.",
  "Contoh: .wladd 6281234567890",
  "*.wldel @tag* atau *.wldel 628xxx*",
  "Cabut izin. Super admin tidak bisa dihapus.",
  "Contoh: .wldel @Budi",
  "*.wllist*",
  "Lihat semua nomor yang diizinkan.",
  "",
  "*🗄️ Riwayat pesan terusan*",
  "Bot menyimpan pesan terusan supaya bisa di-.rep. Data lebih dari 30 hari dihapus otomatis.",
  "*.dbinfo*",
  "Jumlah data dan ukuran database.",
  "*.dbgetall*",
  "Daftar pesan tersimpan (ID dan nama pengirim).",
  "*.dbdel <id>*",
  "Hapus satu data. ID-nya dari .dbgetall.",
  "Contoh: .dbdel 3EB0A1B2C3D4",
  "*.dbclear <hari>*",
  "Hapus data yang lebih tua dari sekian hari.",
  "Contoh: .dbclear 30",
  "*.dbclear*",
  "Hapus SEMUA data. Pesan lama tidak bisa di-.rep lagi.",
  "",
  "*.cmd* atau *.help*",
  "Tampilkan daftar ini.",
].join("\n");

export async function help(sock: any, msg: any) {
  await sock.sendMessage(msg.key.remoteJid, { text: HELP_TEXT }, { quoted: msg });
}
