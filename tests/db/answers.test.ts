import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("answers people are told, and asking for the permission to give a photo away", () => {
  let db: PGlite;
  let album: string;
  const people = ["owner", "friend", "other"] as const;
  type Who = (typeof people)[number];
  const user = {} as Record<Who, string>;
  const as = <T = Record<string, unknown>>(who: Who | null, sql: string, params: unknown[] = []) => queryAs<T>(db, who && { sub: user[who] }, sql, params);
  const one = async <T>(who: Who | null, sql: string, params: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, params)).rows[0].v;
  const ask = async (who: Who) => as(who, "select join_album($1)", [await one("owner", "create_invite($1)", [album])]);
  const decide = (who: Who, decision: string) => one("owner", "decide_member($1, $2, $3)", [album, user[who], decision]);
  const told = (who: Who) => one<{ title: string; answer: string }[]>(who, "my_answers()");
  async function join(who: Who) {
    await ask(who);
    await decide(who, "approved");
  }
  async function photo(who: Who, gift: boolean | null) {
    const [asset, memory] = [randomUUID(), randomUUID()];
    await as(who, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 10, 10, 10)", [asset, album]);
    for (const name of ["print.jpg", "view.webp", "thumb.webp"]) await as(who, "insert into storage.objects (bucket_id, name) values ('photos', $1)", [`${asset}/${name}`]);
    await as(who, "update assets set status = 'ready' where id = $1", [asset]);
    await as(who, "select create_memory($1, $2, '글', null, $3, 'members', true, false, $4)", [memory, album, [asset], gift]);
    return { asset, memory };
  }
  async function makeBook(who: Who, placed: { asset: string; memory: string }[]) {
    const id = randomUUID();
    const elements = placed.flatMap(({ asset, memory }, i) => [{ id: `p${i}`, type: "image", assetId: asset }, { id: `w${i}`, type: "text", memoryId: memory }]);
    await as(who, "insert into books (id, album_id, title, document) values ($1, $2, '우리 책', $3)", [id, album, { pageCount: 4, spreads: [{ id: "a", elements }, { id: "b", elements: [] }] }]);
    return id;
  }
  const asked = (who: Who) => one<{ title: string; asked_by: string; memories: number; photos: string[] }[]>(who, "gifts_asked_of_me($1)", [album]);

  beforeEach(async () => {
    db = await openLocalDb();
    for (const who of people) user[who] = await addUser(db, `${who}@example.com`, { display_name: who });
    album = (await as<{ id: string }>("owner", "insert into albums (title) values ('여름') returning id")).rows[0].id;
  });

  it("tells who was turned away or removed, until they put it away or ask again", async () => {
    await ask("friend");
    expect(await told("friend")).toEqual([]);
    await decide("friend", "rejected");
    expect(await told("friend")).toMatchObject([{ title: "여름", answer: "rejected" }]);
    expect(await told("owner")).toEqual([]);
    expect(await told("other")).toEqual([]);
    await one("other", "forget_answer($1)", [album]);
    expect(await told("friend")).toHaveLength(1);
    await one("friend", "forget_answer($1)", [album]);
    expect(await told("friend")).toEqual([]);

    await join("other");
    expect(await told("other")).toEqual([]);
    await decide("other", "revoked");
    expect(await told("other")).toMatchObject([{ title: "여름", answer: "removed" }]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await ask("other");
    expect(await told("other")).toEqual([]);
    await expect(as("other", "update album_members set answer = 'removed'")).rejects.toThrow(/permission denied/);
    await expect(one(null, "my_answers()")).rejects.toThrow(/permission denied/);
  });

  it("says nothing to someone who left or gave up asking", async () => {
    await join("friend");
    await one("friend", "leave_album($1)", [album]);
    expect(await told("friend")).toEqual([]);
    await ask("other");
    await one("other", "leave_album($1)", [album]);
    expect(await told("other")).toEqual([]);
  });

  it("asks writers whose photos a gift leaves out, once, and shows the photo after a yes", async () => {
    await join("friend");
    await join("other");
    const [a, open, b] = [await photo("friend", false), await photo("friend", null), await photo("other", false)];
    const book = await makeBook("owner", [a, open, b, await photo("owner", false)]);
    const withheld = async () => new Set((await one<{ withheld: { memory_id: string }[] }>("owner", "book_sharing($1)", [book])).withheld.map((part) => part.memory_id));
    expect(await withheld()).toEqual(new Set([a.memory, b.memory]));
    await expect(one("friend", "ask_for_gift($1)", [book])).rejects.toThrow("not your book");
    expect(await one("owner", "ask_for_gift($1)", [book])).toBe(2);
    expect(await one("owner", "ask_for_gift($1)", [book])).toBe(0);
    expect(await asked("friend")).toMatchObject([{ title: "우리 책", asked_by: "owner", memories: 1, photos: [a.asset] }]);
    expect(await asked("owner")).toEqual([]);
    // Not mixed up with printing.
    expect(await one("friend", "asked_of_me($1)", [album])).toEqual([]);
    await expect(as("friend", "insert into gift_asks (book_id, memory_id, album_id, author_id, asked_by) values ($1, $2, $3, $4, $4)", [book, open.memory, album, user.friend])).rejects.toThrow(/permission denied/);

    await as("other", "select answer_gift_ask($1, false)", [book]);
    await as("friend", "select answer_gift_ask($1, true)", [book]);
    expect(await withheld()).toEqual(new Set([b.memory]));
    expect((await as("friend", "select print_consent, gift_consent from memories where id = $1", [a.memory])).rows).toEqual([{ print_consent: false, gift_consent: true }]);
    expect((await as("friend", "select gift_consent from memories where id = $1", [open.memory])).rows).toEqual([{ gift_consent: null }]);
    expect((await as("owner", "select memory_id, declined from gift_asks")).rows).toEqual([{ memory_id: b.memory, declined: true }]);
    expect(await one("owner", "ask_for_gift($1)", [book])).toBe(0); // no means no
    await as("other", "update memories set gift_consent = true where id = $1", [b.memory]);
    expect((await as("owner", "select * from gift_asks")).rows).toEqual([]);
  });

  it("forgets what was asked of or by someone who goes", async () => {
    await join("friend");
    await join("other");
    await one("friend", "ask_for_gift($1)", [await makeBook("friend", [await photo("other", false)])]);
    await one("owner", "ask_for_gift($1)", [await makeBook("owner", [await photo("friend", false)])]);
    const left = async () => (await db.query("select * from gift_asks")).rows.length;
    expect(await left()).toBe(2);
    await decide("friend", "revoked");
    expect(await left()).toBe(0);
  });

  it("can be taken back and put on again", async () => {
    await db.exec(rollbackSql("20270101040000_answers"));
    await expect(told("owner")).rejects.toThrow("does not exist");
    await db.exec(readFileSync("supabase/migrations/20270101040000_answers.sql", "utf8"));
    expect(await told("owner")).toEqual([]);
  });
});
