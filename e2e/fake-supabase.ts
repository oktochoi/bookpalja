// A stand-in for Supabase in browser tests. Data goes through the real
// migrations and RLS on an in-memory Postgres; only sign-in, file bytes and
// the small part of the REST API that the app calls are imitated.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { type Claims, addUser, openLocalDb, queryAs } from "../tests/db/local-db.ts";

type Account = { id: string; /** Empty for people who joined with just a name. */ email: string; password: string; confirmed: boolean; name: string; joining?: string };
type Reply = { status?: number; body?: unknown; headers?: Record<string, string>; raw?: { data: Buffer; type: string } };

const db = await openLocalDb();
const accounts = new Map<string, Account>();
const refreshTokens = new Map<string, Account>();
const codes = new Map<string, { account: Account; challenge: string; email: string }>();
const guests = new Map<string, Account>();
/** What would have been emailed: address → link. */
const mailbox = new Map<string, { link: string; html: string }>();
/** The secrets in those of our own emails. */
const tokens = new Map<string, { account: Account; email: string; type: string }>();
/** Address of the one account whose database calls fail. */
let restDown: string | null = null;

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text: string) => createHmac("sha256", "test-only").update(text).digest("base64url");
const fail = (status: number, code: string): Reply => ({ status, body: { code, error_code: code, msg: code } });
const userOf = (account: Account) => ({
  id: account.id, aud: "authenticated", role: "authenticated", email: account.email,
  app_metadata: {}, user_metadata: { display_name: account.name, joining: account.joining }, identities: [], created_at: new Date().toISOString(),
});

