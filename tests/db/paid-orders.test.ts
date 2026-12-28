import { createHash, randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { type Prices, priceOf } from "@/lib/prices";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

const KEY = "server-key";
describe("paying for printed books", () => {
  let db: PGlite;
  let book: string;
  const user = {} as Record<"maker" | "admin" | "other", string>;
  type Who = keyof typeof user;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const one = async <T>(who: Who | null, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  const shop = (set: string) => as("admin", `update shop_settings set ${set} where id returning *`);
  const buy = async (won: number, way = "card", quantity = 1, who: Who = "maker") => {
    const id = randomUUID();
    await db.query("insert into storage.objects (bucket_id, name) values ('orders', $1)", [`${user[who]}/${id}.pdf`]);
    await as(who, "select buy_book($1, $2, $3, '하린', '01012345678', '37554', '포항시', '', '', $1, $4, $5)", [id, book, quantity, way, won]);
    return id;
  };
  const order = async (id: string) => (await db.query<Record<string, unknown>>("select status, payment_way, price_won, paid_at is not null as paid, refunded_won from print_orders where id = $1", [id])).rows[0];
  const begin = (id: string, key: string, won: number, who: Who = "maker", server = KEY) => one<string>(who, "begin_payment($1, $2, $3, $4)", [server, id, key, won]);
  const record = (id: string, key: string, won: number, state = "done", canceled = 0, who: Who | null = null, server = KEY) =>
    one<boolean>(who, "record_payment($1, $2, $3, $4, $5, '카드', 'https://receipt.example/1', now(), $6)", [server, key, id, won, state, canceled]);
  const paid = async () => {
    const id = await buy(22900);
    await begin(id, `k-${id}`, 22900);
    await record(id, `k-${id}`, 22900);
    return id;
  };
  const status = (id: string, value: string) => as("admin", "update print_orders set status = $2 where id = $1", [id, value]);

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of ["maker", "admin", "other"] as const) user[who] = await addUser(db, `${who}@example.com`, { display_name: who });
    await db.query("insert into private.admins (user_id) values ($1)", [user.admin]);
    await db.query("insert into private.server_keys (hash) values ($1)", [createHash("sha256").update(KEY).digest("hex")]);
    const album = randomUUID();
    book = randomUUID();
    await as("maker", "insert into albums (id, title) values ($1, '앨범')", [album]);
    await as("maker", "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [book, album, { pageCount: 8, spreads: [] }]);
    await shop("book_won = 19900, shipping_won = 3000, bank_account = '은행 1', selling = true");
  });

  it("counts the same price as the screen does", async () => {
    const cases: [Prices, number, number][] = [
      [{ book_won: 19900, base_pages: 8, sheet_won: 1500, shipping_won: 3000, free_from_won: 50000 }, 8, 1],
      [{ book_won: 19900, base_pages: 8, sheet_won: 1500, shipping_won: 3000, free_from_won: 50000 }, 24, 2],
      [{ book_won: 10000, base_pages: 16, sheet_won: 700, shipping_won: 0, free_from_won: null }, 12, 3],
      [{ book_won: 10000, base_pages: 8, sheet_won: 700, shipping_won: 2500, free_from_won: 0 }, 12, 1],
    ];
    for (const [prices, pages, quantity] of cases) {
      await db.query("update shop_settings set book_won = $1, base_pages = $2, sheet_won = $3, shipping_won = $4, free_from_won = $5", [prices.book_won, prices.base_pages, prices.sheet_won, prices.shipping_won, prices.free_from_won]);
      await db.query("update books set document = jsonb_set(document, '{pageCount}', to_jsonb($2::int)) where id = $1", [book, pages]);
      const { total } = priceOf(prices, pages, quantity);
      expect((await order(await buy(total, "card", quantity))).price_won).toBe(total);
      await expect(buy(total - 1, "card", quantity)).rejects.toThrow("price changed");
    }
  });

  it("sells only when switched on, and only admins set prices", async () => {
    await expect(shop("book_won = null")).rejects.toThrow(/shop_selling_needs_price/);
    expect((await as("maker", "update shop_settings set book_won = 100 where id returning *")).rows).toEqual([]);
    await expect(buy(22900, "free")).rejects.toThrow("not selling");
    await shop("bank_account = ''");
    await expect(buy(22900, "transfer")).rejects.toThrow("not selling");
    await shop("selling = false");
    await expect(buy(22900)).rejects.toThrow("not selling");
    await expect(as(null, "select * from shop_settings")).rejects.toThrow(/permission denied/);
  });

  it("is paid once, for the right amount, and only on the word of our server", async () => {
    const id = await buy(22900);
    expect(await order(id)).toMatchObject({ status: "unpaid", paid: false });
    await expect(begin(id, "k1", 22900, "maker", "guess")).rejects.toThrow("not our server");
    await expect(record(id, "k1", 22900, "done", 0, "maker", "guess")).rejects.toThrow("not our server");
    expect(await begin(id, "k1", 100)).toBe("no");
    expect(await begin(id, "k1", 22900, "other")).toBe("no");
    expect(await record(id, "k1", 22900)).toBe(false); // never begun
    expect(await begin(id, "k1", 22900)).toBe("go");
    expect(await begin(id, "k1", 22900)).toBe("go"); // the page was reloaded
    expect(await begin(id, "k2", 22900)).toBe("busy");
    // While the answer is on its way nothing can change under it.
    expect(await one("maker", "cancel_order($1)", [id])).toBe(false);
    expect(await one("admin", "mark_paid($1)", [id])).toBe(false);
    await expect(status(id, "canceled")).rejects.toThrow("payment in progress");
    await expect(record(id, "k1", 100)).rejects.toThrow("other amount");
    expect(await record(id, "k1", 22900)).toBe(true);
    expect(await order(id)).toEqual({ status: "requested", payment_way: "card", price_won: 22900, paid: true, refunded_won: 0 });
    expect(await record(id, "k1", 22900)).toBe(true); // the same message again
    await record(id, "k1", 22900, "failed"); // a late one
    expect(await order(id)).toMatchObject({ status: "requested", paid: true });
    expect(await begin(id, "k2", 22900)).toBe("done");
    expect(await one("maker", "cancel_order($1)", [id])).toBe(false);
    expect((await as("admin", "select what, detail, actor_name from print_order_events order by id")).rows).toEqual([
      { what: "status", detail: "unpaid", actor_name: "maker" }, { what: "paid", detail: "card", actor_name: null }, { what: "status", detail: "requested", actor_name: null },
    ]);
  });

  it("can be paid again after a refused card", async () => {
    const id = await buy(22900);
    await begin(id, "k1", 22900);
    await record(id, "k1", 22900, "failed");
    expect(await begin(id, "k1", 22900)).toBe("no");
    expect(await begin(id, "k2", 22900)).toBe("go");
    await record(id, "k2", 22900);
    expect(await order(id)).toMatchObject({ paid: true });
  });

  it("is not made before it is paid, and its price stays", async () => {
    const id = await buy(22900, "transfer");
    for (const next of ["requested", "confirmed", "printing"]) await expect(status(id, next)).rejects.toThrow("not paid");
    await expect(as("admin", "update print_orders set price_won = 1 where id = $1", [id])).rejects.toThrow("price is fixed");
    await expect(as("admin", "update print_orders set paid_at = now() where id = $1", [id])).rejects.toThrow(/permission denied/);
    await expect(one("maker", "mark_paid($1)", [id])).rejects.toThrow("not for you");
    expect(await one("admin", "mark_paid($1)", [id])).toBe(true);
    expect(await one("admin", "mark_paid($1)", [id])).toBe(false);
    expect(await order(id)).toMatchObject({ status: "requested", paid: true });
    await status(id, "printing");
    await expect(status(id, "canceled")).rejects.toThrow("refund first");
    await expect(status(id, "unpaid")).rejects.toThrow("not paid");
  });

  it("gives money back before it is canceled", async () => {
    const id = await paid();
    expect(await one("other", "begin_refund($1)", [id])).toBeNull();
    const refund = await one<{ amount: number; payment_key: string }>("maker", "begin_refund($1)", [id]);
    expect(refund).toMatchObject({ amount: 22900, payment_key: `k-${id}` });
    expect(await one("maker", "begin_refund($1)", [id])).toEqual(refund); // after a lost answer
    await expect(status(id, "printing")).rejects.toThrow("payment in progress");
    await record(id, `k-${id}`, 22900, "done", 22900);
    expect(await order(id)).toMatchObject({ status: "canceled", refunded_won: 22900 });
    await record(id, `k-${id}`, 22900); // an old message does not undo it
    expect(await order(id)).toMatchObject({ status: "canceled", refunded_won: 22900 });
    await expect(status(id, "requested")).rejects.toThrow("already canceled");
    expect(await begin(id, "again", 22900)).toBe("no");

    const later = await paid();
    await record(later, `k-${later}`, 22900, "done", 1000); // a part, given back in the company's own screen
    expect(await order(later)).toMatchObject({ status: "requested", refunded_won: 1000 });
    await status(later, "confirmed");
    expect(await one("maker", "begin_refund($1)", [later])).toBeNull();
    expect(await one("maker", "ask_to_cancel($1, '날짜가 바뀌었어요')", [later])).toBe(true);
    expect(await one("admin", "begin_refund($1)", [later])).toMatchObject({ amount: 22900 });

    const transfer = await buy(22900, "transfer");
    expect(await one("maker", "ask_to_cancel($1, '')", [transfer])).toBe(false);
    await one("admin", "mark_paid($1)", [transfer]);
    expect(await one("admin", "begin_refund($1)", [transfer])).toBeNull();
    expect(await one("admin", "mark_refunded($1)", [transfer])).toBe(true);
    expect(await order(transfer)).toMatchObject({ status: "canceled", refunded_won: 22900 });
  });

  it("shows payments to their owner and admins, events to admins, and lets nobody write them", async () => {
    await paid();
    const count = async (who: Who, table: string) => (await as(who, `select * from ${table}`)).rows.length;
    expect([await count("maker", "print_payments"), await count("admin", "print_payments"), await count("other", "print_payments")]).toEqual([1, 1, 0]);
    expect([await count("maker", "print_order_events"), await count("admin", "print_order_events")]).toEqual([0, 3]);
    for (const table of ["print_payments", "print_order_events"]) await expect(as("admin", `delete from ${table}`)).rejects.toThrow(/permission denied/);
    await expect(as("admin", "select * from private.server_keys")).rejects.toThrow(/permission denied/);
    await expect(as(null, "select begin_payment('x', $1, 'k', 1)", [randomUUID()])).rejects.toThrow(/permission denied/);
  });

  it("does not count paid orders as waiting, and a request without a price can be paid later", async () => {
    for (let i = 0; i < 5; i++) await paid();
    for (let i = 0; i < 5; i++) await buy(22900);
    await expect(buy(22900)).rejects.toThrow("too many open orders");
    await db.exec("update print_orders set status = 'canceled' where paid_at is null");
    const id = randomUUID();
    await db.query("insert into storage.objects (bucket_id, name) values ('orders', $1)", [`${user.maker}/${id}.pdf`]);
    await as("maker", "select place_order($1, $2, 1, '하린', '01012345678', '37554', '포항시', '', '', $1)", [id, book]);
    expect(await begin(id, "q", 5000)).toBe("no");
    await as("admin", "update print_orders set status = 'confirmed', price_won = 5000 where id = $1", [id]);
    expect(await begin(id, "q", 5000)).toBe("go");
    await record(id, "q", 5000);
    expect(await order(id)).toMatchObject({ status: "confirmed", payment_way: "card", paid: true });
  });

  it("can be taken back", async () => {
    const before = await migrate("20261229000000");
    const shape = "select table_name || '.' || column_name as v from information_schema.columns where table_schema in ('public', 'private') union all select oid::regprocedure || md5(prosrc) from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) order by 1";
    await paid();
    await db.exec(rollbackSql("20270101040000_answers"));
    await db.exec(rollbackSql("20270101030000_memory_photos"));
    await db.exec(rollbackSql("20270101020000_empty_frames"));
    await db.exec(rollbackSql("20270101010000_album_news"));
    await db.exec(rollbackSql("20270101000000_consent"));
    await db.exec(rollbackSql("20261231000000_people"));
    await db.exec(rollbackSql("20261230000000_paid_orders"));
    expect((await db.query(shape)).rows).toEqual((await before.query(shape)).rows);
    await before.close();
  });
});
