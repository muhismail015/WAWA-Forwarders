// Backend: ElysiaJS Endpoint Whitelist
import { Elysia, t } from "elysia";
import { authAdmin, db } from "../config/firebase/admin"; // instance Firestore backend

export const whitelistRoutes = new Elysia({ prefix: "/api/whitelist" })
  // GET: Ambil semua list whitelist
  .get("/", async () => {
    const snapshot = await db.collection("whitelist").get();
    const data = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    return data;
  })
  // POST: Tambah email ke whitelist
  .post(
    "/",
    async ({ body, set }) => {
      const { email, addedBy } = body;

      // Cek apakah email sudah ada
      const existing = await db
        .collection("whitelist")
        .where("email", "==", email)
        .get();
      if (!existing.empty) {
        set.status = 400;
        return { error: "Email sudah ada di whitelist!" };
      }

      const docRef = await db.collection("whitelist").add({
        email,
        addedBy,
        createdAt: Date.now(),
      });

      return { id: docRef.id, email, addedBy, createdAt: Date.now() };
    },
    {
      body: t.Object({
        email: t.String(),
        addedBy: t.String(),
      }),
    },
  )
  // DELETE: Hapus email dari whitelist
  .delete("/:id", async ({ params }) => {
    await db.collection("whitelist").doc(params.id).delete();
    return { success: true };
  })
  .get("/check", async ({ headers, set }) => {
    const authHeader = headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      set.status = 401;
      return { isWhitelisted: false, error: "Unauthorized" };
    }

    try {
      const token = authHeader.split("Bearer ")[1];
      // Verifikasi Firebase Auth ID Token
      const decodedToken = await authAdmin.verifyIdToken(token);
      const email = decodedToken.email?.toLowerCase();

      if (!email) {
        set.status = 400;
        return { isWhitelisted: false, error: "Email not found in token" };
      }

      // Bypass khusus untuk Super Admin Utama
      if (email === "muhismail@indahberbagi.org") {
        return { isWhitelisted: true, role: "superadmin" };
      }

      // Cek eksistensi data langsung di Firestore collection 'whitelist'
      const snapshot = await db
        .collection("whitelist")
        .where("email", "==", email)
        .limit(1)
        .get();

      // Jika data TIDAK ADA di Firestore collection 'whitelist' -> Not Whitelisted
      if (snapshot.empty) {
        return { isWhitelisted: false };
      }

      // Jika ADA di collection 'whitelist' -> Whitelisted
      return { isWhitelisted: true };
    } catch (error) {
      set.status = 401;
      return { isWhitelisted: false, error: "Invalid token" };
    }
  });
