import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { resolveServiceAccount } from "./serviceAccount";

const serviceAccount = resolveServiceAccount(process.env);

if (!getApps().length) {
  initializeApp({
    credential: cert(serviceAccount),
  });
}

export const db = getFirestore();
export const authAdmin = getAuth();
