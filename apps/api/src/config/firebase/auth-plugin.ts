import { Elysia } from "elysia";
import { authAdmin } from "./admin";

export const SUPER_ADMIN_EMAIL = "muhismail@indahberbagi.org";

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
      };
    } catch {
      set.status = 401;
      throw new Error("Token tidak valid atau sudah kedaluwarsa");
    }
  },
);
