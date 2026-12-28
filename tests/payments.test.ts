import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { paymentProblem, payments } from "@/lib/payments/config";
import { charge, refund, settle } from "@/lib/payments/settle";
import type { Shop } from "@/lib/prices";
import { wayToPay } from "@/lib/shop";

const env = (kind = "test", other = kind) => ({ TOSS_CLIENT_KEY: `${kind}_ck_abc`, TOSS_SECRET_KEY: `${other}_sk_abc`, PAYMENT_SERVER_KEY: "x".repeat(32) });
const config = payments(env(), false)!;
const ours = { order: "o1", key: "k1", amount: 22900 };
const paid = (status: string, more = {}) => ({ paymentKey: "k1", orderId: "o1", status, totalAmount: 22900, method: "카드", approvedAt: "2027-01-01T10:00:00+09:00", receipt: { url: "https://r.example" }, cancels: null, ...more });
const no = (status: number, code: string) => ({ status, body: { code, message: "" } });

describe("which keys turn payments on", () => {
  it("needs a pair of the same kind, and our own key", () => {
    expect(paymentProblem(env(), false)).toBeNull();
    expect(payments({}, true)).toBeNull();
    for (const bad of [env("test", "live"), { ...env(), TOSS_SECRET_KEY: "test_gsk_abc" }, { ...env(), PAYMENT_SERVER_KEY: "short" }, { ...env(), TOSS_CLIENT_KEY: undefined }]) {
      expect(payments(bad, true)).toBeNull();
      expect(paymentProblem(bad, true)).not.toMatch(/abc|short/);
    }
  });
  it("takes real money only once the policies are public", () => {
    expect(payments(env("live"), false)).toBeNull();
    expect(payments(env("live"), true)).toMatchObject({ test: false });
  });
  it("picks how to pay from what is set", () => {
    const shop = { selling: true, book_won: 100, bank_account: "" } as Shop;
    expect([wayToPay(null, true), wayToPay({ ...shop, selling: false }, true), wayToPay(shop, true), wayToPay(shop, false), wayToPay({ ...shop, bank_account: "은행 1" }, false)]).toEqual(["quote", "quote", "card", "quote", "transfer"]);
  });
});

describe("what became of a payment", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Answers in turn; an Error is a lost connection. */
  function world(...answers: (object | Error)[]) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url.replace("https://api.tosspayments.com/v1/payments/", ""));
      const next = answers.shift() as { status?: unknown; body?: unknown };
      if (next instanceof Error || !next) throw next ?? new Error("asked too often");
      return next.body ? new Response(JSON.stringify(next.body), { status: next.status as number }) : new Response(JSON.stringify(next));
    });
    const recorded: { state: string; canceled: number }[] = [];
    const db = { rpc: async (what: string, args: { state: string; canceled: number }) => {
      if (what === "begin_refund") return { data: { payment_id: "p", payment_key: "k1", amount: 22900 }, error: null };
      recorded.push({ state: args.state, canceled: args.canceled });
      return { data: true, error: null };
    } } as unknown as SupabaseClient;
    return { db, asked, recorded };
  }

  it("writes down a payment that went through", async () => {
    const { db, recorded } = world(paid("DONE"));
    expect(await charge(db, config, ours)).toBe("done");
    expect(recorded).toEqual([{ state: "done", canceled: 0 }]);
  });
  it("looks before calling an error a failure", async () => {
    for (const lost of [new Error("timeout"), no(500, "UNKNOWN"), no(400, "ALREADY_PROCESSED_PAYMENT")]) {
      const { db } = world(lost, paid("DONE"));
      expect(await charge(db, config, ours)).toBe("done");
    }
  });
  it("stays open while nobody can say", async () => {
    for (const answers of [[new Error("timeout"), new Error("timeout")], [no(500, "UNKNOWN"), paid("IN_PROGRESS")], [no(401, "UNAUTHORIZED_KEY"), no(401, "UNAUTHORIZED_KEY")], [no(429, "TOO_MANY"), paid("IN_PROGRESS")]]) {
      const { db, recorded } = world(...answers);
      expect(await charge(db, config, ours)).toBe("waiting");
      expect(recorded).toEqual([]);
    }
  });
  it("fails when the card is refused, or the payment belongs to something else", async () => {
    for (const answers of [[no(403, "REJECT_CARD_COMPANY"), paid("ABORTED")], [no(400, "INVALID_REQUEST"), paid("IN_PROGRESS")], [no(404, "NOT_FOUND_PAYMENT"), no(404, "NOT_FOUND_PAYMENT")], [no(400, "ALREADY_PROCESSED_PAYMENT"), paid("DONE", { orderId: "o2" })]]) {
      const { db, recorded } = world(...answers);
      expect(await charge(db, config, ours)).toBe("failed");
      expect(recorded).toEqual([{ state: "failed", canceled: 0 }]);
    }
  });
  it("finishes a payment that was begun and never confirmed", async () => {
    const { db, asked } = world(paid("IN_PROGRESS"), paid("DONE"));
    expect(await settle(db, config, ours, "confirming")).toBe("done");
    expect(asked).toEqual(["k1", "confirm"]);
  });
  it("counts a refund only when the money went back", async () => {
    const back = paid("CANCELED", { cancels: [{ cancelAmount: 22900 }] });
    expect(await refund(world(back).db, config, "o1", "")).toBe("refunded");
    expect(await refund(world(new Error("timeout"), back).db, config, "o1", "")).toBe("refunded");
    expect(await refund(world(no(400, "ALREADY_CANCELED_PAYMENT"), back).db, config, "o1", "")).toBe("refunded");
    expect(await refund(world(no(403, "NOT_CANCELABLE_PAYMENT"), paid("DONE")).db, config, "o1", "")).toBe("done");
    expect(await refund(world(new Error("timeout"), new Error("timeout")).db, config, "o1", "")).toBe("waiting");
  });
});
