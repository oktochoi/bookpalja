import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("shared books and gifts", () => {
  let db: PGlite;
  let album: string;
  let book: string;
  let mine: string; // the maker's own private photo
  let theirs: { memory: string; asset: string }; // a friend's, with consent
  const people = ["maker", "friend", "pending", "receiver", "stranger"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) =>
    queryAs<T>(db, who && { sub: user[who], is_anonymous: who === "receiver" }, sql, params);
  const value = async <T>(who: Who | null, sql: string, params: unknown[] = []) =>
    (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;

  type Read = { title: string; my_book: string | null; document: { spreads: { elements: { id: string }[] }[] } } | null;
  type Sharing = { shared_id: string | null; friends: number; has_gift: boolean; readers: number; outdated: boolean } | null;
  const read = (who: Who, id: string) => value<Read>(who, "read_shared_book($1)", [id]);
  const ids = async (who: Who, id: string) => (await read(who, id))?.document.spreads.flatMap((s) => s.elements.map((e) => e.id));
  const sharing = (who: Who = "maker") => value<Sharing>(who, "book_sharing($1)", [book]);
  const publish = (who: Who = "maker") => value<string>(who, "publish_book($1)", [book]);
  const shelf = async (who: Who, only: string | null = null) => (await value<{ id: string }[]>(who, "shared_shelf($1)", [only])).map((b) => b.id);
  const gift = (who: Who = "maker") => value<string>(who, "create_gift($1, '고마워')", [book]);
  const open = (who: Who | null, token: string) => value<string>(who, "open_gift($1)", [token]);
  const files = async (who: Who, asset: string) =>
    (await as<{ name: string }>(who, "select name from storage.objects where name like $1 order by name", [`${asset}/%`])).rows.map((r) => r.name.split("/")[1]);

  async function photo(who: Who, visibility: string, consent: boolean) {
    const [asset, memory] = [randomUUID(), randomUUID()];
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [asset, album]);
    for (const name of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${asset}/${name}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [asset]);
    await as(who, "select create_memory($1, $2, '글', null, $3, $4, $5, false)", [memory, album, [asset], visibility, consent]);
    return { asset, memory };
  }

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of people) user[who] = await addUser(db, who === "receiver" ? null : `${who}@example.com`, { display_name: who });
    album = (await as<{ id: string }>("maker", "insert into albums (title) values ('여름') returning id")).rows[0].id;
    const invite = await value<string>("maker", "create_invite($1)", [album]);
    await as("friend", "select join_album($1)", [invite]);
    await as("pending", "select join_album($1)", [invite]);
    await as("maker", "select decide_member($1, $2, 'approved')", [album, user.friend]);
    mine = (await photo("maker", "private", false)).asset;
    theirs = await photo("friend", "members", true);
    book = randomUUID();
    const document = {
      pageCount: 4,
      spreads: [
        { elements: [{ id: "title", type: "text" }, { id: "mine", type: "image", assetId: mine }] },
        { elements: [{ id: "theirs", type: "image", assetId: theirs.asset }, { id: "words", type: "text", memoryId: theirs.memory }] },
      ],
    };
    await as("maker", "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [book, album, document]);
  });

  it("follows the book only when its maker sends it again, and goes with it", async () => {
    expect(await sharing()).toMatchObject({ shared_id: null, friends: 1, has_gift: false, outdated: false });
    const id = await open("receiver", await gift());
    expect(await sharing()).toMatchObject({ shared_id: id, has_gift: true, outdated: false });
    await db.query(`update books set document = '{"pageCount": 4, "spreads": [{"elements": [{"id": "new", "type": "text"}]}]}' where id = $1`, [book]);
    expect((await sharing())!.outdated).toBe(true);
    expect(await ids("receiver", id)).toHaveLength(4);
    expect(await publish()).toBe(id);
    expect(await ids("receiver", id)).toEqual(["new"]);
    expect((await sharing())!.outdated).toBe(false);
    await as("maker", "update books set title = '새 이름' where id = $1", [book]);
    expect((await sharing())!.outdated).toBe(true);
    await as("maker", "delete from books where id = $1", [book]);
    expect(await read("receiver", id)).toBeNull();
  });

  it("is sent by its maker only, and only with what may be in it", async () => {
    await expect(publish("friend")).rejects.toThrow("not your book");
    await expect(gift("friend")).rejects.toThrow("not your book");
    expect(await sharing("friend")).toBeNull();
    await expect(as(null, "select publish_book($1)", [book])).rejects.toThrow(/permission denied/);
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    await expect(publish()).rejects.toThrow("something may not be in the book");
    await db.query(`update books set document = '{"pageCount": 4, "spreads": []}' where id = $1`, [book]);
    await expect(publish()).rejects.toThrow("empty book");
  });

  it("is seen by everyone in the album as it is now, except what is private", async () => {
    type Live = { mine: boolean; document: { spreads: { elements: { id: string }[] }[] } } | null;
    const live = (who: Who) => value<Live>(who, "read_album_book($1)", [book]);
    const liveIds = async (who: Who) => (await live(who))?.document.spreads.map((s) => s.elements.map((e) => e.id));
    expect(await liveIds("friend")).toEqual([["title"], ["theirs", "words"]]);
    expect(await live("friend")).toMatchObject({ mine: false });
    expect(await live("maker")).toMatchObject({ mine: true });
    expect(await value("friend", "shared_shelf()")).toMatchObject([{ id: book, in_album: true, cover: [{ id: "title" }] }]);
    expect(await files("friend", mine)).toEqual([]);
    expect(await shelf("friend", album)).toEqual([book]);
    expect(await shelf("friend", randomUUID())).toEqual([]);
    expect(await shelf("maker")).toEqual([]); // has the book itself
    for (const who of ["pending", "stranger"] as const) {
      expect(await live(who)).toBeNull();
      expect(await shelf(who)).toEqual([]);
    }
    await expect(as(null, "select read_album_book($1)", [book])).rejects.toThrow(/permission denied/);
    // Looking is all friends can do.
    expect((await as("friend", "update books set title = 'x' where id = $1", [book])).affectedRows).toBe(0);
    expect((await as("friend", "delete from books where id = $1", [book])).affectedRows).toBe(0);

    await as("maker", "update memories set visibility = 'members' where author_id = $1", [user.maker]);
    expect(await liveIds("friend")).toEqual([["title", "mine"], ["theirs", "words"]]);
    expect(await files("friend", mine)).toContain("view.webp");
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    expect(await liveIds("friend")).toEqual([["title", "mine"], []]);
    await db.query(`update books set document = '{"pageCount": 4, "spreads": [{"elements": [{"id": "new", "type": "text"}]}]}' where id = $1`, [book]);
    expect(await liveIds("friend")).toEqual([["new"]]);

    await as("maker", "select decide_member($1, $2, 'revoked')", [album, user.friend]);
    expect(await live("friend")).toBeNull();
    expect(await shelf("friend")).toEqual([]);
    expect(await files("friend", mine)).toEqual([]);
  });

  it("tells the album that a book changed, without saying what, and only its members listen", async () => {
    const signals = async () => (await db.query<{ topic: string; payload: unknown }>("select topic, payload, event, private from realtime.messages where event = 'changed' order by id")).rows;
    const hears = (who: Who | null, topic: string) => db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [who ? JSON.stringify({ sub: user[who] }) : "", topic]);
      await tx.exec(`set local role ${who ? "authenticated" : "anon"}`);
      return (await tx.query("select id from realtime.messages")).rows.length > 0;
    });
    const version = (who: Who) => value<string | null>(who, "album_book_version($1)", [book]);
    const before = await version("friend");
    expect(await value("friend", "read_album_book($1)->>'version'", [book])).toBe(before);
    await as("maker", "update books set title = '새 이름' where id = $1", [book]);
    expect(await signals()).toEqual([{ topic: `book:${book}`, payload: { revision: 1 }, event: "changed", private: true }]);
    await db.query("update books set document = document || '{\"x\": 1}' where id = $1", [book]);
    expect((await signals())[1]).toMatchObject({ payload: { revision: 2 } });
    const renamed = await version("friend");
    expect(renamed).not.toBe(before);
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    expect(await version("friend")).not.toBe(renamed);

    for (const who of ["maker", "friend"] as const) expect(await hears(who, `book:${book}`), who).toBe(true);
    for (const who of ["pending", "stranger", null] as const) expect(await hears(who, `book:${book}`), String(who)).toBe(false);
    for (const topic of [`book:${randomUUID()}`, "book:x", `album:${album}`, ""]) expect(await hears("friend", topic), topic).toBe(false);
    await expect(as("friend", "insert into realtime.messages (topic, extension) values ($1, 'broadcast')", [`book:${book}`])).rejects.toThrow("row-level security");
    await as("maker", "select decide_member($1, $2, 'revoked')", [album, user.friend]);
    expect(await hears("friend", `book:${book}`)).toBe(false);
    expect(await version("friend")).toBeNull();

    // A broken signal does not stop saving.
    await db.exec("drop function realtime.send");
    expect((await as("maker", "update books set title = '또 새 이름' where id = $1", [book])).affectedRows).toBe(1);
  });

  it("is on the shelf once for a friend who also got it as a gift", async () => {
    const id = await open("friend", await gift());
    expect(await shelf("friend")).toEqual([book]);
    await as("friend", "select leave_album($1)", [album]);
    expect(await shelf("friend")).toEqual([id]);
  });

  it("loses what its writer takes back, for every reader", async () => {
    const id = await open("receiver", await gift());
    expect(await files("receiver", theirs.asset)).toHaveLength(2);
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    for (const who of ["maker", "receiver"] as const) expect(await ids(who, id)).toEqual(["title", "mine"]);
    expect(await files("receiver", theirs.asset)).toEqual([]);
  });

  it("opens for people with the gift link and nothing else of the album", async () => {
    const token = await gift();
    const id = (await sharing())!.shared_id!;
    expect((await db.query<{ token_hash: string }>("select token_hash from gift_links")).rows[0].token_hash).not.toBe(token);
    expect(await value(null, "gift_info($1)", [token])).toEqual({ title: "우리 책", from_name: "maker", message: "고마워", opened: null });
    expect(await value(null, "gift_info($1)", ["0".repeat(64)])).toBeNull();
    await expect(open(null, token)).rejects.toThrow(/permission denied/);
    await expect(open("receiver", "0".repeat(64))).rejects.toThrow("gift does not work");
    expect(await read("receiver", id)).toBeNull();

    expect(await open("receiver", token)).toBe(id);
    expect(await open("receiver", token)).toBe(id);
    expect(await open("maker", token)).toBe(id);
    expect((await sharing())!.readers).toBe(1);
    expect(await ids("receiver", id)).toHaveLength(4);
    expect(await shelf("receiver")).toEqual([id]);
    expect(await files("receiver", mine)).toEqual(["thumb.webp", "view.webp"]);
    for (const table of ["albums", "memories", "assets", "books"]) expect((await as("receiver", `select id from ${table}`)).rows, table).toEqual([]);
    for (const table of ["shared_books", "gift_links", "gift_readers"]) {
      for (const who of ["receiver", "maker"] as const) await expect(as(who, `select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("stops at a new link, at 30 days, and for everyone when taken back", async () => {
    const first = await gift();
    const id = await open("receiver", first);
    const second = await gift();
    await expect(open("stranger", first)).rejects.toThrow("gift does not work");
    expect(await ids("receiver", id)).toHaveLength(4);
    await db.query("update gift_links set expires_at = now() - interval '1 second'");
    expect(await value(null, "gift_info($1)", [second])).toBeNull();
    await expect(open("stranger", second)).rejects.toThrow("gift does not work");
    expect(await ids("receiver", id)).toHaveLength(4);

    await expect(as("friend", "select take_back_gift($1)", [book])).rejects.toThrow("not your gift");
    expect(await ids("receiver", id)).toHaveLength(4);
    await as("maker", "select take_back_gift($1)", [book]);
    expect(await read("receiver", id)).toBeNull();
    expect(await files("receiver", mine)).toEqual([]);
  });
});
