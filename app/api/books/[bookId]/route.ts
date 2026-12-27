import { z } from "zod";
import { BOOK_MAX_BYTES } from "@/lib/books";
import { bookSchema } from "@/lib/print/book";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.strictObject({ expectedRevision: z.number().int().min(1), document: bookSchema });
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Saves a book unless another window saved first. RLS lets only its maker in. */
export async function PUT(request: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims) return fail("signed-out", 401);
  if (!z.uuid().safeParse(bookId).success) return fail("no-book", 404);
  const text = await request.text();
  if (Buffer.byteLength(text) > BOOK_MAX_BYTES) return fail("too-large", 413);
  const body = bodySchema.safeParse(parse(text));
  if (!body.success) return fail("invalid", 400);

  const { data, error } = await supabase
    .from("books")
    .update({ document: body.data.document })
    .eq("id", bookId)
    .eq("revision", body.data.expectedRevision)
    .select("revision");
  if (error) {
    console.error("save book", error.code, error.message);
    return fail("not-stored", 502);
  }
  if (data.length) return Response.json({ revision: data[0].revision });
  const { data: book } = await supabase.from("books").select("id").eq("id", bookId).maybeSingle();
  return book ? fail("conflict", 409) : fail("no-book", 404);
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
