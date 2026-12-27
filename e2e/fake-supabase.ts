// A stand-in for Supabase in browser tests. Data goes through the real
// migrations and RLS on an in-memory Postgres; only sign-in and the small part
// of the REST API that the app calls are imitated.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { type Claims, addUser, openLocalDb, queryAs } from "../tests/db/local-db.ts";

type Account = { id: string; email: string; password: string; confirmed: boolean; name: string };
type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };

const db = await openLocalDb();
const accounts = new Map<string, Account>();
const refreshTokens = new Map<string, Account>();
const codes = new Map<string, { account: Account; challenge: string }>();
/** What would have been emailed: address → link. */
const mailbox = new Map<string, string>();
let restDown = false;

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text: string) => createHmac("sha256", "test-only").update(text).digest("base64url");
const fail = (status: number, code: string): Reply => ({ status, body: { code, error_code: code, msg: code } });
const userOf = (account: Account) => ({
  id: account.id, aud: "authenticated", role: "authenticated", email: account.email,
  app_metadata: {}, user_metadata: { display_name: account.name }, identities: [], created_at: new Date().toISOString(),
});

function session(account: Account): Reply {
  const now = Math.floor(Date.now() / 1000);
  const text = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: account.id, role: "authenticated", aud: "authenticated", email: account.email, is_anonymous: false, session_id: randomUUID(), iat: now, exp: now + 3600 })}`;
  const refresh = randomUUID();
  refreshTokens.set(refresh, account);
  return { body: { access_token: `${text}.${sign(text)}`, refresh_token: refresh, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: userOf(account) } };
}

function claimsOf(request: IncomingMessage): (Claims & { email: string }) | null {
  const [head, body, signature] = (request.headers.authorization ?? "").replace("Bearer ", "").split(".");
  return signature && sign(`${head}.${body}`) === signature ? JSON.parse(Buffer.from(body, "base64url").toString()) : null;
}

function mail(account: Account, body: { code_challenge?: string }, url: URL) {
  const code = randomUUID();
  codes.set(code, { account, challenge: body.code_challenge ?? "" });
  const link = new URL(url.searchParams.get("redirect_to")!);
  link.searchParams.set("code", code);
  mailbox.set(account.email, link.toString());
}

async function auth(path: string, request: IncomingMessage, url: URL, body: Record<string, string> & { code_challenge?: string; data?: { display_name?: string } }): Promise<Reply> {
  const account = accounts.get(body.email ?? "");
  if (path === "signup") {
    if (!account) {
      const name = body.data?.display_name ?? "";
      const created = { id: await addUser(db, body.email, body.data), email: body.email, password: body.password, confirmed: false, name };
      accounts.set(created.email, created);
      mail(created, body, url);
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
      return session(found.account);
    }
    const refreshed = refreshTokens.get(body.refresh_token);
    return refreshed ? session(refreshed) : fail(400, "refresh_token_not_found");
  }
  if (path === "recover") {
    if (account) mail(account, body, url);
    return { body: {} };
  }
  const claims = claimsOf(request);
  const me = claims && accounts.get(claims.email);
  if (path === "logout") return { status: 204 };
  if (!me) return fail(401, "bad_jwt");
  if (path === "user" && request.method === "PUT") {
    if (body.password === me.password) return fail(422, "same_password");
    me.password = body.password;
  }
  return path === "user" ? { body: userOf(me) } : fail(404, "not_found");
}

const name = (text: string) => {
  if (!/^[a-z_]+$/.test(text)) throw new Error(`unsupported name: ${text}`);
  return `"${text}"`;
};

async function rest(table: string, request: IncomingMessage, url: URL, body: Record<string, unknown>): Promise<Reply> {
  if (restDown) return { status: 503, body: { code: "PGRST000", message: "down" } };
  const claims = claimsOf(request);
  try {
    if (request.method === "POST") {
      const keys = Object.keys(body);
      await queryAs(db, claims, `insert into ${name(table)} (${keys.map(name)}) values (${keys.map((_, i) => `$${i + 1}`)})`, Object.values(body));
      return { status: 201 };
    }
    const where: string[] = [];
    const params: string[] = [];
    let tail = "";
    for (const [key, value] of url.searchParams) {
      if (key === "select") continue;
      if (key === "limit") tail += ` limit ${Number(value)}`;
      else if (key === "order") tail = ` order by ${name(value.split(".")[0])} ${value.endsWith(".desc") ? "desc" : "asc"}${tail}`;
      else if (value.startsWith("eq.")) where.push(`${name(key)}::text = $${params.push(value.slice(3))}`);
      else throw new Error(`unsupported filter: ${key}=${value}`);
    }
    const columns = url.searchParams.get("select")!.split(",").map(name);
    const { rows } = await queryAs(db, claims, `select ${columns} from ${name(table)}${where.length ? ` where ${where.join(" and ")}` : ""}${tail}`, params);
    return { body: rows, headers: { "content-range": `0-${rows.length}/${rows.length}` } };
  } catch (error) {
    const { code = "TEST", message } = error as { code?: string; message: string };
    return { status: code === "23505" ? 409 : code === "42501" ? 403 : 400, body: { code, message } };
  }
}

createServer(async (request: IncomingMessage, response: ServerResponse) => {
  const url = new URL(request.url!, "http://fake");
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  let reply: Reply = fail(404, "not_found");
  if (url.pathname === "/health") reply = { body: "ok" };
  if (url.pathname === "/test/mail") reply = { body: { link: mailbox.get(url.searchParams.get("email")!) ?? null } };
  if (url.pathname === "/test/rest") reply = { body: { down: (restDown = url.searchParams.get("down") === "1") } };
  if (url.pathname.startsWith("/auth/v1/")) reply = await auth(url.pathname.slice(9), request, url, body);
  if (url.pathname.startsWith("/rest/v1/")) reply = await rest(url.pathname.slice(9), request, url, body);
  response.writeHead(reply.status ?? 200, { "content-type": "application/json", ...reply.headers });
  response.end(reply.body === undefined || request.method === "HEAD" ? undefined : JSON.stringify(reply.body));
}).listen(Number(process.argv[2]), "127.0.0.1");
