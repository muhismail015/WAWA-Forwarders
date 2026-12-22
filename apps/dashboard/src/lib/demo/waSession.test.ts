import { describe, expect, test } from "bun:test";
import { createDemoWa } from "./waSession";

describe("simulasi koneksi WhatsApp (preview)", () => {
  test("awalnya terhubung dengan nomor contoh", () => {
    const wa = createDemoWa(0);
    const s = wa.session(0);
    expect(s.state).toBe("open");
    expect(s.waUser?.name).toBe("Bot Contoh");
  });

  test("keluarkan bot → menunggu tautan dengan QR contoh, lalu kode pairing → terhubung lagi", () => {
    const wa = createDemoWa(0);
    expect(wa.logout(1_000).status).toBe(202);
    const qr = wa.session(1_000);
    expect([qr.state, qr.waUser, typeof qr.qr]).toEqual(["qr", null, "string"]);
    expect(qr.notice).toMatch(/dikeluarkan/);

    const pairing = wa.pairing("0812-0000-0000", 2_000);
    expect(pairing.status).toBe(200);
    expect(wa.session(2_000).pairing?.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(wa.session(9_000).state).toBe("open");
  });

  test("pairing saat sudah terhubung ditolak, nomor tidak valid ditolak", () => {
    const wa = createDemoWa(0);
    expect(wa.pairing("0812-0000-0000", 0).status).toBe(409);
    wa.logout(0);
    expect(wa.pairing("12", 0).status).toBe(400);
  });

  test("sambung ulang: sebentar menyambung lalu terhubung", () => {
    const wa = createDemoWa(0);
    wa.restart(0);
    expect(wa.session(1_000).state).toBe("connecting");
    expect(wa.session(3_000).state).toBe("open");
  });

  test("simulasi scan QR menghubungkan", () => {
    const wa = createDemoWa(0);
    wa.logout(0);
    wa.simulateScan(100);
    expect(wa.session(2_000).state).toBe("open");
  });
});
