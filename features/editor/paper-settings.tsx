import { useState } from "react";
import { DESIGNS, PAPERS } from "@/lib/print/materials";
import type { PageElement } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import { type Paper, type Side, paperOf } from "./background";
import { Drawing } from "./material-picker";
import { Palette } from "./palette";

const SIDES: [Side, string][] = [["both", "양쪽"], ["left", "왼쪽"], ["right", "오른쪽"]];
const IVORY = "#f3ecdd";
const button = (active: boolean) => cn("min-h-11 cursor-pointer rounded-lg border text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", active ? "border-primary bg-secondary font-bold text-primary" : "bg-card hover:border-primary");

/** The paper of the open pages. */
export function PaperSettings({ elements, onPaper }: { elements: PageElement[]; onPaper: (side: Side, paper: Paper | null) => void }) {
  const [side, setSide] = useState<Side>("both");
  const now = paperOf(elements, side === "right" ? "right" : "left");
  return (
    <section aria-label="배경" className="space-y-3 border-t pt-5">
      <h2 className="font-bold">배경</h2>
      <div role="group" aria-label="배경을 바꿀 쪽" className="grid grid-cols-3 gap-2">
        {SIDES.map(([value, label]) => <button key={value} type="button" aria-pressed={side === value} className={button(side === value)} onClick={() => setSide(value)}>{label}</button>)}
      </div>
      <div role="group" aria-label="종이" className="grid grid-cols-3 gap-2">
        <button type="button" aria-pressed={!now} className={button(!now)} onClick={() => onPaper(side, null)}>없음</button>
        {PAPERS.map((design) => (
          <button key={design} type="button" aria-pressed={now?.design === design} className={cn(button(now?.design === design), "space-y-1 p-1.5")} onClick={() => onPaper(side, { design, color: now?.color ?? IVORY })}>
            <Drawing look={{ design, color: now?.color ?? IVORY, w: 30, h: 16, lineMm: 0 }} className="w-full rounded border" />{DESIGNS[design]}
          </button>
        ))}
      </div>
      {now && <Palette label="종이 색" value={now.color} onChange={(color) => onPaper(side, { ...now, color })} />}
    </section>
  );
}
