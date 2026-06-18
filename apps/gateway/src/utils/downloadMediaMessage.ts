import { downloadMediaMessage } from "baileys";

export default async function downloadMedia(sock: any, msg: any) {
  return await downloadMediaMessage(
    msg,
    "buffer",
    {},
    {
      logger: undefined as any,
      reuploadRequest: sock.updateMediaMessage,
    },
  );
}
