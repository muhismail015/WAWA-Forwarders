import { db, authAdmin } from "../config/firebase/admin";
import { SUPER_ADMIN_EMAIL } from "../config/firebase/auth-plugin";

export const whitelistController = {
  // -------------------------------------------------------------
  // GET ALL WHITELIST
  // -------------------------------------------------------------
  async getAllWhitelist() {
    const snapshot = await db.collection("whitelist").get();
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  // -------------------------------------------------------------
  // ADD EMAIL TO WHITELIST
  // -------------------------------------------------------------
  async addWhitelist({ body, set }: any) {
    const { email, addedBy } = body;
    const cleanEmail = email.toLowerCase().trim();

    // Cek apakah email sudah terdaftar
    const existing = await db
      .collection("whitelist")
      .where("email", "==", cleanEmail)
      .get();

    if (!existing.empty) {
      set.status = 400;
      return { error: "Email sudah ada di whitelist!" };
    }

    const now = Date.now();
    const docRef = await db.collection("whitelist").add({
      email: cleanEmail,
      addedBy,
      createdAt: now,
    });

    return { id: docRef.id, email: cleanEmail, addedBy, createdAt: now };
  },

  // -------------------------------------------------------------
  // DELETE EMAIL FROM WHITELIST
  // -------------------------------------------------------------
  async deleteWhitelist({ params }: any) {
    await db.collection("whitelist").doc(params.id).delete();
    return { success: true };
  },

  // -------------------------------------------------------------
  // CHECK USER WHITELIST STATUS
  // -------------------------------------------------------------
  async checkWhitelist({ headers, set }: any) {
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
      if (email === SUPER_ADMIN_EMAIL) {
        return { isWhitelisted: true, role: "superadmin" };
      }

      // Cek eksistensi data langsung di Firestore collection 'whitelist'
      const snapshot = await db
        .collection("whitelist")
        .where("email", "==", email)
        .limit(1)
        .get();

      if (snapshot.empty) {
        return { isWhitelisted: false };
      }

      return { isWhitelisted: true };
    } catch (error) {
      set.status = 401;
      return { isWhitelisted: false, error: "Invalid token" };
    }
  },
};
