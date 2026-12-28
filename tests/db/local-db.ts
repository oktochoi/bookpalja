// The real migrations on an in-memory Postgres, with the few Supabase parts they rely on.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite, type Results } from "@electric-sql/pglite";

const MIGRATIONS = "supabase/migrations";
export type Claims = { sub: string; is_anonymous?: boolean };

const options = { parsers: { 1082: (date: string) => date } }; // dates as text, like PostgREST
let template: Promise<File | Blob> | undefined;

/** A fresh database each time; setting one up is slow, so later ones are copies of the first. */
export async function openLocalDb() {
  template ??= migrate().then(async (db) => {
    const copy = await db.dumpDataDir("none");
    await db.close();
    return copy;
  });
  return PGlite.create({ ...options, loadDataDir: await template });
}

/** A rollback without the line that keeps it from being run by mistake. */
export const rollbackSql = (name: string) => readFileSync(`supabase/rollback/${name}.sql`, "utf8").replace(/^do \$stop\$.*$/m, "");

/** The database as it was after the migrations up to one of them. */
export async function migrate(last = "9") {
  const db = await PGlite.create(options);
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    -- As on Supabase, new tables start out open; the migration has to close them.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      email text unique,
      raw_user_meta_data jsonb default '{}',
      is_anonymous boolean generated always as (email is null) stored
    );
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as
      $$ select (auth.jwt() ->> 'sub')::uuid $$;
    create schema storage;
    grant usage on schema storage to anon, authenticated;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text references storage.buckets (id),
      name text not null,
      created_at timestamptz default now(),
      unique (bucket_id, name)
    );
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    -- Only what the migrations use of Supabase Realtime.
    create schema realtime;
    grant usage on schema realtime to anon, authenticated;
    create table realtime.messages (
      id bigint generated always as identity primary key,
      topic text not null, extension text not null, payload jsonb, event text, private boolean
    );
    alter table realtime.messages enable row level security;
    grant select, insert on realtime.messages to anon, authenticated;
    create function realtime.topic() returns text language sql stable as
      $$ select nullif(current_setting('realtime.topic', true), '') $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
      language sql as $$ insert into realtime.messages (topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$;
  `);
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql") && f.slice(0, last.length) <= last).sort()) {
    await db.exec(readFileSync(`${MIGRATIONS}/${file}`, "utf8"));
  }
  return db;
}

export async function addUser(db: PGlite, email: string | null, metadata: object = {}): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, JSON.stringify(metadata)],
  );
  return rows[0].id;
}

/** Runs one statement with the rights a browser session would have. */
export function queryAs<T>(db: PGlite, claims: Claims | null, sql: string, params: unknown[] = []): Promise<Results<T>> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
    await tx.exec(`set local role ${claims ? "authenticated" : "anon"}`);
    return tx.query<T>(sql, params);
  });
}
