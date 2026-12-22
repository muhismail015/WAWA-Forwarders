import { describe, expect, test } from "bun:test";
import { describeDisconnect, formatWaNumber, lastDigits, sidebarWaStatus } from "./waSession";

describe("formatWaNumber", () => {
  test("nomor Indonesia ditampilkan +62 xxx-xxxx-xxxx", () => {
    expect(formatWaNumber("6289675534789")).toBe("+62 896-7553-4789");
    expect(formatWaNumber("628123456789")).toBe("+62 812-3456-789");
  });
  test("nomor lain atau kosong apa adanya", () => {
    expect(formatWaNumber("15551234567")).toBe("+15551234567");
    expect(formatWaNumber(null)).toBe("-");
  });
  test("4 digit terakhir untuk konfirmasi", () => expect(lastDigits("6289675534789")).toBe("4789"));
});

describe("describeDisconnect", () => {
  test("kode umum diterjemahkan, kode lain pesan umum", () => {
    expect(describeDisconnect(440)).toMatch(/server lain/);
    expect(describeDisconnect(401)).toMatch(/dikeluarkan/);
    expect(describeDisconnect(999)).toBe("Koneksi terputus.");
    expect(describeDisconnect(null)).toBe("Koneksi terputus.");
  });
});

describe("sidebarWaStatus", () => {
  test("API mati lebih penting dari status WhatsApp", () => {
    expect(sidebarWaStatus(false, "open")).toEqual({ label: "Penjadwal tidak terjangkau", tone: "bad" });
  });
  test("API hidup: status WhatsApp menentukan label", () => {
    expect(sidebarWaStatus(true, "open")).toEqual({ label: "Penjadwal aktif", tone: "good" });
    expect(sidebarWaStatus(true, "qr")).toEqual({ label: "WhatsApp belum tertaut", tone: "bad" });
    expect(sidebarWaStatus(true, "closed")).toEqual({ label: "WhatsApp terputus", tone: "bad" });
    expect(sidebarWaStatus(true, "connecting")).toEqual({ label: "Menyambung ke WhatsApp...", tone: "wait" });
    expect(sidebarWaStatus(true, "unreachable")).toEqual({ label: "Gateway tidak terjangkau", tone: "bad" });
    // Status WhatsApp belum diketahui (API lama tanpa /api/wa): perilaku lama
    expect(sidebarWaStatus(true, null)).toEqual({ label: "Penjadwal aktif", tone: "good" });
    expect(sidebarWaStatus(null, null)).toEqual({ label: "Memeriksa penjadwal...", tone: "wait" });
  });
});
