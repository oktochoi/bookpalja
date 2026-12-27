import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("memories and photos access", () => {
  let db: PGlite;
  let album: string;
  let otherAlbum: string;
  const people = ["owner", "member", "pending", "outsider"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) =>
    queryAs<T>(db, who && { sub: user[who] }, sql, params);

  const addAsset = async (who: Who, { ready = true, to = album } = {}) => {
    const id = randomUUID();
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 40, 30, 100)", [id, to]);
    await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${id}/thumb.webp`]);
    if (ready) await as(who, "update assets set status = 'ready' where id = $1", [id]);
    return id;
  };
  const addMemory = async (who: Who, assets: string[], caption = "글", to = album) => {
    const id = randomUUID();
    await as(who, "select create_memory($1, $2, $3, '2026-12-18', $4)", [id, to, caption, assets]);
    return id;
  };
  const files = async (who: Who, asset: string) =>
    (await as(who, "select name from storage.objects where name like $1", [`${asset}/%`])).rows.length;

  beforeAll(async () => {
    db = await openLocalDb();
    for (const name of people) user[name] = await addUser(db, `${name}@example.com`, { display_name: name });
    const create = async (who: Who) => (await as<{ id: string }>(who, "insert into albums (title) values ('a') returning id")).rows[0].id;
    album = await create("owner");
    otherAlbum = await create("outsider");
    for (const [who, status] of [["member", "approved"], ["pending", "pending"]] as const) {
      await db.query("insert into album_members (album_id, user_id, status) values ($1, $2, $3)", [album, user[who], status]);
    }
  });

  it("keeps a new memory and its files to the author, even from the album owner", async () => {
    const assets = [await addAsset("member"), await addAsset("member")];
    const memory = await addMemory("member", assets);
    const { rows } = await as<{ author_name: string; photos: { id: string }[]; visibility: string }>("member", "select * from memory_feed where id = $1", [memory]);
    expect(rows[0]).toMatchObject({ author_name: "member", visibility: "private" });
    expect(rows[0].photos.map((p) => p.id)).toEqual(assets); // in the chosen order
    expect(await files("member", assets[0])).toBe(1);
    for (const who of ["owner", "pending", "outsider"] as const) {
      expect((await as(who, "select * from memory_feed where id = $1", [memory])).rows, who).toEqual([]);
      expect((await as(who, "select * from memory_assets")).rows, who).toEqual([]);
      expect((await as(who, "select * from assets where id = $1", [assets[0]])).rows, who).toEqual([]);
      expect(await files(who, assets[0]), who).toBe(0);
    }

    await db.query("update memories set visibility = 'members' where id = $1", [memory]);
    expect(await files("owner", assets[0])).toBe(1);
    expect(await files("pending", assets[0])).toBe(0);
    expect(await files("outsider", assets[0])).toBe(0);
    // Seeing is not owning.
    expect((await as("owner", "update memories set caption = 'x' where id = $1", [memory])).affectedRows).toBe(0);
    expect((await as("owner", "delete from memories where id = $1", [memory])).affectedRows).toBe(0);
    expect((await as("owner", "delete from storage.objects where name like $1", [`${assets[0]}/%`])).affectedRows).toBe(0);

    await db.query("update album_members set status = 'revoked' where user_id = $1", [user.member]);
    expect(await files("member", assets[0])).toBe(0);
    await db.query("update album_members set status = 'approved' where user_id = $1", [user.member]);
  });

  it("shuts out visitors who are not signed in", async () => {
    for (const table of ["memories", "assets", "memory_assets", "memory_feed"]) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow("permission denied");
    }
    await expect(as(null, "select create_memory($1, $2, 'x', null, '{}')", [randomUUID(), album])).rejects.toThrow("permission denied");
    expect((await as(null, "select * from storage.objects")).rows).toEqual([]);
  });

  it("accepts only finished photos of your own from the same album", async () => {
    const attempts: [Who, string[]][] = [
      ["owner", [await addAsset("member")]],
      ["owner", [await addAsset("owner", { ready: false })]],
      ["outsider", [await addAsset("outsider", { to: otherAlbum })]],
      ["pending", []],
      ["owner", [randomUUID()]],
    ];
    for (const [who, assets] of attempts) await expect(addMemory(who, assets), who).rejects.toThrow(/not available|not a member/);
    const mine = await addAsset("owner");
    await expect(addMemory("owner", [mine, mine])).rejects.toThrow("not available");
    await addMemory("owner", [mine]);
    await expect(addMemory("owner", [mine])).rejects.toThrow("duplicate key");
    // The refused attempts left nothing behind.
    expect((await db.query("select 1 from memories where author_id = $1", [user.owner])).rows).toHaveLength(1);
  });

  it("needs a photo or some words, and at most ten photos", async () => {
    await expect(addMemory("owner", [], " \n ")).rejects.toThrow("empty memory");
    await expect(addMemory("owner", null as never, "")).rejects.toThrow("photo list missing");
    await expect(addMemory("owner", Array.from({ length: 11 }, () => randomUUID()))).rejects.toThrow("too many");
    await expect(addMemory("owner", [], "가".repeat(1001))).rejects.toThrow("check constraint");
    const words = await addMemory("owner", [], "글만");
    await expect(as("owner", "update memories set caption = '' where id = $1", [words])).rejects.toThrow("empty memory");
  });

  it("counts revisions so that a stale edit changes nothing", async () => {
    const id = await addMemory("owner", [], "처음");
    const edit = (revision: number, caption: string) =>
      as("owner", "update memories set caption = $2 where id = $1 and revision = $3", [id, caption, revision]).then((r) => r.affectedRows);
    expect(await edit(1, "둘째")).toBe(1);
    expect(await edit(1, "늦은 수정")).toBe(0);
    expect((await as("owner", "select caption, revision from memories where id = $1", [id])).rows).toEqual([{ caption: "둘째", revision: 2 }]);
  });

  it("blocks changing who wrote it, who sees it, and files of a saved memory", async () => {
    const asset = await addAsset("owner");
    const id = await addMemory("owner", [asset]);
    for (const change of ["author_id = author_id", "visibility = 'members'", "album_id = album_id", "revision = 9"]) {
      await expect(as("owner", `update memories set ${change}`)).rejects.toThrow("permission denied");
    }
    await expect(as("owner", "insert into memory_assets values ($1, $2, $3, 5)", [id, asset, album])).rejects.toThrow("permission denied");
    expect((await as("owner", "delete from storage.objects where name like $1", [`${asset}/%`])).affectedRows).toBe(0);
    await expect(as("owner", "delete from assets where id = $1", [asset])).rejects.toThrow("foreign key");

    // Deleting the memory frees the photo, which can then be cleaned up.
    expect((await as("owner", "delete from memories where id = $1", [id])).affectedRows).toBe(1);
    expect((await as("owner", "delete from storage.objects where name like $1", [`${asset}/%`])).affectedRows).toBe(1);
    expect((await as("owner", "delete from assets where id = $1", [asset])).affectedRows).toBe(1);
  });

  it("refuses stray file names", async () => {
    const id = await addAsset("owner", { ready: false });
    const put = (who: Who, name: string) => as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [name]);
    await put("owner", `${id}/view.webp`);
    for (const name of [`${id}/evil.svg`, `${id}/a/print.jpg`, `${id}/print.jpg/x`, "x", `${randomUUID()}/print.jpg`]) {
      await expect(put("owner", name), name).rejects.toThrow("row-level security");
    }
    await expect(put("member", `${id}/print.jpg`)).rejects.toThrow("row-level security");
    await as("owner", "update assets set status = 'ready' where id = $1", [id]);
    await expect(put("owner", `${id}/print.jpg`)).rejects.toThrow("row-level security"); // finished uploads are closed
  });
});
