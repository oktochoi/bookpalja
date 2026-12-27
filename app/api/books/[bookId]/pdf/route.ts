import { z } from "zod";
import { bookMemories, checkSources } from "@/lib/books";
import { BUCKET, PHOTO_FILES } from "@/lib/memories";
import { bookSchema, bookToPages } from "@/lib/print/book";
import { BLEED_MM } from "@/lib/print/page-schema";
import { renderPagesPdf } from "@/lib/print/render-pdf";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.strictObject({ format: z.enum(["digital", "print"]), document: bookSchema });
const fail = (error: string, status: number) => Response.json({ error }, { status });
class MissingAsset extends Error {}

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
  const verdict = checkSources(document, memories, format === "print");
  if (verdict !== "ok") return fail(verdict, 422);

  try {
    const { pdf } = await renderPagesPdf(bookToPages(document, format === "print" ? BLEED_MM : 0), {
      format,
      loadAsset: async (id) => {
        const { data, error } = await supabase.storage.from(BUCKET).download(`${id}/${PHOTO_FILES.print}`);
        if (error) throw new MissingAsset(id);
        return Buffer.from(await data.arrayBuffer());
      },
    });
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="book-${format}.pdf"`, "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (!(error instanceof MissingAsset)) throw error;
    return fail("missing-asset", 422);
  }
}
