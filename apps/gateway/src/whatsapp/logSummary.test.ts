import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeMessage } from "./logSummary.js";

const imageMsg = {
  key: { remoteJid: "123@lid", fromMe: false, id: "ABC123", participant: undefined },
  pushName: "Budi",
  message: {
    imageMessage: {
      caption: "rahasia pribadi",
      mediaKey: "P9eDsEWJBK+tL8oy",
      directPath: "/v/t62/xyz",
    },
  },
};

test("ringkasan memuat tipe, chat, id, dan arah pesan", () => {
  const s = summarizeMessage(imageMsg);
  assert.match(s, /imageMessage/);
  assert.match(s, /123@lid/);
  assert.match(s, /ABC123/);
  assert.match(s, /masuk/);
});

test("ringkasan TIDAK memuat isi pesan, nama, atau kunci media", () => {
  const s = summarizeMessage(imageMsg);
  for (const secret of ["rahasia pribadi", "Budi", "P9eDsEWJBK", "/v/t62"]) {
    assert.ok(!s.includes(secret), `bocor: ${secret}`);
  }
});

test("pesan grup menyertakan participant; pesan bot ditandai keluar", () => {
  const s = summarizeMessage({
    key: { remoteJid: "g@g.us", fromMe: true, id: "X", participant: "9@lid" },
    message: { conversation: "halo" },
  });
  assert.match(s, /g@g\.us/);
  assert.match(s, /9@lid/);
  assert.match(s, /keluar/);
  assert.ok(!s.includes("halo"));
});

test("payload aneh tidak melempar error", () => {
  assert.doesNotThrow(() => summarizeMessage({}));
  assert.doesNotThrow(() => summarizeMessage(null));
});
