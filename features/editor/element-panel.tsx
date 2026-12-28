"use client";

import { cn } from "@/lib/utils";
import { field } from "@/components/ui/input";
import { AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, Bold } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import type { Frame } from "@/lib/print/frame";
import { type CropView, cropFromView, viewFromCrop } from "@/lib/print/image-fit";
import type { ImageElement, PageElement, ShapeElement, TextElement } from "@/lib/print/page-schema";
import type { Edge, Layer } from "./arrange";
import { DESIGNS, SHAPES, hasLine } from "@/lib/print/materials";
import { type AssetInfo, withText } from "./element-ops";
import { isBold, otherWeight } from "@/lib/print/fonts";
import { FontPicker } from "./font-picker";
import { Palette } from "./palette";

function Range(props: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const { label, onChange, ...input } = props;
  return (
    <label className="block">
      {label}
      <input type="range" className="block h-11 w-full accent-primary" {...input} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
/** Written as a number, or pulled. What is half written, such as the 1 of 14, changes nothing yet. */
function FontSize({ value, onChange }: { value: number; onChange: (sizePt: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [min, max] = [6, 60];
  const write = (text: string) => {
    setDraft(text);
    const size = Math.round(Number(text) * 10) / 10;
    if (size >= min && size <= max) onChange(size);
  };
  return (
    <div>
      <div className="flex items-center justify-between">
        <span>글자 크기</span>
        <label className="flex items-center gap-2"><input type="number" inputMode="decimal" aria-label="글자 크기 숫자로 쓰기" min={min} max={max} step={1} value={draft ?? value} onChange={(e) => write(e.target.value)} onBlur={() => setDraft(null)} className={cn(field, "h-11 w-20")} />pt</label>
      </div>
      <input type="range" aria-label={`글자 크기 ${value}pt`} className="block h-11 w-full accent-primary" min={min} max={max} step={1} value={value} onChange={(e) => { setDraft(null); onChange(Number(e.target.value)); }} />
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="space-y-2 border-t pt-4 first:border-t-0 first:pt-0"><h2 className="font-bold">{title}</h2>{children}</section>
);
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>;
const Act = ({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) => (
  <Button className={cn("px-3", danger && "font-bold text-destructive")} variant="outline" onClick={onClick}>{children}</Button>
);
const percent = (part: number) => Math.round(part * 100);

function TextSettings({ element, onChange, onTyping }: { element: TextElement; onChange: (element: PageElement) => void; onTyping: (typing: boolean) => void }) {
  const set = (patch: Partial<TextElement>) => onChange(withText(element, patch));
  const spacing = element.letterSpacing ?? 0;
  const weight = otherWeight(element.fontId);
  return (
    <Part title="텍스트">
      <label className="block">
        내용
        <textarea className={cn(field, "mt-1 block min-h-24 py-3")} maxLength={5000} value={element.text} onFocus={() => onTyping(true)} onBlur={() => document.hasFocus() && onTyping(false)} onChange={(e) => set({ text: e.target.value })} />
      </label>
      <FontPicker value={element.fontId} onChange={(fontId) => set({ fontId })} />
      <div className="flex justify-between">
        <IconButton label={weight ? "굵게" : "굵게: 이 글꼴에는 없어요"} pressed={isBold(element.fontId)} disabled={!weight} onClick={() => weight && set({ fontId: weight })}><Bold /></IconButton>
        <div role="group" aria-label="글 정렬" className="flex">
          <IconButton label="왼쪽 정렬" pressed={element.align === "left"} onClick={() => set({ align: "left" })}><AlignLeft /></IconButton>
          <IconButton label="가운데 정렬" pressed={element.align === "center"} onClick={() => set({ align: "center" })}><AlignCenter /></IconButton>
          <IconButton label="오른쪽 정렬" pressed={element.align === "right"} onClick={() => set({ align: "right" })}><AlignRight /></IconButton>
        </div>
      </div>
      <FontSize value={element.sizePt} onChange={(sizePt) => set({ sizePt })} />
      <Range label={`자간 ${percent(spacing)}%`} min={-0.1} max={0.5} step={0.01} value={spacing} onChange={(letterSpacing) => set({ letterSpacing })} />
      <Range label={`행간 ${percent(element.lineHeight)}%`} min={1} max={3} step={0.05} value={element.lineHeight} onChange={(lineHeight) => set({ lineHeight })} />
      <Palette label="글자 색" value={element.color} onChange={(color) => onChange({ ...element, color })} />
    </Part>
  );
}

/** Ready-made edges, in proportion to the photo. */
const FRAMES: [string, (size: number, paper: string) => Pick<ImageElement, "borderMm" | "footMm" | "radiusMm" | "borderColor">][] = [
  ["없음", () => ({ borderMm: 0, footMm: 0, radiusMm: 0, borderColor: "#ffffff" })],
  ["폴라로이드", (size, paper) => ({ borderMm: half(size * 0.055), footMm: half(size * 0.14), radiusMm: 0, borderColor: paper === "#ffffff" ? "#f3ecdd" : "#ffffff" })],
  ["흰 틀", (size) => ({ borderMm: half(size * 0.05), footMm: 0, radiusMm: 0, borderColor: "#ffffff" })],
  ["먹색 틀", (size) => ({ borderMm: half(size * 0.03), footMm: 0, radiusMm: 0, borderColor: "#22241f" })],
  ["둥근 모서리", (size) => ({ borderMm: 0, footMm: 0, radiusMm: Math.round(size * 0.1), borderColor: "#ffffff" })],
];
const half = (mm: number) => Math.max(0.5, Math.round(mm * 2) / 2);

function ShapeSettings({ element, onChange }: { element: ShapeElement; onChange: (element: PageElement) => void }) {
  const shape = SHAPES.includes(element.design);
  return (
    <Part title={DESIGNS[element.design]}>
      <Palette label="색" value={element.color} onChange={(color) => onChange({ ...element, color })} />
      {hasLine(element.design) && <Range label={shape && !element.lineMm ? "선 굵기: 색으로 채움" : `선 굵기 ${element.lineMm}mm`} min={shape ? 0 : 0.2} max={6} step={0.2} value={element.lineMm} onChange={(lineMm) => onChange({ ...element, lineMm })} />}
    </Part>
  );
}

function PhotoSettings({ element, asset, fill, paper, onChange, onSwap, onCrop }: {
  element: ImageElement;
  asset?: AssetInfo;
  fill: { label: string; apply: () => void }[];
  /** The colour under it, so that a frame stands out. */
  paper: string;
  onChange: (element: PageElement) => void;
  onSwap?: () => void;
  onCrop: () => void;
}) {
  const view = asset && viewFromCrop(asset, element, element.crop);
  const setView = (patch: Partial<CropView>) => asset && view && onChange({ ...element, crop: cropFromView(asset, element, { ...view, ...patch }) });
  const { borderMm = 0, footMm = 0, radiusMm = 0, borderColor = "#ffffff" } = element;
  return (
    <>
      <Part title="사진">
        <Row>
          {onSwap && <Act onClick={onSwap}>바꾸기</Act>}
          <Act onClick={onCrop}>자르기</Act>
        </Row>
        {view && <Range label={`확대 ${view.zoom.toFixed(1)}배`} min={1} max={5} step={0.05} value={view.zoom} onChange={(zoom) => setView({ zoom })} />}
        <Row>{fill.map(({ label, apply }) => <Act key={label} onClick={apply}>{label}</Act>)}</Row>
      </Part>
      <Part title="테두리">
        <Row>{FRAMES.map(([name, edge]) => <Act key={name} onClick={() => onChange({ ...element, ...edge(Math.min(element.w, element.h), paper) })}>{name}</Act>)}</Row>
        <Range label={`두께 ${borderMm}mm`} min={0} max={15} step={0.5} value={borderMm} onChange={(next) => onChange({ ...element, borderMm: next })} />
        <Range label={`아래 여백 ${footMm}mm`} min={0} max={30} step={0.5} value={footMm} onChange={(next) => onChange({ ...element, footMm: next })} />
        {(borderMm > 0 || footMm > 0) && <Palette label="테두리 색" value={borderColor} onChange={(next) => onChange({ ...element, borderColor: next })} />}
        <Range label={`모서리 둥글게 ${radiusMm}mm`} min={0} max={50} step={1} value={radiusMm} onChange={(next) => onChange({ ...element, radiusMm: next })} />
      </Part>
    </>
  );
}

const ALIGN: [Edge, string, ReactNode][] = [
  ["left", "왼쪽 맞춤", <AlignStartVertical key="l" />], ["center", "가로 가운데 맞춤", <AlignCenterVertical key="c" />], ["right", "오른쪽 맞춤", <AlignEndVertical key="r" />],
  ["top", "위쪽 맞춤", <AlignStartHorizontal key="t" />], ["middle", "세로 가운데 맞춤", <AlignCenterHorizontal key="m" />], ["bottom", "아래쪽 맞춤", <AlignEndHorizontal key="b" />],
];
const LAYERS: [Layer, string][] = [["front", "맨 앞으로"], ["forward", "한 칸 앞으로"], ["backward", "한 칸 뒤로"], ["back", "맨 뒤로"]];

/** Settings of what is selected: those of its kind first, then what everything has. */
export function ElementPanel({ elements, asset, fill, paper, onChange, onTyping, onFrame, onSwap, onCrop, onAlign, onLayer, onCopy, onGroup, onLock, onRemove }: {
  elements: PageElement[];
  /** Of the photo, when it is a single one. */
  asset?: AssetInfo;
  /** Ways to fill one page or both with a photo. */
  fill: { label: string; apply: () => void }[];
  paper: string;
  onChange: (elements: PageElement[]) => void;
  /** Words are being typed here, or no more. */
  onTyping: (typing: boolean) => void;
  onFrame: (frame: Partial<Frame>) => void;
  onSwap?: () => void;
  onCrop: () => void;
  onAlign: (edge: Edge) => void;
  onLayer: (to: Layer) => void;
  onCopy: () => void;
  onGroup: () => void;
  onLock: (locked: boolean) => void;
  onRemove: () => void;
}) {
  const element = elements.length === 1 ? elements[0] : null;
  if (elements.every((el) => el.locked)) {
    return (
      <section aria-label="선택한 항목" className="space-y-3">
        <p className="break-keep text-muted-foreground">잠겨 있어서 움직이거나 바뀌지 않아요.</p>
        <Act onClick={() => onLock(false)}>잠금 풀기</Act>
      </section>
    );
  }
  const opacity = elements[0].opacity ?? 1;
  const grouped = elements.length > 1 && !!elements[0].groupId && elements.every((el) => el.groupId === elements[0].groupId);
  const change = (next: PageElement) => onChange([next]);
  return (
    <section aria-label="선택한 항목" className="space-y-4">
      {elements.length > 1 && <p className="font-bold">{elements.length}개를 골랐어요</p>}
      {element?.type === "text" && <TextSettings element={element} onChange={change} onTyping={onTyping} />}
      {element?.type === "image" && <PhotoSettings element={element} asset={asset} fill={fill} paper={paper} onChange={change} onSwap={onSwap} onCrop={onCrop} />}
      {element?.type === "shape" && <ShapeSettings element={element} onChange={change} />}
      {element?.type === "stroke" && (
        <Part title="손글씨">
          <Palette label="색" value={element.color} onChange={(color) => change({ ...element, color })} />
          <Range label={`굵기 ${Math.round(element.widthMm * 10) / 10}mm`} min={0.3} max={5} step={0.1} value={element.widthMm} onChange={(widthMm) => change({ ...element, widthMm })} />
        </Part>
      )}
      <Part title="모양과 자리">
        <Range label={`투명도 ${100 - percent(opacity)}%`} min={0} max={90} step={5} value={100 - percent(opacity)} onChange={(clear) => onChange(elements.map((el) => ({ ...el, opacity: (100 - clear) / 100 })))} />
        {element && <Range label={`회전 ${element.rotation}°`} min={-180} max={180} step={1} value={element.rotation > 180 ? element.rotation - 360 : element.rotation < -180 ? element.rotation + 360 : element.rotation} onChange={(rotation) => onFrame({ rotation })} />}
        <div role="group" aria-label={element ? "쪽에 맞추기" : "서로 맞추기"} className="-mx-1 flex justify-between">
          {ALIGN.map(([edge, label, icon]) => <IconButton key={edge} label={label} onClick={() => onAlign(edge)}>{icon}</IconButton>)}
        </div>
        <div role="group" aria-label="겹치는 순서" className="grid grid-cols-2 gap-2">
          {LAYERS.map(([to, label]) => <Act key={to} onClick={() => onLayer(to)}>{label}</Act>)}
        </div>
      </Part>
      <div className="flex flex-wrap gap-2 border-t pt-4">
        {elements.length > 1 && <Act onClick={onGroup}>{grouped ? "묶음 풀기" : "묶기"}</Act>}
        <Act onClick={onCopy}>복제</Act>
        <Act onClick={() => onLock(true)}>잠그기</Act>
        <Act danger onClick={onRemove}>삭제</Act>
      </div>
    </section>
  );
}
