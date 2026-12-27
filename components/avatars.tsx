import { cn } from "@/lib/utils";

const COLORS = ["bg-[#F4C86B]", "bg-[#EBA89C]", "bg-[#9CAB91]", "bg-[#C9D1F4]"];

/** First letters of the people in an album; decoration next to a count in words. */
export function Avatars({ names }: { names: string[] }) {
  return (
    <span aria-hidden className="flex -space-x-2">
      {names.slice(0, 5).map((name, i) => (
        <span key={i} className={cn("grid size-9 place-items-center rounded-full border-2 border-background text-sm font-bold", COLORS[i % COLORS.length])}>{[...name][0]}</span>
      ))}
      {names.length > 5 && <span className="grid size-9 place-items-center rounded-full border-2 border-background bg-muted text-xs font-bold">+{names.length - 5}</span>}
    </span>
  );
}
