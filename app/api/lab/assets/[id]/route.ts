import { labEnabled } from "@/lib/lab/enabled";
import { readAsset } from "@/lib/lab/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const data = labEnabled() ? await readAsset((await params).id) : null;
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  });
}
