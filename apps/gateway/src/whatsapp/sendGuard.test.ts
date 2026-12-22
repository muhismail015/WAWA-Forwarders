import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BlockedJidError,
  guardSendMessage,
  handleBlockedRejection,
  isProduction,
  isSendAllowed,
  normalizeJid,
  parseAllowedJids,
} from "./sendGuard.js";

test("production mengizinkan semua JID (case & spasi diabaikan)", () => {
  assert.equal(isSendAllowed("x@g.us", "production", new Set()), true);
  assert.equal(isSendAllowed("x@g.us", " Production ", new Set()), true);
  assert.equal(isProduction("PRODUCTION"), true);
});

test("non-production (termasuk kosong) memblokir JID di luar allowlist", () => {
  for (const env of [undefined, "", "staging", "development", "prod"]) {
    assert.equal(isSendAllowed("x@g.us", env, new Set()), false, String(env));
  }
});

test("parseAllowedJids: trim, buang entri kosong", () => {
  assert.deepEqual(
    parseAllowedJids(" a@g.us, ,b@newsletter "),
    new Set(["a@g.us", "b@newsletter"]),
  );
  assert.deepEqual(parseAllowedJids(undefined), new Set());
});

test("normalizeJid membuang sufiks device", () => {
  assert.equal(normalizeJid("628111:5@s.whatsapp.net"), "628111@s.whatsapp.net");
  assert.equal(normalizeJid("123@g.us"), "123@g.us");
});

test("JID dengan sufiks device cocok dengan allowlist bentuk normal", () => {
  const allowed = parseAllowedJids("628111@s.whatsapp.net");
  assert.equal(isSendAllowed("628111:5@s.whatsapp.net", "staging", allowed), true);
  assert.equal(isSendAllowed("628222@s.whatsapp.net", "staging", allowed), false);
});

test("handleBlockedRejection menelan BlockedJidError, melempar ulang error lain", () => {
  assert.doesNotThrow(() => handleBlockedRejection(new BlockedJidError("x@g.us")));
  const other = new Error("boom");
  assert.throws(() => handleBlockedRejection(other), (err) => err === other);
});

function fakeSock() {
  const calls: unknown[][] = [];
  const sock = {
    sendMessage: async (...args: unknown[]) => {
      calls.push(args);
      return { sent: true };
    },
  };
  return { sock, calls };
}

test("guardSendMessage menolak JID terlarang tanpa memanggil sendMessage asli", async () => {
  const { sock, calls } = fakeSock();
  guardSendMessage(sock, "staging", parseAllowedJids("dev@g.us"));
  const origError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(sock.sendMessage("prod@g.us", { text: "hi" }), BlockedJidError);
  } finally {
    console.error = origError;
  }
  assert.equal(calls.length, 0);
});

test("guardSendMessage meneruskan JID yang diizinkan apa adanya", async () => {
  const { sock, calls } = fakeSock();
  guardSendMessage(sock, "staging", parseAllowedJids("dev@g.us"));
  const payload = { text: "hi" };
  const result = await sock.sendMessage("dev@g.us", payload, { quoted: 1 });
  assert.deepEqual(result, { sent: true });
  assert.deepEqual(calls, [["dev@g.us", payload, { quoted: 1 }]]);
});
