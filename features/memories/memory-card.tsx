import Link from "next/link";
import { type Memory, formatDay } from "@/lib/memories";
import { cn } from "@/lib/utils";
import { PhotoImage } from "./photo";

export function MemoryCard({ memory, eager }: { memory: Memory; eager: boolean }) {
  const { photos, caption } = memory;
  const author = memory.author_name ?? "알 수 없음";
  const day = formatDay(memory.occurred_on);
  const extra = photos.length - 4;
  return (
    <article>
      <Link
        href={`/albums/${memory.album_id}/memories/${memory.id}`}
        aria-label={`${day} 기록 보기`}
        className="block rounded-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        {photos.length === 1 && <PhotoImage photo={photos[0]} size="thumb" eager={eager} alt="" className="h-auto max-h-[520px] w-full object-cover" />}
        {photos.length > 1 && (
          <div className="grid grid-cols-2 gap-1">
            {photos.slice(0, 4).map((photo, i) => (
              <div key={photo.id} className={cn("relative", photos.length === 3 && i === 0 && "col-span-2")}>
                <PhotoImage photo={photo} size="thumb" eager={eager} alt="" className={cn("w-full object-cover", photos.length === 3 && i === 0 ? "aspect-[2/1]" : "aspect-square")} />
                {i === 3 && extra > 0 && <span className="absolute inset-0 grid place-items-center rounded-[2px] bg-black/55 text-xl font-bold text-white">+{extra}</span>}
              </div>
            ))}
          </div>
        )}
        {caption && (
          <p className={cn("whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]", photos.length ? "mt-3 line-clamp-3" : "line-clamp-[10] bg-card px-6 py-8 text-lg")}>{caption}</p>
        )}
      </Link>
      <p className="mt-2 text-sm text-muted-foreground">{day} · {author}</p>
    </article>
  );
}
