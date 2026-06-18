import makeWASocket from "baileys";
import { useSQLiteAuthState } from "../auth.js";

export async function createClient() {
  const { state, saveCreds } = useSQLiteAuthState();

  const sock = makeWASocket({
    auth: state,
  });

  sock.ev.on("creds.update", saveCreds);

  return sock;
}
