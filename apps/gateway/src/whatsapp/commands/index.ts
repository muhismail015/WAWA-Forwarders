import { forwarder } from "./forwarder.js";
import { dbinfo } from "./dbinfo.js";
import { dbdel } from "./dbdel.js";
import { dbgetall } from "./dbgetall.js";
import { dbclear } from "./dbclear.js";

export const commands = [forwarder, dbinfo, dbdel, dbgetall, dbclear];
