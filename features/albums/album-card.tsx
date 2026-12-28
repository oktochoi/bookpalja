import Link from "next/link";
import { BookCover, type CoverColor } from "@/components/book-cover";
import { PhotoImage } from "@/features/memories/photo";
import type { Cover } from "@/lib/albums";
import type { Photo } from "@/lib/memories";
import { cn } from "@/lib/utils";
import { photoAddresses } from "./photo-addresses";

/** An album by its cover, the way it was made, next to its latest photos. */
export function AlbumCard({ album, cover, photos, note, fresh = 0 }: { album: { id: string; title: string; cover_color: CoverColor }; cover: Cover; photos: Photo[]; note: string; /** Memories of others not seen yet. */ fresh?: number }) {
  const shown = photos.slice(0, 2);
  return (
    <Link href={`/albums/${album.id}`} className="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
      <span aria-hidden className="flex aspect-[4/3] items-center justify-center gap-[5%] overflow-hidden rounded-xl bg-secondary">
        <BookCover title={album.title} color={album.cover_color} style={cover.style} layout={cover.layout} photos={photoAddresses(cover.photos)} className="w-[43%] transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none" />
        {shown.length > 0 && (
          <span className={cn("grid h-[81%] w-[37%] gap-2", shown.length > 1 && "grid-rows-2")}>
            {shown.map((photo) => <span key={photo.id} className="relative block"><PhotoImage photo={photo} size="view" alt="" className="absolute inset-0 size-full object-cover" /></span>)}
          </span>
        )}
      </span>
      <span className="mt-3 block truncate text-lg font-bold">{album.title}</span>
      <span className="block truncate text-sm text-muted-foreground">{fresh > 0 && <span className="font-bold text-primary">새 기록 {fresh > 99 ? "99+" : fresh}개 · </span>}{note}</span>
    </Link>
  );
}

/** An album somebody asked to join: only what the invitation showed as well. It opens by itself once they are let in. */
export const WaitingCard = ({ album }: { album: { title: string; cover_color?: CoverColor; owner_name?: string } }) => (
  <div>
    <span aria-hidden className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-input">
      <BookCover title={album.title} color={album.cover_color ?? "cobalt"} className="w-[43%] opacity-60" />
    </span>
    <span className="mt-3 block truncate text-lg font-bold">{album.title}</span>
    <span className="block break-keep text-sm text-muted-foreground"><b className="text-foreground">승인을 기다리고 있어요</b>{album.owner_name && ` · ${album.owner_name}님의 앨범`}</span>
  </div>
);
