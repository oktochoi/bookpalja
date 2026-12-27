import { z } from "zod";
import { bookMemories } from "@/lib/books";
import { albumBookPdf } from "@/lib/print/album-pdf";
import { bookSchema } from "@/lib/print/book";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string, status: number) => new Response(error, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** The finished book as a PDF, for its maker. */
export async function GET(_: Request, { params }: { params: Promise<{ finishedId: string }> }) {
  const { finishedId } = await params;
  if (!z.uuid().safeParse(finishedId).success) return fail("책을 찾을 수 없어요.", 404);
  const supabase = await createClient();
  const { data: book } = await supabase.rpc("read_finished_book", { target: finishedId });
  const document = bookSchema.safeParse(book?.document);
  if (!book?.mine || !document.success) return fail("책을 찾을 수 없어요.", 404);
  const memories = await bookMemories(supabase, book.mine.album_id);
  if (!memories) return fail("PDF를 만들지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  const result = await albumBookPdf(supabase, document.data, memories, "digital");
  if ("problem" in result) return fail("PDF를 만들지 못했어요. 새로고침한 다음 다시 시도해 주세요.", 422);
  return new Response(new Uint8Array(result.pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="book.pdf"; filename*=UTF-8''${encodeURIComponent(`${book.title}.pdf`)}`, "Cache-Control": "private, no-store" },
  });
}
