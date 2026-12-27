import type { SupabaseClient } from "@supabase/supabase-js";
import { type BookMemory, checkSources } from "@/lib/books";
import { BUCKET, PHOTO_FILES } from "@/lib/memories";
import type { Database } from "@/lib/supabase/database.types";
import { type BookDocument, bookToPages } from "./book";
import { BLEED_MM } from "./page-schema";
import { renderPagesPdf } from "./render-pdf";

export type PdfProblem = "not-allowed" | "no-print-consent" | "missing-asset";
class MissingAsset extends Error {}

/** A book of album photos as a PDF, after checking consent for every photo and text. */
export async function albumBookPdf(
  supabase: SupabaseClient<Database>,
  document: BookDocument,
  memories: BookMemory[],
  format: "digital" | "print",
): Promise<{ pdf: Buffer } | { problem: PdfProblem }> {
  const verdict = checkSources(document, memories, format === "print");
  if (verdict !== "ok") return { problem: verdict };
  try {
    const { pdf } = await renderPagesPdf(bookToPages(document, format === "print" ? BLEED_MM : 0), {
      format,
      loadAsset: async (id) => {
        const { data, error } = await supabase.storage.from(BUCKET).download(`${id}/${PHOTO_FILES.print}`);
        if (error) throw new MissingAsset(id);
        return Buffer.from(await data.arrayBuffer());
      },
    });
    return { pdf };
  } catch (error) {
    if (!(error instanceof MissingAsset)) throw error;
    return { problem: "missing-asset" };
  }
}
