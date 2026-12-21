import { Elysia } from "elysia";
import { authPlugin } from "../config/firebase/auth-plugin";

export const authRoutes = new Elysia({ prefix: "/api/auth" })
  .use(authPlugin)
  .get("/me", ({ uid }) => ({ uid }));
