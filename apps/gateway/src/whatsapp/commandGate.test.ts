import { test } from "node:test";
import assert from "node:assert/strict";
import { handleCommand, type CommandDeps } from "./commandGate.js";

const ADMIN_GROUP = "admin@g.us";

function setup(opts: { whitelisted?: boolean } = {}) {
  const sent: Array<{ jid: string; content: any }> = [];
  const ran: string[] = [];
  const sock = {
    sendMessage: async (jid: string, content: any) => {
      sent.push({ jid, content });
    },
  };
  const deps: CommandDeps = {
    adminGroupJid: ADMIN_GROUP,
    isWhitelisted: () => opts.whitelisted ?? false,
    commands: {
      ".wllist": async () => {
        ran.push(".wllist");
      },
    },
    enqueue: async (job) => {
      await job();
    },
  };
  return { sent, ran, sock, deps };
}

const msgFrom = (remoteJid: string, extra: any = {}) => ({
  key: { remoteJid, fromMe: false, participantAlt: "628111@s.whatsapp.net", ...extra },
});

test("klien di chat pribadi mengetik perintah → tidak ada yang dikirim ke klien", async () => {
  const { sent, ran, sock, deps } = setup();
  await handleCommand(sock, msgFrom("628222@s.whatsapp.net"), ".wllist", deps);
  await handleCommand(sock, msgFrom("123456@lid"), ".wllist apa", deps);
  assert.deepEqual(sent, []);
  assert.deepEqual(ran, []);
});

test("perintah di grup lain (bukan grup admin) → diam", async () => {
  const { sent, ran, sock, deps } = setup({ whitelisted: true });
  await handleCommand(sock, msgFrom("lain@g.us"), ".wllist", deps);
  assert.deepEqual(sent, []);
  assert.deepEqual(ran, []);
});

test("grup admin, pengirim bukan whitelist → 🚫 + peringatan, hanya ke grup admin", async () => {
  const { sent, ran, sock, deps } = setup({ whitelisted: false });
  await handleCommand(sock, msgFrom(ADMIN_GROUP), ".wllist", deps);
  assert.equal(sent.length, 2);
  assert.ok(sent.every((s) => s.jid === ADMIN_GROUP));
  assert.equal(sent[0]!.content.react.text, "🚫");
  assert.deepEqual(ran, []);
});

test("grup admin, pengirim whitelist → perintah dijalankan", async () => {
  const { sent, ran, sock, deps } = setup({ whitelisted: true });
  await handleCommand(sock, msgFrom(ADMIN_GROUP), ".WLLIST", deps);
  assert.deepEqual(ran, [".wllist"]);
  assert.deepEqual(sent, []);
});

test("bukan perintah atau pesan dari bot sendiri → diabaikan", async () => {
  const { sent, ran, sock, deps } = setup();
  await handleCommand(sock, msgFrom(ADMIN_GROUP), "halo kak", deps);
  await handleCommand(sock, msgFrom(ADMIN_GROUP, { fromMe: true }), ".wllist", deps);
  assert.deepEqual(sent, []);
  assert.deepEqual(ran, []);
});

test("huruf besar/kecil bebas: kata perintah diteruskan dalam huruf kecil, argumen tetap", async () => {
  const got: string[] = [];
  const { sock, deps } = setup({ whitelisted: true });
  deps.commands = {
    ".dbinfo": async (_s: any, _m: any, text: string) => {
      got.push(text);
    },
    ".wladd": async (_s: any, _m: any, text: string) => {
      got.push(text);
    },
  };
  await handleCommand(sock, msgFrom(ADMIN_GROUP), ".DBINFO", deps);
  await handleCommand(sock, msgFrom(ADMIN_GROUP), "  .WlAdd 62812 Nama", deps);
  assert.deepEqual(got, [".dbinfo", ".wladd 62812 Nama"]);
});
