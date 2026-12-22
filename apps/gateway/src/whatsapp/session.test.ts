import { test } from "node:test";
import assert from "node:assert/strict";
import { createSessionStore, expectedNumberMismatch, numberFromJid } from "./session.js";

test("nomor diambil dari JID perangkat tertaut", () => {
  assert.equal(numberFromJid("6289675534789:12@s.whatsapp.net"), "6289675534789");
  assert.equal(numberFromJid("6289675534789@s.whatsapp.net"), "6289675534789");
  assert.equal(numberFromJid(undefined), null);
});

test("penjaga nomor: kosong berarti bebas, beda nomor ditolak", () => {
  assert.equal(expectedNumberMismatch("6289675534789:3@s.whatsapp.net", ""), null);
  assert.equal(expectedNumberMismatch("6289675534789:3@s.whatsapp.net", "0896-7553-4789"), null);
  assert.deepEqual(expectedNumberMismatch("6281111111111:3@s.whatsapp.net", "089675534789"), {
    actual: "6281111111111",
    expected: "6289675534789",
  });
});

test("alur status: menyambung → QR → terhubung → terputus", () => {
  let now = 1_000;
  const s = createSessionStore(() => now);
  s.connecting();
  assert.equal(s.snapshot().state, "connecting");

  s.setQr("2@abc");
  assert.deepEqual([s.snapshot().state, s.snapshot().qr], ["qr", "2@abc"]);

  s.setPairing("6289675534789", "ABCD1234");
  assert.equal(s.snapshot().pairing?.code, "ABCD-1234");

  now = 2_000;
  s.open({ id: "6289675534789:3@s.whatsapp.net", name: "Bot" });
  const open = s.snapshot();
  assert.equal(open.state, "open");
  assert.equal(open.qr, null);
  assert.equal(open.pairing, null);
  assert.deepEqual(open.waUser, { id: "6289675534789:3@s.whatsapp.net", number: "6289675534789", name: "Bot" });
  assert.equal(open.lastConnectedAt, new Date(2_000).toISOString());

  s.closed(428, "428 connectionClosed: x");
  const closed = s.snapshot();
  assert.equal(closed.state, "closed");
  assert.deepEqual(closed.lastDisconnect, { at: new Date(2_000).toISOString(), code: 428, reason: "428 connectionClosed: x" });
  // Nomor terakhir tetap diingat agar dashboard tahu bot mana yang terputus
  assert.equal(closed.waUser?.number, "6289675534789");
});

test("kode pairing kedaluwarsa tidak ditampilkan lagi", () => {
  let now = 0;
  const s = createSessionStore(() => now);
  s.setQr("q");
  s.setPairing("6289675534789", "ABCD1234");
  now = 179_000;
  assert.ok(s.snapshot().pairing);
  now = 181_000;
  assert.equal(s.snapshot().pairing, null);
});

test("sesi dihapus: nomor terakhir dilupakan dan catatan disimpan", () => {
  const s = createSessionStore(() => 0);
  s.open({ id: "6289675534789:3@s.whatsapp.net" });
  s.loggedOut("Dikeluarkan dari dashboard.");
  const snap = s.snapshot();
  assert.equal(snap.waUser, null);
  assert.equal(snap.notice, "Dikeluarkan dari dashboard.");
  s.open({ id: "6289675534789:4@s.whatsapp.net" });
  assert.equal(s.snapshot().notice, null);
});
