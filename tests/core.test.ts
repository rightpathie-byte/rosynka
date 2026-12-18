import { describe, expect, it } from "vitest";
import { hmacSha256, randomToken, safeEqual, toHex } from "../src/core/crypto";
import { newId, presetItemId } from "../src/core/ids";
import { errorRecord } from "../src/core/log";
import { ceilToUah, uah } from "../src/core/money";
import { pluralForm } from "../src/core/plural";

describe("crypto", () => {
  it("safeEqual compares strings", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("randomToken gives hex of the asked length", () => {
    const a = randomToken(16);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomToken(16)).not.toBe(a);
  });

  it("hmacSha256 matches the RFC 4231 test vector", async () => {
    const key = new Uint8Array(20).fill(0x0b).buffer;
    expect(toHex(await hmacSha256(key, "Hi There"))).toBe("b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
  });
});

describe("log", () => {
  it("redacts bot tokens and initData hashes", () => {
    const r = errorRecord("bot", new Error("bad 12345:fake-token-for-tests-only-xx hash=0123456789abcdef0123456789abcdef"));
    expect(r.message).not.toContain("fake-token");
    expect(r.message).toContain("<token>");
    expect(r.message).toContain("hash=<redacted>");
  });

  it("does not echo JSON parse input", () => {
    expect(errorRecord("api", new SyntaxError("Unexpected token in +380501234567")).message).toBe("invalid JSON");
  });
});

describe("ids, plural, money", () => {
  it("preset ids are the same every time, per tenant", () => {
    expect(presetItemId("t1", "prod", "niacinamide")).toBe("t1:prod:niacinamide");
    expect(newId()).not.toBe(newId());
  });

  it("TX-04: Ukrainian plural forms", () => {
    expect([1, 21, 101].map((n) => pluralForm("uk", n))).toEqual(["one", "one", "one"]);
    expect([2, 4, 22].map((n) => pluralForm("uk", n))).toEqual(["few", "few", "few"]);
    expect([0, 5, 11, 12, 14, 111].map((n) => pluralForm("uk", n))).toEqual(Array(6).fill("many"));
    expect([1, 2].map((n) => pluralForm("en", n))).toEqual(["one", "many"]);
  });

  it("money is whole kopiyky", () => {
    expect(uah(1280)).toBe(128_000);
    expect(() => uah(1.5)).toThrow();
    expect(ceilToUah(19_501)).toBe(19_600);
  });
});
