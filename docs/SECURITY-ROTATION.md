# Rotasi kredensial & pembersihan git history

Audit 2026-12-21. Wajib diselesaikan **sebelum repo dibuat public**.

## 1. Yang harus dirotasi

| Kredensial | Kenapa | Langkah |
|---|---|---|
| Service account Google Sheets (`saung-kampung-sawah-gsheet.json`) | Private key pernah ter-commit (`c7fb2f3`) dan ter-push ke `origin/dev` | Google Cloud Console → IAM & Admin → Service Accounts → akun tsb → Keys: **hapus key lama**, buat key JSON baru. Encode base64 (lihat §2) → isi `GOOGLE_SA_CREDENTIALS_B64` di `.env.local` dan env Dokploy. Hapus file JSON lama dari disk setelah env terisi. |
| API key Firebase web (dulu hardcoded di `apps/gateway/src/config/firebase.ts`) | Ter-commit. Key web Firebase memang publik di bundle, jadi cukup dibatasi | Google Cloud Console → APIs & Services → Credentials → key tsb: batasi API (Firestore, Identity Toolkit) dan HTTP referrer domain dashboard. Pastikan Firestore Security Rules tidak membuka koleksi selain yang dipakai gateway. |

**Tidak perlu dirotasi** (tidak pernah ter-commit): Firebase Admin private key, R2 access key/secret, isi `.env.local` / `.env.prod`, `data/session.db`.

**Bukan secret:** `apps/gateway/.mcp.json` berisi URL endpoint MCP dokumentasi Baileys yang publik, tanpa token. File ini tetap di-commit apa adanya.

## 2. Membuat nilai base64 tanpa menampilkannya

Git Bash:

```bash
base64 -w0 path/ke/service-account.json | clip
```

PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("path\ke\service-account.json")) | Set-Clipboard
```

Tempel dari clipboard ke `.env.local` / env Dokploy. Jangan tempel ke chat atau issue.

## 3. Menghapus file dari seluruh git history

Dilakukan **oleh pemilik repo**, setelah semua perubahan di-commit dan setelah rotasi (§1).

```bash
# 1. clone mirror baru (jangan di working copy harian)
git clone --mirror https://github.com/muhismail015/WAWA-Forwarders.git wawa-clean.git
cd wawa-clean.git

# 2. hapus file service account dari semua commit
git filter-repo --invert-paths \
  --path apps/gateway/src/config/saung-kampung-sawah-gsheet.json

# 3. cek: harus kosong
git log --all --oneline -- apps/gateway/src/config/saung-kampung-sawah-gsheet.json

# 4. force push (menulis ulang semua branch & tag di GitHub)
git remote add origin https://github.com/muhismail015/WAWA-Forwarders.git   # filter-repo menghapus remote
git push --force --all origin
git push --force --tags origin
```

Setelahnya:

- **Reclone** semua salinan lokal. Jangan push dari clone lama, karena history lama akan masuk lagi.
- Arsipkan atau hapus 3 repo asal di GitHub (gateway, api, dashboard), karena history-nya masih memuat file yang sama.
- GitHub bisa menyimpan cache commit lama lewat PR/fork. Untuk jaminan penuh, minta GitHub Support menghapus cached views.
