import db from "./database/sqlite.js";
import { BufferJSON, initAuthCreds } from "baileys";
import type { AuthenticationCreds, AuthenticationState } from "baileys";

function loadCreds(): AuthenticationCreds {
  const row = db
    .prepare("SELECT data FROM wa_creds WHERE id = ?")
    .get("default") as { data: string } | undefined;

  if (!row) {
    return initAuthCreds();
  }

  return JSON.parse(row.data, BufferJSON.reviver);
}

function persistCreds(creds: AuthenticationCreds) {
  db.prepare(
    `
    INSERT OR REPLACE INTO wa_creds(id, data)
    VALUES (?, ?)
  `,
  ).run("default", JSON.stringify(creds, BufferJSON.replacer));
}

export function useSQLiteAuthState(): {
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
} {
  const creds = loadCreds();

  const state: AuthenticationState = {
    creds,

    keys: {
      get: async (type, ids) => {
        const data: any = {};

        for (const id of ids) {
          const row = db
            .prepare(
              `
              SELECT value
              FROM wa_keys
              WHERE category = ?
              AND key_id = ?
            `,
            )
            .get(type, id) as { value: string } | undefined;

          data[id] = row ? JSON.parse(row.value, BufferJSON.reviver) : null;
        }

        return data;
      },

      //   set: async (data) => {
      set: async (data: Parameters<AuthenticationState["keys"]["set"]>[0]) => {
        const insert = db.prepare(`
          INSERT OR REPLACE INTO wa_keys
          (category, key_id, value)
          VALUES (?, ?, ?)
        `);

        const remove = db.prepare(`
          DELETE FROM wa_keys
          WHERE category = ?
          AND key_id = ?
        `);

        const trx = db.transaction(() => {
          for (const category of Object.keys(data)) {
            const entries = data[category as keyof typeof data];

            if (!entries) continue;

            for (const id in entries) {
              //   const value = entries[id];
              const value = entries[id as keyof typeof entries];

              if (value) {
                insert.run(
                  category,
                  id,
                  JSON.stringify(value, BufferJSON.replacer),
                );
              } else {
                remove.run(category, id);
              }
            }
          }
        });

        trx();
      },
    },
  };

  return {
    state,
    saveCreds: async () => {
      persistCreds(state.creds);
    },
  };
}
