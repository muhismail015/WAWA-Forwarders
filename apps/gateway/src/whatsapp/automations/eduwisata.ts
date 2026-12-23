import { CONFIG } from "../../config/index.js";
import { getSheetRows } from "../../services/gsheetService.js";
import {
  getLastProcessedRow,
  setLastProcessedRow,
} from "../../services/firebaseService.js";
import {
  eduwisataTargetProblem,
  resolveEduwisataSpreadsheetId,
} from "../../config/eduwisataSheet.js";
import { parseAllowedJids } from "../sendGuard.js";

const SPREADSHEET_ID = resolveEduwisataSpreadsheetId(
  process.env.APP_ENV,
  process.env.EDUWISATA_SPREADSHEET_ID,
);
const SHEET_RANGE = "Sheet1!A:P";
const TARGET_PROBLEM = eduwisataTargetProblem(
  process.env.APP_ENV,
  CONFIG.TARGET_EDUWISATA_JID,
  parseAllowedJids(process.env.DEV_ALLOWED_JIDS),
);

let isProcessing = false;

/**
 * Dipanggil oleh webhook Google Sheets (POST /api/webhook/sheets) dan sekali setiap koneksi WA open
 */
export async function checkAndSendEduwisata(sock: any) {
  if (!SPREADSHEET_ID) {
    console.log(
      "ℹ️ Eduwisata non-aktif: EDUWISATA_SPREADSHEET_ID kosong (di luar production tidak membaca sheet pelanggan asli).",
    );
    return;
  }

  if (TARGET_PROBLEM) {
    console.warn(`⚠️ Eduwisata non-aktif: ${TARGET_PROBLEM}. Sheet tidak dibaca.`);
    return;
  }

  if (isProcessing) {
    console.log("⏳ Proses sebelumnya masih berjalan, mengabaikan trigger...");
    return;
  }

  isProcessing = true;

  try {
    const rows = await getSheetRows(SPREADSHEET_ID, SHEET_RANGE);

    if (!rows || rows.length < 1) {
      return;
    }

    let lastProcessedRow = await getLastProcessedRow();

    if (lastProcessedRow === null) {
      lastProcessedRow = rows.length;
      await setLastProcessedRow(lastProcessedRow as number);
      console.log(
        `📌 First Run: Titik awal disimpan di baris ke-${lastProcessedRow}`,
      );
      return;
    }

    if (rows.length > lastProcessedRow) {
      const totalNewData = rows.length - lastProcessedRow;
      console.log(
        `📩 Trigger Diterima! Memproses ${totalNewData} data baru...`,
      );

      for (let i = lastProcessedRow; i < rows.length; i++) {
        const rowData = rows[i];
        const rowArray = Array.isArray(rowData) ? rowData : [];

        const [
          submissionId = "-",
          respondentId = "-",
          submittedAt = "-",
          namaRombongan = "-",
          namaPic = "-",
          emailPic = "-",
          waPic = "-",
          tglKedatangan = "-",
          waktu = "-",
          jumlahPeserta = "-",
          kondisiKesehatanKhusus = "-",
          detailKondisiKesehatan = "-",
          ketentuanKunjungan = "-",
          persetujuanKetentuanKunjungan = "-",
          mengetahuiKamiDari = "-",
          mengetahuiKamiDariDetail = "-",
        ] = rowArray;

        const message =
          `*[PESAN OTOMATIS]*\n\n` +
          `📥 ${persetujuanKetentuanKunjungan ? "*RESERVASI EDUWISATA BARU*" : "*Progress Reservasi*"}\n` +
          `================================\n\n` +
          `🟡 *Status isi Form:* ${ketentuanKunjungan ? "✅ Selesai" : "❌ Belum Selesai"}\n` +
          `🏢 *Rombongan/Institusi/Organisasi:* ${namaRombongan}\n` +
          `👤 *Nama PIC:* ${namaPic}\n` +
          `📧 *Email PIC:* ${emailPic}\n` +
          `📱 *WhatsApp PIC:* ${waPic} \n` +
          `🗓 *Tgl Kedatangan:* ${tglKedatangan}\n` +
          `⏰ *Waktu:* ${waktu} WIB\n` +
          `👥 *Jumlah Peserta:* ${jumlahPeserta}\n` +
          `💊 *Kondisi Kesehatan Khusus:* ${kondisiKesehatanKhusus} ${kondisiKesehatanKhusus === "Tidak" || kondisiKesehatanKhusus === "-" ? "" : `(${detailKondisiKesehatan})\n`}` +
          `💁‍♂️ *Dapat Informasi Dari:* ${mengetahuiKamiDari} ${mengetahuiKamiDari === "-" || mengetahuiKamiDari === "" ? "" : `(${mengetahuiKamiDariDetail})\n\n`}` +
          `*Detail Lain:*\n` +
          `==============\n\n` +
          `*ID Submission:* ${submissionId}\n` +
          `*ID Respondent:* ${respondentId}\n` +
          `*Waktu Submit:* ${submittedAt}\n\n` +
          `_Ini adalah Pesan otomatis dari Sistem, yang mendeteksi perubahan pada form reservasi Eduwisata dari https://tally.so/r/kd4ElJ_ atau https://bit.ly/daftar-eduwisatajabon. Cek data manual di Google Sheet: https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit#gid=0_`;

        await sock.sendMessage(CONFIG.TARGET_EDUWISATA_JID, { text: message });
        console.log(
          `✅ [${i + 1}/${rows.length}] WA terkirim untuk ID: ${submissionId}`,
        );

        const nextRowIndex = i + 1;
        await setLastProcessedRow(nextRowIndex);

        // Delay anti-spam antar pesan
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  } catch (error) {
    console.error("❌ Error saat eksekusi trigger eduwisata:", error);
  } finally {
    isProcessing = false;
  }
}
