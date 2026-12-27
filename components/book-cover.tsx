import type { Database } from "@/lib/supabase/database.types";
import { Logo } from "./brand";
import { cn } from "@/lib/utils";

export type CoverColor = Database["public"]["Tables"]["albums"]["Row"]["cover_color"];
export const COVERS: Record<CoverColor, { name: string; className: string }> = {
  cobalt: { name: "코발트", className: "bg-[#3B51CE] text-white" },
  coral: { name: "코랄", className: "bg-[#EBA89C] text-[#27252D]" },
  butter: { name: "버터", className: "bg-[#F4C86B] text-[#27252D]" },
  sage: { name: "세이지", className: "bg-[#9CAB91] text-[#27252D]" },
};

/** A closed A5 book. Type scales with the cover, so one component fits every size. */
export function BookCover({ title, color, className }: { title: string; color: CoverColor; className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden text-left rounded-l-[2px] rounded-r-[4px] shadow-[2px_2px_0_-0.5px_#fffefb,3px_3px_0_-0.5px_#cfcabd,0_16px_32px_-14px_rgb(39_37_45/0.45)] [aspect-ratio:148/210] [container-type:inline-size]",
        COVERS[color].className,
        className,
      )}
    >
      <div className="absolute inset-y-0 left-[5%] w-px bg-black/20" />
      <div className="absolute inset-y-0 left-0 w-[5%] bg-black/5" />
      <p className="absolute inset-x-[12%] top-[9%] line-clamp-5 break-keep text-[12cqw] font-bold leading-[1.22] [overflow-wrap:anywhere]">{title}</p>
      <Logo className="absolute bottom-[6%] left-[12%] h-[7cqw]" />
    </div>
  );
}
