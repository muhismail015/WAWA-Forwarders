import { CONFIG } from "../config/index.js";

export function isGroupMessage(msg: any) {
  return msg.key.remoteJid === CONFIG.TARGET_GROUP_JID;
}
