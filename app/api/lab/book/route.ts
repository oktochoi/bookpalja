import { z } from "zod";
import { labEnabled } from "@/lib/lab/enabled";
import { writeBook } from "@/lib/lab/store";
import { bookSchema } from "@/lib/print/book";

const bodySchema = z.strictObject({
  expectedRevision: z.number().int().min(0),
  document: bookSchema,
});

export async function PUT(request: Request) {
  if (!labEnabled()) return new Response(null, { status: 404 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const revision = writeBook(body.data.document, body.data.expectedRevision);
  return revision === null
    ? Response.json({ error: "conflict" }, { status: 409 })
    : Response.json({ revision });
}
