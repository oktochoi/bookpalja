import { cn } from "@/lib/utils";
import type { AssetInfo } from "./element-ops";
import { albumThumb } from "./element-view";

export type AlbumPhoto = AssetInfo & { id: string; /** Where it comes from. */ memoryId?: string; /** Its day and who added it, told once over photos that share it. */ from?: string };

/** Marks what may not be printed yet. */
export const Unprinted = ({ className }: { className?: string }) => <span aria-hidden className={cn("size-3 shrink-0 rounded-full border-2 border-white bg-destructive shadow", className)} />;

/** The album's photos as buttons. With `chosen`, they are picked in order instead of used at once. */
export function PhotoGrid({ photos, used, chosen, onPhoto }: { photos: AlbumPhoto[]; used: ReadonlySet<string>; chosen?: string[]; onPhoto: (photo: AlbumPhoto) => void }) {
  if (!photos.length) return <p className="break-keep py-10 text-center text-muted-foreground">책에 넣을 수 있는 사진이 아직 앨범에 없어요.</p>;
  const groups: { photo: AlbumPhoto; i: number }[][] = [];
  photos.forEach((photo, i) => {
    const last = groups.at(-1);
    if (last && last[0].photo.from === photo.from) last.push({ photo, i });
    else groups.push([{ photo, i }]);
  });
  // Told once above the photos, and only where some of them may not be printed yet.
  const asks = photos.some(({ printOk }) => printOk === false);
  return (
    <>
    {asks && <p className="mb-3 flex items-center gap-2 break-keep text-sm text-muted-foreground"><Unprinted />아직 인쇄 허락이 없는 사진이에요. 책에는 넣을 수 있어요.</p>}
    {groups.map((group) => (
      <section key={group[0].photo.id} className="mb-5 last:mb-0">
        {group[0].photo.from && <h3 className="mb-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{group[0].photo.from}</h3>}
        <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
          {group.map(({ photo, i }) => {
            const place = chosen?.indexOf(photo.id) ?? -1;
            return (
              <li key={photo.id}>
                <button type="button" onClick={() => onPhoto(photo)} aria-pressed={chosen && place >= 0} aria-label={`사진 ${i + 1} ${chosen ? "고르기" : "넣기"}${used.has(photo.id) ? " (이미 책에 있음)" : ""}${photo.printOk === false ? " (인쇄 허락 전)" : ""}`} className={cn("relative block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", place >= 0 && "ring-4 ring-primary")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo */}
                  <img src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
                  {photo.printOk === false && <Unprinted className="absolute left-1.5 top-1.5" />}
                  {place >= 0 && <span className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{place + 1}</span>}
                  {used.has(photo.id) && <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-xs text-white">책에 있음</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    ))}
    </>
  );
}
