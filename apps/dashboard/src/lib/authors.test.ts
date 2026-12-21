import { describe, expect, test } from "bun:test";
import { authorOf, canModify } from "./authors";

describe("authorOf", () => {
  test("memakai nama dan foto yang tersimpan", () => {
    expect(
      authorOf(
        { uid: "u1", createdBy: "staf@indahberbagi.org", createdByName: "Staf Satu", createdByPhoto: "https://foto" },
        "u2",
      ),
    ).toEqual({ name: "Staf Satu", email: "staf@indahberbagi.org", photoURL: "https://foto", isMe: false });
  });

  test("jadwal lama tanpa nama: pakai bagian depan email", () => {
    expect(authorOf({ uid: "u1", createdBy: "budi.santoso@indahberbagi.org" }, "u2").name).toBe(
      "budi.santoso",
    );
  });

  test("tanpa nama dan email: Tidak diketahui", () => {
    expect(authorOf({ uid: "u1" }, "u2")).toEqual({
      name: "Tidak diketahui",
      email: null,
      photoURL: null,
      isMe: false,
    });
  });

  test("jadwal milik sendiri ditandai isMe", () => {
    expect(authorOf({ uid: "u1", createdBy: "a@indahberbagi.org" }, "u1").isMe).toBe(true);
  });
});

describe("canModify", () => {
  test("pemilik boleh", () => {
    expect(canModify({ uid: "u1" }, { uid: "u1", isSuperAdmin: false })).toBe(true);
  });
  test("staf lain tidak boleh", () => {
    expect(canModify({ uid: "u1" }, { uid: "u2", isSuperAdmin: false })).toBe(false);
  });
  test("Super Admin boleh", () => {
    expect(canModify({ uid: "u1" }, { uid: "u2", isSuperAdmin: true })).toBe(true);
  });
  test("jadwal tanpa uid hanya Super Admin", () => {
    expect(canModify({}, { uid: "u2", isSuperAdmin: false })).toBe(false);
  });
});
