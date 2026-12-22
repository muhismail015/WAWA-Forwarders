import db from "./database/sqlite.js";
import { BufferJSON, initAuthCreds } from "baileys";
import type { AuthenticationCreds, AuthenticationState } from "baileys";

function loadCreds(): AuthenticationCreds {
  const row = db
    .prepare("SELECT data FROM wa_creds WHERE id = ?")
    .get("default") as { data: string } | undefined;

  if (!row) {
    console.log("NO CREDS IN DB");
    return initAuthCreds();
  }

  console.log("CREDS FOUND");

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
        // console.dir(data, { depth: null });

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
            // console.log("CATEGORY:", category);

            const entries = data[category as keyof typeof data];

            if (!entries) continue;

            // console.log("TOTAL ENTRY:", Object.keys(entries).length);

            for (const id in entries) {
              const value = entries[id as keyof typeof entries];

              // console.log("SAVE:", category, id);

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

        // const total = db
        //   .prepare("SELECT COUNT(*) as total FROM wa_keys")
        //   .get() as { total: number };

        // console.log("TOTAL KEY DI DB:", total.total);
      },
    },
  };

  return {
    state,
    saveCreds: async () => {
      // console.log("SAVE CREDS");
      // console.log(state.creds.registered);
      // console.log(state.creds.me);

      persistCreds(state.creds);

      // const total = db
      //   .prepare("SELECT COUNT(*) as total FROM wa_keys")
      //   .get() as { total: number };

      // console.log("TOTAL KEY SETELAH SAVE:", total.total);
    },
  };
}

// Hapus sesi WhatsApp (kredensial + kunci Signal). Whitelist dan riwayat pesan tidak disentuh.
// Dipakai saat logout dari dashboard, sesi dicabut dari HP (401), atau nomor tidak sesuai.
export function clearAuthState() {
  db.transaction(() => {
    db.prepare("DELETE FROM wa_creds").run();
    db.prepare("DELETE FROM wa_keys").run();
  })();
  console.log("🧹 Sesi WhatsApp dihapus dari database. Menunggu tautan baru (QR / kode pairing).");
}
