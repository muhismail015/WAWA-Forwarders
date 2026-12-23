import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { configureQueueDelay } from "../../queue/messageQueue.js";
import { BlockedJidError } from "../sendGuard.js";
import { markReplyPending, reportReplyDelivery } from "./replyStatus.js";

const GROUP = "123@g.us";
const KEY = { id: "ADMIN1", remoteJid: GROUP };

function fakeSock() {
  const calls: Array<{ jid: string; content: any }> = [];
  return {
    calls,
    sendMessage: async (jid: string, content: any) => {
      calls.push({ jid, content });
      return { key: { id: `S${calls.length}` } };
    },
  };
}

beforeEach(() => configureQueueDelay(0, 0));

test("terkirim → react ✅ saja", async () => {
  const sock = fakeSock();
  await reportReplyDelivery(sock, GROUP, KEY, Promise.resolve());
  assert.deepEqual(sock.calls, [{ jid: GROUP, content: { react: { text: "✅", key: KEY } } }]);
});

test("tidak ada kiriman (tipe tidak didukung) → react ❌ + info", async () => {
  const sock = fakeSock();
  await reportReplyDelivery(sock, GROUP, KEY, undefined);
  assert.deepEqual(sock.calls[0], { jid: GROUP, content: { react: { text: "❌", key: KEY } } });
  assert.match(sock.calls[1]!.content.text, /tidak didukung/);
});

test("gagal kirim → react ❌ + pesan gagal, bukan ✅", async () => {
  const sock = fakeSock();
  await reportReplyDelivery(sock, GROUP, KEY, Promise.reject(new Error("timeout")));
  assert.deepEqual(sock.calls[0], { jid: GROUP, content: { react: { text: "❌", key: KEY } } });
  assert.match(sock.calls[1]!.content.text, /gagal dikirim/i);
  assert.ok(!sock.calls.some((c) => c.content.react?.text === "✅"));
});

test("diblokir sendGuard → pesan menyebut DEV_ALLOWED_JIDS dan JID-nya", async () => {
  const sock = fakeSock();
  await reportReplyDelivery(sock, GROUP, KEY, Promise.reject(new BlockedJidError("999@lid")));
  assert.match(sock.calls[1]!.content.text, /DEV_ALLOWED_JIDS/);
  assert.match(sock.calls[1]!.content.text, /999@lid/);
});

test("react gagal pun tidak melempar error", async () => {
  const sock = {
    sendMessage: async () => {
      throw new Error("socket tutup");
    },
  };
  await reportReplyDelivery(sock, GROUP, KEY, Promise.resolve());
});

test("sebelum dikirim → react ⏳ di pesan admin", async () => {
  const sock = fakeSock();
  await markReplyPending(sock, GROUP, KEY);
  assert.deepEqual(sock.calls, [{ jid: GROUP, content: { react: { text: "⏳", key: KEY } } }]);
});

test("react ⏳ gagal → tidak melempar error", async () => {
  const sock = {
    sendMessage: async () => {
      throw new Error("socket tutup");
    },
  };
  await assert.doesNotReject(markReplyPending(sock, GROUP, KEY));
});
