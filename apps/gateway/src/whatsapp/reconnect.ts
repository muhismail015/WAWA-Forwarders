import { DisconnectReason } from "baileys";

// 401 loggedOut: sesi dicabut, harus scan QR ulang.
// 440 connectionReplaced: sesi yang sama dibuka instance lain. Reconnect hanya membuat
// dua instance saling menendang, jadi berhenti dan biarkan satu instance yang hidup.
export function shouldReconnect(statusCode: number | undefined): boolean {
  return (
    statusCode !== DisconnectReason.loggedOut &&
    statusCode !== DisconnectReason.connectionReplaced
  );
}
