import { describe, expect, test } from "bun:test";
import { gatewayErrorMessage, publicStatus } from "./waSession";

const full = {
  state: "qr",
  qr: "2@rahasia",
  pairing: { number: "6289675534789", code: "ABCD-1234", expiresAt: "x" },
  waUser: { id: "6289675534789:3@s.whatsapp.net", number: "6289675534789", name: "Bot" },
  lastConnectedAt: "2026-12-22T00:00:00.000Z",
  lastDisconnect: { at: "2026-12-22T01:00:00.000Z", code: 401, reason: "401 loggedOut" },
  notice: "Bot dikeluarkan",
};

describe("publicStatus", () => {
  test("status ringkas untuk semua user: tanpa QR, kode pairing, atau nomor", () => {
    expect(publicStatus(full)).toEqual({ state: "qr", connected: false });
    expect(publicStatus({ ...full, state: "open" })).toEqual({ state: "open", connected: true });
  });

  test("balasan gateway yang aneh dianggap tidak dikenal", () => {
    expect(publicStatus(null)).toEqual({ state: "unknown", connected: false });
    expect(publicStatus({ state: "meledak" })).toEqual({ state: "unknown", connected: false });
  });
});

describe("gatewayErrorMessage", () => {
  test("pesan error gateway diteruskan, selain itu pesan umum", () => {
    expect(gatewayErrorMessage(409, { error: "Tunggu QR" })).toBe("Tunggu QR");
    expect(gatewayErrorMessage(500, {})).toBe("Gateway membalas HTTP 500.");
  });
});
