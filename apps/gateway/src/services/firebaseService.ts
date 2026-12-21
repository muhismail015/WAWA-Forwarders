import { doc, getDoc, setDoc } from "firebase/firestore";
import { getDb } from "../config/firebase.js";
import { eduwisataStateDocId } from "./eduwisataStateDoc.js";

const COLLECTION_NAME = "bot_settings";
const DOC_ID = eduwisataStateDocId(process.env.APP_ENV);

/**
 * Mengambil indeks baris terakhir yang sudah terkirim dari Firebase
 */
export async function getLastProcessedRow(): Promise<number | null> {
  try {
    const docRef = doc(getDb(), COLLECTION_NAME, DOC_ID);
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
    const docRef = doc(getDb(), COLLECTION_NAME, DOC_ID);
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
