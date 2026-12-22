import { describe, expect, test } from "bun:test";
import { gatewayHeaders } from "./gateway";

describe("gatewayHeaders", () => {
  test("tanpa GATEWAY_API_TOKEN → hanya Content-Type", () => {
    expect(gatewayHeaders({})).toEqual({ "Content-Type": "application/json" });
    expect(gatewayHeaders({ GATEWAY_API_TOKEN: "  " })).toEqual({
      "Content-Type": "application/json",
    });
  });

  test("dengan GATEWAY_API_TOKEN → tambah Authorization Bearer", () => {
    expect(gatewayHeaders({ GATEWAY_API_TOKEN: " abc " })).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer abc",
    });
  });
});
