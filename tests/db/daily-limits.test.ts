import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, openLocalDb, queryAs, rollbackSql } from "./local-db";

describe("what one person may add in a day", () => {
  let db: PGlite;
  let maker: string, friend: string;
  const album = randomUUID();
  const as = (who: string, sql: string, params: unknown[] = []) => queryAs(db, { sub: who }, sql, params);
  const addAlbum = (who: string) => as(who, "insert into albums (id, title) values ($1, '앨범')", [randomUUID()]);
  const addFile = (who: string) => as(who, "insert into storage.objects (bucket_id, name) values ('orders', $1)", [`${who}/${randomUUID()}.pdf`]);

  beforeAll(async () => {
    db = await openLocalDb();
    maker = await addUser(db, "maker@example.com", { display_name: "만든이" });
    friend = await addUser(db, "friend@example.com", { display_name: "친구" });
    await as(maker, "insert into albums (id, title) values ($1, '앨범')", [album]);
  });
  afterAll(() => db.close());

  it("stops one person's albums, not another's, and lets them go on a day later", async () => {
    for (let i = 1; i < 30; i++) await addAlbum(maker);
    await expect(addAlbum(maker)).rejects.toMatchObject({ code: "PT429" });
    await addAlbum(friend);
    await db.query("update albums set created_at = now() - interval '25 hours' where owner_id = $1 and id <> $2", [maker, album]);
    await addAlbum(maker);
  });
  it("counts photos that come in one request too", async () => {
    const send = (n: number) => as(maker, "insert into assets (id, album_id, width, height, byte_size) select gen_random_uuid(), $1, 1, 1, 1 from generate_series(1, $2::int)", [album, n]);
    await expect(send(501)).rejects.toMatchObject({ code: "PT429" });
    await send(500);
    await expect(send(1)).rejects.toMatchObject({ code: "PT429" });
  });
  it("cannot be avoided by claiming an earlier time", async () => {
    await expect(as(maker, "insert into albums (id, title, created_at) values ($1, '앨범', '2020-01-01')", [randomUUID()])).rejects.toThrow(/permission denied/);
    await expect(as(friend, "update assets set created_at = '2020-01-01'")).rejects.toThrow(/permission denied/);
  });
  it("stops print files that no order uses", async () => {
    for (let i = 0; i < 30; i++) await addFile(maker);
    await expect(addFile(maker)).rejects.toThrow(/row-level security/);
    await addFile(friend);
  });
  it("can be taken back", async () => {
    await db.exec(rollbackSql("20261229000000_daily_limits"));
    await addFile(maker);
    await as(maker, "insert into assets (id, album_id, width, height, byte_size) values ($1, $2, 1, 1, 1)", [randomUUID(), album]);
  });
});
