"use client";

import { Button } from "@/components/ui/button";
import type { AssetInfo } from "@/lib/lab/store";
import type { Frame } from "@/lib/print/frame";
import { type CropView, cropFromView, viewFromCrop } from "@/lib/print/image-fit";
import {
  BLEED_MM,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type PageElement,
  type TextElement,
} from "@/lib/print/page-schema";

const FULL_BLEED: Frame = {
  x: -BLEED_MM,
  y: -BLEED_MM,
  w: PAGE_WIDTH_MM + BLEED_MM * 2,
  h: PAGE_HEIGHT_MM + BLEED_MM * 2,
  rotation: 0,
};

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
      <input type="range" className="block h-11 w-full" {...input} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function ElementPanel({
  element,
  asset,
  onChange,
  onFrame,
  onRemove,
  onLayer,
}: {
  element: PageElement;
  asset?: AssetInfo;
  onChange: (element: PageElement) => void;
  onFrame: (frame: Partial<Frame>) => void;
  onRemove: () => void;
  onLayer: (direction: 1 | -1) => void;
}) {
  const setText = (patch: Partial<TextElement>) =>
    element.type === "text" && onChange({ ...element, ...patch });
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
            <textarea className="mt-1 block min-h-28 w-full rounded-md border bg-background p-3 text-base" maxLength={5000} value={element.text} onChange={(e) => setText({ text: e.target.value })} />
          </label>
          <Range label={`글자 크기 ${element.sizePt}pt`} min={6} max={60} step={1} value={element.sizePt} onChange={(sizePt) => setText({ sizePt })} />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={element.fontId === "pretendard-bold"} onChange={(e) => setText({ fontId: e.target.checked ? "pretendard-bold" : "pretendard-regular" })} />
              굵게
            </label>
            <label className="flex items-center gap-2">
              정렬
              <select className="h-11 rounded-md border bg-background px-2" value={element.align} onChange={(e) => setText({ align: e.target.value as TextElement["align"] })}>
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
          <Button className="h-11" variant="outline" onClick={() => onFrame(FULL_BLEED)}>페이지 가득 채우기</Button>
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
