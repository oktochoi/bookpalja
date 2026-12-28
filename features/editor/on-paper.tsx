import { field } from "@/components/ui/input";
import { Bold, Check, Copy, Crop, Group, ImageUp, ListPlus, LockOpen, Minus, Pencil, Plus, SlidersHorizontal, Trash2, Ungroup } from "lucide-react";
import type { CSSProperties, ComponentProps, KeyboardEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { SPREAD_WIDTH_MM, pageOffset } from "@/lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "@/lib/print/page-schema";
import { isBold, otherWeight, standIn } from "@/lib/print/fonts";
import { ptToMm } from "@/lib/print/units";
import { cn } from "@/lib/utils";
import { around } from "./arrange";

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
    fontFamily: `var(--font-${element.fontId}), var(--font-${standIn(element.fontId)})`,
    fontSize: `${(ptToMm(element.sizePt) / width) * 100}cqw`,
    lineHeight: element.lineHeight,
    letterSpacing: `${element.letterSpacing ?? 0}em`,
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
    <div className="flex shrink-0 items-end gap-2 border-b bg-card p-3">
      <textarea ref={toEnd} aria-label="글 내용" placeholder={PLACEHOLDER} rows={3} maxLength={5000} value={element.text} onChange={(event) => onText(event.target.value)} onKeyDown={keys(onDone)} className={cn(field, "min-w-0 flex-1 resize-none py-3 leading-relaxed")} />
      <Button className="px-5" onClick={onDone}>완료</Button>
    </div>
  );
}

const Tool = ({ className, ...props }: ComponentProps<typeof IconButton>) => <IconButton className={cn("w-auto min-w-11 shrink-0 gap-1.5 px-2.5 [&_svg]:size-[18px]", className)} {...props} />;

const HALF_BAR_PX = 175;

/** What can be done with the selected things, right next to them. */
export function SelectionBar({ elements, docked, onlyPage, editing, cropping, several, onEdit, onStyle, onSwap, onCrop, onCopy, onGroup, onSeveral, onSettings, onUnlock, onRemove }: {
  elements: PageElement[];
  /** In a place of its own instead of over the paper. */
  docked: boolean;
  onlyPage: number | null;
  editing: boolean;
  cropping: boolean;
  several: boolean;
  onEdit: () => void;
  onStyle: (patch: Partial<TextElement>) => void;
  onSwap?: () => void;
  onCrop: () => void;
  onCopy: () => void;
  /** Puts them together, or apart when they are one group. */
  onGroup: () => void;
  /** Only for fingers, which have no Shift key. */
  onSeveral?: () => void;
  /** Where the settings are not beside the paper. */
  onSettings?: { open: boolean; toggle: () => void };
  onUnlock: () => void;
  onRemove: () => void;
}) {
  const { left, width } = paper(onlyPage);
  const box = around(elements);
  const element = elements.length === 1 ? elements[0] : null;
  const middle = percent((box.left + box.right) / 2 - left, width);
  const ROOM_MM = 36;
  // Above there is the handle for turning.
  const above = box.top > ROOM_MM && { bottom: `calc(${percent(PAGE_HEIGHT_MM - box.top, PAGE_HEIGHT_MM)} + 52px)` };
  const below = box.bottom < PAGE_HEIGHT_MM - ROOM_MM && { top: `calc(${percent(box.bottom, PAGE_HEIGHT_MM)} + ${element?.type === "text" ? 28 : 14}px)` };
  // Words often sit right under their photo, so the bar keeps off both.
  const place: CSSProperties = (element?.type === "text" ? below || above : above || below) || { top: 12 };
  const text = element?.type === "text" ? element : null;
  const weight = text && otherWeight(text.fontId);
  const size = (by: number) => text && onStyle({ sizePt: Math.min(60, Math.max(6, text.sizePt + by)) });
  const grouped = elements.length > 1 && !!elements[0].groupId && elements.every((el) => el.groupId === elements[0].groupId);
  const settings = onSettings && <Tool label="설정" pressed={onSettings.open} aria-expanded={onSettings.open} onClick={onSettings.toggle}><SlidersHorizontal /></Tool>;
  return (
    <div
      role="group"
      aria-label="선택한 것 고치기"
      // Keeps the cursor in the text while its look is changed.
      onMouseDown={(event) => event.preventDefault()}
      className={cn("flex w-max items-center rounded-[10px] border bg-background", docked ? "mx-auto" : "absolute z-10 -translate-x-1/2 p-1 shadow-lg")}
      style={docked ? undefined : { left: `clamp(${HALF_BAR_PX}px, ${middle}, calc(100% - ${HALF_BAR_PX}px))`, ...place }}
    >
      {elements.every((el) => el.locked) ? <><Tool label="잠금 풀기" onClick={onUnlock}><LockOpen />잠금 풀기</Tool>{settings}</> : cropping ? <Tool label="자르기 끝내기" onClick={onCrop}><Check />완료</Tool> : (
        <>
          {text && (
            <>
              <Tool label={editing ? "글 고치기 끝내기" : "글 고치기"} pressed={editing} onClick={onEdit}><Pencil /></Tool>
              <Tool label="글자 작게" onClick={() => size(-1)}><Minus /></Tool>
              <span className="min-w-7 text-center text-xs tabular-nums">{text.sizePt}</span>
              <Tool label="글자 크게" onClick={() => size(1)}><Plus /></Tool>
              {weight && <Tool label="굵은 글자" pressed={isBold(text.fontId)} onClick={() => onStyle({ fontId: weight })}><Bold /></Tool>}
            </>
          )}
          {element?.type === "image" && onSwap && <Tool label="사진 바꾸기" onClick={onSwap}><ImageUp />바꾸기</Tool>}
          {element?.type === "image" && <Tool label="자르기" onClick={onCrop}><Crop />자르기</Tool>}
          {elements.length > 1 && <Tool label={grouped ? "묶음 풀기" : "묶기"} onClick={onGroup}>{grouped ? <Ungroup /> : <Group />}{grouped ? "풀기" : "묶기"}</Tool>}
          {!text && <Tool label="복제" onClick={onCopy}><Copy /></Tool>}
          {onSeveral && !editing && <Tool label="여러 개 고르기" pressed={several} onClick={onSeveral}><ListPlus /></Tool>}
          {settings}
          <Tool label="지우기" className="ml-2 text-destructive" onClick={onRemove}><Trash2 /></Tool>
        </>
      )}
    </div>
  );
}
