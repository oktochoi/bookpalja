import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("news of memories", () => {
  let db: PGlite;
  let album: string;
  const people = ["owner", "friend", "asking", "stranger"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []) => queryAs<T>(db, { sub: user[who] }, sql, params);
  const write = async (who: Who, visibility = "members") => {
    const id = randomUUID();
    // The clock of this database counts milliseconds; one written in the same one as a look is not new.
    await new Promise((resolve) => setTimeout(resolve, 3));
    await as(who, "select create_memory($1, $2, '글', null, '{}', $3, $4, false)", [id, album, visibility, visibility === "members"]);
    return id;
  };
  const heard = async () => {
    const { rows } = await db.query<{ topic: string; payload: object }>("select topic, payload from realtime.messages where event = 'albums'");
    await db.exec("delete from realtime.messages");
    expect(rows.every(({ payload }) => JSON.stringify(payload) === "{}")).toBe(true);
    return rows.map(({ topic }) => people.find((name) => topic === `person:${user[name]}`)).sort();
  };
  const news = async (who: Who) => (await as<{ v: object }>(who, "select album_news() as v")).rows[0].v;

  beforeEach(async () => {
    db = await openLocalDb();
    for (const name of people) user[name] = await addUser(db, `${name}@example.com`, { display_name: name });
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('여름') returning id")).rows[0].id;
    const link = (await as<{ v: string }>("owner", "select create_invite($1) as v", [album])).rows[0].v;
    await write("owner"); // before anyone came
    for (const who of ["friend", "asking"] as const) await as(who, "select join_album($1)", [link]);
    await as("owner", "select decide_member($1, $2, 'approved')", [album, user.friend]);
    await heard();
  });

  it("tells the others in the album, once, and nobody else", async () => {
    const id = await write("friend");
    expect(await heard()).toEqual(["owner"]);
    await as("friend", "update memories set caption = '고침' where id = $1", [id]);
    expect(await heard()).toEqual(["owner"]);
    await as("friend", "update memories set visibility = 'private', digital_consent = false where id = $1", [id]);
    expect(await heard()).toEqual(["owner"]);
    await as("friend", "update memories set caption = '나만' where id = $1", [id]);
    await as("friend", "delete from memories where id = $1", [id]);
    await write("friend", "private");
    expect(await heard()).toEqual([]);
    await write("friend");
    await write("friend");
    await heard();
    await as("friend", "delete from memories where album_id = $1", [album]);
    expect(await heard()).toEqual(["owner"]);
  });

  it("counts what others added since the last look", async () => {
    expect(await news("friend")).toEqual([]); // what was there when they came is not news
    await write("owner");
    await write("owner");
    await write("owner", "private");
    await write("friend");
    expect(await news("friend")).toEqual([{ album_id: album, fresh: 2 }]);
    expect(await news("owner")).toEqual([{ album_id: album, fresh: 1 }]);
    expect(await news("asking")).toEqual([]);
    await as("friend", "select see_album($1)", [album]);
    expect(await news("friend")).toEqual([]);
    await write("owner");
    expect(await news("friend")).toEqual([{ album_id: album, fresh: 1 }]);
    for (const who of ["asking", "stranger"] as const) await expect(as(who, "select see_album($1)", [album])).rejects.toThrow("not in this album");
    await expect(as("owner", "select * from private.album_visits")).rejects.toThrow("permission denied");
    await as("owner", "select decide_member($1, $2, 'revoked')", [album, user.friend]);
    expect(await news("friend")).toEqual([]);
  });

  it("can be taken back", async () => {
    const before = await migrate("20270101000000");
    const shape = "select table_name || '.' || column_name as v from information_schema.columns where table_schema in ('public', 'private') union all select oid::regprocedure || md5(prosrc) from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) union all select tgname::text from pg_trigger where not tgisinternal order by 1";
    await db.exec(rollbackSql("20270101040000_answers"));
    await db.exec(rollbackSql("20270101030000_memory_photos"));
    await db.exec(rollbackSql("20270101020000_empty_frames"));
    await db.exec(rollbackSql("20270101010000_album_news"));
    expect((await db.query(shape)).rows).toEqual((await before.query(shape)).rows);
    await before.close();
  });
});
