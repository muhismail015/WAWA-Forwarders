import { dbinfo } from "./dbinfo.js";
import { dbdel } from "./dbdel.js";
import { dbgetall } from "./dbgetall.js";
import { dbclear } from "./dbclear.js";
import { whitelistCmd } from "./whitelist.js";
import { help } from "./help.js";

// kata kunci perintah (huruf kecil) -> fungsinya. Perintah baru: tambahkan juga ke help.ts.
export const commandsMap: Record<string, Function> = {
  ".cmd": help,
  ".help": help,
  ".dbinfo": dbinfo,
  ".dbdel": dbdel,
  ".dbgetall": dbgetall,
  ".dbclear": dbclear,
  ".wladd": whitelistCmd,
  ".wldel": whitelistCmd,
  ".wllist": whitelistCmd,
};
