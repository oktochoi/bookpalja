import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("gifts and printing, each with its own permission", () => {
  let db: PGlite;
  let album: string;
  let book: string;
  const people = ["owner", "friend", "other", "receiver"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const one = async <T>(who: Who | null, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;

  async function join(who: Who, print = false, gift = false) {
    await as(who, "select join_album($1, $2, $3)", [await one("owner", "create_invite($1)", [album]), print, gift]);
    await one("owner", "decide_member($1, $2, 'approved')", [album, user[who]]);
  }
  async function photo(who: Who, gift: boolean | null, print = false) {
    const [asset, memory] = [randomUUID(), randomUUID()];
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [asset, album]);
    for (const name of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${asset}/${name}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [asset]);
    await as(who, "select create_memory($1, $2, '글', null, $3, 'members', true, $4, $5)", [memory, album, [asset], print, gift]);
    return { asset, memory };
  }
  type Placed = Awaited<ReturnType<typeof photo>>;
  async function makeBook(who: Who, placed: Placed[], id = randomUUID()) {
    const elements = [{ id: "title", type: "text" }, ...placed.flatMap(({ asset, memory }, i) => [{ id: `p${i}`, type: "image", assetId: asset }, { id: `w${i}`, type: "text", memoryId: memory }])];
    await as(who, "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [id, album, { pageCount: 4, spreads: [{ id: "a", elements }, { id: "b", elements: [] }] }]);
    return id;
  }
  const gift = (who: Who, id = book) => one<string>(who, "create_gift($1, '')", [id]);
  const open = (who: Who, token: string) => one<string>(who, "open_gift($1)", [token]);
  type Read = { creator_name: string | null; document: { spreads: { elements: { id: string }[] }[] } } | null;
  const read = (who: Who, id: string) => one<Read>(who, "read_shared_book($1)", [id]);
  const parts = async (who: Who, id: string) => (await read(who, id))?.document.spreads.flatMap((s) => s.elements.map((e) => e.id));
  const files = async (who: Who, asset: string) => (await as<{ name: string }>(who, "select name from storage.objects where name like $1 order by name", [`${asset}/%`])).rows.length;
  type Gifts = { book_id: string; title: string; creator_id: string; gift: { maker_name: string | null; until: string | null; readers: number } | null }[];
  const gifts = (who: Who) => one<Gifts>(who, "album_gifts($1)", [album]);

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of people) user[who] = await addUser(db, `${who}@example.com`, { display_name: who });
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('여름') returning id")).rows[0].id;
    await join("friend");
  });

  it("ends the gifts of someone who is removed or leaves, for the link and for who opened it", async () => {
    const theirs = await photo("owner", true);
    for (const way of ["removed", "leaves"] as const) {
      if (way === "leaves") await join("friend");
      book = await makeBook("friend", [theirs]);
      const token = await gift("friend");
      const shared = await open("receiver", token);
      expect(await parts("receiver", shared)).toEqual(["title", "p0", "w0"]);
      expect(await files("receiver", theirs.asset)).toBe(2);
      if (way === "removed") await one("owner", "decide_member($1, $2, 'revoked')", [album, user.friend]);
      else await one("friend", "leave_album($1)", [album]);
      expect(await one(null, "gift_info($1)", [token])).toBeNull();
      expect(await read("receiver", shared)).toBeNull();
      expect(await files("receiver", theirs.asset)).toBe(0);
      expect(await one("receiver", "can_see_photo($1)", [theirs.asset])).toBe(false);
      await expect(open("other", token)).rejects.toThrow("gift does not work");
      expect(await one("owner", "book_sharing($1)", [book])).toMatchObject({ has_gift: false, ended: "left", shared_id: null });
      // Who made it is still written down, though the book is the owner's now.
      expect((await db.query("select g.maker_id, b.creator_id from gift_links g join shared_books f on f.id = g.shared_id join books b on b.id = f.book_id where b.id = $1", [book])).rows)
        .toEqual([{ maker_id: user.friend, creator_id: user.owner }]);
      // The owner may give it away again, in their own name.
      const again = await gift("owner");
      expect(await one(null, "gift_info($1)", [again])).toMatchObject({ from_name: "owner" });
    }
  });

  it("takes the frame of a photo along when the photo may not be shown", async () => {
    const [shown, hidden] = [await photo("owner", true), await photo("friend", false)];
    const shape = (id: string, groupId?: string) => ({ id, type: "shape", design: "rect", ...(groupId && { groupId }) });
    const image = ({ asset }: Placed, id: string, groupId: string) => ({ id, type: "image", assetId: asset, groupId });
    const elements = [
      shape("paper"), shape("card1", "a"), image(shown, "photo1", "a"), shape("card2", "b"), image(hidden, "photo2", "b"), shape("tape2", "b"),
      // Never had a photo; has words; has another photo: they stay.
      shape("alone", "c"), shape("card3", "d"), image(hidden, "photo3", "d"), { id: "words", type: "text", groupId: "d" },
      shape("card4", "e"), image(hidden, "photo4", "e"), image(shown, "photo5", "e"),
    ];
    const id = randomUUID();
    await as("owner", "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [id, album, { pageCount: 4, spreads: [{ id: "a", elements }, { id: "b", elements: [] }] }]);
    const left = ["paper", "card1", "photo1", "alone", "card3", "words", "card4", "photo5"];
    const shared = await open("receiver", await gift("owner", id));
    expect(await parts("receiver", shared)).toEqual(left);
    const state = async (who: Who) => {
      const { spreads, lost } = await one<{ spreads: { elements: { id: string }[] }[]; lost: number }>(who, "book_state($1, null)", [id]);
      return [spreads[0].elements.map((el) => el.id), lost];
    };
    expect(await state("owner")).toEqual([elements.map((el) => el.id), 0]);
    // Gone for good with its writer, also from the stored book after the next change.
    await one("owner", "decide_member($1, $2, 'revoked')", [album, user.friend]);
    expect(await state("owner")).toEqual([left, 5]);
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: user.owner })]);
    await db.query("select private.change_book($1, $2, '[]', null)", [id, randomUUID()]);
    expect(await state("owner")).toEqual([left, 0]);
  });

  it("lets the owner see and end every gift, and others only their own", async () => {
    await join("other");
    book = await makeBook("friend", []);
    const token = await gift("friend");
    await open("receiver", token);
    expect(await gifts("owner")).toMatchObject([{ book_id: book, creator_id: user.friend, gift: { maker_name: "friend", readers: 1 } }]);
    expect(await gifts("friend")).toHaveLength(1);
    expect(await gifts("other")).toEqual([]);
    expect(await gifts("receiver")).toEqual([]);
    await expect(one("other", "take_back_gift($1)", [book])).rejects.toThrow("not your gift");
    await expect(one("receiver", "take_back_gift($1)", [book])).rejects.toThrow("not your gift");
    await as("owner", "select take_back_gift($1)", [book]);
    expect(await one(null, "gift_info($1)", [token])).toBeNull();
    expect((await gifts("owner"))[0].gift).toBeNull();
    expect(await one("friend", "book_sharing($1)", [book])).toMatchObject({ has_gift: false, ended: "owner" });
    await expect(as("owner", "select * from gift_links")).rejects.toThrow(/permission denied/);
  });

  it("leaves out of a gift what its writer keeps inside the album, at once", async () => {
    const yes = await photo("owner", true);
    const no = await photo("owner", false);
    const before = await photo("owner", null); // written under the old notice, which spoke of gifts
    book = await makeBook("friend", [yes, no, before]);
    const withheld = async () => (await one<{ withheld: { memory_id: string; asset_id: string | null; author_name: string }[] }>("friend", "book_sharing($1)", [book])).withheld;
    expect(new Set((await withheld()).map((part) => part.memory_id))).toEqual(new Set([no.memory]));
    expect((await withheld())[0].author_name).toBe("owner");
    const shared = await open("receiver", await gift("friend"));
    expect(await parts("receiver", shared)).toEqual(["title", "p0", "w0", "p2", "w2"]);
    expect(await files("receiver", no.asset)).toBe(0);
    // In the album it is as before.
    expect((await one<Read>("owner", "read_album_book($1)", [book]))!.document.spreads[0].elements).toHaveLength(7);

    await as("owner", "update memories set gift_consent = false where id = $1", [yes.memory]);
    expect(await parts("receiver", shared)).toEqual(["title", "p2", "w2"]);
    expect(await files("receiver", yes.asset)).toBe(0);
    expect((await as("friend", "update memories set gift_consent = true where id = $1", [no.memory])).affectedRows).toBe(0);
  });

  it("asks about gifts anew when an old private memory is opened to the album", async () => {
    const { memory } = await photo("friend", null);
    const consent = async () => (await as("friend", "select gift_consent from memories where id = $1", [memory])).rows[0];
    await as("friend", "update memories set visibility = 'private', digital_consent = false where id = $1", [memory]);
    expect(await consent()).toEqual({ gift_consent: null });
    await as("friend", "update memories set visibility = 'members', digital_consent = true where id = $1", [memory]);
    expect(await consent()).toEqual({ gift_consent: false });
    await expect(as("friend", "update memories set visibility = 'private', digital_consent = false, gift_consent = true where id = $1", [memory])).rejects.toThrow(/memories_gift_needs_digital/);
  });

  it("keeps the answers given when joining, and they can be changed", async () => {
    const mine = async (who: Who) => (await as(who, "select print_default, gift_default from album_members where user_id = $1", [user[who]])).rows[0];
    expect(await mine("friend")).toEqual({ print_default: false, gift_default: false });
    expect(await mine("owner")).toEqual({ print_default: null, gift_default: null });
    await join("other", true, false);
    expect(await mine("other")).toEqual({ print_default: true, gift_default: false });
    await as("other", "select set_my_defaults($1, false, true)", [album]);
    expect(await mine("other")).toEqual({ print_default: false, gift_default: true });
    await expect(as("receiver", "select set_my_defaults($1, true, true)", [album])).rejects.toThrow("not in this album");
    await expect(as("friend", "update album_members set print_default = true where user_id = $1", [user.friend])).rejects.toThrow(/permission denied/);
  });

  it("asks writers to let their photos be printed, and refuses the order until then", async () => {
    await join("other");
    const [a, b] = [await photo("friend", false), await photo("other", false)];
    book = await makeBook("owner", [a, b, await photo("owner", false)]);
    const file = randomUUID();
    await as("owner", "insert into storage.objects (bucket_id, name) values ('orders', $1)", [`${user.owner}/${file}.pdf`]);
    const order = () => as("owner", "select place_order($1, $2, 1, '김하린', '01012345678', '37554', '어딘가로 1', '', '', $3)", [randomUUID(), book, file]);
    await expect(order()).rejects.toThrow("no print consent");
    await expect(one("friend", "ask_to_print($1)", [book])).rejects.toThrow("not your book");
    expect(await one("owner", "ask_to_print($1)", [book])).toBe(2);
    expect(await one("owner", "ask_to_print($1)", [book])).toBe(0);
    const asked = (who: Who) => one<{ title: string; asked_by: string; memories: number; photos: string[] }[]>(who, "asked_of_me($1)", [album]);
    expect(await asked("friend")).toMatchObject([{ title: "우리 책", asked_by: "owner", memories: 1, photos: [a.asset] }]);
    expect(await asked("owner")).toEqual([]);
    expect(await asked("receiver")).toEqual([]);

    await as("friend", "select answer_print_ask($1, true)", [book]);
    await as("other", "select answer_print_ask($1, false)", [book]);
    expect((await as("owner", "select memory_id, declined from print_asks")).rows).toEqual([{ memory_id: b.memory, declined: true }]);
    expect(await asked("other")).toEqual([]);
    expect(await one("owner", "ask_to_print($1)", [book])).toBe(0); // no means no
    await expect(order()).rejects.toThrow("no print consent");
    await as("other", "update memories set print_consent = true where id = $1", [b.memory]);
    expect((await as("owner", "select * from print_asks")).rows).toEqual([]);
    await order();
    // Leaving takes the permission along.
    await one("friend", "leave_album($1)", [album]);
    await expect(order()).rejects.toThrow("no print consent");
  });

  it("does not guess who made links from before", async () => {
    const old = await migrate("20261231");
    const people = {} as Record<"owner" | "gone", string>;
    for (const who of ["owner", "gone"] as const) people[who] = await addUser(old, `${who}@example.com`, { display_name: who });
    const run = async <T>(who: "owner" | "gone", sql: string, params: unknown[] = []) => (await queryAs<{ v: T }>(old, { sub: people[who] }, `select ${sql} as v`, params)).rows[0]?.v;
    const start = async (title: string) => {
      const id = (await queryAs<{ id: string }>(old, { sub: people.owner }, "insert into albums (title) values ($1) returning id", [title])).rows[0].id;
      const made = randomUUID();
      const document = { pageCount: 4, spreads: [{ id: "a", elements: [{ id: "t", type: "text" }] }, { id: "b", elements: [] }] };
      return { id, made, make: (who: "owner" | "gone") => queryAs(old, { sub: people[who] }, "insert into books (id, album_id, title, document) values ($1, $2, $3, $4)", [made, id, title, document]) };
    };
    const plain = await start("그대로");
    await plain.make("owner");
    const known = await run<string>("owner", "create_gift($1, '')", [plain.made]);
    const left = await start("나감");
    await queryAs(old, { sub: people.gone }, "select join_album($1)", [await run("owner", "create_invite($1)", [left.id])]);
    await run("owner", "decide_member($1, $2, 'approved')", [left.id, people.gone]);
    await left.make("gone");
    const unknown = await run<string>("gone", "create_gift($1, '')", [left.made]);
    await run("owner", "decide_member($1, $2, 'revoked')", [left.id, people.gone]);
    const { readFileSync } = await import("node:fs");
    await old.exec(readFileSync("supabase/migrations/20270101000000_consent.sql", "utf8"));
    // Existing links go on until someone decides; only the wrong name is gone.
    expect(await run("owner", "gift_info($1)", [known])).toMatchObject({ from_name: "owner" });
    expect(await run("owner", "gift_info($1)", [unknown])).toMatchObject({ title: "나감", from_name: null });
    await old.exec(rollbackSql("20270101000000_consent"));
    expect(await run("owner", "gift_info($1)", [known])).toMatchObject({ from_name: "owner" });
    await old.exec(readFileSync("supabase/migrations/20270101000000_consent.sql", "utf8"));
  });
});
