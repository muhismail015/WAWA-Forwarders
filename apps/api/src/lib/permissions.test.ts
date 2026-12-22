import { describe, expect, test } from "bun:test";
import { SUPER_ADMIN_EMAIL, canModifySchedule, scheduleAuthor } from "./permissions";

describe("canModifySchedule", () => {
  const doc = { uid: "owner-uid" };

  test("pembuat jadwal boleh mengubah", () => {
    expect(canModifySchedule(doc, { uid: "owner-uid", email: "staf@indahberbagi.org" })).toBe(true);
  });

  test("staf lain tidak boleh mengubah", () => {
    expect(canModifySchedule(doc, { uid: "other-uid", email: "lain@indahberbagi.org" })).toBe(false);
  });

  test("Super Admin boleh mengubah jadwal siapa pun", () => {
    expect(canModifySchedule(doc, { uid: "admin-uid", email: SUPER_ADMIN_EMAIL })).toBe(true);
  });

  test("email Super Admin dibandingkan tanpa peduli huruf besar", () => {
    expect(
      canModifySchedule(doc, { uid: "admin-uid", email: SUPER_ADMIN_EMAIL.toUpperCase() }),
    ).toBe(true);
  });

  test("jadwal tanpa uid tidak bisa diubah selain oleh Super Admin", () => {
    expect(canModifySchedule({ uid: "" }, { uid: "", email: "x@indahberbagi.org" })).toBe(false);
  });
});

describe("scheduleAuthor", () => {
  test("mengambil email, nama, dan foto dari klaim token", () => {
    expect(
      scheduleAuthor({ email: "Staf@IndahBerbagi.org", name: " Staf Satu ", picture: "https://foto" }),
    ).toEqual({
      createdBy: "staf@indahberbagi.org",
      createdByName: "Staf Satu",
      createdByPhoto: "https://foto",
    });
  });

  test("klaim kosong jadi null", () => {
    expect(scheduleAuthor({ email: "a@indahberbagi.org", name: "", picture: undefined })).toEqual({
      createdBy: "a@indahberbagi.org",
      createdByName: null,
      createdByPhoto: null,
    });
  });
});
