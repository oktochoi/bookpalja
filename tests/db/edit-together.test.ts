import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Step } from "@/lib/print/book-ops";
import { addUser, openLocalDb, queryAs, rollbackSql } from "./local-db";

const migration = readFileSync("supabase/migrations/20261227235000_shared_editing.sql", "utf8");
const presence = readFileSync("supabase/migrations/20261228000000_presence.sql", "utf8");
const presenceBack = rollbackSql("20261228000000_presence");
const rollback = rollbackSql("20261227235000_shared_editing");

describe("editing a book together", () => {
  let db: PGlite;
  let album: string;
  let book: string;
  const people = ["owner", "maker", "friend", "stranger"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  type Part = { id: string; [key: string]: unknown };
  type State = { revision: number; mine: boolean; order: string[]; spreads: { id: string; elements: Part[] }[]; assets: Record<string, object>; lost: number | null; refused?: number };
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const value = async <T>(who: Who | null, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  const state = (who: Who | null, since: number | null = null) => value<State | null>(who, "book_state($1, $2)", [book, since]);
  const change = (who: Who | null, steps: unknown[], since: number | null = null, id = randomUUID()) =>
    value<State>(who, "change_book($1, $2, $3::jsonb, $4)", [book, id, JSON.stringify(steps), since]);
  const parts = (from: State | null) => Object.fromEntries(from!.spreads.map((s) => [s.id, s.elements.map((e) => e.id)]));
  const text = (id: string, more: object = {}) => ({ id, type: "text", x: 1, y: 1, text: id, ...more });
  const putText = (spread: string, id: string, more: object = {}) => ({ do: "put", spread, element: text(id, more) });
  const decide = (who: Who, decision: string) => as("owner", "select decide_member($1, $2, $3)", [album, user[who], decision]);

  async function photo(who: Who, visibility: string, consent: boolean) {
    const [asset, memory] = [randomUUID(), randomUUID()];
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 30, 20, 10)", [asset, album]);
    for (const name of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${asset}/${name}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [asset]);
    await as(who, "select create_memory($1, $2, '글', null, $3, $4, $5, false)", [memory, album, [asset], visibility, consent]);
    return { asset, memory };
  }
  const picture = (id: string, assetId: string) => ({ do: "put", spread: "b", element: { id, type: "image", assetId } });

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of people) user[who] = await addUser(db, `${who}@example.com`, { display_name: who });
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('여름') returning id")).rows[0].id;
    const invite = await value<string>("owner", "create_invite($1)", [album]);
    for (const who of ["maker", "friend"] as const) {
      await as(who, "select join_album($1)", [invite]);
      await decide(who, "approved");
    }
    book = randomUUID();
    const document = { schemaVersion: 3, pageCount: 8, spreads: ["cover", "b", "c", "d"].map((id) => ({ id, elements: id === "b" ? [text("one"), text("two")] : [] })) };
    await as("maker", "insert into books (id, album_id, title, document) values ($1, $2, '책', $3)", [book, album, document]);
  });

  it("keeps what two people did at once, also to the same part", async () => {
    await change("maker", [{ do: "patch", id: "one", type: "text", set: { x: 50 } }, putText("c", "mine")], 1);
    const after = await change("friend", [{ do: "patch", id: "one", type: "text", set: { text: "안녕" } }, putText("b", "theirs")], 1);
    expect(after).toMatchObject({ revision: 3, refused: 0, mine: false, order: ["cover", "b", "c", "d"] });
    expect(parts(after)).toEqual({ b: ["one", "two", "theirs"], c: ["mine"] }); // only what changed since 1
    expect(after.spreads[0].elements[0]).toMatchObject({ x: 50, text: "안녕" });
    expect(parts(await state("maker", 2))).toEqual({ b: ["one", "two", "theirs"] });
    expect(parts(await state("maker", 3))).toEqual({});
    expect(await state("maker")).toMatchObject({ mine: true, lost: 0 });
  });

  it("does a repeated request once and records nothing of its contents", async () => {
    const id = randomUUID();
    const steps = [putText("b", "three")];
    expect((await change("friend", steps, 1, id)).revision).toBe(2);
    await change("maker", [{ do: "remove", id: "three" }]);
    const again = await change("friend", steps, 1, id);
    expect(again.revision).toBe(3);
    expect(parts(again)).toEqual({ b: ["one", "two"] });
    const { rows } = await db.query("select author_id, revision, touched from book_changes order by revision");
    expect(rows).toEqual([{ author_id: user.friend, revision: 2, touched: ["b"] }, { author_id: user.maker, revision: 3, touched: ["b"] }]);
    await expect(as("maker", "select * from book_changes")).rejects.toThrow("permission denied");
    // A change that changes nothing makes no new revision.
    expect((await change("friend", [{ do: "patch", id: "one", type: "text", set: { x: 1 } }], 3)).revision).toBe(3);
  });

  it("never brings back what is gone", async () => {
    await change("maker", [{ do: "remove", id: "one" }, { do: "remove_spread", id: "c", ifBlank: true }, { do: "add_spread", id: "e", after: "d" }]);
    const after = await change("friend", [
      { do: "patch", id: "one", type: "text", set: { x: 9 } }, putText("c", "late"),
      { do: "move_spread", id: "c", after: "b" }, { do: "remove", id: "one" }, { do: "remove_spread", id: "c", ifBlank: false },
      { do: "patch", id: "two", type: "image", set: { x: 9 } },
    ]);
    expect(after.order).toEqual(["cover", "b", "d", "e"]);
    expect(parts(after)).toEqual({ cover: [], b: ["two"], d: [], e: [] });
  });

  it("orders spreads, keeps the cover outside and the count even", async () => {
    expect((await change("maker", [{ do: "move_spread", id: "d", after: "cover" }])).order).toEqual(["cover", "d", "b", "c"]);
    expect((await change("maker", [{ do: "move_spread", id: "cover", after: "c" }, { do: "remove_spread", id: "cover", ifBlank: false }])).order).toEqual(["cover", "d", "b", "c"]);
    // A friend wrote on a spread that was blank when it was taken out.
    await change("friend", [putText("c", "note")]);
    const kept = await change("maker", [{ do: "remove_spread", id: "c", ifBlank: true }, { do: "remove_spread", id: "d", ifBlank: true }]);
    expect(kept.order).toHaveLength(4);
    expect(kept.order.slice(0, 3)).toEqual(["cover", "b", "c"]);
    expect((await change("maker", [{ do: "add_spread", id: "x", after: "gone" }, { do: "add_spread", id: "y", after: "x" }])).order).toHaveLength(6);
    const shrunk = await change("maker", [{ do: "remove_spread", id: "x", ifBlank: true }]);
    expect(shrunk.order).toHaveLength(4);
    expect((await db.query<{ v: number }>("select (document->>'pageCount')::int as v from books")).rows[0].v).toBe(8);
    const many = Array.from({ length: 30 }, (_, i) => ({ do: "add_spread", id: `n${i}`, after: "c" }));
    await expect(change("maker", many)).rejects.toThrow("book is full");
  });

  it("lets in only what its writer allows", async () => {
    const own = await photo("friend", "members", false);
    const allowed = await photo("friend", "members", true);
    const secret = await photo("maker", "private", false);
    const plain = await photo("maker", "members", false);
    // The friend's own photo needs consent for somebody else's book, even from the friend.
    for (const who of ["friend", "maker", "owner"] as const) expect((await change(who, [picture("p", own.asset)])).refused, who).toBe(1);
    expect(await change("friend", [picture("p", allowed.asset), putText("b", "w", { memoryId: allowed.memory })])).toMatchObject({ refused: 0, assets: { [allowed.asset]: { width: 30, height: 20 } } });
    expect((await change("friend", [picture("q", plain.asset)])).refused).toBe(1);
    expect((await change("maker", [picture("q", plain.asset)])).refused).toBe(0);
    // Already there, so a friend may still move it.
    const moved = await change("friend", [{ do: "patch", id: "q", type: "image", set: { x: 7, id: "z", type: "text" } }]);
    expect(moved.spreads[1].elements.find((part) => part.id === "q")).toMatchObject({ x: 7, type: "image" });
    expect((await change("friend", [{ do: "patch", id: "q", type: "image", set: { assetId: own.asset } }])).refused).toBe(1);

    // Private ones are neither shown to friends nor lost with their spread.
    await change("maker", [{ ...picture("s", secret.asset), spread: "c" }]);
    expect(parts(await state("maker")).c).toEqual(["s"]);
    const seen = await state("friend");
    expect(parts(seen).c).toEqual([]);
    expect(seen!.assets).not.toHaveProperty(secret.asset);
    expect(await change("friend", [{ do: "remove_spread", id: "c", ifBlank: false }])).toMatchObject({ refused: 1, order: ["cover", "b", "c", "d"] });

    await as("friend", "update memories set digital_consent = false where id = $1", [allowed.memory]);
    expect(await state("maker")).toMatchObject({ lost: 2 });
    expect((await change("maker", [])).revision).toBeGreaterThan(moved.revision);
    expect(await state("maker")).toMatchObject({ lost: 0 });
  });

  it("is for approved members only, and only in this way", async () => {
    await expect(change("stranger", [])).rejects.toThrow("not in this album");
    await expect(change(null, [])).rejects.toThrow("permission denied");
    await expect(state(null)).rejects.toThrow("permission denied");
    expect(await state("stranger")).toBeNull();
    for (const who of ["maker", "friend"] as const) await expect(as(who, "update books set document = '{}'")).rejects.toThrow("permission denied");
    for (const steps of [[{ do: "explode" }], [{ do: "put", spread: "b", element: {} }], [{ do: "patch", id: "one", type: "text", set: 3 }], [{ do: "remove" }]]) {
      await expect(change("maker", steps)).rejects.toThrow("malformed change");
    }
    expect((await state("maker"))!.revision).toBe(1);
    await decide("friend", "revoked");
    await expect(change("friend", [putText("b", "late")])).rejects.toThrow("not in this album");
    expect(await state("friend")).toBeNull();
  });

  it("hands a leaving maker's books to the owner, without the maker's own things", async () => {
    const theirs = await photo("maker", "members", true);
    await change("maker", [picture("p", theirs.asset)]);
    await as("maker", "select publish_book($1)", [book]);
    await as("maker", "select leave_album($1)", [album]);
    expect(await state("maker")).toBeNull();
    const taken = await state("owner");
    expect(taken).toMatchObject({ mine: true, lost: 1 });
    expect(parts(taken).b).toEqual(["one", "two"]);
    expect((await db.query("select creator_id from shared_books")).rows).toEqual([{ creator_id: user.owner }]);
    await as("owner", "select publish_book($1)", [book]).catch(() => undefined);
    await change("owner", []);
    await as("owner", "select publish_book($1)", [book]);
  });

  it("holds decorations, and nothing it does not know", async () => {
    const heart = { id: "heart", type: "shape", x: 1, y: 1, w: 9, h: 9, design: "heart", color: "#b42318", lineMm: 0 };
    expect(await change("friend", [{ do: "put", spread: "b", element: heart }])).toMatchObject({ refused: 0 });
    await change("maker", [{ do: "patch", id: "heart", type: "shape", set: { color: "#3248be" } }]);
    expect((await state("friend"))!.spreads[1].elements).toContainEqual({ ...heart, color: "#3248be" });
    await expect(change("friend", [{ do: "put", spread: "b", element: { ...heart, id: "x", type: "script" } }])).rejects.toThrow("malformed");
    expect(await value("friend", "book_part_types()")).toEqual(["image", "text", "stroke", "shape"]);
    // Taken back: what is there stays, new ones wait.
    await db.exec(rollbackSql("20261228060000_materials"));
    expect((await state("friend"))!.spreads[1].elements.map((e) => e.id)).toContain("heart");
    await expect(change("friend", [{ do: "put", spread: "b", element: { ...heart, id: "y" } }])).rejects.toThrow("malformed");
    await db.exec(readFileSync("supabase/migrations/20261228060000_materials.sql", "utf8"));
    await change("friend", [{ do: "put", spread: "b", element: { ...heart, id: "y" } }]);
  });

  it("keeps a text for the one who is typing, for a short while", async () => {
    const [mine, theirs] = [randomUUID(), randomUUID()];
    const hold = (who: Who, session: string, part = "one") => value<{ held: boolean; by: string; revision: number }>(who, "hold_text($1, $2, $3)", [book, part, session]);
    const release = (who: Who, session: string) => as(who, "select release_text($1, 'one', $2)", [book, session]);
    const save = (who: Who, session: string | null, steps: unknown[]) =>
      value<State & { shut: number }>(who, "change_book($1, $2, $3::jsonb, null, $4)", [book, randomUUID(), JSON.stringify(steps), session]);
    const say = (text: string) => [{ do: "patch", id: "one", type: "text", set: { text } }];
    const words = async () => (await state("maker"))!.spreads[1].elements[0]?.text;

    expect(await hold("maker", mine)).toEqual({ held: true, by: user.maker, revision: 1 });
    expect(await hold("friend", theirs)).toMatchObject({ held: false, by: user.maker });
    // Knowing the session is not enough, and another window of the same person waits too.
    expect(await hold("friend", mine)).toMatchObject({ held: false });
    expect(await hold("maker", randomUUID())).toMatchObject({ held: false });
    expect(await save("friend", mine, say("x"))).toMatchObject({ shut: 1 });

    const mixed = await save("friend", theirs, [...say("친구"), { do: "remove", id: "one" }, { do: "remove_spread", id: "b", ifBlank: false }, { ...putText("b", "one") }, { do: "patch", id: "two", type: "text", set: { x: 8 } }]);
    expect(mixed).toMatchObject({ shut: 4, refused: 0 });
    expect(mixed.spreads[1].elements).toMatchObject([{ id: "one", text: "one" }, { id: "two", x: 8 }]);
    expect(await save("maker", mine, say("나"))).toMatchObject({ shut: 0 });
    expect(await words()).toBe("나");

    await release("friend", mine); // not theirs to let go
    expect(await hold("friend", theirs)).toMatchObject({ held: false });
    await db.query("update text_locks set expires_at = now() - interval '1 second'");
    expect(await save("friend", null, say("늦은 친구"))).toMatchObject({ shut: 0 });
    expect(await hold("friend", theirs)).toMatchObject({ held: true, revision: 4 });
    expect(await hold("maker", mine)).toMatchObject({ held: false, by: user.friend });
    await decide("friend", "revoked");
    expect(await hold("maker", mine)).toMatchObject({ held: true });
    await release("maker", mine);
    expect((await db.query("select * from text_locks")).rows).toEqual([]);

    for (const who of ["friend", "stranger"] as const) await expect(hold(who, theirs)).rejects.toThrow("not in this album");
    for (let i = 0; i < 5; i++) await hold("maker", mine, `p${i}`);
    await expect(hold("maker", mine, "p6")).rejects.toThrow("too many texts held");
    await expect(as("maker", "select * from text_locks")).rejects.toThrow("permission denied");
    await expect(as("maker", "select private.change_book($1, $2, '[]', null)", [book, randomUUID()])).rejects.toThrow("permission denied");
  });

  it("moves everyone to a new room when somebody leaves", async () => {
    type Room = { room: string; me: string; people: { id: string; name: string }[] } | null;
    const room = (who: Who) => value<Room>(who, "book_room($1)", [book]);
    const may = (who: Who | null, topic: string, extension: string) => db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [who ? JSON.stringify({ sub: user[who] }) : "", topic]);
      await tx.exec(`set local role ${who ? "authenticated" : "anon"}`);
      try {
        await tx.query("insert into realtime.messages (topic, extension) values ($1, $2)", [topic, extension]);
        return (await tx.query("select id from realtime.messages where extension = $1", [extension])).rows.length > 0;
      } catch {
        return false;
      } finally {
        await tx.rollback();
      }
    });
    // The clock here counts whole milliseconds, so both may have joined "at once".
    await db.query("update album_members set created_at = created_at + interval '1 second' where user_id = $1", [user.friend]);
    const before = (await room("friend"))!;
    expect(before).toMatchObject({ me: user.friend, people: [{ id: user.owner, name: "owner" }, { id: user.maker }, { id: user.friend }] });
    expect(await room("stranger")).toBeNull();
    const topic = `room:${book}:${before.room}`;
    for (const extension of ["broadcast", "presence"]) {
      for (const who of ["owner", "maker", "friend"] as const) expect(await may(who, topic, extension), who).toBe(true);
      for (const who of ["stranger", null] as const) expect(await may(who, topic, extension), String(who)).toBe(false);
      for (const other of [`room:${book}:${randomUUID()}`, `room:${randomUUID()}:${before.room}`, `book:${book}`, `room:${book}`]) expect(await may("friend", other, extension), other).toBe(false);
    }
    await db.exec("delete from realtime.messages");
    await as("friend", "select leave_album($1)", [album]);
    const after = (await room("maker"))!;
    expect(after.room).not.toBe(before.room);
    expect(after.people).toHaveLength(2);
    expect(await room("friend")).toBeNull();
    for (const old of [topic, `room:${book}:${after.room}`]) expect(await may("friend", old, "presence")).toBe(false);
    expect(await may("maker", topic, "presence")).toBe(false);
    expect((await db.query("select topic, event, payload from realtime.messages where event = 'room'")).rows).toEqual([{ topic: `book:${book}`, event: "room", payload: {} }]);
  });

  it("sends everything when the steps in between are not known any more", async () => {
    await change("maker", [putText("c", "x")]);
    await db.query("update book_changes set touched = null");
    expect(Object.keys(parts(await state("friend", 1)))).toHaveLength(4);
    expect(Object.keys(parts(await state("friend", 99)))).toHaveLength(4);
  });

  it("converts older books once, keeps a copy, and can be taken back", async () => {
    const old = { schemaVersion: 2, fontVersion: "f", pageCount: 4, spreads: [{ elements: [text("el-1"), text("el-2")] }, { elements: [text("el-3")] }] };
    await db.exec(presenceBack);
    await db.exec(rollback);
    await db.query("update books set document = $1", [old]);
    const { rows: [before] } = await db.query<{ revision: number; updated_at: Date }>("select revision, updated_at from books");
    const signals = async () => (await db.query("select id from realtime.messages")).rows.length;
    const heard = await signals();

    const convert = async () => {
      await db.exec("drop table private.books_before_v3");
      const names = [...migration.matchAll(/^create function (\w+\.\w+)/gm)].map((match) => match[1]);
      await db.exec("drop trigger album_members_hand_over on album_members");
      for (const name of names) await db.exec(`drop function if exists ${name}`);
      await db.exec(migration);
    };
    await convert();
    const { rows: [after] } = await db.query<{ revision: number; updated_at: Date; document: { schemaVersion: number; spreads: State["spreads"] } }>("select revision, updated_at, document from books");
    expect(after).toMatchObject({ revision: before.revision, updated_at: before.updated_at, document: { schemaVersion: 3, pageCount: 4, fontVersion: "f" } });
    expect(await signals()).toBe(heard);
    const { spreads } = after.document;
    const ids = [...spreads.map((s) => s.id), ...spreads.flatMap((s) => s.elements.map((e) => e.id))];
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(spreads.map((s) => s.elements.map((e) => e.text))).toEqual([["el-1", "el-2"], ["el-3"]]);
    expect((await db.query<{ document: object }>("select document from private.books_before_v3")).rows[0].document).toEqual(old);
    await expect(as("maker", "select * from private.books_before_v3")).rejects.toThrow("permission denied");

    // The later migration goes on again, and off, without a trace.
    await db.exec(presence);
    await db.exec(presenceBack);
    // Changes made since stay when going back, and the app from before can save again.
    await change("friend", [{ do: "patch", id: spreads[1].elements[0].id, type: "text", set: { text: "고침" } }] satisfies Step[]);
    await db.exec(rollback);
    const { rows: [back] } = await db.query<{ document: typeof old }>("select document from books");
    expect(back.document.schemaVersion).toBe(2);
    expect(Object.keys(back.document.spreads[1])).toEqual(["elements"]);
    expect(back.document.spreads[1].elements[0].text).toBe("고침");
    expect((await as("maker", "update books set document = $1", [old])).affectedRows).toBe(1);
  });
});
