import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, migrate, openLocalDb, queryAs, rollbackSql } from "./local-db";

const read = (path: string) => readFileSync(`supabase/${path}`, "utf8");
const UNDO = read("rollback/20261227235000_shared_editing.sql");
const REPAIR = read("repair/restore_editing.sql");
const text = (id: string, words: string) => ({ id, type: "text", x: 10, y: 10, w: 50, h: 10, rotation: 0, zIndex: 1, text: words, fontId: "pretendard-regular", sizePt: 12, color: "#22241f", align: "left", lineHeight: 1.6 });
/** Everything that can differ between two databases: functions with their rights, columns, policies, triggers, table rights. */
const SHAPE = `
  select 'function' kind, p.oid::regprocedure::text || ' ' || md5(p.prosrc) || p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') what
    from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  union all select 'column', table_schema || '.' || table_name || '.' || column_name || ' ' || data_type || is_nullable || coalesce(column_default, '') from information_schema.columns where table_schema in ('public', 'private')
  union all select 'policy', schemaname || '.' || tablename || ' ' || policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') from pg_policies
  union all select 'trigger', tgrelid::regclass || ' ' || pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal
  union all select 'index', indexdef from pg_indexes where schemaname in ('public', 'private')
  union all select 'table', c.oid::regclass || ' ' || c.relrowsecurity || coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '') from pg_class c where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
  union all select 'column right', grantee || table_name || column_name || privilege_type from information_schema.column_privileges where table_schema = 'public' and grantee in ('anon', 'authenticated')
  order by 1, 2`;

describe("a database whose shared editing was taken back by mistake", () => {
  let db: PGlite;
  let maker: string;
  const [album, book] = [randomUUID(), randomUUID()];
  const stored = async () => (await db.query<{ document: { schemaVersion: number; spreads: { id?: string; elements: unknown[] }[] }; revision: number }>("select document, revision from public.books where id = $1", [book])).rows[0];
  const change = (steps: unknown[]) => queryAs<{ state: { spreads: { id: string }[]; shut: number } }>(db, { sub: maker }, "select public.change_book($1, $2, $3::jsonb, null, $4) state", [book, randomUUID(), JSON.stringify(steps), randomUUID()]);

  beforeAll(async () => {
    db = await migrate("20261227235000");
    maker = await addUser(db, "maker@example.com", { display_name: "만든이" });
    await db.exec("alter table public.books disable trigger user");
    await db.query("insert into public.albums (id, owner_id, title) values ($1, $2, '앨범')", [album, maker]);
    await db.query("insert into public.album_members (album_id, user_id, status) values ($1, $2, 'approved') on conflict do nothing", [album, maker]);
    await db.query("insert into public.books (id, album_id, creator_id, title, document) values ($1, $2, $3, '책', $4)", [book, album, maker, JSON.stringify({
      schemaVersion: 3, pageCount: 4, spreads: [{ id: "cover", elements: [text("a", "표지")] }, { id: "inside", elements: [text("b", "첫눈 온 날")] }],
    })]);
    await db.exec("alter table public.books enable trigger user");
  });
  afterAll(() => db.close());

  it("stops at a rollback that is run by mistake", async () => {
    const before = await stored();
    await expect(db.exec(UNDO)).rejects.toThrow("되돌리기용");
    expect(await stored()).toEqual(before);
  });
  it("gets everything back, and the books keep what is in them", async () => {
    const before = await stored();
    await db.exec(rollbackSql("20261227235000_shared_editing"));
    expect((await stored()).document.schemaVersion).toBe(2);
    await expect(db.exec(read("migrations/20261228000000_presence.sql"))).rejects.toThrow("does not exist"); // what the user saw

    await db.exec(REPAIR);
    const after = await stored();
    expect(after.document.schemaVersion).toBe(3);
    expect(after.document.spreads.map((s) => s.elements)).toEqual(before.document.spreads.map((s) => s.elements));
    expect(new Set(after.document.spreads.map((s) => s.id)).size).toBe(2);
    expect(after.revision).toBe(before.revision);

    // Saving works again, also for an editor that was open all along.
    await change([{ do: "patch", id: "b", type: "text", set: { text: "첫눈 온 날!" } }, { do: "put", spread: after.document.spreads[1].id, element: text("c", "새 글") }]);
    expect((await stored()).document.spreads[1].elements).toMatchObject([{ id: "b", text: "첫눈 온 날!" }, { id: "c" }]);
  });
  it("ends up the same as a database that was never taken back", async () => {
    await db.exec(read("migrations/20261228060000_materials.sql")); // later ones go on top as usual
    await db.exec(read("migrations/20261228090000_album_covers.sql"));
    await db.exec(read("migrations/20261229000000_daily_limits.sql"));
    await db.exec(read("migrations/20261230000000_paid_orders.sql"));
    await db.exec(read("migrations/20261231000000_people.sql"));
    await db.exec(read("migrations/20270101000000_consent.sql"));
    await db.exec(read("migrations/20270101010000_album_news.sql"));
    await db.exec(read("migrations/20270101020000_empty_frames.sql"));
    await db.exec(read("migrations/20270101030000_memory_photos.sql"));
    await db.exec(read("migrations/20270101040000_answers.sql"));
    const whole = await openLocalDb();
    expect((await db.query(SHAPE)).rows).toEqual((await whole.query(SHAPE)).rows);
    await whole.close();
  });
  it("does nothing when it is run again", async () => {
    const before = await stored();
    await expect(db.exec(REPAIR)).rejects.toThrow("이미 복구");
    await db.exec("rollback");
    expect(await stored()).toEqual(before);
  });
});
