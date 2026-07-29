import { Elysia } from "elysia";
import { authPlugin } from "../config/firebase/auth-plugin";
import { authAdmin } from "../config/firebase/admin";

export const authRoutes = new Elysia({ prefix: "/api/auth" })
  .use(authPlugin)
  .get("/me", ({ uid }) => ({ uid }));
