import { z } from "zod";
import { bookMemories } from "@/lib/books";
import { albumBookPdf } from "@/lib/print/album-pdf";
import { bookSchema } from "@/lib/print/book";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.strictObject({ format: z.enum(["digital", "print"]), document: bookSchema });
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Makes a PDF of the book as it is on screen, after checking consent for every photo and text. */
export async function POST(request: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims) return fail("signed-out", 401);
  if (!z.uuid().safeParse(bookId).success) return fail("no-book", 404);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("invalid", 400);
  const { format, document } = body.data;
  const { data: book } = await supabase.from("books").select("album_id").eq("id", bookId).maybeSingle();
  if (!book) return fail("no-book", 404);

  const memories = await bookMemories(supabase, book.album_id);
  if (!memories) return fail("not-read", 502);
  const result = await albumBookPdf(supabase, document, memories, format);
  if ("problem" in result) return fail(result.problem, 422);
  return new Response(new Uint8Array(result.pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="book-${format}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
