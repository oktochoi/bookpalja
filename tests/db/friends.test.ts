import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("invitations, sharing and books", () => {
  let db: PGlite;
  let album: string;
  const people = ["owner", "friend", "outsider"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) =>
    queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const value = async <T>(who: Who | null, sql: string, params: unknown[] = []) =>
    (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  type Info = { title: string; owner_name: string; my_status: string | null } | null;

  const invite = () => value<string>("owner", "create_invite($1)", [album]);
  const info = (who: Who | null, token: string) => value<Info>(who, "invite_info($1)", [token]);
  const join = (who: Who, token: string) => as(who, "select join_album($1)", [token]);
  const decide = (who: Who, target: Who, decision: string) => value<boolean>(who, "decide_member($1, $2, $3)", [album, user[target], decision]);
  const befriend = async () => {
    await join("friend", await invite());
    await decide("owner", "friend", "approved");
  };
  const write = async (who: Who, visibility = "private", digital = false, print = false) => {
    const id = randomUUID();
    await as(who, "select create_memory($1, $2, '글', null, '{}', $3, $4, $5)", [id, album, visibility, digital, print]);
    return id;
  };
  const feed = async (who: Who, id: string) =>
    (await as<{ author_name: string; book_ok: boolean; print_ok: boolean }>(who, "select author_name, book_ok, print_ok from memory_feed where id = $1", [id])).rows[0];

  beforeEach(async () => {
    db = await openLocalDb();
    for (const name of people) user[name] = await addUser(db, `${name}@example.com`, { display_name: name });
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('여름') returning id")).rows[0].id;
  });

  it("shows only names through a link and nothing of the album until approval", async () => {
    const token = await invite();
    expect(token).toMatch(/^[a-km-np-z2-9]{8}$/);
    expect((await db.query<{ token_hash: string }>("select token_hash from album_invites")).rows[0].token_hash).not.toBe(token);
    expect(await info(null, token)).toMatchObject({ title: "여름", owner_name: "owner", my_status: null });
    expect(await info("friend", "x".repeat(64))).toBeNull();

    const memory = await write("owner", "members");
    await join("friend", token);
    await join("friend", token);
    expect((await info("friend", token))!.my_status).toBe("pending");
    expect(await value("friend", "my_requests()")).toEqual([{ album_id: album, title: "여름", cover_color: "cobalt", owner_name: "owner" }]);
    expect((await as("friend", "select * from albums")).rows).toEqual([]);
    expect(await feed("friend", memory)).toBeUndefined();
    // The owner has to see who is asking.
    expect((await as("owner", "select display_name from profiles where id = $1", [user.friend])).rows).toEqual([{ display_name: "friend" }]);

    expect(await decide("owner", "friend", "approved")).toBe(true);
    expect((await feed("friend", memory)).author_name).toBe("owner");
    expect(await value("friend", "my_requests()")).toEqual([]);
  });

  it("lets only the owner invite, decide and see the link", async () => {
    const token = await invite();
    await join("friend", token);
    for (const who of ["friend", "outsider"] as const) {
      await expect(as(who, "select create_invite($1)", [album])).rejects.toThrow("only the owner");
      await expect(decide(who, "friend", "approved")).rejects.toThrow("only the owner");
      expect((await as(who, "select album_id from album_invites")).rows).toEqual([]);
      expect((await as(who, "delete from album_invites where album_id = $1", [album])).affectedRows).toBe(0);
    }
    // The owner can look the link up again.
    expect((await as("owner", "select link from album_invites")).rows).toEqual([{ link: token }]);
    await expect(as("owner", "select token_hash from album_invites")).rejects.toThrow("permission denied");
    await expect(as("friend", "update album_members set status = 'approved'")).rejects.toThrow("permission denied");
    await expect(as(null, "select join_album($1)", [token])).rejects.toThrow("permission denied");
    expect(await decide("owner", "owner", "revoked")).toBe(false);
    expect(await decide("owner", "friend", "owner")).toBe(false);
  });

  it("stops old, closed and expired links", async () => {
    const first = await invite();
    const second = await invite();
    await expect(join("friend", first)).rejects.toThrow("does not work");
    await db.query("update album_invites set expires_at = now()");
    expect(await info("friend", second)).toBeNull();
    await expect(join("friend", second)).rejects.toThrow("does not work");
    const third = await invite();
    await as("owner", "delete from album_invites where album_id = $1", [album]);
    await expect(join("friend", third)).rejects.toThrow("does not work");
  });

  it("keeps a removed friend out until there is a new link", async () => {
    const token = await invite();
    await join("friend", token);
    await decide("owner", "friend", "approved");
    const shared = await write("friend", "members", true, true);
    expect(await feed("owner", shared)).toMatchObject({ book_ok: true, print_ok: true });

    expect(await decide("owner", "friend", "revoked")).toBe(true);
    expect((await as("friend", "select * from albums")).rows).toEqual([]);
    // Shared memories stay in the album, but leave the book.
    expect(await feed("owner", shared)).toEqual({ author_name: "friend", book_ok: false, print_ok: false });
    await join("friend", token);
    expect((await info("friend", token))!.my_status).toBe("blocked");
    const newer = await invite();
    expect((await info("friend", newer))!.my_status).toBeNull();
    await join("friend", newer);
    expect((await info("friend", newer))!.my_status).toBe("pending");
  });

  it("lets a friend leave but not the owner", async () => {
    await befriend();
    expect(await value("friend", "leave_album($1)", [album])).toBe(true);
    expect((await as("friend", "select * from albums")).rows).toEqual([]);
    expect(await value("owner", "leave_album($1)", [album])).toBe(false);
  });

  it("puts a friend's memory in a book only as far as they agreed", async () => {
    await befriend();
    const own = await write("owner");
    expect(await feed("owner", own)).toMatchObject({ book_ok: true, print_ok: true });
    const hidden = await write("friend");
    expect(await feed("owner", hidden)).toBeUndefined();
    const shared = await write("friend", "members");
    expect(await feed("owner", shared)).toMatchObject({ book_ok: false, print_ok: false });
    const digital = await write("friend", "members", true);
    expect(await feed("owner", digital)).toMatchObject({ book_ok: true, print_ok: false });

    await expect(write("friend", "private", true)).rejects.toThrow("memories_book_needs_sharing");
    await expect(write("friend", "members", false, true)).rejects.toThrow("memories_print_needs_digital");
    await expect(write("friend", "everyone")).rejects.toThrow("check constraint");
    expect((await as("owner", "update memories set print_consent = true where id = $1", [digital])).affectedRows).toBe(0);
    await as("friend", "update memories set visibility = 'private', digital_consent = false where id = $1", [digital]);
    expect(await feed("owner", digital)).toBeUndefined();
  });

  it("lets members make books, and hands them to the owner when the maker leaves", async () => {
    await befriend();
    const add = (who: Who) => as(who, "insert into books (id, album_id, title, document) values ($1, $2, '책', $3)", [randomUUID(), album, { pageCount: 8, spreads: [{ elements: [{ id: "a" }] }] }]);
    await add("owner");
    await add("friend");
    await expect(add("outsider")).rejects.toThrow("row-level security");
    expect((await as("owner", "select page_count, cover from book_shelf")).rows).toEqual([{ page_count: 8, cover: [{ id: "a" }] }]);
    const mine = async (who: Who) => (await as<{ creator_id: string }>(who, "select creator_id from books")).rows.map((row) => row.creator_id);
    expect(await mine("friend")).toEqual([user.friend]);
    expect(await mine("owner")).toEqual([user.owner]);
    expect(await mine("outsider")).toEqual([]);
    expect((await as("outsider", "delete from books")).affectedRows).toBe(0);
    const [{ id }] = (await as<{ id: string }>("friend", "select id from books")).rows;
    await decide("owner", "friend", "revoked");
    expect(await mine("friend")).toEqual([]);
    expect((await as("friend", "update books set title = 'x'")).affectedRows).toBe(0);
    expect((await as("friend", "delete from books")).affectedRows).toBe(0);
    await expect(as("friend", "select publish_book($1)", [id])).rejects.toThrow("not your book");
    await expect(add("friend")).rejects.toThrow("row-level security");
    // The others keep it, in the hands of the album's owner.
    expect(await mine("owner")).toEqual([user.owner, user.owner]);
    expect((await as<{ book: object | null }>("owner", "select read_album_book($1) as book", [id])).rows[0].book).not.toBeNull();
    await expect(as(null, "select * from books")).rejects.toThrow("permission denied");
  });
});
