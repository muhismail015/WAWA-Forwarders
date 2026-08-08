import apiPackageJson from "../../package.json";

export const checkVersion = async () => {
  return {
    status: "online",
    name: apiPackageJson.name,
    version: apiPackageJson.version || "1.0.0",
    environment: process.env.NODE_ENV || "development",
  };
};
