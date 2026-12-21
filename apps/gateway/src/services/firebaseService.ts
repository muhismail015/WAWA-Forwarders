import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../config/firebase.js"; // Import 'db' dari config Anda

const COLLECTION_NAME = "bot_settings";
const DOC_ID = "eduwisata_state";

/**
 * Mengambil indeks baris terakhir yang sudah terkirim dari Firebase
 */
export async function getLastProcessedRow(): Promise<number | null> {
  try {
    const docRef = doc(db, COLLECTION_NAME, DOC_ID);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return data?.lastProcessedRow ?? null;
    }
    return null;
  } catch (error) {
    console.error("❌ Error membaca state dari Firebase:", error);
    return null;
  }
}

/**
 * Perbarui baris terakhir yang sudah diproses ke Firebase
 */
export async function setLastProcessedRow(rowNumber: number): Promise<void> {
  try {
    const docRef = doc(db, COLLECTION_NAME, DOC_ID);
    await setDoc(
      docRef,
      {
        lastProcessedRow: rowNumber,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }, // Mengabaikan penimpaan field lain jika ada
    );
  } catch (error) {
    console.error("❌ Error menyimpan state ke Firebase:", error);
  }
}
