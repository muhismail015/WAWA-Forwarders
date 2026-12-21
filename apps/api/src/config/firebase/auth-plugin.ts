import { Elysia } from "elysia";
import { authAdmin } from "./admin";

export { SUPER_ADMIN_EMAIL } from "../../lib/permissions";

/**
 * Dipakai dengan .use(authPlugin) di route yang butuh login.
 * Setelah dipakai, context akan punya `uid` dan `email` (dari Firebase ID token).
 */
export const authPlugin = new Elysia({ name: "auth-plugin" }).derive(
  { as: "scoped" },
  async ({ headers, set }) => {
    const header = headers.authorization;

    if (!header?.startsWith("Bearer ")) {
      set.status = 401;
      throw new Error("Token tidak ditemukan");
    }

    const token = header.slice("Bearer ".length);

    try {
      const decoded = await authAdmin.verifyIdToken(token);
      return {
        uid: decoded.uid as string,
        email: (decoded.email ?? "").toLowerCase(),
        // Nama & foto akun Google, disimpan sebagai pembuat jadwal (P19)
        name: typeof decoded.name === "string" ? decoded.name : null,
        picture: typeof decoded.picture === "string" ? decoded.picture : null,
      };
    } catch {
      set.status = 401;
      throw new Error("Token tidak valid atau sudah kedaluwarsa");
    }
  },
);
