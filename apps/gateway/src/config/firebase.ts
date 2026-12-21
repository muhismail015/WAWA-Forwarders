import { initializeApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { requireEnv } from "./env.js";

let db: Firestore | undefined;

// Lazy: Firestore baru diinisialisasi saat dipakai (eduwisata), jadi env FIREBASE_WEB_*
// yang kosong tidak menggagalkan start gateway.
export function getDb(): Firestore {
  if (db) return db;

  const env = requireEnv([
    "FIREBASE_WEB_API_KEY",
    "FIREBASE_WEB_AUTH_DOMAIN",
    "FIREBASE_WEB_PROJECT_ID",
    "FIREBASE_WEB_STORAGE_BUCKET",
    "FIREBASE_WEB_MESSAGING_SENDER_ID",
    "FIREBASE_WEB_APP_ID",
  ]);

  const app = initializeApp({
    apiKey: env.FIREBASE_WEB_API_KEY,
    authDomain: env.FIREBASE_WEB_AUTH_DOMAIN,
    projectId: env.FIREBASE_WEB_PROJECT_ID,
    storageBucket: env.FIREBASE_WEB_STORAGE_BUCKET,
    messagingSenderId: env.FIREBASE_WEB_MESSAGING_SENDER_ID,
    appId: env.FIREBASE_WEB_APP_ID,
  });
  db = getFirestore(app);
  return db;
}
