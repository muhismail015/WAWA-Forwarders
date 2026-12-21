import apiPackageJson from "../../package.json";
import { INSTANCE_ID, SCHEDULE_COLLECTION } from "./schedule.controller";

export const checkVersion = async () => {
  return {
    status: "online",
    name: apiPackageJson.name,
    version: apiPackageJson.version || "1.0.0",
    environment: process.env.NODE_ENV || "development",
    instance: INSTANCE_ID,
    scheduleCollection: SCHEDULE_COLLECTION,
  };
};
