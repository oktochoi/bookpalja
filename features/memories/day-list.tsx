import Link from "next/link";
import type { CSSProperties } from "react";
import { type Memory, type Photo, formatDay } from "@/lib/memories";
import { cn } from "@/lib/utils";
import { PhotoImage } from "./photo";
import { Enlarge } from "./photo-viewer";

/** Memories as they come, those of one day together. */
export function DayList({ memories }: { memories: Memory[] }) {
  const days: { day: string | null; memories: Memory[] }[] = [];
  for (const memory of memories) {
    const last = days.at(-1);
    if (last && last.day === memory.occurred_on) last.memories.push(memory);
    else days.push({ day: memory.occurred_on, memories: [memory] });
  }
  return (
    <div className="mt-4 divide-y">
      {days.map(({ day, memories }, i) => (
        <section key={memories[0].id} aria-label={formatDay(day)} className="grid gap-x-8 gap-y-4 py-8 first:pt-4 md:grid-cols-[132px_minmax(0,1fr)] lg:grid-cols-[168px_minmax(0,1fr)]">
          <Day day={day} />
          <div className={cn("grid items-start gap-x-6 gap-y-9", memories.length > 1 && "sm:grid-cols-2")}>
            {memories.map((memory) => <Entry key={memory.id} memory={memory} eager={i === 0} wide={memories.length === 1 || memory.photos.length > 4} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function Day({ day }: { day: string | null }) {
  const [, year, date, weekday] = /^(\d+년) (.+) \((.)\)$/.exec(formatDay(day)) ?? [];
  return (
    <h3 className="flex items-baseline gap-2 md:block">
      <span className="text-lg font-bold lg:text-xl">{date ?? formatDay(day)}</span>
      {year && <span className="text-sm text-muted-foreground md:mt-1 md:block">{year} {weekday}요일</span>}
    </h3>
  );
}

/** How wide a photo is for its height; one that is very long or tall may still lose its ends beside another. */
const shapeOf = ({ width, height }: Photo) => Math.min(2, Math.max(0.6, width / height));

/** Photos per row under the large first one, so that no row ends in a hole. More than four photos always have the whole width. */
const UNDER: Record<number, [phone: string, wide: string]> = {
  2: ["grid-cols-2", ""], 3: ["grid-cols-3", ""], 4: ["grid-cols-2", "md:grid-cols-4"], 5: ["grid-cols-6 [&>:nth-child(-n+2)]:col-span-3 [&>:nth-child(n+3)]:col-span-2", ""],
  6: ["grid-cols-3", "md:grid-cols-6"], 7: ["max-md:grid-cols-6 max-md:[&>:nth-child(-n+4)]:col-span-3 max-md:[&>:nth-child(n+5)]:col-span-2", "md:grid-cols-12 md:[&>:nth-child(-n+4)]:col-span-3 md:[&>:nth-child(n+5)]:col-span-4"],
  8: ["grid-cols-2", "md:grid-cols-4"], 9: ["grid-cols-3", ""],
};

/** One photo as it is; two at one height, each in its own shape; of more, the first one large. */
function Photos({ photos, wide, eager, label }: { photos: Photo[]; wide: boolean; eager: boolean; label: string }) {
  const one = (photo: Photo, i: number, size: "view" | "thumb", className: string, box?: { className: string; style?: CSSProperties }) => (
    <Enlarge key={photo.id} id={photo.id} label={`${label} ${i + 1} 크게 보기`} className={cn("block min-w-0", box?.className)} style={box?.style}>
      <PhotoImage photo={photo} size={size} eager={eager} alt="" className={className} />
    </Enlarge>
  );
  const [first, ...rest] = photos;
  if (!rest.length) return one(first, 0, "view", cn("h-auto w-auto max-w-full", wide ? "max-h-[520px]" : "max-h-[380px]"), { className: "w-fit max-w-full" });
  if (rest.length === 1) return (
    <div className="flex gap-1.5">
      {photos.map((photo, i) => one(photo, i, "view", "h-full w-full object-cover", { className: "basis-0", style: { flexGrow: shapeOf(photo), aspectRatio: shapeOf(photo) } }))}
    </div>
  );
  const [phone, large] = UNDER[rest.length] ?? UNDER[9];
  return (
    <div className="grid gap-1.5">
      {one(first, 0, "view", cn("w-full object-cover", shapeOf(first) < 1 ? "aspect-square" : "aspect-[3/2]"))}
      <div className={cn("grid gap-1.5", phone, wide && large)}>{rest.map((photo, i) => one(photo, i + 1, "thumb", "aspect-[4/3] w-full object-cover"))}</div>
    </div>
  );
}

function Entry({ memory, eager, wide }: { memory: Memory; eager: boolean; wide: boolean }) {
  const { photos, caption } = memory;
  const author = memory.author_name ?? "알 수 없음";
  const day = formatDay(memory.occurred_on);
  const n = photos.length;
  return (
    <article className={cn("min-w-0", wide && "sm:col-span-full")}>
      {n > 0 && <Photos photos={photos} wide={wide} eager={eager} label={`${day} ${author}의 사진`} />}
      <Link href={`/albums/${memory.album_id}/memories/${memory.id}`} aria-label={`${day} 기록 보기`} className={cn("block rounded-[2px]", n > 0 ? "pt-3" : "bg-card px-6 py-6")}>
        {caption && <span className={cn("block max-w-[640px] whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]", n ? "line-clamp-4" : "line-clamp-[10] text-lg")}>{caption}</span>}
        <span className={cn("block text-sm text-muted-foreground", caption && "mt-1.5")}>{author}</span>
      </Link>
    </article>
  );
}
