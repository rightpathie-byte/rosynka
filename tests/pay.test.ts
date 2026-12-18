// plata by mono without the database: signatures and what a status means (webhook and reconciliation: stage 5).
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/core/clock";
import { derToRawEcdsa } from "../src/core/crypto";
import { paymentProvider, ProviderError, type PaymentProvider, type ProviderState } from "../src/core/pay/provider";
import { decide, type PaymentView } from "../src/core/pay/state";
import { installFakeMono, MONO_TOKEN, type FakeMono } from "./helpers/fakeMono";

const realNow = clock.now;
let mono: FakeMono;
let provider: PaymentProvider;
beforeEach(() => {
  mono = installFakeMono();
  provider = paymentProvider({ PAYMENT_PROVIDER: "mono", MONO_TOKEN })!;
});
afterEach(() => {
  mono.restore();
  clock.now = realNow;
});

const invoice = () =>
  provider.createInvoice({
    paymentId: "p1",
    amountMinor: 128_000,
    description: "№ 1042",
    redirectUrl: "https://shop.test/pay/return",
    webhookUrl: "https://shop.test/pay/mono/webhook",
    validitySec: 900,
  });

describe("signature", () => {
  const raw = (der: string) => {
    const b = derToRawEcdsa(Buffer.from(der, "hex"));
    return b ? Buffer.from(b).toString("hex") : null;
  };
  const r = "11".repeat(32);
  const s = "22".repeat(32);

  it("PAY-03: derToRawEcdsa — known DER signatures → 64 bytes r‖s", () => {
    expect(raw(`30440220${r}0220${s}`)).toBe(r + s);
    // A high first bit → a leading zero in DER; a short number → fewer bytes: both become exactly 32.
    const high = "ff".repeat(32);
    expect(raw(`3045022100${high}0220${s}`)).toBe(high + s);
    expect(raw(`30250220${r}020105`)).toBe(r + "05".padStart(64, "0"));
  });

  it("PAY-03: WebCrypto accepts converted signatures of every length", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const key = await crypto.subtle.importKey("spki", publicKey.export({ type: "spki", format: "der" }), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const lengths = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const data = Buffer.from(`m${i}`);
      const der = sign("sha256", data, privateKey);
      lengths.add(der.length);
      expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, derToRawEcdsa(der)!, data)).toBe(true);
    }
    expect(lengths.size).toBeGreaterThan(1);
  });

  it("PAY-03: garbage is not a signature", () => {
    for (const bad of ["", "00", "3044", `30440220${r}0320${s}`, `30460222${"11".repeat(34)}0220${s}`, `30450220${r}0220${s}00`]) expect(raw(bad), bad).toBeNull();
  });
});

describe("provider", () => {
  it("not configured → null", () => {
    expect(paymentProvider({ PAYMENT_PROVIDER: "mono" })).toBeNull();
  });

  it("creates an invoice with our sum, asks its status, refunds", async () => {
    const { providerInvoiceId: id, pageUrl } = await invoice();
    expect(pageUrl).toContain(id);
    expect(mono.created[0]).toMatchObject({ amount: 128_000, ccy: 980, validity: 900, merchantPaymInfo: { reference: "p1" } });
    mono.set(id, "success");
    expect(await provider.getStatus(id)).toMatchObject({ status: "success", amountMinor: 128_000, ccy: 980 });
    expect(await provider.refund(id, 128_000, "rf_p1_1")).toEqual({ status: "processing" });
    expect((await provider.getStatus(id)).refunds).toEqual([{ extRef: "rf_p1_1", status: "processing" }]);
  });

  it("no answer, 429 and 5xx are temporary, 400 is not; the token is never in the message", async () => {
    for (const [code, temporary] of [[0, true], [503, true], [429, true], [400, false]] as const) {
      mono.fail = { create: code };
      const e = await invoice().catch((x: unknown) => x);
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).temporary, String(code)).toBe(temporary);
      expect((e as ProviderError).message).not.toContain(MONO_TOKEN);
    }
  });
});

describe("webhook signature", () => {
  const state = { invoiceId: "inv1", status: "success", amount: 100, ccy: 980 };
  const parse = ({ body, headers }: { body: string; headers: Record<string, string> }) => provider.parseWebhook(body, new Headers(headers));
  const stranger = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;

  it("PAY-02: valid → the state; mono's key is asked once", async () => {
    expect(await parse(mono.signed(state))).toMatchObject({ ok: true, state: { providerInvoiceId: "inv1", status: "success" } });
    await parse(mono.signed(state));
    expect(mono.calls).toEqual(["pubkey"]);
  });

  it("PAY-02: missing, foreign, garbage, or for another body → refused", async () => {
    const { body, headers } = mono.signed(state);
    for (const bad of [{ body, headers: {} }, mono.signed(state, stranger), { body, headers: { "X-Sign": "%%%" } }, { body: body.replace("100", "101"), headers }]) {
      expect(await parse(bad)).toEqual({ ok: false });
    }
  });

  it("mono changed its key → it is read again, at most once a minute", async () => {
    await parse(mono.signed(state));
    mono.rotateKey();
    const later = realNow() + 61_000;
    clock.now = () => later;
    expect(await parse(mono.signed(state))).toMatchObject({ ok: true });
    expect(mono.calls).toEqual(["pubkey", "pubkey"]);
    await parse(mono.signed(state, stranger));
    expect(mono.calls).toHaveLength(2);
  });
});

describe("decide", () => {
  const p = (over: Partial<PaymentView>): PaymentView => ({ status: "created", amountMinor: 100, refundedMinor: 0, providerModifiedAt: null, ...over });
  const s = (status: ProviderState["status"], over: Partial<ProviderState> = {}): ProviderState => ({ providerInvoiceId: "i", status, amountMinor: 100, finalAmountMinor: 100, ccy: 980, modifiedAt: 10, refunds: [], ...over });

  it("PAY-05: only the allowed changes", () => {
    const all = ["created", "processing", "success", "failure", "expired", "reversed"] as const;
    const allowed = all.flatMap((from) => all.filter((to) => decide(p({ status: from }), s(to)).do === "move").map((to) => `${from}→${to}`));
    expect(allowed.sort()).toEqual(
      ["created→processing", "created→success", "created→failure", "created→expired", "processing→success", "processing→failure", "processing→expired", "success→reversed", "failure→success", "expired→success"].sort(),
    );
  });

  it("older → dropped; a partial refund is seen", () => {
    expect(decide(p({ providerModifiedAt: 11 }), s("success"))).toEqual({ do: "ignore", why: "stale" });
    expect(decide(p({ status: "success" }), s("success", { finalAmountMinor: 40 }))).toEqual({ do: "refunded", refundedMinor: 60 });
  });

  it("PAY-05: processing and success with the same time → success", () => {
    expect(decide(p({ status: "processing", providerModifiedAt: 10 }), s("success"))).toEqual({ do: "move", to: "success" });
  });

  it("PAY-06: another sum or currency never counts as paid", () => {
    expect(decide(p({}), s("success", { amountMinor: 99 }))).toEqual({ do: "mismatch" });
    expect(decide(p({}), s("success", { ccy: 840 }))).toEqual({ do: "mismatch" });
  });
});
