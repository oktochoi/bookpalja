import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("print orders", () => {
  let db: PGlite;
  let book: string;
  const user = {} as Record<"maker" | "admin" | "other", string>;
  type Who = keyof typeof user;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = [], anonymous = false) =>
    queryAs<T>(db, who && { sub: user[who], is_anonymous: anonymous }, sql, params);

  const addFile = (who: Who, name: string, anonymous = false) => as(who, "insert into storage.objects (bucket_id, name) values ('orders', $1)", [name], anonymous);
  const place = (who: Who, id: string, target = book, quantity = 1, phone = "01012345678", anonymous = false) =>
    as(who, "select place_order($1, $2, $3, '하린', $4, '37554', '포항시', '', '', $1)", [id, target, quantity, phone], anonymous);
  const order = async () => {
    const id = randomUUID();
    await addFile("maker", `${user.maker}/${id}.pdf`);
    await place("maker", id);
    return id;
  };

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of ["maker", "admin", "other"] as const) user[who] = await addUser(db, `${who}@example.com`, { display_name: who });
    await db.query("insert into private.admins (user_id) values ($1)", [user.admin]);
    const album = randomUUID();
    book = randomUUID();
    await as("maker", "insert into albums (id, title) values ($1, '앨범')", [album]);
    await as("maker", "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [book, album, { pageCount: 8, spreads: [] }]);
  });

  it("takes title and pages from the book and keeps them after it is gone", async () => {
    const id = await order();
    await as("maker", "delete from books where id = $1", [book]);
    const { rows } = await as("maker", "select book_id, book_title, page_count, orderer_name, status from print_orders where id = $1", [id]);
    expect(rows).toEqual([{ book_id: null, book_title: "우리 책", page_count: 8, orderer_name: "maker", status: "requested" }]);
  });

  it("needs a print file, an own book, an account and sensible answers", async () => {
    const id = randomUUID();
    await expect(place("maker", id)).rejects.toThrow("print file missing");
    await expect(addFile("other", `${user.maker}/${id}.pdf`)).rejects.toThrow(/row-level security/);
    await expect(addFile("maker", `${user.maker}/x/${id}.pdf`)).rejects.toThrow(/row-level security/);
    await expect(addFile("maker", `${user.maker}/${id}.pdf`, true)).rejects.toThrow(/row-level security/);
    await addFile("maker", `${user.maker}/${id}.pdf`);
    await expect(place("other", id)).rejects.toThrow("not your book");
    await expect(place("maker", id, book, 1, "01012345678", true)).rejects.toThrow("an account is needed");
    await expect(place("maker", id, book, 0)).rejects.toThrow(/check constraint/);
    await expect(place("maker", id, book, 1, "010-12")).rejects.toThrow(/check constraint/);
    await expect(as(null, "select place_order($1, $2, 1, 'a', '01012345678', '37554', 'a', '', '', $1)", [id, book])).rejects.toThrow(/permission denied/);
    await expect(as("maker", "insert into print_orders (id) values ($1)", [id])).rejects.toThrow(/permission denied/);
    await place("maker", id);
    await expect(place("maker", id)).rejects.toThrow(/duplicate key/);
  });

  it("allows five orders waiting at once", async () => {
    for (let i = 0; i < 5; i++) await order();
    await expect(order()).rejects.toThrow("too many open orders");
  });

  it("is seen by its orderer and admins only; the file by admins, and never unrecorded", async () => {
    const id = await order();
    const seen = async (who: Who) => [
      (await as(who, "select id from print_orders where id = $1", [id])).rows.length,
      (await as(who, "select id from storage.objects where bucket_id = 'orders'")).rows.length,
    ];
    expect(await seen("maker")).toEqual([1, 0]);
    expect(await seen("admin")).toEqual([1, 0]);
    for (const who of ["maker", "other"] as const) await expect(as(who, "select open_print_file($1)", [id])).rejects.toThrow("not for you");
    await expect(as(null, "select open_print_file($1)", [id])).rejects.toThrow(/permission denied/);
    expect((await as("admin", "select open_print_file($1) as path", [id])).rows).toEqual([{ path: `${user.maker}/${id}.pdf` }]);
    expect(await seen("admin")).toEqual([1, 1]);
    expect(await seen("maker")).toEqual([1, 0]);
    const log = "select order_id, opened_by, opener_name from print_file_opens";
    expect((await as("admin", log)).rows).toEqual([{ order_id: id, opened_by: user.admin, opener_name: "admin" }]);
    expect((await as("maker", log)).rows).toEqual([]);
    await expect(as("admin", "delete from print_file_opens")).rejects.toThrow(/permission denied/);
    // Only for the file that was asked for, and only for a moment.
    const second = await order();
    expect(await seen("admin")).toEqual([1, 1]);
    await db.query("update print_file_opens set opened_at = now() - interval '2 minutes'");
    expect(await seen("admin")).toEqual([1, 0]);
    // Nobody makes a canceled book, so nobody needs its file.
    await as("maker", "select cancel_order($1)", [second]);
    await expect(as("admin", "select open_print_file($1)", [second])).rejects.toThrow("not for you");
    expect(await seen("other")).toEqual([0, 0]);
    await expect(as(null, "select id from print_orders")).rejects.toThrow(/permission denied/);
    // The file cannot be swapped once the order stands.
    expect((await as("maker", "delete from storage.objects where bucket_id = 'orders' returning id")).rows).toEqual([]);
    // Being an admin does not open albums.
    expect((await as("admin", "select id from albums")).rows).toEqual([]);
    expect((await as("admin", "select id from books")).rows).toEqual([]);
  });

  it("is handled by admins; its orderer may only cancel, and only in time", async () => {
    const id = await order();
    const set = (who: Who, status: string) => as(who, "update print_orders set status = $2, price_won = 100 where id = $1 returning id", [id, status]);
    const cancel = async (who: Who) => (await as<{ v: boolean }>(who, "select cancel_order($1) as v", [id])).rows[0].v;
    expect((await set("maker", "delivered")).rows).toEqual([]);
    await expect(as("admin", "update print_orders set address = 'x' where id = $1", [id])).rejects.toThrow(/permission denied/);
    expect(await cancel("other")).toBe(false);
    expect((await set("admin", "confirmed")).rows).toHaveLength(1);
    expect(await cancel("maker")).toBe(false);
    await set("admin", "requested");
    expect(await cancel("maker")).toBe(true);
  });

  it("does not let anyone make themselves an admin", async () => {
    const admin = async (who: Who) => (await as<{ v: boolean }>(who, "select am_i_admin() as v")).rows[0].v;
    expect([await admin("admin"), await admin("maker")]).toEqual([true, false]);
    await expect(as("maker", "insert into private.admins (user_id) values ($1)", [user.maker])).rejects.toThrow(/permission denied/);
    await expect(as("maker", "select * from private.admins")).rejects.toThrow(/permission denied/);
  });

  it("renames a book without making a new version of its pages", async () => {
    const change = async (sql: string) => (await as<{ revision: number }>("maker", `update books set ${sql} where id = $1 returning revision`, [book])).rows;
    expect(await change("title = '새 이름'")).toEqual([{ revision: 1 }]);
    // Pages change through change_book only.
    await expect(change(`document = '{"pageCount": 4}'`)).rejects.toThrow("permission denied");
    expect((await as("other", "update books set title = 'x' where id = $1 returning id", [book])).rows).toEqual([]);
  });
});
