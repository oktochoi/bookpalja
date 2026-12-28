import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("news about people, and closing an account", () => {
  let db: PGlite;
  const people = ["owner", "guest", "friend", "stranger"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []) => queryAs<T>(db, { sub: user[who] }, sql, params);
  const one = async <T>(who: Who, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int n from ${sql}`, params)).rows[0].n;
  const newAlbum = async (who: Who) => (await as<{ id: string }>(who, "insert into albums (title) values ('여름') returning id")).rows[0].id;
  const ask = async (who: Who, album: string, host: Who = "owner") => as(who, "select join_album($1)", [await one(host, "create_invite($1)", [album])]);
  const befriend = async (who: Who, album: string, host: Who = "owner") => {
    await ask(who, album, host);
    await one(host, "decide_member($1, $2, 'approved')", [album, user[who]]);
  };
  const photo = async (who: Who, album: string, memory = true) => {
    const id = randomUUID();
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [id, album]);
    for (const size of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${id}/${size}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [id]);
    if (memory) await as(who, "select create_memory($1, $2, '글', null, $3, 'members', true, true)", [randomUUID(), album, [id]]);
    return id;
  };
  const clear = (who: Who, ids: string[]) => as(who, "delete from storage.objects where bucket_id = 'photos' and split_part(name, '/', 1) = any ($1)", [ids]);

  beforeEach(async () => {
    db = await openLocalDb();
    for (const name of people) user[name] = await addUser(db, name === "guest" ? null : `${name}@example.com`, { display_name: name });
  });

  it("tells the owner of a request, and everyone of an answer, on their own channels", async () => {
    const album = await newAlbum("owner");
    await befriend("friend", album);
    const heard = async () => {
      const { rows } = await db.query<{ topic: string; payload: object }>("select topic, payload from realtime.messages where event = 'albums' order by topic");
      await db.exec("delete from realtime.messages");
      expect(rows.every(({ payload }) => JSON.stringify(payload) === "{}")).toBe(true);
      return rows.map(({ topic }) => people.find((name) => topic === `person:${user[name]}`)).sort();
    };
    await heard();
    await ask("guest", album);
    expect(await heard()).toEqual(["guest", "owner"]);
    await one("owner", "decide_member($1, $2, 'approved')", [album, user.guest]);
    expect(await heard()).toEqual(["friend", "guest", "owner"]);
    await one("guest", "leave_album($1)", [album]);
    expect(await heard()).toEqual(["friend", "guest", "owner"]);

    const listens = (who: Who, topic: string) => db.transaction(async (tx) => {
      await tx.query("insert into realtime.messages (topic, extension) values ($1, 'broadcast')", [topic]);
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [JSON.stringify({ sub: user[who] }), topic]);
      await tx.exec("set local role authenticated");
      return (await tx.query("select id from realtime.messages")).rows.length > 0;
    });
    expect(await listens("friend", `person:${user.friend}`)).toBe(true);
    expect(await listens("stranger", `person:${user.friend}`)).toBe(false);
  });

  it("takes away what is theirs and leaves the friends their album", async () => {
    const shared = await newAlbum("owner");
    const alone = await newAlbum("owner");
    await befriend("guest", shared); // first, but without an account
    await befriend("friend", shared);
    const mine = await photo("owner", shared);
    const cover = await photo("owner", shared, false);
    await as("owner", "select set_album_cover($1, 'photo', null, $2)", [shared, [cover]]);
    const theirs = await photo("friend", shared);
    const book = randomUUID();
    await as("owner", "insert into books (id, album_id, title, document) values ($1, $2, '책', $3)", [book, shared, { pageCount: 8, spreads: [] }]);
    // Someone who left before; their photo goes with an album nobody else is in.
    await befriend("stranger", alone);
    const left = await photo("stranger", alone);
    await one("stranger", "leave_album($1)", [alone]);

    await expect(as("owner", "select delete_account()")).rejects.toThrow("files left");
    const files = await one<string[]>("owner", "close_account()");
    expect([...files].sort()).toEqual([mine, cover, left].sort());
    expect((await clear("friend", files)).affectedRows).toBe(0);
    expect((await clear("owner", [...files, theirs])).affectedRows).toBe(9);
    expect(await one("owner", "close_account()")).toEqual([]);
    await as("owner", "select delete_account()");

    expect(await count("auth.users where id = $1", [user.owner])).toBe(0);
    expect(await count("albums")).toBe(1);
    expect((await db.query("select owner_id, cover_style from albums")).rows).toEqual([{ owner_id: user.friend, cover_style: "classic" }]);
    expect((await db.query("select role from album_members where user_id = $1", [user.friend])).rows).toEqual([{ role: "owner" }]);
    expect((await db.query("select creator_id from books")).rows).toEqual([{ creator_id: user.friend }]);
    expect((await db.query("select id from assets")).rows).toEqual([{ id: theirs }]);
    expect(await count("private.discarded_photos")).toBe(0);
    expect(await one("friend", "create_invite($1)", [shared])).toHaveLength(8);
    // Without anyone with an account, a guest looks after it.
    const files2 = await one<string[]>("friend", "close_account()");
    await clear("friend", files2);
    await as("friend", "select delete_account()");
    expect((await db.query("select owner_id from albums")).rows).toEqual([{ owner_id: user.guest }]);
  });

  it("waits for open orders and keeps finished ones", async () => {
    const album = await newAlbum("owner");
    const book = randomUUID();
    await as("owner", "insert into books (id, album_id, title, document) values ($1, $2, '책', $3)", [book, album, { pageCount: 8, spreads: [] }]);
    await db.query("insert into storage.objects (bucket_id, name) values ('orders', $1)", [`${user.owner}/${book}.pdf`]);
    await as("owner", "select place_order($1, $1, 1, '하린', '01012345678', '37554', '포항시', '', '', $1)", [book]);
    await expect(as("owner", "select close_account()")).rejects.toThrow("open orders");
    expect(await count("albums")).toBe(1);
    await db.exec("update print_orders set status = 'delivered'");
    await as("owner", "select delete_account()");
    expect((await db.query("select orderer_id, orderer_name from print_orders")).rows).toEqual([{ orderer_id: null, orderer_name: "owner" }]);
    await expect(queryAs(db, null, "select delete_account()")).rejects.toThrow("permission denied");
  });

  it("can be taken back", async () => {
    const before = await migrate("20261230000000");
    const shape = "select table_name || '.' || column_name as v from information_schema.columns where table_schema in ('public', 'private') union all select oid::regprocedure || md5(prosrc) from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) union all select tablename || policyname from pg_policies order by 1";
    await db.exec(rollbackSql("20270101040000_answers"));
    await db.exec(rollbackSql("20270101030000_memory_photos"));
    await db.exec(rollbackSql("20270101020000_empty_frames"));
    await db.exec(rollbackSql("20270101010000_album_news"));
    await db.exec(rollbackSql("20270101000000_consent"));
    await db.exec(rollbackSql("20261231000000_people"));
    expect((await db.query(shape)).rows).toEqual((await before.query(shape)).rows);
    await before.close();
  });
});
