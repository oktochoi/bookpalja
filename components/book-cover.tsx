import { Image as ImageIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CoverStyle } from "@/lib/albums";
import type { CoverLayout, Database } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { Logo } from "./brand";

export type CoverColor = Database["public"]["Tables"]["albums"]["Row"]["cover_color"];
export const COVERS: Record<CoverColor, { name: string; className: string }> = {
  cobalt: { name: "코발트", className: "bg-[#3B51CE] text-white" },
  navy: { name: "네이비", className: "bg-[#27315E] text-white" },
  sky: { name: "하늘", className: "bg-[#B4CFEA] text-[#27252D]" },
  lavender: { name: "라벤더", className: "bg-[#C6BCE6] text-[#27252D]" },
  blush: { name: "블러시", className: "bg-[#F2CDD0] text-[#27252D]" },
  coral: { name: "코랄", className: "bg-[#EBA89C] text-[#27252D]" },
  wine: { name: "와인", className: "bg-[#7A2F3D] text-white" },
  butter: { name: "버터", className: "bg-[#F4C86B] text-[#27252D]" },
  ivory: { name: "아이보리", className: "bg-[#F6EFDF] text-[#27252D]" },
  sage: { name: "세이지", className: "bg-[#9CAB91] text-[#27252D]" },
  forest: { name: "포레스트", className: "bg-[#3D5B4B] text-white" },
  charcoal: { name: "차콜", className: "bg-[#38363D] text-white" },
};
export const COVER_STYLES: Record<CoverStyle, string> = { classic: "클래식", photo: "사진형", polaroid: "폴라로이드", full: "풀커버", collage: "콜라주", custom: "커스텀" };

/** A photo that fills its place, or the place alone while there is none. */
const Picture = ({ src, className }: { src?: string; className?: string }) => (
  <span className={cn("relative block overflow-hidden", className)}>
    <span className="absolute inset-0 bg-current opacity-15" />
    {src ? (
      // Private photos are checked per viewer; while an album is made they are still on the device.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" decoding="async" className="absolute inset-0 size-full object-cover" />
    ) : (
      <ImageIcon className="absolute left-1/2 top-1/2 size-[14cqw] -translate-x-1/2 -translate-y-1/2 opacity-50" strokeWidth={1.5} />
    )}
  </span>
);
const CELLS: Record<number, string> = { 2: "grid-rows-2", 3: "grid-cols-2 grid-rows-[3fr_2fr] [&>:first-child]:col-span-2", 4: "grid-cols-2 grid-rows-2" };
const SHADES = { top: "from-black/70 via-black/25 to-transparent bg-gradient-to-b", middle: "bg-black/40", bottom: "from-black/75 via-black/25 to-transparent bg-gradient-to-t" };

type Props = {
  title: string;
  color: CoverColor;
  style?: CoverStyle;
  layout?: CoverLayout | null;
  /** Addresses of the photos, the first one first. */
  photos?: string[];
  className?: string;
};

/**
 * A closed A5 book. The form, the shelf and an invitation all draw it here, so an album
 * looks the way it was made. Everything scales with its width, so it fits every size.
 */
export function BookCover({ title, color, style = "classic", layout, photos = [], className }: Props) {
  const length = [...title].length;
  const centered = style === "polaroid" || (style === "custom" && layout?.align === "center");
  // Smaller for a longer title, so that all 40 characters stay on the cover.
  const name = (
    <span className={cn("block shrink-0 break-keep font-bold [overflow-wrap:anywhere]", centered && "text-center", length <= 12 ? "line-clamp-5 text-[12cqw]" : length <= 24 ? "line-clamp-4 text-[10cqw]" : "line-clamp-5 text-[8cqw]", "leading-[1.22]")}>{title}</span>
  );
  const logo = <Logo className={cn("h-[7cqw] shrink-0", centered ? "mx-auto" : "self-start")} />;
  const body = (children: ReactNode, extra?: string) => <span className={cn("absolute inset-0 flex flex-col gap-[6cqw] px-[12cqw] pb-[8.5cqw] pt-[12.5cqw]", extra)}>{children}</span>;
  const rest = <span className="flex-1" />;
  /** One photo to the edges, with the cover's colour left on its spine. */
  const bleed = (at: keyof typeof SHADES) => (
    <>
      <Picture src={photos[0]} className="absolute inset-y-0 left-[7%] right-0" />
      {photos[0] && <span className={cn("absolute inset-y-0 left-[7%] right-0", SHADES[at])} />}
      {body(<>{at !== "top" && rest}{name}{at !== "bottom" && rest}{logo}</>, cn("pl-[15cqw]", photos[0] && "text-white"))}
    </>
  );
  const at = layout?.title ?? "top";

  let inside: ReactNode;
  if (style === "photo") inside = body(<>{name}<Picture src={photos[0]} className="min-h-0 flex-1 rounded-[1cqw]" />{logo}</>);
  else if (style === "polaroid") {
    inside = body(
      <>
        <span className="mx-[4cqw] flex min-h-0 shrink grow-0 basis-[84cqw] -rotate-3 flex-col bg-white px-[4cqw] pb-[13cqw] pt-[4cqw] text-[#27252D] shadow-[0_2cqw_6cqw_-2cqw_rgb(0_0_0/0.45)]"><Picture src={photos[0]} className="min-h-0 flex-1" /></span>
        <span className="flex shrink-0 grow flex-col justify-center">{name}</span>
        {logo}
      </>,
    );
  } else if (style === "full") inside = bleed("bottom");
  else if (style === "collage") {
    const cells = photos.length < 2 ? 3 : photos.length;
    inside = (
      <span className="absolute inset-0 flex flex-col">
        <span className={cn("ml-[5%] grid min-h-0 flex-1 gap-[1.5cqw]", CELLS[cells])}>{Array.from({ length: cells }, (_, i) => <Picture key={i} src={photos[i]} />)}</span>
        <span className="flex shrink-0 flex-col gap-[6cqw] px-[12cqw] pb-[8.5cqw] pt-[7cqw]">{name}{logo}</span>
      </span>
    );
  } else if (style === "custom" && layout?.photo === "full") inside = bleed(at);
  else if (style === "custom" && layout && layout.photo !== "none") {
    const circle = layout.photo === "circle";
    const photo = <Picture src={photos[0]} className={circle ? cn("size-[56cqw] shrink-0 rounded-full", centered && "self-center") : cn("rounded-[1cqw]", at === "middle" ? "h-[50cqw] shrink-0" : "min-h-0 flex-1")} />;
    inside = body(
      at === "top" ? <>{name}{circle && rest}{photo}{circle && rest}{logo}</>
      : at === "middle" ? <>{rest}{photo}{name}{rest}{logo}</>
      : <>{circle && rest}{photo}{circle && rest}{name}{logo}</>,
      circle ? "gap-[4cqw]" : undefined,
    );
  } else inside = body(<>{at !== "top" && rest}{name}{at !== "bottom" && rest}{logo}</>);

  return (
    <div
      className={cn(
        "relative overflow-hidden text-left rounded-l-[2px] rounded-r-[4px] shadow-[2px_2px_0_-0.5px_#fffefb,3px_3px_0_-0.5px_#cfcabd,0_16px_32px_-14px_rgb(39_37_45/0.45)] [aspect-ratio:148/210] [container-type:inline-size]",
        COVERS[color].className,
        className,
      )}
    >
      {inside}
      <div className="absolute inset-y-0 left-[5%] w-px bg-black/20" />
      <div className="absolute inset-y-0 left-0 w-[5%] bg-black/5" />
    </div>
  );
}
