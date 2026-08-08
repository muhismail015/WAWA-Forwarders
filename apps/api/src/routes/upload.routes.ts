import { Elysia, t } from "elysia";
import { authPlugin } from "../config/firebase/auth-plugin";
import { uploadController } from "../controllers/upload.controller";

export const uploadRoutes = new Elysia({ prefix: "/api/upload" })
  // 1. Auth Middleware
  .use(authPlugin)

  // 2. Upload File
  .post("/", uploadController.handleFileUpload, {
    body: t.Object({
      file: t.File({ maxSize: "50m" }), // Max size 50MB
    }),
  })

  // 3. Upload via Direct URL
  .post("/url", uploadController.handleUrlUpload, {
    body: t.Object({
      url: t.String(),
    }),
  });
