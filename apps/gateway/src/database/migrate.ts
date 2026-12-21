import db from "./sqlite.js";

db.exec(`
ALTER TABLE wa_messages ADD COLUMN raw_msg TEXT;
`);

console.log("✅ Migration done");
