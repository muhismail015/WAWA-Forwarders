import { initializeApp, cert, getApps, getApp } from "firebase-admin/app";
import { initializeFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { resolveServiceAccount } from "./serviceAccount";

const serviceAccount = resolveServiceAccount(process.env);

const app = getApps().length
  ? getApp()
  : initializeApp({ credential: cert(serviceAccount) });

// preferRest: query/transaksi lewat REST (HTTP/1.1), bukan gRPC. Di Bun + Docker Swarm,
// channel gRPC yang lama terbuka bisa macet diam-diam: request menggantung tanpa error
// sampai proxy memutusnya. API ini tidak memakai onSnapshot, jadi REST cukup untuk semua.
export const db = initializeFirestore(app, { preferRest: true });
export const authAdmin = getAuth(app);
