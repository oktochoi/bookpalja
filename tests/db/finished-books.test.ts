import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs } from "./local-db";

describe("finished books and gifts", () => {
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

  type Read = { title: string; lost: number; document: { spreads: { elements: { id: string }[] }[] }; mine: null | { readers: number; shared: boolean; gift_until: string | null } } | null;
  const read = (who: Who, id: string) => value<Read>(who, "read_finished_book($1)", [id]);
  const ids = async (who: Who, id: string) => (await read(who, id))?.document.spreads.flatMap((s) => s.elements.map((e) => e.id));
  const finish = (who: Who = "maker", revision = 1) => value<string>(who, "finish_book($1, $2)", [book, revision]);
  const shelf = async (who: Who, only: string | null = null) => (await value<{ id: string }[]>(who, "finished_shelf($1)", [only])).map((b) => b.id);
  const gift = (id: string) => value<string>("maker", "create_gift($1, '고마워')", [id]);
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

  it("keeps the pages of that moment, whatever happens to the book", async () => {
    const id = await finish();
    expect(await finish()).toBe(id);
    await as("maker", `update books set document = '{"pageCount": 4, "spreads": []}' where id = $1`, [book]);
    expect(await ids("maker", id)).toEqual(["title", "mine", "theirs", "words"]);
    await expect(finish("maker", 1)).rejects.toThrow("the book has changed");
    await expect(finish("maker", 2)).rejects.toThrow("empty book");
    await as("maker", "delete from books where id = $1", [book]);
    expect(await ids("maker", id)).toHaveLength(4);
    await expect(as("maker", "update finished_books set title = 'x' where id = $1", [id])).rejects.toThrow(/permission denied/);
    await expect(as("maker", "select document from finished_books")).rejects.toThrow(/permission denied/);
  });

  it("is finished by its maker only, and only with what may be in it", async () => {
    await expect(finish("friend")).rejects.toThrow("not your book");
    await expect(as(null, "select finish_book($1, 1)", [book])).rejects.toThrow(/permission denied/);
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    await expect(finish()).rejects.toThrow("something may not be in the book");
  });

  it("is seen by friends once shared, photos in screen sizes included", async () => {
    const id = await finish();
    for (const who of ["friend", "pending", "stranger"] as const) expect(await read(who, id)).toBeNull();
    expect(await files("friend", mine)).toEqual([]);
    expect((await as("friend", "update finished_books set shared = true where id = $1 returning id", [id])).rows).toEqual([]);
    expect((await as("maker", "update finished_books set shared = true where id = $1 returning id", [id])).rows).toHaveLength(1);

    expect(await ids("friend", id)).toHaveLength(4);
    expect((await read("friend", id))!.mine).toBeNull();
    expect(await files("friend", mine)).toEqual(["thumb.webp", "view.webp"]);
    expect(await value("friend", "can_see_photo($1)", [mine])).toBe(true);
    // The private memory itself stays private.
    expect((await as("friend", "select id from memories where author_id = $1", [user.maker])).rows).toEqual([]);
    expect((await as("friend", "select id from assets where id = $1", [mine])).rows).toEqual([]);
    expect(await shelf("friend")).toEqual([id]);
    expect(await shelf("friend", album)).toEqual([id]);
    expect(await shelf("friend", randomUUID())).toEqual([]);
    for (const who of ["pending", "stranger"] as const) {
      expect(await read(who, id)).toBeNull();
      expect(await shelf(who)).toEqual([]);
      expect(await files(who, mine)).toEqual([]);
      expect(await value(who, "can_see_photo($1)", [mine])).toBe(false);
    }
    await as("maker", "select decide_member($1, $2, 'revoked')", [album, user.friend]);
    expect(await read("friend", id)).toBeNull();
    expect(await files("friend", mine)).toEqual([]);
  });

  it("loses what its writer takes back, for every reader", async () => {
    const id = await finish();
    await open("receiver", await gift(id));
    expect(await files("receiver", theirs.asset)).toHaveLength(2);
    await as("friend", "update memories set digital_consent = false where id = $1", [theirs.memory]);
    for (const who of ["maker", "receiver"] as const) {
      expect(await ids(who, id)).toEqual(["title", "mine"]);
      expect((await read(who, id))!.lost).toBe(2);
    }
    expect(await files("receiver", theirs.asset)).toEqual([]);
  });

  it("opens for people with the gift link and nothing else of the album", async () => {
    const id = await finish();
    const token = await gift(id);
    expect((await db.query<{ token_hash: string }>("select token_hash from gift_links")).rows[0].token_hash).not.toBe(token);
    expect(await value(null, "gift_info($1)", [token])).toEqual({ title: "우리 책", from_name: "maker", message: "고마워", opened: null });
    expect(await value(null, "gift_info($1)", ["0".repeat(64)])).toBeNull();
    await expect(open(null, token)).rejects.toThrow(/permission denied/);
    await expect(open("receiver", "0".repeat(64))).rejects.toThrow("gift does not work");
    expect(await read("receiver", id)).toBeNull();

    expect(await open("receiver", token)).toBe(id);
    expect(await open("receiver", token)).toBe(id);
    expect(await open("maker", token)).toBe(id);
    expect((await read("maker", id))!.mine!.readers).toBe(1);
    expect(await ids("receiver", id)).toHaveLength(4);
    expect(await shelf("receiver")).toEqual([id]);
    expect(await files("receiver", mine)).toEqual(["thumb.webp", "view.webp"]);
    for (const table of ["albums", "memories", "assets", "books", "album_members", "finished_books"]) {
      const column = table === "album_members" ? "album_id" : "id";
      expect((await as("receiver", `select ${column} from ${table}`)).rows, table).toEqual([]);
    }
    for (const table of ["gift_links", "gift_readers"]) await expect(as("receiver", `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });

  it("stops at a new link, at 30 days, and for everyone when taken back", async () => {
    const id = await finish();
    const first = await gift(id);
    await open("receiver", first);
    const second = await gift(id);
    await expect(open("stranger", first)).rejects.toThrow("gift does not work");
    expect(await ids("receiver", id)).toHaveLength(4);
    await db.query("update gift_links set expires_at = now() - interval '1 second'");
    expect(await value(null, "gift_info($1)", [second])).toBeNull();
    await expect(open("stranger", second)).rejects.toThrow("gift does not work");
    expect(await ids("receiver", id)).toHaveLength(4);

    await expect(as("receiver", "select take_back_gift($1)", [id])).rejects.toThrow("not your book");
    await expect(as("friend", "select create_gift($1, '')", [id])).rejects.toThrow("not your book");
    await as("maker", "select take_back_gift($1)", [id]);
    expect(await read("receiver", id)).toBeNull();
    expect(await files("receiver", mine)).toEqual([]);
  });

  it("is deleted by its maker only", async () => {
    const id = await finish();
    await as("maker", "update finished_books set shared = true where id = $1", [id]);
    expect((await as("friend", "delete from finished_books where id = $1 returning id", [id])).rows).toEqual([]);
    expect((await as("maker", "delete from finished_books where id = $1 returning id", [id])).rows).toHaveLength(1);
    expect(await read("maker", id)).toBeNull();
  });
});
