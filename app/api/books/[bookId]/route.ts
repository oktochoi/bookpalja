import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { BOOK_MAX_BYTES } from "@/lib/books";
import { stepsSchema } from "@/lib/print/book-ops";
import { createClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ bookId: string }> };
/** The revision the browser has; without it the whole book is sent. */
const sinceSchema = z.number().int().min(1).nullable();
const bodySchema = z.strictObject({ changeId: z.uuid(), session: z.uuid(), since: sinceSchema, steps: stepsSchema });
const fail = (error: string, status: number) => Response.json({ error }, { status });
const answer = (state: object) => Response.json(state, { headers: { "Cache-Control": "private, no-store" } });

async function open(params: Context["params"]) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims) return fail("signed-out", 401);
  if (!z.uuid().safeParse(bookId).success) return fail("no-book", 404);
  return { bookId, supabase };
}
function refuse(error: PostgrestError) {
  if (error.code === "42501") return fail("no-book", 404);
  if (error.code === "54000" || error.code === "23514") return fail("full", 409);
  if (error.code === "22023") return fail("invalid", 400);
  console.error("change book", error.code, error.message);
  return fail("not-stored", 502);
}

/** What changed in a book since a revision, for anyone in its album. */
export async function GET(request: Request, { params }: Context) {
  const opened = await open(params);
  if (opened instanceof Response) return opened;
  const asked = new URL(request.url).searchParams.get("since");
  const since = sinceSchema.safeParse(asked === null ? null : Number(asked));
  if (!since.success) return fail("invalid", 400);
  const { data, error } = await opened.supabase.rpc("book_state", { target_book: opened.bookId, since: since.data });
  if (error) return refuse(error);
  return data ? answer(data) : fail("no-book", 404);
}

/** Adds one person's changes to a book. Sending the same change again does nothing more. */
export async function POST(request: Request, { params }: Context) {
  const opened = await open(params);
  if (opened instanceof Response) return opened;
  const text = await request.text();
  if (Buffer.byteLength(text) > BOOK_MAX_BYTES) return fail("too-large", 413);
  const body = bodySchema.safeParse(parse(text));
  if (!body.success) return fail("invalid", 400);
  const { changeId, session, since, steps } = body.data;
  const { data, error } = await opened.supabase.rpc("change_book", { target_book: opened.bookId, this_change: changeId, steps, since, this_session: session });
  return error ? refuse(error) : answer(data);
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
