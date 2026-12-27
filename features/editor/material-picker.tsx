"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DESIGNS, type Design, LINES, SHAPES, STICKERS, TAPES, paint } from "@/lib/print/materials";
import type { ShapeElement } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";

export type Material = Pick<ShapeElement, "design" | "color" | "w" | "h" | "lineMm">;
export type Stamp = { material: Material | null; text: string; sizePt: number; bold: boolean; color: string };

const RED = "#b42318";
const COLORS: Partial<Record<Design, string>> = {
  sparkle: "#f4c95d", flower: "#f0b7b5", clover: "#4f8a5b", leaf: "#4f8a5b", sun: "#e58a4e", moon: "#f4c95d", cloud: "#9db8e8", snow: "#9db8e8",
  smile: "#f4c95d", bow: RED, balloon: "#e58a4e", cake: "#f0b7b5", camera: "#3248be", heart: "#f0b7b5", star: "#f4c95d",
  "tape-plain": "#f3ddb0", "tape-stripe": "#9db8e8", "tape-dot": "#f0b7b5", "tape-check": "#b9cf9a",
};
const material = (design: Design): Material => {
  const color = COLORS[design] ?? "#3248be";
  if (TAPES.includes(design)) return { design, color, w: 52, h: 12, lineMm: 0 };
  if (LINES.includes(design)) return { design, color: "#22241f", w: 70, h: design === "wave" || design === "arrow" ? 8 : 6, lineMm: 0.8 };
  if (STICKERS.includes(design)) return { design, color, w: 26, h: 26, lineMm: 0 };
  return { design, color, w: design === "rect" || design === "rounded" || design === "bubble" ? 52 : 40, h: design === "bubble" ? 36 : 40, lineMm: 0 };
};
const TABS = [["stickers", "스티커", STICKERS], ["tapes", "테이프", TAPES], ["shapes", "도형·선", [...SHAPES, ...LINES]], ["dates", "날짜", []]] as const;

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};
/** `day` as the browser gives it: 2026-12-28. */
export function stamps(day: string): Stamp[] {
  const [year, month, date] = day.split("-");
  const line = `${year}. ${month}. ${date}`;
  return [
    { material: null, text: line, sizePt: 14, bold: true, color: RED },
    { material: { design: "stamp-box", color: RED, w: 44, h: 15, lineMm: 0.6 }, text: line, sizePt: 14, bold: true, color: RED },
    { material: { design: "stamp-round", color: "#3248be", w: 32, h: 32, lineMm: 0.6 }, text: `${year}\n${month}. ${date}`, sizePt: 14, bold: true, color: "#3248be" },
  ];
}

export function Drawing({ look, className }: { look: Material; className?: string }) {
  return (
    <svg viewBox={`0 0 ${look.w} ${look.h}`} className={className} aria-hidden>
      {paint(look).map(({ d, fill = "none", line, opacity }, i) => <path key={i} d={d} fill={fill} stroke={line?.color} strokeWidth={line?.mm} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />)}
    </svg>
  );
}
const Choice = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl border bg-card p-3 text-xs hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <span className="grid h-16 w-full place-items-center">{children}</span>{label}
  </button>
);

/** Things to decorate with. Each is put on the open page, where its colour and size are changed. */
export function MaterialPicker({ onAdd, onStamp, onClose }: { onAdd: (material: Material) => void; onStamp: (stamp: Stamp) => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("stickers");
  const [day, setDay] = useState(today);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const designs = TABS.find(([value]) => value === tab)![2];
  return (
    <dialog ref={dialogRef} aria-label="꾸미기" onCancel={(event) => { event.preventDefault(); onClose(); }} className="max-h-[85dvh] w-[min(680px,calc(100vw-24px))] flex-col overflow-hidden rounded-[20px] bg-background p-0 text-foreground backdrop:bg-black/45 open:flex">
      <header className="flex shrink-0 items-center justify-between gap-1 border-b p-2 pl-3">
        <div role="group" aria-label="소재 종류" className="flex min-w-0 gap-0.5 overflow-x-auto">
          {TABS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={cn("min-h-11 shrink-0 cursor-pointer rounded-lg px-3 text-sm focus-visible:ring-2 focus-visible:ring-primary sm:px-4", tab === value ? "bg-secondary font-bold text-primary" : "hover:bg-muted")}>{label}</button>
          ))}
        </div>
        <Button variant="ghost" className="h-11 shrink-0 px-3" aria-label="닫기" onClick={onClose}><X /></Button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
        {tab === "dates" ? (
          <>
            <label className="mb-4 flex items-center gap-3 text-sm">날짜<input type="date" value={day} max="9999-12-31" onChange={(event) => event.target.value && setDay(event.target.value)} className="h-11 rounded-[10px] border bg-card px-3 text-base" /></label>
            <div className="grid grid-cols-3 gap-3">
              {stamps(day).map((stamp, i) => (
                <Choice key={i} label={["글자만", "네모 도장", "동그란 도장"][i]} onClick={() => onStamp(stamp)}>
                  <span className="relative grid h-full w-full place-items-center">
                    {stamp.material && <Drawing look={stamp.material} className="absolute inset-0 h-full w-full" />}
                    <span className="whitespace-pre-line text-center text-[11px] font-bold leading-tight" style={{ color: stamp.color }}>{stamp.text}</span>
                  </span>
                </Choice>
              ))}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {designs.map((design) => <Choice key={design} label={DESIGNS[design]} onClick={() => onAdd(material(design))}><Drawing look={material(design)} className="h-full w-full" /></Choice>)}
          </div>
        )}
        <p className="mt-5 break-keep text-sm text-muted-foreground">고른 것이 지금 펼친 쪽에 놓여요. 색과 크기는 놓은 다음에 바꿀 수 있어요.</p>
      </div>
    </dialog>
  );
}
