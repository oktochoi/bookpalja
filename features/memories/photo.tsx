import { PrivatePhoto } from "@/components/private-photo";
import type { Photo } from "@/lib/memories";
import { cn } from "@/lib/utils";

export function PhotoImage({ photo, size, alt, className, eager }: { photo: Photo; size: "thumb" | "view"; alt: string; className?: string; eager?: boolean }) {
  return (
    <PrivatePhoto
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
