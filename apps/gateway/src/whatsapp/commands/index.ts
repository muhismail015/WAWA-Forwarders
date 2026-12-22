import { dbinfo } from "./dbinfo.js";
import { dbdel } from "./dbdel.js";
import { dbgetall } from "./dbgetall.js";
import { dbclear } from "./dbclear.js";
import { whitelistCmd } from "./whitelist.js";

// kata kunci perintah -> fungsinya
export const commandsMap: Record<string, Function> = {
  ".dbinfo": dbinfo,
  ".dbdel": dbdel,
  ".dbgetall": dbgetall,
  ".dbclear": dbclear,
  ".wladd": whitelistCmd,
  ".wldel": whitelistCmd,
  ".wllist": whitelistCmd,
};
