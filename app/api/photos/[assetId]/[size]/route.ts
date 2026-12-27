import { z } from "zod";
import { BUCKET, PHOTO_FILES } from "@/lib/memories";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ assetId: z.uuid(), size: z.enum(["view", "thumb"]) });

/** Streams a photo with the viewer's own rights; storage policies decide who may see it. */
export async function GET(request: Request, { params }: { params: Promise<Record<string, string>> }) {
  const input = paramsSchema.safeParse(await params);
  if (!input.success) return new Response(null, { status: 404 });
  const { assetId, size } = input.data;
  const supabase = await createClient();

  // Browsers may keep a copy but must ask each time, so losing access takes effect at once.
  const headers = { "Cache-Control": "private, no-cache", ETag: `"${assetId}-${size}"`, "X-Content-Type-Options": "nosniff" };
  if (request.headers.get("if-none-match") === headers.ETag) {
    const { data } = await supabase.from("assets").select("id").eq("id", assetId).maybeSingle();
    return new Response(null, data ? { status: 304, headers } : { status: 404 });
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(`${assetId}/${PHOTO_FILES[size]}`);
  if (error) return new Response(null, { status: 404 });
  return new Response(data.stream(), { headers: { ...headers, "Content-Type": "image/webp" } });
}
