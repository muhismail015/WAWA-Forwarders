import db from "./sqlite.js";
import { addWhitelist } from "./whitelist.js";
import dotenv from "dotenv";
dotenv.config();

// db.exec(`
// ALTER TABLE wa_messages ADD COLUMN raw_msg TEXT;
// `);

// db.exec(`
// CREATE TABLE IF NOT EXISTS wa_whitelist (
//     number TEXT PRIMARY KEY,
//     added_at INTEGER
// );
// `);

// if (process.env.WHITELISTED_NUM) {
//   addWhitelist(process.env.WHITELISTED_NUM);
//   console.log(`✅ Added ${process.env.WHITELISTED_NUM} to whitelist`);
// }

console.log("✅ Migration done");
