import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("albums access", () => {
  let db: PGlite;
  let album: string;
  const user: Record<"owner" | "member" | "pending" | "revoked" | "outsider", string> = {} as never;
  const as = <T = Record<string, unknown>>(who: keyof typeof user | null, sql: string, params: unknown[] = []) =>
    queryAs<T>(db, who && { sub: user[who] }, sql, params);

  beforeAll(async () => {
    db = await openLocalDb();
    for (const name of ["owner", "member", "pending", "revoked", "outsider"] as const) {
      user[name] = await addUser(db, `${name}@example.com`, { display_name: name });
    }
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('우리') returning id")).rows[0].id;
    for (const [who, status] of [["member", "approved"], ["pending", "pending"], ["revoked", "revoked"]] as const) {
      await db.query("insert into album_members (album_id, user_id, status) values ($1, $2, $3)", [album, user[who], status]);
    }
  });

  it("makes the creator the only approved owner", async () => {
    const { rows } = await as("owner", "select user_id, role, status from album_members where role = 'owner'");
    expect(rows).toEqual([{ user_id: user.owner, role: "owner", status: "approved" }]);
  });

  it.each([["owner", 1], ["member", 1], ["pending", 0], ["revoked", 0], ["outsider", 0]] as const)(
    "%s sees %i album",
    async (who, count) => {
      expect((await as(who, "select * from albums")).rows).toHaveLength(count);
    },
  );

  it("shuts out visitors who are not signed in", async () => {
    for (const table of ["albums", "album_members", "profiles"]) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow("permission denied");
    }
  });

  it("shows pending people only to the owner and themselves", async () => {
    const seen = async (who: keyof typeof user) =>
      (await as<{ user_id: string }>(who, "select user_id from album_members")).rows.map((r) => r.user_id).sort();
    expect(await seen("owner")).toHaveLength(4);
    expect(await seen("member")).toEqual([user.owner, user.member].sort());
    expect(await seen("pending")).toEqual([user.pending]);
    expect(await seen("outsider")).toEqual([]);
  });

  it("shows names only to approved album mates", async () => {
    const names = async (who: keyof typeof user) =>
      (await as<{ display_name: string }>(who, "select display_name from profiles order by 1")).rows.map((r) => r.display_name);
    expect(await names("member")).toEqual(["member", "owner"]);
    expect(await names("pending")).toEqual(["pending"]);
    expect(await names("outsider")).toEqual(["outsider"]);
  });

  it("lets only the owner rename the album", async () => {
    expect((await as("owner", "update albums set title = '새 이름'")).affectedRows).toBe(1);
    expect((await as("member", "update albums set title = 'x'")).affectedRows).toBe(0);
    expect((await as("outsider", "update albums set title = 'x'")).affectedRows).toBe(0);
  });

  it("blocks taking over albums and memberships", async () => {
    await expect(as("outsider", "insert into albums (title, owner_id) values ('x', $1)", [user.owner])).rejects.toThrow("permission denied");
    await expect(as("owner", "update albums set owner_id = $1", [user.member])).rejects.toThrow("permission denied");
    await expect(as("pending", "update album_members set status = 'approved'")).rejects.toThrow("permission denied");
    await expect(as("outsider", "insert into album_members (album_id, user_id, status) values ($1, $2, 'approved')", [album, user.outsider])).rejects.toThrow("permission denied");
    await expect(as("owner", "delete from albums")).rejects.toThrow("permission denied");
  });

  it("lets people change only their own name", async () => {
    expect((await as("member", "update profiles set display_name = '민서'")).affectedRows).toBe(1);
    expect((await db.query("select display_name from profiles where id = $1", [user.owner])).rows).toEqual([{ display_name: "owner" }]);
  });

  it("keeps guests from creating albums", async () => {
    const guest = { sub: user.outsider, is_anonymous: true };
    await expect(queryAs(db, guest, "insert into albums (title) values ('x')")).rejects.toThrow("row-level security");
  });

  it("rejects broken titles and unknown covers", async () => {
    for (const [title, cover] of [["   ", "cobalt"], ["가".repeat(41), "cobalt"], ["우리", "pink"]]) {
      await expect(as("owner", "insert into albums (title, cover_color) values ($1, $2)", [title, cover])).rejects.toThrow("check constraint");
    }
  });

  it("always gives a new account a usable name", async () => {
    const cases: [object, string][] = [[{}, "이름 없음"], [{ display_name: "  " }, "이름 없음"], [{ display_name: ` ${"나".repeat(30)}` }, "나".repeat(20)]];
    for (const [i, [metadata, name]] of cases.entries()) {
      const id = await addUser(db, `name${i}@example.com`, metadata);
      expect((await db.query("select display_name from profiles where id = $1", [id])).rows).toEqual([{ display_name: name }]);
    }
  });
});
