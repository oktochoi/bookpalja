import type { ReactNode } from "react";
import type { Sides } from "@/lib/print/book";
import { cn } from "@/lib/utils";

export type Turn = { id: number; direction: 1 | -1 } | null;

/** Edges of the pages lying underneath, one line per sheet. */
export function pageEdges(sheets: number, side: 1 | -1) {
  const layers = Array.from({ length: Math.min(sheets, 5) }, (_, i) => {
    const offset = (i + 1) * 2 * side;
    return `${offset}px ${(i + 1) * 0.5}px 0 -0.5px ${i % 2 ? "#fffefb" : "#cfcabd"}`;
  });
  return [...layers, "0 18px 40px -12px rgb(34 36 31 / 0.35)"].join(", ");
}

/** Paper, page edges and the turning leaf around an editable spread. */
export function OpenBook({
  spread,
  pageCount,
  onlyPage,
  turn,
  children,
}: {
  spread: Sides;
  pageCount: number;
  onlyPage: number | null;
  turn: Turn;
  children: ReactNode;
}) {
  const sides = onlyPage === null ? spread : [onlyPage];
  return (
    <div className="relative h-full w-full [perspective:2400px]">
      <div aria-hidden className="absolute inset-0 flex">
        {sides.map((page, index) => {
          const isLeft = page % 2 === 0;
          // The cover lies face down on every inner sheet.
          const below = spread[1] === 1 ? pageCount / 4 - 1 : isLeft ? page / 2 - 1 : (pageCount - page - 1) / 2;
          return (
            <div
              key={index}
              className={cn("flex-1 bg-white", isLeft ? "rounded-l-[3px]" : "rounded-r-[3px]")}
              style={{ boxShadow: pageEdges(below, isLeft ? -1 : 1) }}
            />
          );
        })}
      </div>
      {children}
      {turn && onlyPage === null && (
        <div
          key={turn.id}
          aria-hidden
          className={cn(
            "leaf pointer-events-none absolute inset-y-0 w-1/2 bg-white [backface-visibility:visible]",
            turn.direction > 0
              ? "left-1/2 origin-left bg-gradient-to-r from-[#e9e5da] to-white"
              : "left-0 origin-right bg-gradient-to-l from-[#e9e5da] to-white",
          )}
          style={{ animationName: turn.direction > 0 ? "leaf-forward" : "leaf-back" }}
          onAnimationEnd={(event) => { event.currentTarget.style.display = "none"; }}
        />
      )}
    </div>
  );
}
