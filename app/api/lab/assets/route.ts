import { labEnabled } from "@/lib/lab/enabled";
import { saveAsset } from "@/lib/lab/store";
import { MAX_UPLOAD_BYTES, PhotoError, processPhoto } from "@/lib/storage/process-photo";

const MULTIPART_OVERHEAD = 10_000;

export async function POST(request: Request) {
  if (!labEnabled()) return new Response(null, { status: 404 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD) {
    return Response.json({ error: "too-large" }, { status: 413 });
  }
  const file = await request.formData().then((form) => form.get("file"), () => null);
  if (!(file instanceof File)) return Response.json({ error: "unsupported" }, { status: 400 });
  try {
    const photo = await processPhoto(Buffer.from(await file.arrayBuffer()));
    const assetId = await saveAsset(photo.data);
    return Response.json({ assetId, width: photo.width, height: photo.height }, { status: 201 });
  } catch (error) {
    if (!(error instanceof PhotoError)) throw error;
    return Response.json({ error: error.code }, { status: error.code === "too-large" ? 413 : 422 });
  }
}
