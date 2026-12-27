import { cn } from "@/lib/utils";
import type { AssetInfo } from "./element-ops";
import { albumThumb } from "./element-view";

export type AlbumPhoto = AssetInfo & { id: string };

/** The album's photos as buttons. With `chosen`, they are picked in order instead of used at once. */
export function PhotoGrid({ photos, used, chosen, onPhoto }: { photos: AlbumPhoto[]; used: ReadonlySet<string>; chosen?: string[]; onPhoto: (photo: AlbumPhoto) => void }) {
  if (!photos.length) return <p className="break-keep py-10 text-center text-muted-foreground">책에 넣을 수 있는 사진이 아직 앨범에 없어요.</p>;
  return (
    <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
      {photos.map((photo, i) => {
        const place = chosen?.indexOf(photo.id) ?? -1;
        return (
          <li key={photo.id}>
            <button type="button" onClick={() => onPhoto(photo)} aria-pressed={chosen && place >= 0} aria-label={`사진 ${i + 1} ${chosen ? "고르기" : "넣기"}${used.has(photo.id) ? " (이미 책에 있음)" : ""}`} className={cn("relative block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", place >= 0 && "ring-4 ring-primary")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private photo */}
              <img src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
              {place >= 0 && <span className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{place + 1}</span>}
              {used.has(photo.id) && <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-xs text-white">책에 있음</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
