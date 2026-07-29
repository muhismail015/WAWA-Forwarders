import { Elysia } from "elysia";

export const healthRoutes = new Elysia({ prefix: "/api/health" }).get(
  "/",
  () => ({
    ok: true,
    uptime: process.uptime(),
  }),
);
