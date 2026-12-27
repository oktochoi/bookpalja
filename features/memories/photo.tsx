import type { Photo } from "@/lib/memories";
import { cn } from "@/lib/utils";

export function PhotoImage({ photo, size, alt, className, eager }: { photo: Photo; size: "thumb" | "view"; alt: string; className?: string; eager?: boolean }) {
  return (
    // Private photos are checked per viewer, which the shared image optimizer cannot do.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/photos/${photo.id}/${size}`}
      width={photo.width}
      height={photo.height}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("rounded-[2px] bg-muted", className)}
    />
  );
}
