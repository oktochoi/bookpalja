import { z } from "zod";
import { labEnabled } from "@/lib/lab/enabled";
import { writePage } from "@/lib/lab/store";
import { pageSchema } from "@/lib/print/page-schema";

const bodySchema = z.strictObject({
  expectedRevision: z.number().int().min(0),
  document: pageSchema,
});

export async function PUT(request: Request) {
  if (!labEnabled()) return new Response(null, { status: 404 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const revision = writePage(body.data.document, body.data.expectedRevision);
  return revision === null
    ? Response.json({ error: "conflict" }, { status: 409 })
    : Response.json({ revision });
}
