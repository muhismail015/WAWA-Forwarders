import { describe, expect, test } from "bun:test";
import { parseChannels } from "./channels";

describe("parseChannels", () => {
  test("JSON valid menghasilkan daftar channel", () => {
    expect(
      parseChannels('[{"channel_jid":"1@newsletter","name":"Dev"}]'),
    ).toEqual([{ channel_jid: "1@newsletter", name: "Dev" }]);
  });

  test("kosong / undefined menghasilkan daftar kosong", () => {
    expect(parseChannels(undefined)).toEqual([]);
    expect(parseChannels("")).toEqual([]);
  });

  test("JSON rusak atau bukan array menghasilkan daftar kosong", () => {
    expect(parseChannels("not-json")).toEqual([]);
    expect(parseChannels('{"channel_jid":"1@newsletter"}')).toEqual([]);
  });

  test("entri tanpa channel_jid @newsletter dibuang, name default ke JID", () => {
    expect(
      parseChannels(
        '[{"channel_jid":"x@g.us","name":"Grup"},{"channel_jid":"2@newsletter"},{"name":"tanpa jid"}]',
      ),
    ).toEqual([{ channel_jid: "2@newsletter", name: "2@newsletter" }]);
  });
});
