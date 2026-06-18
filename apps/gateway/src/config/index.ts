import dotenv from "dotenv";
dotenv.config();

export const CONFIG = {
  TARGET_GROUP_JID: process.env.GROUP_JID,
};
