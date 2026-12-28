import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("changing the photos of a memory", () => {
  let db: PGlite;
  let album: string;
  let owner: string;
  let friend: string;
  const as = <T = Record<string, unknown>>(who: string | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who === null ? null : { sub: who }, sql, params);
  const one = async <T>(who: string | null, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  async function photo(who: string, ready = true, into = album) {
    const id = randomUUID();
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [id, into]);
    if (!ready) return id;
    for (const name of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${id}/${name}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [id]);
    return id;
  }
  async function memory(who: string, photos: string[]) {
    const id = randomUUID();
    await as(who, "select create_memory($1, $2, '글', null, $3, 'members', true, true, true)", [id, album, photos]);
    return { id, seen: await one<number>(who, "(select revision from memories where id = $1)", [id]) };
  }
  const change = (who: string | null, id: string, seen: number, photos: string[] | null, caption = "글") =>
    one<number | null>(who, "change_memory($1, $2, $3, $4, null, 'members', true, false)", [id, seen, photos, caption]);
  const inside = async (id: string) => (await db.query<{ asset_id: string }>("select asset_id from memory_assets where memory_id = $1 order by position", [id])).rows.map((row) => row.asset_id);

  beforeEach(async () => {
    db = await openLocalDb();
    [owner, friend] = [await addUser(db, "owner@example.com"), await addUser(db, "friend@example.com")];
    album = (await as<{ id: string }>(owner, "insert into albums (title) values ('여름') returning id")).rows[0].id;
    await as(friend, "select join_album($1, false, false)", [await one(owner, "create_invite($1)", [album])]);
    await one(owner, "decide_member($1, $2, 'approved')", [album, friend]);
  });

  it("takes photos out, adds others and keeps their order, all at once", async () => {
    const [a, b, c] = [await photo(owner), await photo(owner), await photo(owner)];
    const { id, seen } = await memory(owner, [a, b]);
    const next = await change(owner, id, seen, [c, b], "새 글");
    expect(next).toBeGreaterThan(seen);
    expect(await inside(id)).toEqual([c, b]);
    // A permission that was not mentioned stays.
    expect((await db.query("select caption, print_consent, gift_consent from memories where id = $1", [id])).rows).toEqual([{ caption: "새 글", print_consent: false, gift_consent: true }]);
    // An edit that began before that one changes nothing.
    expect(await change(owner, id, seen, [a], "늦은 글")).toBeNull();
    expect(await inside(id)).toEqual([c, b]);
  });

  it("refuses other people, photos that are not one's own and a memory of nothing", async () => {
    const [a, theirs, unfinished] = [await photo(owner), await photo(friend), await photo(owner, false)];
    const { id, seen } = await memory(owner, [a]);
    const used = await photo(owner);
    await memory(owner, [used]);
    await expect(change(friend, id, seen, [theirs])).rejects.toThrow("not your memory");
    await expect(change(null, id, seen, [a])).rejects.toThrow("permission denied");
    for (const list of [[theirs], [unfinished], [used], [a, a], null, Array.from({ length: 11 }, () => randomUUID())]) await expect(change(owner, id, seen, list)).rejects.toThrow(/photo/);
    await expect(change(owner, id, seen, [], "")).rejects.toThrow();
    expect(await inside(id)).toEqual([a]);
  });

  it("can be taken back and put on again", async () => {
    await db.exec(rollbackSql("20270101030000_memory_photos"));
    await expect(change(owner, randomUUID(), 1, [])).rejects.toThrow("does not exist");
    await db.exec(readFileSync("supabase/migrations/20270101030000_memory_photos.sql", "utf8"));
    const { id, seen } = await memory(owner, [await photo(owner)]);
    expect(await change(owner, id, seen, [], "글만")).toBeGreaterThan(seen);
  });
});
