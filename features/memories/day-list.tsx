import Link from "next/link";
import { type Memory, formatDay } from "@/lib/memories";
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

/** Columns from tablets on, so that no row ends in a hole; `first`: what the first photos take instead. */
const ROWS: Record<number, { grid: string; first?: { count: number; className: string }; rest?: string }> = {
  2: { grid: "" },
  3: { grid: "md:grid-cols-3" },
  4: { grid: "md:grid-cols-4" },
  5: { grid: "md:grid-cols-6", first: { count: 2, className: "md:col-span-3 md:[&>img]:aspect-[3/2]" }, rest: "md:col-span-2" },
  6: { grid: "md:grid-cols-3" },
  7: { grid: "md:grid-cols-4", first: { count: 1, className: "md:col-span-2 md:[&>img]:aspect-[2/1]" } },
  8: { grid: "md:grid-cols-4" },
  9: { grid: "md:grid-cols-3" },
  10: { grid: "md:grid-cols-5" },
};

function Entry({ memory, eager, wide }: { memory: Memory; eager: boolean; wide: boolean }) {
  const { photos, caption } = memory;
  const author = memory.author_name ?? "알 수 없음";
  const day = formatDay(memory.occurred_on);
  const n = photos.length;
  const rows = wide ? ROWS[n] : undefined;
  return (
    <article className={cn("min-w-0", wide && "sm:col-span-full")}>
      {n > 0 && (
        <div className={cn("grid gap-1.5", n > 1 && "grid-cols-2", rows?.grid)}>
          {photos.map((photo, i) => {
            // An odd one would leave a hole on phones.
            const broad = n > 1 && n % 2 === 1 && i === 0;
            return (
              <Enlarge key={photo.id} id={photo.id} label={`${day} ${author}의 사진 ${i + 1} 크게 보기`} className={cn("min-w-0", n === 1 ? "w-fit max-w-full" : [broad && (wide ? "max-md:col-span-2" : "col-span-2"), rows?.first && i < rows.first.count ? rows.first.className : rows?.rest])}>
                <PhotoImage photo={photo} size={n === 1 ? "view" : "thumb"} eager={eager} alt="" className={n === 1 ? cn("h-auto w-auto max-w-full", wide ? "max-h-[520px]" : "max-h-[380px]") : cn("w-full object-cover", !broad ? "aspect-square" : wide ? "aspect-[2/1] md:aspect-square" : "aspect-[2/1]")} />
              </Enlarge>
            );
          })}
        </div>
      )}
      <Link href={`/albums/${memory.album_id}/memories/${memory.id}`} aria-label={`${day} 기록 보기`} className={cn("block rounded-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary", n > 0 ? "pt-3" : "bg-card px-6 py-6")}>
        {caption && <span className={cn("block max-w-[640px] whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]", n ? "line-clamp-4" : "line-clamp-[10] text-lg")}>{caption}</span>}
        <span className={cn("block text-sm text-muted-foreground", caption && "mt-1.5")}>{author}</span>
      </Link>
    </article>
  );
}
