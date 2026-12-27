import { Bold, ImageUp, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SPREAD_WIDTH_MM, bounds, pageOffset } from "@/lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "@/lib/print/page-schema";
import { ptToMm } from "@/lib/print/units";
import { cn } from "@/lib/utils";

/** Controls laid over the drawn paper, placed in the same millimetres. */
const paper = (onlyPage: number | null) => ({
  left: onlyPage === null ? 0 : pageOffset(onlyPage),
  width: onlyPage === null ? SPREAD_WIDTH_MM : PAGE_WIDTH_MM,
});
const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

const PLACEHOLDER = "여기에 글을 써 주세요";
const toEnd = (field: HTMLTextAreaElement | null) => {
  field?.focus();
  field?.setSelectionRange(field.value.length, field.value.length);
};
/** Escape ends typing; other keys must not reach the shortcuts of the page. */
const keys = (onDone: () => void) => (event: KeyboardEvent) => {
  event.stopPropagation();
  if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  onDone();
};
type Typing = { element: TextElement; onText: (text: string) => void; onDone: () => void };

/** Typing right where the words will be printed. */
export function PaperTextEditor({ element, onlyPage, onText, onDone }: Typing & { onlyPage: number | null }) {
  const { left, width } = paper(onlyPage);
  const style: CSSProperties = {
    left: percent(element.x - left, width),
    top: percent(element.y, PAGE_HEIGHT_MM),
    width: percent(element.w, width),
    height: percent(element.h, PAGE_HEIGHT_MM),
    transform: `rotate(${element.rotation}deg)`,
    color: element.color,
    fontFamily: `var(--font-${element.fontId})`,
    fontSize: `${(ptToMm(element.sizePt) / width) * 100}cqw`,
    lineHeight: element.lineHeight,
    textAlign: element.align,
    fontKerning: "none",
  };
  return (
    <div className="pointer-events-none absolute inset-0 [container-type:inline-size]">
      <textarea
        ref={toEnd}
        aria-label="글 내용"
        placeholder={PLACEHOLDER}
        maxLength={5000}
        value={element.text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={keys(onDone)}
        // Switching to another window to copy something is not the end of typing.
        onBlur={() => document.hasFocus() && onDone()}
        className="pointer-events-auto absolute resize-none overflow-hidden break-keep border-0 bg-primary/5 p-0 outline outline-2 outline-primary [overflow-wrap:anywhere] placeholder:text-muted-foreground"
        style={style}
      />
    </div>
  );
}

/** On phones and tablets the paper is small and the keyboard covers it, so typing happens above. */
export function TextStrip({ element, onText, onDone }: Typing) {
  return (
    <div className="flex shrink-0 items-end gap-2 border-b bg-card p-3 lg:order-3">
      <textarea ref={toEnd} aria-label="글 내용" placeholder={PLACEHOLDER} rows={3} maxLength={5000} value={element.text} onChange={(event) => onText(event.target.value)} onKeyDown={keys(onDone)} className="min-w-0 flex-1 resize-none rounded-[10px] border bg-background p-3 text-base leading-relaxed" />
      <Button className="h-11 px-5 font-bold" onClick={onDone}>완료</Button>
    </div>
  );
}

function Tool({ label, pressed, danger, onClick, children }: { label: string; pressed?: boolean; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick} className={cn("flex h-11 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary [&_svg]:size-[18px]", pressed && "bg-secondary text-primary", danger && "text-destructive")}>
      {children}
    </button>
  );
}

const HALF_BAR_PX = 125;

/** What can be done with the selected thing, right next to it. */
export function SelectionBar({ element, onlyPage, editing, onEdit, onStyle, onSwap, onRemove }: {
  element: PageElement;
  onlyPage: number | null;
  editing: boolean;
  onEdit: () => void;
  onStyle: (patch: Partial<TextElement>) => void;
  onSwap?: () => void;
  onRemove: () => void;
}) {
  const { left, width } = paper(onlyPage);
  const box = bounds(element);
  const middle = percent((box.left + box.right) / 2 - left, width);
  const ROOM_MM = 30;
  const above = box.top > ROOM_MM && { bottom: `calc(${percent(PAGE_HEIGHT_MM - box.top, PAGE_HEIGHT_MM)} + 14px)` };
  const below = box.bottom < PAGE_HEIGHT_MM - ROOM_MM && { top: `calc(${percent(box.bottom, PAGE_HEIGHT_MM)} + 14px)` };
  // Words often sit right under their photo, so the bar keeps off both.
  const place: CSSProperties = (element.type === "text" ? below || above : above || below) || { top: 12 };
  const size = (by: number) => element.type === "text" && onStyle({ sizePt: Math.min(60, Math.max(6, element.sizePt + by)) });
  return (
    <div
      role="group"
      aria-label="선택한 것 고치기"
      // Keeps the cursor in the text while its look is changed.
      onMouseDown={(event) => event.preventDefault()}
      className="absolute z-10 flex -translate-x-1/2 items-center rounded-[12px] border bg-background p-1 shadow-lg"
      style={{ left: `clamp(${HALF_BAR_PX}px, ${middle}, calc(100% - ${HALF_BAR_PX}px))`, ...place }}
    >
      {element.type === "text" && (
        <>
          <Tool label={editing ? "글 고치기 끝내기" : "글 고치기"} pressed={editing} onClick={onEdit}><Pencil /></Tool>
          <Tool label="글자 작게" onClick={() => size(-1)}><Minus /></Tool>
          <span className="min-w-7 text-center text-xs tabular-nums">{element.sizePt}</span>
          <Tool label="글자 크게" onClick={() => size(1)}><Plus /></Tool>
          <Tool label="굵은 글자" pressed={element.fontId === "pretendard-bold"} onClick={() => onStyle({ fontId: element.fontId === "pretendard-bold" ? "pretendard-regular" : "pretendard-bold" })}><Bold /></Tool>
        </>
      )}
      {element.type === "image" && onSwap && <Tool label="사진 바꾸기" onClick={onSwap}><ImageUp />바꾸기</Tool>}
      <Tool label="지우기" danger onClick={onRemove}><Trash2 />{element.type !== "text" && "지우기"}</Tool>
    </div>
  );
}
