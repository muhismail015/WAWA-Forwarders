import db from "./sqlite.js";

export function saveMessage(data: {
  waMessageId: string;
  userJid: string;
  name: string;
  number: string;
  originalText: string;
  groupMessage: string;
  rawMsg: string;
}) {
  db.prepare(
    `INSERT INTO wa_messages
    (wa_message_id, user_jid, name, number, original_text, group_message, raw_msg, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    data.waMessageId,
    data.userJid,
    data.name,
    data.number,
    data.originalText,
    data.groupMessage,
    data.rawMsg,
    Date.now(),
  );
}

export function getMessageById(id: string) {
  return db
    .prepare(`SELECT * FROM wa_messages WHERE wa_message_id = ?`)
    .get(id);
}

export function clearOldRawMessages(days = 7) {
  const limit = Date.now() - days * 24 * 60 * 60 * 1000;

  return db
    .prepare(
      `
    UPDATE wa_messages
    SET raw_msg = NULL
    WHERE timestamp < ?
      AND raw_msg IS NOT NULL
  `,
    )
    .run(limit);
}
export function clearOldMessages(days = 30) {
  const limit = Date.now() - days * 24 * 60 * 60 * 1000;

  return db
    .prepare(
      `
    DELETE FROM wa_messages
    WHERE timestamp < ?
  `,
    )
    .run(limit);
}
export function clearAllMessages() {
  return db
    .prepare(
      `
    DELETE FROM wa_messages
  `,
    )
    .run();
}
export function deleteMessageByWaId(id: string) {
  return db
    .prepare(
      `
    DELETE FROM wa_messages
    WHERE wa_message_id = ?
  `,
    )
    .run(id);
}
export function getDbInfo() {
  return db
    .prepare(
      `
    SELECT COUNT(*) as total
    FROM wa_messages
  `,
    )
    .get();
}
export function getAllMessages(limit = 50) {
  return db
    .prepare(
      `
      SELECT
        wa_message_id,
        name
      FROM wa_messages
      ORDER BY timestamp DESC
      LIMIT ?
    `,
    )
    .all(limit);
}
