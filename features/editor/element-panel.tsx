"use client";

import { Button } from "@/components/ui/button";
import type { Frame } from "@/lib/print/frame";
import { type CropView, cropFromView, viewFromCrop } from "@/lib/print/image-fit";
import type { PageElement, TextElement } from "@/lib/print/page-schema";
import { type AssetInfo, withText } from "./element-ops";

function Range(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { label, onChange, ...input } = props;
  return (
    <label className="block">
      {label}
      <input type="range" className="block h-11 w-full accent-primary" {...input} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function ElementPanel({
  element,
  asset,
  onChange,
  onTyping,
  onFrame,
  onFill,
  onRemove,
  onLayer,
}: {
  element: PageElement;
  asset?: AssetInfo;
  /** Words are being typed here, or no more. */
  onTyping: (typing: boolean) => void;
  onChange: (element: PageElement) => void;
  onFrame: (frame: Partial<Frame>) => void;
  /** Buttons for filling one page or both; empty when not a photo. */
  onFill: { label: string; apply: () => void }[];
  onRemove: () => void;
  onLayer: (direction: 1 | -1) => void;
}) {
  const setText = (patch: Partial<TextElement>) =>
    element.type === "text" && onChange(withText(element, patch));
  const view = element.type === "image" && asset ? viewFromCrop(asset, element, element.crop) : null;
  const setView = (patch: Partial<CropView>) =>
    element.type === "image" && asset && view &&
    onChange({ ...element, crop: cropFromView(asset, element, { ...view, ...patch }) });

  return (
    <section aria-label="선택한 항목" className="space-y-3">
      {element.type === "text" && (
        <>
          <label className="block">
            내용
            <textarea className="mt-1 block min-h-24 w-full rounded-[10px] border bg-card p-3 text-base" maxLength={5000} value={element.text} onFocus={() => onTyping(true)} onBlur={() => document.hasFocus() && onTyping(false)} onChange={(e) => setText({ text: e.target.value })} />
          </label>
          <Range label={`글자 크기 ${element.sizePt}pt`} min={6} max={60} step={1} value={element.sizePt} onChange={(sizePt) => setText({ sizePt })} />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={element.fontId === "pretendard-bold"} onChange={(e) => setText({ fontId: e.target.checked ? "pretendard-bold" : "pretendard-regular" })} />
              굵게
            </label>
            <label className="flex items-center gap-2">
              정렬
              <select className="h-11 rounded-[10px] border bg-card px-2" value={element.align} onChange={(e) => setText({ align: e.target.value as TextElement["align"] })}>
                <option value="left">왼쪽</option>
                <option value="center">가운데</option>
                <option value="right">오른쪽</option>
              </select>
            </label>
          </div>
        </>
      )}
      {element.type !== "image" && (
        <label className="flex items-center gap-3">
          색
          <input type="color" className="h-11 w-16" value={element.color} onChange={(e) => onChange({ ...element, color: e.target.value })} />
        </label>
      )}
      {view && (
        <>
          <Range label={`확대 ${view.zoom.toFixed(1)}배`} min={1} max={5} step={0.05} value={view.zoom} onChange={(zoom) => setView({ zoom })} />
          <Range label="사진 가로 위치" min={0} max={1} step={0.01} value={view.panX} onChange={(panX) => setView({ panX })} />
          <Range label="사진 세로 위치" min={0} max={1} step={0.01} value={view.panY} onChange={(panY) => setView({ panY })} />
          <div className="flex flex-wrap gap-2">
            {onFill.map(({ label, apply }) => <Button key={label} className="h-11" variant="outline" onClick={apply}>{label}</Button>)}
          </div>
        </>
      )}
      <Range label={`회전 ${element.rotation}°`} min={-180} max={180} step={1} value={element.rotation} onChange={(rotation) => onFrame({ rotation })} />
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" variant="outline" onClick={() => onLayer(1)}>맨 앞으로</Button>
        <Button className="h-11" variant="outline" onClick={() => onLayer(-1)}>맨 뒤로</Button>
        <Button className="h-11" variant="destructive" onClick={onRemove}>삭제</Button>
      </div>
    </section>
  );
}
