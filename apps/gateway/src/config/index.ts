import dotenv from "dotenv";
dotenv.config();

export const CONFIG = {
  TARGET_GROUP_JID: process.env.GROUP_JID,
  TARGET_CHANNEL_JID: process.env.CHANNEL_JID,
  TARGET_EDUWISATA_JID: process.env.EDUWISATA_JID,
  PORT: process.env.PORT,
  // Nomor super admin (pisahkan dengan koma), selalu lolos whitelist dan tidak bisa dihapus
  SUPER_ADMIN_NUMBERS: (process.env.SUPER_ADMIN_NUM ?? "")
    .split(",")
    .map((num) => num.replace(/[^0-9]/g, ""))
    .filter(Boolean),
};
