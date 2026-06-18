export default function getContextInfo(msg: any) {
  const message = msg.message;

  return (
    message?.extendedTextMessage?.contextInfo ||
    message?.imageMessage?.contextInfo ||
    message?.videoMessage?.contextInfo ||
    message?.documentMessage?.contextInfo ||
    message?.documentWithCaptionMessage?.message?.documentMessage
      ?.contextInfo ||
    message?.audioMessage?.contextInfo ||
    message?.locationMessage?.contextInfo ||
    message?.contactMessage?.contextInfo ||
    message?.contactsArrayMessage?.contextInfo ||
    message?.liveLocationMessage?.contextInfo
  );
}
