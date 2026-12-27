import { z } from "zod";
import { labEnabled } from "@/lib/lab/enabled";
import { readAsset } from "@/lib/lab/store";
import { bookSchema, bookToPages } from "@/lib/print/book";
import { BLEED_MM } from "@/lib/print/page-schema";
import { renderPagesPdf } from "@/lib/print/render-pdf";

const bodySchema = z.strictObject({
  format: z.enum(["digital", "print"]),
  document: bookSchema,
});

class MissingAsset extends Error {}

export async function POST(request: Request) {
  if (!labEnabled()) return new Response(null, { status: 404 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { format, document } = body.data;
  try {
    const { pdf } = await renderPagesPdf(bookToPages(document, format === "print" ? BLEED_MM : 0), {
      format,
      loadAsset: async (id) => {
        const data = await readAsset(id);
        if (!data) throw new MissingAsset(id);
        return data;
      },
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="book-${format}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (!(error instanceof MissingAsset)) throw error;
    return Response.json({ error: "missing-asset" }, { status: 422 });
  }
}
