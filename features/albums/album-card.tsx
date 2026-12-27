import Link from "next/link";
import { COVERS, type CoverColor } from "@/components/book-cover";
import { PhotoImage } from "@/features/memories/photo";
import type { Photo } from "@/lib/memories";
import { cn } from "@/lib/utils";

/** An album by its latest photos; a plain colour until there are any. */
export function AlbumCard({ album, photos, note }: { album: { id: string; title: string; cover_color: CoverColor }; photos: Photo[]; note: string }) {
  const shown = photos.slice(0, photos.length >= 3 ? 3 : 1);
  return (
    <Link href={`/albums/${album.id}`} className="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
      <span className={cn("relative grid aspect-[4/3] gap-1 overflow-hidden rounded-xl", shown.length === 3 && "grid-cols-[2fr_1fr] grid-rows-2", !shown.length && COVERS[album.cover_color].className)}>
        {shown.map((photo, i) => (
          <span key={photo.id} className={cn("relative block overflow-hidden", shown.length === 3 && i === 0 && "row-span-2")}>
            <PhotoImage photo={photo} size={i === 0 ? "view" : "thumb"} alt="" className="absolute inset-0 size-full rounded-none object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
          </span>
        ))}
        {!shown.length && <span className="self-end p-5 font-bold">첫 사진을 기다리고 있어요</span>}
      </span>
      <span className="mt-3 block truncate text-lg font-bold">{album.title}</span>
      <span className="block truncate text-sm text-muted-foreground">{note}</span>
    </Link>
  );
}
