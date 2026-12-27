import { randomUUID } from "node:crypto";
import { z } from "zod";
import { DAILY_LIMIT } from "@/lib/limits";
import { BUCKET, PHOTO_FILES, UPLOAD_MAX_BYTES, photoPaths } from "@/lib/memories";
import { PhotoError, processPhoto, screenSizes } from "@/lib/storage/process-photo";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Takes one photo as the raw request body and stores its print and screen sizes. */
export async function POST(request: Request, { params }: { params: Promise<{ albumId: string }> }) {
  const { albumId } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims) return fail("signed-out", 401);
  if (!z.uuid().safeParse(albumId).success) return fail("no-album", 404);
  // Asked before any image work, so strangers cannot keep the server busy.
  const { data: album } = await supabase.from("albums").select("id").eq("id", albumId).maybeSingle();
  if (!album) return fail("no-album", 404);

  if (Number(request.headers.get("content-length") ?? 0) > UPLOAD_MAX_BYTES) return fail("too-large", 413);
  const input = Buffer.from(await request.arrayBuffer());
  if (input.length > UPLOAD_MAX_BYTES) return fail("too-large", 413);

  let photo: Awaited<ReturnType<typeof processPhoto>>;
  try {
    photo = await processPhoto(input);
  } catch (error) {
    if (!(error instanceof PhotoError)) throw error;
    return fail(error.code, error.code === "too-large" ? 413 : 422);
  }
  const { view, thumb } = await screenSizes(photo.data);

  const id = randomUUID();
  const { width, height } = photo;
  const created = await supabase.from("assets").insert({ id, album_id: albumId, width, height, byte_size: photo.data.length });
  if (created.error?.code === DAILY_LIMIT) return fail("too-many", 429);
  if (created.error) {
    console.error("photo row", created.error.code);
    return fail("not-stored", 502);
  }
  const bucket = supabase.storage.from(BUCKET);
  const uploads = await Promise.all([
    bucket.upload(`${id}/${PHOTO_FILES.print}`, photo.data, { contentType: "image/jpeg" }),
    bucket.upload(`${id}/${PHOTO_FILES.view}`, view, { contentType: "image/webp" }),
    bucket.upload(`${id}/${PHOTO_FILES.thumb}`, thumb, { contentType: "image/webp" }),
  ]);
  const problem = uploads.find((upload) => upload.error)?.error
    ?? (await supabase.from("assets").update({ status: "ready" }).eq("id", id)).error;
  if (problem) {
    console.error("photo upload", problem.message);
    await bucket.remove(photoPaths(id));
    await supabase.from("assets").delete().eq("id", id);
    return fail("not-stored", 502);
  }
  return Response.json({ id }, { status: 201 });
}
