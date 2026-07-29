import dotenv from "dotenv";
dotenv.config();

export const CONFIG = {
  TARGET_GROUP_JID: process.env.GROUP_JID,
  TARGET_CHANNEL_JID: process.env.CHANNEL_JID,
  PORT: process.env.PORT,
};