function session(account: Account): Reply {
  const now = Math.floor(Date.now() / 1000);
  const text = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: account.id, role: "authenticated", aud: "authenticated", email: account.email, is_anonymous: !account.email, session_id: randomUUID(), iat: now, exp: now + 3600 })}`;
  const refresh = randomUUID();
  refreshTokens.set(refresh, account);
  return { body: { access_token: `${text}.${sign(text)}`, refresh_token: refresh, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: userOf(account) } };
}

function claimsOf(request: IncomingMessage): (Claims & { email: string }) | null {
  const [head, body, signature] = (request.headers.authorization ?? "").replace("Bearer ", "").split(".");
  return signature && sign(`${head}.${body}`) === signature ? JSON.parse(Buffer.from(body, "base64url").toString()) : null;
}

function mail(template: "confirm-signup" | "reset-password" | "change-email", account: Account, body: { code_challenge?: string }, url: URL, email = account.email) {
  const code = randomUUID();
  codes.set(code, { account, challenge: body.code_challenge ?? "", email });
  const link = new URL(url.searchParams.get("redirect_to")!);
  link.searchParams.set("code", code);
  const hash = randomUUID();
  tokens.set(hash, { account, email, type: { "confirm-signup": "email", "reset-password": "recovery", "change-email": "email_change" }[template] });
  const back = url.searchParams.get("redirect_to")!;
  // As Go does in an address: whole at its start, encoded in its query.
  const values: Record<string, string> = { SiteURL: new URL(back).origin, TokenHash: hash, RedirectTo: encodeURIComponent(back) };
  const html = readFileSync(`supabase/templates/${template}.html`, "utf8").replace(/\{\{ \.(\w+) \}\}/g, (_, name) => values[name]);
  mailbox.set(email, { link: link.toString(), html });
}

async function auth(path: string, request: IncomingMessage, url: URL, body: Record<string, string> & { code_challenge?: string; data?: { display_name?: string; joining?: string } }): Promise<Reply> {
  const account = accounts.get(body.email ?? "");
  if (path === "signup" && !body.email) {
    const guest = { id: await addUser(db, null, body.data), email: "", password: "", confirmed: true, name: body.data?.display_name ?? "" };
    guests.set(guest.id, guest);
    return session(guest);
  }
  if (path === "signup") {
    if (body.email.startsWith("no-mail-")) return { status: 500, body: { code: "unexpected_failure", msg: "Error sending confirmation email" } };
    if (!account) {
      const name = body.data?.display_name ?? "";
      const created = { id: await addUser(db, body.email, body.data), email: body.email, password: body.password, confirmed: false, name, joining: body.data?.joining };
      accounts.set(created.email, created);
      mail("confirm-signup", created, body, url);
      return { body: userOf(created) };
    }
    return { body: { ...userOf(account), id: randomUUID() } };
  }
  if (path === "token") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      if (!account || account.password !== body.password) return fail(400, "invalid_credentials");
      return account.confirmed ? session(account) : fail(400, "email_not_confirmed");
    }
    if (grant === "pkce") {
      const found = codes.get(body.auth_code);
      const challenge = createHash("sha256").update(body.code_verifier ?? "").digest("base64url");
      if (!found || found.challenge !== challenge) return fail(400, "bad_code_verifier");
      codes.delete(body.auth_code);
      found.account.confirmed = true;
      found.account.email = found.email;
      accounts.set(found.email, found.account);
      return session(found.account);
    }
    const refreshed = refreshTokens.get(body.refresh_token);
    return refreshed ? session(refreshed) : fail(400, "refresh_token_not_found");
  }
  if (path === "verify") {
    const found = tokens.get(body.token_hash);
    if (!found || found.type !== body.type) return fail(403, "otp_expired");
    tokens.delete(body.token_hash);
    Object.assign(found.account, { confirmed: true, email: found.email });
    accounts.set(found.email, found.account);
    return session(found.account);
  }
  if (path === "resend") {
    if (account && !account.confirmed) mail("confirm-signup", account, body, url);
    return { body: {} };
  }
  if (path === "recover") {
    if (account) mail("reset-password", account, body, url);
    return { body: {} };
  }
  const claims = claimsOf(request);
  const me = claims && (accounts.get(claims.email) ?? guests.get(claims.sub));
  if (path === "logout") return { status: 204 };
  if (!me) return fail(401, "bad_jwt");
  if (path === "user" && request.method === "PUT" && body.email) {
    if (account) return fail(422, "email_exists");
    mail("change-email", me, body, url, body.email);
  } else if (path === "user" && request.method === "PUT") {
    if (body.password === me.password) return fail(422, "same_password");
    me.password = body.password;
  }
  return path === "user" ? { body: userOf(me) } : fail(404, "not_found");
}

const name = (text: string) => {
  if (!/^[a-z_]+$/.test(text)) throw new Error(`unsupported name: ${text}`);
  return `"${text}"`;
};

/** Turns PostgREST filters into SQL; throws on anything the app does not use. */
function filters(url: URL, params: unknown[]) {
  const where: string[] = [];
  const order: string[] = [];
  let limit = "";
  for (const [key, value] of url.searchParams) {
    if (key === "select" || key === "columns") continue;
    if (key === "limit") limit += ` limit ${Number(value)}`;
    else if (key === "or") {
      const either = value.slice(1, -1).split(",").map((part) => {
        const [column, is, wanted] = part.split(".");
        if (is !== "eq") throw new Error(`unsupported filter: or=${value}`);
        return `${name(column)}::text = $${params.push(wanted)}`;
      });
      where.push(`(${either.join(" or ")})`);
    } else if (key === "offset") limit += ` offset ${Number(value)}`;
    else if (key === "order") {
      for (const part of value.split(",")) {
        const [column, direction, nulls] = part.split(".");
        order.push(`${name(column)} ${direction === "desc" ? "desc" : "asc"}${nulls === "nullslast" ? " nulls last" : ""}`);
      }
    } else if (value.startsWith("eq.")) where.push(`${name(key)}::text = $${params.push(value.slice(3))}`);
    else if (value.startsWith("in.(")) where.push(`${name(key)}::text = any ($${params.push(value.slice(4, -1).split(","))}::text[])`);
    else if (value === "not.is.null") where.push(`${name(key)} is not null`);
    else throw new Error(`unsupported filter: ${key}=${value}`);
  }
  return { where: where.length ? ` where ${where.join(" and ")}` : "", tail: `${order.length ? ` order by ${order}` : ""}${limit}` };
}

const columns = (selected: string) => (selected === "*" ? "*" : String(selected.split(",").map(name)));

let missing: string | null = null;
async function rest(path: string, request: IncomingMessage, url: URL, body: Record<string, unknown>): Promise<Reply> {
  const claims = claimsOf(request);
  if (claims && claims.email === restDown) return { status: 503, body: { code: "PGRST000", message: "down" } };
  const keys = Object.keys(body);
  const params: unknown[] = Object.values(body);
  try {
    if (path.startsWith("rpc/")) {
      if (path.slice(4) === missing) return { status: 404, body: { code: "PGRST202", message: "Could not find the function" } };
      if (path === "rpc/delete_account") accounts.delete(claims!.email);
      const { rows, fields } = await queryAs<{ result: unknown }>(db, claims, `select ${name(path.slice(4))}(${keys.map((key, i) => `${name(key)} => $${i + 1}`)}) as result`, params);
      return fields[0].dataTypeID === 2278 ? { status: 204 } : { body: rows[0].result }; // 2278: void
    }
    const table = name(path);
    if (request.method === "POST") {
      await queryAs(db, claims, `insert into ${table} (${keys.map(name)}) values (${keys.map((_, i) => `$${i + 1}`)})`, params);
      return { status: 201 };
    }
    const selected = url.searchParams.get("select");
    const { where, tail } = filters(url, params);
    if (request.method === "PATCH" || request.method === "DELETE") {
      if (!where) throw new Error("refusing to change every row");
      const change = request.method === "PATCH" ? `update ${table} set ${keys.map((key, i) => `${name(key)} = $${i + 1}`)}` : `delete from ${table}`;
      const { rows } = await queryAs(db, claims, `${change}${where}${selected ? ` returning ${columns(selected)}` : ""}`, params);
      return selected ? { body: rows } : { status: 204 };
    }
    const { rows } = await queryAs(db, claims, `select ${columns(selected!)} from ${table}${where}${tail}`, params);
    return { body: rows, headers: { "content-range": `0-${rows.length}/${rows.length}` } };
  } catch (error) {
    const { code = "TEST", message } = error as { code?: string; message: string };
    if (code === "TEST") console.error(message);
    return { status: code === "23505" ? 409 : code === "42501" ? 403 : 400, body: { code, message } };
  }
}

const files = new Map<string, { data: Buffer; type: string; owner: string }>();
let stuck = false;
let failingUploads = { email: "", left: 0 };

/** Access goes through the real policies on storage.objects; the bytes stay in memory. */
async function storage(path: string, request: IncomingMessage, data: Buffer, body: { prefixes?: string[] }): Promise<Reply> {
  const claims = claimsOf(request);
  const refused: Reply = { status: 400, body: { statusCode: "404", error: "not_found", message: "Object not found" } };
  const [, bucket, address] = /^object\/([a-z]+)\/?(.*)$/.exec(path)!;
  const file = decodeURIComponent(address);
  const key = `${bucket}/${file}`;
  if (request.method === "GET") {
    const { rows } = await queryAs(db, claims, "select name from storage.objects where bucket_id = $1 and name = $2", [bucket, file]);
    return rows.length ? { raw: files.get(key)! } : refused;
  }
  if (request.method === "DELETE") {
    if (stuck) return { status: 500, body: { statusCode: "500", error: "down", message: "down" } };
    const { rows } = await queryAs<{ name: string }>(db, claims, "delete from storage.objects where bucket_id = $1 and name = any ($2) returning name", [bucket, body.prefixes]);
    for (const row of rows) files.delete(`${bucket}/${row.name}`);
    return { body: rows };
  }
  if (claims?.email === failingUploads.email && failingUploads.left > 0) {
    failingUploads.left--;
    return { status: 500, body: { statusCode: "500", error: "down", message: "down" } };
  }
  try {
    await queryAs(db, claims, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, file]);
  } catch (error) {
    return { status: 400, body: { statusCode: "403", error: "Unauthorized", message: (error as Error).message } };
  }
  files.set(key, { data, owner: claims!.sub, type: request.headers["content-type"] ?? "" });
  return { body: { Id: randomUUID(), Key: key } };
}

/** Realtime: who may listen is decided by the real policy, and what the database sends is passed on. */
type Socket = { on(event: string, run: (data: Buffer, binary: boolean) => void): void; send(text: string): void; close(): void };
const { WebSocketServer } = createRequire(import.meta.url)("next/dist/compiled/ws");
const sockets = new WebSocketServer({ noServer: true });
const listeners = new Map<Socket, Set<string>>();
/** Who said they are here: topic → presence key → what they said and where from. */
const rooms = new Map<string, Map<string, { socket: Socket; meta: object }>>();
let passedOn = 0;
function toOthers(topic: string, event: string, payload: object, from?: Socket) {
  for (const [socket, topics] of listeners) if (socket !== from && topics.has(topic)) socket.send(JSON.stringify([null, null, topic, event, payload]));
}
function leave(socket: Socket, topic: string) {
  for (const [key, one] of rooms.get(topic) ?? []) {
    if (one.socket !== socket) continue;
    rooms.get(topic)!.delete(key);
    toOthers(topic, "presence_diff", { joins: {}, leaves: { [key]: { metas: [one.meta] } } }, socket);
  }
}
/** The client's frame for messages between browsers: lengths first, then the parts. */
function readFrame(data: Buffer) {
  const sizes = [...data.subarray(1, 6)];
  let at = 7;
  const [, , topic, event] = sizes.map((size) => data.subarray(at, (at += size)).toString());
  return { topic, event, payload: JSON.parse(data.subarray(at).toString()) };
}
/** People no news reaches. Tests run side by side, so it is never everybody. */
const unheard = new Set<string>();
const people = new Map<Socket, string>();
let lastSignal = 0;
const claimsIn = (token = "") => { try { return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as Claims; } catch { return null; } };

function listen(socket: Socket) {
  const topics = new Set<string>();
  listeners.set(socket, topics);
  const writes = new Set<string>();
  const keys = new Map<string, string>();
  socket.on("close", () => {
    listeners.delete(socket);
    people.delete(socket);
    for (const topic of topics) leave(socket, topic);
  });
  socket.on("message", async (data, binary) => {
    if (binary) {
      const { topic, event, payload } = readFrame(data);
      if (!writes.has(topic)) return;
      passedOn++;
      return toOthers(topic, "broadcast", { type: "broadcast", event, payload }, socket);
    }
    const [joinRef, ref, topic, event, payload] = JSON.parse(data.toString());
    const reply = (status: string, response: object = {}) => socket.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status, response }]));
    if (event === "heartbeat") return reply("ok");
    if (event === "phx_leave") { topics.delete(topic); writes.delete(topic); leave(socket, topic); return reply("ok"); }
    if (event === "presence" && payload.event === "track") {
      if (!writes.has(topic)) return reply("error", { reason: "Unauthorized" });
      const key = keys.get(topic)!;
      const meta = { phx_ref: randomUUID(), ...payload.payload };
      if (!rooms.has(topic)) rooms.set(topic, new Map());
      rooms.get(topic)!.set(key, { socket, meta });
      reply("ok");
      return toOthers(topic, "presence_diff", { joins: { [key]: { metas: [meta] } }, leaves: {} });
    }
    if (event !== "phx_join") return;
    people.set(socket, claimsIn(payload.access_token)?.sub ?? "");
    const allowed = payload.config?.private && await db.transaction(async (tx) => {
      const claims = claimsIn(payload.access_token);
      const name = topic.replace(/^realtime:/, "");
      await tx.query("insert into realtime.messages (topic, extension) values ($1, 'broadcast')", [name]);
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [claims ? JSON.stringify(claims) : "", name]);
      await tx.exec(`set local role ${claims ? "authenticated" : "anon"}`);
      const { rows } = await tx.query("select id from realtime.messages limit 1");
      if (rows.length && await tx.query("insert into realtime.messages (topic, extension) values ($1, 'broadcast'), ($1, 'presence')", [name]).then(() => true, () => false)) writes.add(topic);
      await tx.rollback();
      return rows.length > 0;
    });
    if (allowed) topics.add(topic);
    reply(allowed ? "ok" : "error", allowed ? { postgres_changes: [] } : { reason: "Unauthorized" });
    if (!allowed || !payload.config.presence?.enabled) return;
    keys.set(topic, payload.config.presence.key);
    socket.send(JSON.stringify([joinRef, null, topic, "presence_state", Object.fromEntries([...(rooms.get(topic) ?? [])].map(([key, { meta }]) => [key, { metas: [meta] }]))]));
  });
}
async function passOnSignals() {
  const { rows } = await db.query<{ id: number; topic: string; event: string; payload: object }>("select id, topic, event, payload from realtime.messages where id > $1 order by id", [lastSignal]);
  for (const { id, topic, event, payload } of rows) {
    lastSignal = id;
    for (const [socket, topics] of listeners) if (topics.has(`realtime:${topic}`) && !unheard.has(people.get(socket)!)) socket.send(JSON.stringify([null, null, `realtime:${topic}`, "broadcast", { type: "broadcast", event, payload }]));
  }
}

/** Toss as its documents describe it: the browser makes a payment, the server confirms it. */
type TossPayment = { paymentKey: string; orderId: string; status: string; totalAmount: number; method: string; approvedAt: string | null; receipt: { url: string } | null; cancels: { cancelAmount: number }[] | null };
const payments = new Map<string, TossPayment>();
/** reject: the card is refused. lost: done, but the answer never arrives. down: cannot be reached. */
let tossDoes = "";
function toss(path: string, request: IncomingMessage, body: Record<string, unknown>): Reply {
  const no = (status: number, code: string): Reply => ({ status, body: { code, message: code } });
  if (request.headers.authorization !== `Basic ${Buffer.from("test_sk_e2e:").toString("base64")}`) return no(401, "UNAUTHORIZED_KEY");
  if (tossDoes === "down") return no(500, "FAILED_INTERNAL_SYSTEM_PROCESSING");
  const [key, what] = path.split("/");
  if (key === "orders") return no(404, "NOT_FOUND_PAYMENT");
  const payment = payments.get(key === "confirm" ? String(body.paymentKey) : decodeURIComponent(key));
  if (!payment) return no(404, "NOT_FOUND_PAYMENT");
  if (key === "confirm") {
    if (payment.status !== "IN_PROGRESS") return no(400, "ALREADY_PROCESSED_PAYMENT");
    if (body.orderId !== payment.orderId || body.amount !== payment.totalAmount) return no(400, "INVALID_REQUEST");
    if (tossDoes === "reject") {
      payment.status = "ABORTED";
      return no(403, "REJECT_CARD_COMPANY");
    }
    Object.assign(payment, { status: "DONE", approvedAt: new Date().toISOString(), receipt: { url: "https://receipt.example/1" } });
  } else if (what === "cancel") {
    if (payment.status !== "DONE") return no(400, "ALREADY_CANCELED_PAYMENT");
    Object.assign(payment, { status: "CANCELED", cancels: [{ cancelAmount: payment.totalAmount }] });
  }
  if (tossDoes === "lost" && request.method === "POST") {
    tossDoes = "down";
    return no(500, "UNKNOWN");
  }
  return { body: payment };
}

const server = createServer(async (request: IncomingMessage, response: ServerResponse) => {
  const url = new URL(request.url!, "http://fake");
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const data = Buffer.concat(chunks);
  const body = data.length && request.headers["content-type"]?.includes("json") ? JSON.parse(data.toString()) : {};
  // The browser itself signs guests in, from the app's own address.
  response.setHeader("access-control-allow-origin", request.headers.origin ?? "*");
  response.setHeader("access-control-allow-headers", request.headers["access-control-request-headers"] ?? "*");
  if (request.method === "OPTIONS") return response.writeHead(204).end();
  let reply: Reply = fail(404, "not_found");
  if (url.pathname === "/health") reply = { body: "ok" };
  if (url.pathname === "/test/mail") reply = { body: mailbox.get(url.searchParams.get("email")!) ?? { link: null } };
  if (url.pathname === "/test/rest") reply = { body: { down: (restDown = url.searchParams.get("down") || null) } };
  // As before the SQL that brings it was run.
  if (url.pathname === "/test/missing") reply = { body: { missing: (missing = url.searchParams.get("rpc")) } };
  if (url.pathname === "/test/uploads") reply = { body: (failingUploads = { email: url.searchParams.get("email")!, left: 1 }) };
  if (url.pathname === "/test/signals") {
    // `of`: an album or a book; it is about everyone in there.
    const { rows } = await db.query<{ user_id: string }>("select user_id from album_members where album_id::text = $1 or album_id in (select album_id from books where id::text = $1)", [url.searchParams.get("of") ?? ""]);
    for (const { user_id } of rows) {
      if (url.searchParams.get("lost") === "1") unheard.add(user_id);
      else unheard.delete(user_id);
      if (url.searchParams.get("drop")) for (const [socket, person] of people) if (person === user_id) socket.close();
    }
    reply = { body: { passedOn, listening: [...listeners.values()].reduce((sum, topics) => sum + topics.size, 0) } };
  }
  if (url.pathname === "/test/admin") {
    await db.query("insert into private.admins (user_id) values ($1)", [accounts.get(url.searchParams.get("email")!)!.id]);
    await db.query("insert into private.server_keys (hash) values (encode(sha256(convert_to($1, 'UTF8')), 'hex')) on conflict do nothing", ["e2e-server-key-e2e-server-key-e2e"]);
    reply = { body: {} };
  }
  // As written while printing was still asked for.
  if (url.pathname === "/test/unprinted") {
    await db.query("update memories set print_consent = false where caption = $1", [url.searchParams.get("caption")]);
    reply = { body: {} };
  }
  // As written while showing it in gifts was still asked for.
  if (url.pathname === "/test/ungiven") {
    await db.query("update memories set gift_consent = false where caption = $1", [url.searchParams.get("caption")]);
    reply = { body: {} };
  }
  // As written before albums were shared as a whole.
  if (url.pathname === "/test/old") {
    await db.query("update memories set visibility = $2, digital_consent = false, print_consent = false, gift_consent = null where caption = $1", [url.searchParams.get("caption"), url.searchParams.get("visibility")]);
    reply = { body: {} };
  }
  if (url.pathname === "/test/files") {
    const owner = accounts.get(url.searchParams.get("email")!)!.id;
    const { rows } = await db.query<{ id: string }>("select id from assets where uploader_id = $1", [owner]);
    reply = { body: { files: [...files].filter(([, file]) => file.owner === owner).length, assets: rows.length } };
  }
  if (url.pathname === "/test/stuck") reply = { body: { stuck: (stuck = !!url.searchParams.get("on")) } };
  if (url.pathname === "/test/left") {
    const { rows } = await db.query<{ id: string }>("select id from profiles where display_name = $1", [url.searchParams.get("name")]);
    const { rows: kept } = await db.query<{ id: string }>("select id from assets");
    const known = new Set(kept.map((asset) => asset.id));
    // Files whose photo is gone from the database.
    reply = { body: { people: rows.length, files: [...files.keys()].filter((key) => key.startsWith("photos/") && !known.has(key.split("/")[1])).length } };
  }
  if (url.pathname === "/test/toss") reply = { body: { does: (tossDoes = url.searchParams.get("does") ?? "") } };
  if (url.pathname === "/test/toss/pay") {
    const paymentKey = `tviva-${randomUUID()}`;
    payments.set(paymentKey, { paymentKey, orderId: url.searchParams.get("order")!, status: "IN_PROGRESS", totalAmount: Number(url.searchParams.get("amount")), method: "카드", approvedAt: null, receipt: null, cancels: null });
    reply = { body: { paymentKey } };
  }
  if (url.pathname.startsWith("/toss/v1/payments/")) reply = toss(url.pathname.slice(18), request, body);
  if (url.pathname.startsWith("/storage/v1/")) reply = await storage(url.pathname.slice(12), request, data, body);
  if (url.pathname.startsWith("/auth/v1/")) reply = await auth(url.pathname.slice(9), request, url, body);
  if (url.pathname.startsWith("/rest/v1/")) {
    reply = await rest(url.pathname.slice(9), request, url, body);
    if (request.method !== "GET") await passOnSignals();
  }
  if (reply.raw) return response.writeHead(200, { "content-type": reply.raw.type }).end(reply.raw.data);
  response.writeHead(reply.status ?? 200, { "content-type": "application/json", ...reply.headers });
  response.end(reply.body === undefined || request.method === "HEAD" ? undefined : JSON.stringify(reply.body));
});
server.on("upgrade", (request, socket, head) => sockets.handleUpgrade(request, socket, head, listen));
server.listen(Number(process.argv[2]), "127.0.0.1");
