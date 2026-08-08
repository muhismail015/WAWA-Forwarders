import dotenv from "dotenv";
dotenv.config();

export const CONFIG = {
  TARGET_GROUP_JID: process.env.GROUP_JID,
  TARGET_CHANNEL_JID: process.env.CHANNEL_JID,
  TARGET_EDUWISATA_JID: process.env.EDUWISATA_JID,
  PORT: process.env.PORT,
};
