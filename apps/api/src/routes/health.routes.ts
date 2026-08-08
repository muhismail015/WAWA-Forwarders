import { Elysia } from "elysia";
import { checkVersion } from "../controllers/health.controller";

export const healthRoutes = new Elysia({ prefix: "/api" }).get(
  "/info",
  checkVersion,
);
