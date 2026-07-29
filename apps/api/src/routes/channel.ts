import { Elysia } from "elysia";
import { db } from "../config/firebase/admin";
import { authPlugin } from "../config/firebase/auth-plugin";

// PENTING: API ini sudah dipisah dari project Baileys, jadi TIDAK bisa
// panggil sock langsung buat ambil daftar channel/saluran.
// Solusinya: project Baileys (wawa-forwarder) yang nulis daftar channel-nya
// ke collection "channels" di Firestore secara berkala (mis. tiap kali
// connect / tiap X menit). API ini cuma baca dari situ.
export const channelRoutes = new Elysia({ prefix: "/api/channel" })
  .use(authPlugin)
  .get("/", async () => {
    const snap = await db.collection("channels").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  });
