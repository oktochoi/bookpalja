import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

const LAYOUT = { title: "bottom", align: "center", photo: "circle" };

describe("album covers", () => {
  let db: PGlite;
  let album: string;
  const user: Record<"owner" | "member" | "pending" | "revoked" | "outsider", string> = {} as never;
  type Who = keyof typeof user;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const newAlbum = async (who: Who = "owner") => (await as<{ id: string }>(who, "insert into albums (title) values ('우리') returning id")).rows[0].id;
  async function photo(who: Who = "owner", target = album, ready = true) {
    const id = randomUUID();
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [id, target]);
    for (const size of ["view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${id}/${size}`]);
    if (ready) await as(who, "update assets set status = 'ready' where id = $1", [id]);
    return id;
  }
  const dress = (who: Who | null, style: string, photos: string[] | null, layout: object | null = null, target = album) =>
    as(who, "select set_album_cover($1, $2, $3::jsonb, $4)", [target, style, layout && JSON.stringify(layout), photos]);

  beforeAll(async () => {
    db = await openLocalDb();
    for (const name of ["owner", "member", "pending", "revoked", "outsider"] as const) user[name] = await addUser(db, `${name}@example.com`, { display_name: name });
    album = await newAlbum();
    for (const [who, status] of [["member", "approved"], ["pending", "pending"], ["revoked", "revoked"]] as const) {
      await db.query("insert into album_members (album_id, user_id, status) values ($1, $2, $3)", [album, user[who], status]);
    }
  });

  it("holds every design with the photos it shows, and no other number", async () => {
    const photos = await Promise.all([1, 2, 3, 4, 5].map(() => photo()));
    for (const [style, counts, layout] of [
      ["classic", [0]], ["photo", [1]], ["polaroid", [1]], ["full", [1]], ["collage", [2, 3, 4]],
      ["custom", [1], LAYOUT], ["custom", [0], { ...LAYOUT, photo: "none" }],
    ] as [string, number[], object?][]) {
      for (const count of [0, 1, 2, 3, 4]) {
        const done = dress("owner", style, photos.slice(0, count), layout);
        if (counts.includes(count)) await done;
        else await expect(done, `${style} ${count}`).rejects.toThrow("check constraint");
      }
    }
    await expect(dress("owner", "collage", photos)).rejects.toThrow("malformed photo list");
    await expect(dress("owner", "classic", null)).rejects.toThrow("malformed photo list");
    await expect(dress("owner", "neon", [])).rejects.toThrow("check constraint");
  });

  it("takes only a whole and known layout, and only with the custom design", async () => {
    for (const layout of [null, {}, { ...LAYOUT, title: "side" }, { title: "top", align: "left" }, { ...LAYOUT, extra: 1 }, []]) {
      await expect(dress("owner", "custom", [], layout)).rejects.toThrow("check constraint");
    }
    await expect(dress("owner", "classic", [], LAYOUT)).rejects.toThrow("check constraint");
  });

  it("is changed by the owner only, and only through the function", async () => {
    const mine = await photo();
    for (const who of ["member", "pending", "revoked", "outsider"] as const) await expect(dress(who, "photo", [mine])).rejects.toThrow("only the owner");
    await expect(dress(null, "classic", [])).rejects.toThrow("permission denied");
    for (const change of ["cover_style = 'photo'", "cover_photos = '{}'", "cover_layout = null"]) {
      await expect(as("owner", `update albums set ${change} where id = $1`, [album])).rejects.toThrow("permission denied");
    }
    await expect(as("owner", "insert into albums (title, cover_style) values ('x', 'photo')")).rejects.toThrow("permission denied");
  });

  it("takes only the owner's finished photos of that album", async () => {
    const elsewhere = await newAlbum();
    for (const id of [await photo("owner", elsewhere), await photo("member"), await photo("owner", album, false), randomUUID()]) {
      await expect(dress("owner", "photo", [id])).rejects.toThrow("photo not available");
    }
    const one = await photo();
    await expect(dress("owner", "collage", [one, one])).rejects.toThrow("photo not available");
  });

  it("shows cover photos to approved members and nobody else", async () => {
    const [cover, loose] = [await photo(), await photo()];
    await dress("owner", "photo", [cover]);
    const files = async (who: Who | null, id: string) => (await as(who, "select name from storage.objects where name = $1", [`${id}/view.webp`])).rows.length;
    for (const [who, count] of [["owner", 1], ["member", 1], ["pending", 0], ["revoked", 0], ["outsider", 0], [null, 0]] as const) expect(await files(who, cover), String(who)).toBe(count);
    expect(await files("member", loose)).toBe(0);
    expect((await as<{ ok: boolean }>("member", "select can_see_photo($1) ok", [cover])).rows[0].ok).toBe(true);
    expect((await as<{ ok: boolean }>("outsider", "select can_see_photo($1) ok", [cover])).rows[0].ok).toBe(false);

    await dress("owner", "classic", []); // off the cover, no longer shared
    expect(await files("member", cover)).toBe(0);
  });

  it("keeps a photo that is on the cover from being deleted", async () => {
    const cover = await photo();
    await dress("owner", "photo", [cover]);
    const remove = async () => [
      (await as("owner", "delete from storage.objects where name like $1", [`${cover}/%`])).affectedRows,
      (await as("owner", "delete from assets where id = $1", [cover])).affectedRows,
    ];
    expect(await remove()).toEqual([0, 0]);
    await dress("owner", "classic", []);
    expect(await remove()).toEqual([2, 1]);
  });

  it("does not put a cover photo in an invitation", async () => {
    await dress("owner", "photo", [await photo()]);
    const { token } = (await as<{ token: string }>("owner", "select create_invite($1) token", [album])).rows[0];
    const { info } = (await as<{ info: object }>("outsider", "select invite_info($1) info", [token])).rows[0];
    expect(Object.keys(info).sort()).toEqual(["album_id", "asks", "cover_color", "my_status", "owner_name", "title"]);
  });

  it("holds a category in your own words only as 'other'", async () => {
    const add = (purpose: string | null, custom: string | null) => as("owner", "insert into albums (title, purpose, custom_category) values ('x', $1, $2)", [purpose, custom]);
    await add("other", "캠핑");
    await add("other", null);
    for (const [purpose, custom] of [["travel", "캠핑"], [null, "캠핑"], ["other", "  "], ["other", "가".repeat(21)], ["party", null]]) await expect(add(purpose, custom)).rejects.toThrow("check constraint");
  });

  it("leaves older albums as they were, and can be taken back", async () => {
    const old = await migrate("20261228060000");
    const owner = await addUser(old, "old@example.com", { display_name: "예전" });
    const { rows } = await old.query<{ id: string }>("insert into albums (owner_id, title, purpose, cover_color) values ($1, '예전', 'club', 'butter') returning id", [owner]);
    const read = async (columns: string) => (await old.query(`select ${columns} from albums where id = $1`, [rows[0].id])).rows[0];
    await old.exec(readFileSync("supabase/migrations/20261228090000_album_covers.sql", "utf8"));
    expect(await read("title, purpose, cover_color, custom_category, cover_style, cover_layout, cover_photos")).toEqual({
      title: "예전", purpose: "club", cover_color: "butter", custom_category: null, cover_style: "classic", cover_layout: null, cover_photos: [],
    });
    await old.query("insert into albums (owner_id, title, purpose, cover_color) values ($1, '새것', 'game', 'wine')", [owner]);
    await old.exec(rollbackSql("20261228090000_album_covers"));
    expect((await old.query("select title, purpose, cover_color from albums order by created_at")).rows).toEqual([
      { title: "예전", purpose: "club", cover_color: "butter" }, { title: "새것", purpose: null, cover_color: "cobalt" },
    ]);
    await old.close();
  });
});
