import apiPackageJson from "../../package.json";
import { resolveVersion } from "../lib/appVersion";
import { INSTANCE_ID, SCHEDULE_COLLECTION } from "./schedule.controller";

export const checkVersion = async () => {
  return {
    status: "online",
    name: apiPackageJson.name,
    version: resolveVersion(process.env.APP_VERSION, apiPackageJson.version),
    // APP_ENV (staging/production) yang menentukan lingkungan; NODE_ENV hanya mode runtime.
    environment: process.env.APP_ENV || process.env.NODE_ENV || "development",
    instance: INSTANCE_ID,
    scheduleCollection: SCHEDULE_COLLECTION,
  };
};
