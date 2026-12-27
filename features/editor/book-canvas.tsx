"use client";

import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { SPREAD_WIDTH_MM, type Sides, pageOffset } from "@/lib/print/book";
import { safeArea } from "@/lib/print/booklet";
import { type Corner, resizeFrame, roundMm } from "@/lib/print/frame";
import {
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type PageElement,
  type StrokeElement,
  paintOrder,
} from "@/lib/print/page-schema";
import { type Assets, KIND_LABEL, type Pen, type Point, type Tool, strokeFrom, touchesStroke, withFrame } from "./element-ops";
import { ElementView, type PhotoUrl, elementTransform } from "./element-view";

type Drag = { pointerId: number; key: string; start: Point; original: PageElement; corner?: Corner; pressed: { x: number; y: number } | null };

const FOLD_SHADE_MM = 12;
/** Same reach under the finger on every screen size. */
const ERASER_PX = 6;
const STILL_PX = 4;
const CORNERS: Corner[] = [
  { sx: -1, sy: -1 },
  { sx: 1, sy: -1 },
  { sx: 1, sy: 1 },
  { sx: -1, sy: 1 },
];
const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** An open booklet you can edit; `onlyPage` zooms in on one side for phones. */
export function BookCanvas({
  spread,
  onlyPage,
  handleScale,
  elements,
  assets,
  photoUrl,
  tool,
  pen,
  selectedId,
  hiddenId,
  scrolls,
  showGuides,
  nextElement,
  onSelect,
  onEdit,
  onPage,
  onReplace,
  onAdd,
  onRemove,
}: {
  spread: Sides;
  onlyPage: number | null;
  /** Enlarges the resize handles where the paper is drawn small. */
  handleScale: number;
  elements: PageElement[];
  assets: Assets;
  photoUrl: PhotoUrl;
  tool: Tool;
  pen: Pen;
  selectedId: string | null;
  /** Being typed on the paper itself, so not drawn here. */
  hiddenId: string | null;
  /** Drawn larger than its place, so a finger moves it both ways. */
  scrolls: boolean;
  showGuides: boolean;
  nextElement: () => { id: string; zIndex: number };
  onSelect: (id: string | null) => void;
  /** A text was pressed again, or Enter was used on it. */
  onEdit: (id: string) => void;
  onPage: (page: number) => void;
  onReplace: (element: PageElement, key: string) => void;
  onAdd: (element: PageElement) => void;
  onRemove: (id: string, key?: string) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const inkRef = useRef<{ pointerId: number; points: StrokeElement["points"] } | null>(null);
  const eraseRef = useRef<{ pointerId: number; key: string; last: Point } | null>(null);
  const penSeenRef = useRef(false);
  const actionRef = useRef(0);
  const [draft, setDraft] = useState<StrokeElement | null>(null);

  const viewX = onlyPage === null ? 0 : pageOffset(onlyPage);
  const viewWidth = onlyPage === null ? SPREAD_WIDTH_MM : PAGE_WIDTH_MM;
  const selected = tool === "select" ? elements.find((el) => el.id === selectedId) : undefined;

  const toMm = (event: { clientX: number; clientY: number }): Point => {
    const matrix = svgRef.current!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x, y };
  };
  const capture = (event: PointerEvent) => svgRef.current!.setPointerCapture(event.pointerId);

  function startDrag(event: PointerEvent, element: PageElement, corner?: Corner) {
    if (tool !== "select" || event.button !== 0 || dragRef.current) return;
    event.stopPropagation();
    capture(event);
    const point = toMm(event);
    // Handles count too: on a phone they cover most of a small text.
    dragRef.current = { pointerId: event.pointerId, key: `drag-${++actionRef.current}`, start: point, original: element, corner, pressed: element.type === "text" && element.id === selectedId ? { x: event.clientX, y: event.clientY } : null };
    onSelect(element.id);
    pickPage(point);
  }

  function pickPage(point: Point) {
    const page = spread[point.x < PAGE_WIDTH_MM ? 0 : 1];
    if (onlyPage === null) onPage(page);
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    if (event.pointerType === "pen") penSeenRef.current = true;
    pickPage(toMm(event));
    if (tool === "select") return onSelect(null);
    // Once a stylus is used, treat touches as a resting palm.
    if (inkRef.current || eraseRef.current || (penSeenRef.current && event.pointerType === "touch")) return;
    capture(event);
    if (tool === "eraser") {
      eraseRef.current = { pointerId: event.pointerId, key: `erase-${++actionRef.current}`, last: toMm(event) };
      return erase(event);
    }
    inkRef.current = { pointerId: event.pointerId, points: [] };
    addInk(event);
  }

  function erase(event: PointerEvent) {
    const eraser = eraseRef.current!;
    const point = toMm(event);
    const radius = ERASER_PX / svgRef.current!.getScreenCTM()!.a;
    for (const element of elements) {
      if (element.type === "stroke" && touchesStroke(element, eraser.last, point, radius)) {
        onRemove(element.id, eraser.key);
      }
    }
    eraser.last = point;
  }

  const inkStroke = (pointerType: string, points: StrokeElement["points"]) =>
    strokeFrom(points, { ...nextElement(), ...pen, pressureSource: pointerType === "pen" ? "pen" : "simulated" });

  function addInk(event: PointerEvent) {
    const ink = inkRef.current!;
    const native = event.nativeEvent;
    const samples = native.getCoalescedEvents?.() ?? [];
    for (const sample of samples.length ? samples : [native]) {
      const { x, y } = toMm(sample);
      ink.points.push([x, y, Math.round(sample.pressure * 1000) / 1000]);
    }
    setDraft(inkStroke(event.pointerType, ink.points));
  }

  function onPointerMove(event: PointerEvent) {
    if (inkRef.current?.pointerId === event.pointerId) return addInk(event);
    if (eraseRef.current?.pointerId === event.pointerId) return erase(event);
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    // A finger never stays perfectly still; small wobbles are not a move.
    if (drag.pressed && Math.hypot(event.clientX - drag.pressed.x, event.clientY - drag.pressed.y) < STILL_PX) return;
    drag.pressed = null;
    const point = toMm(event);
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    const { original, corner } = drag;
    const frame = corner
      ? resizeFrame(original, corner, dx, dy)
      : { x: roundMm(original.x + dx), y: roundMm(original.y + dy) };
    onReplace(withFrame(original, frame, assets), drag.key);
  }

  function onPointerEnd(event: PointerEvent) {
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) {
      dragRef.current = null;
      if (drag.pressed && event.type === "pointerup") onEdit(drag.original.id);
    }
    if (eraseRef.current?.pointerId === event.pointerId) eraseRef.current = null;
    const ink = inkRef.current;
    if (ink?.pointerId !== event.pointerId) return;
    inkRef.current = null;
    // Build from the ref: `draft` may lag behind the last pointer events.
    if (event.type === "pointerup") onAdd(inkStroke(event.pointerType, ink.points));
    setDraft(null);
  }

  function onElementKey(event: KeyboardEvent, element: PageElement) {
    const move = KEY_MOVES[event.key];
    if (move) {
      event.preventDefault();
      const step = event.shiftKey ? 5 : 1;
      onReplace(
        { ...element, x: roundMm(element.x + move[0] * step), y: roundMm(element.y + move[1] * step) },
        `keys-${element.id}`,
      );
    } else if (event.key === "Enter" && element.type === "text") {
      event.preventDefault();
      onEdit(element.id);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove(element.id);
    }
  }

  const drawing = tool !== "select";
  return (
    <svg
      ref={svgRef}
      data-testid="book-canvas"
      viewBox={`${viewX} 0 ${viewWidth} ${PAGE_HEIGHT_MM}`}
      className="absolute inset-0 h-full w-full overflow-visible"
      style={{ touchAction: drawing ? "none" : scrolls ? "pan-x pan-y" : "pan-y", cursor: drawing ? "crosshair" : "default" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <defs>
        <clipPath id="book-paper">
          <rect x={viewX} width={viewWidth} height={PAGE_HEIGHT_MM} />
        </clipPath>
        <linearGradient id="fold-left">
          <stop offset="0" stopColor="#22241f" stopOpacity="0" />
          <stop offset="1" stopColor="#22241f" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id="fold-right">
          <stop offset="0" stopColor="#22241f" stopOpacity="0.16" />
          <stop offset="1" stopColor="#22241f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath="url(#book-paper)">
        <rect width={SPREAD_WIDTH_MM} height={PAGE_HEIGHT_MM} fill="#fff" />
        {paintOrder(elements).map((element) => (
          <g
            key={element.id}
            data-element-id={element.id}
            data-element-type={element.type}
            role="button"
            tabIndex={0}
            aria-label={`${KIND_LABEL[element.type]} ${element.type === "text" ? element.text.slice(0, 20) : ""}`.trim()}
            aria-pressed={element.id === selectedId}
            transform={elementTransform(element)}
            style={{ touchAction: "none", outline: "none", cursor: drawing ? "crosshair" : element.type === "text" && element.id === selectedId ? "text" : "move" }}
            onPointerDown={(event) => startDrag(event, element)}
            onFocus={() => !drawing && onSelect(element.id)}
            onKeyDown={(event) => onElementKey(event, element)}
          >
            <rect width={element.w} height={element.h} fill="none" pointerEvents={element.type === "stroke" ? "none" : "all"} />
            {element.id !== hiddenId && <ElementView element={element} photoUrl={photoUrl} />}
          </g>
        ))}
        {draft && (
          <g transform={elementTransform(draft)} pointerEvents="none">
            <ElementView element={draft} photoUrl={photoUrl} />
          </g>
        )}
        <g data-book-shade pointerEvents="none">
          <rect x={PAGE_WIDTH_MM - FOLD_SHADE_MM} width={FOLD_SHADE_MM} height={PAGE_HEIGHT_MM} fill="url(#fold-left)" />
          <rect x={PAGE_WIDTH_MM} width={FOLD_SHADE_MM} height={PAGE_HEIGHT_MM} fill="url(#fold-right)" />
          {/* White under dark, so the line shows on photos as well as on paper. */}
          <path d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#fff" strokeWidth={0.9} />
          <path data-testid="fold-line" d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#3248be" strokeWidth={0.5} strokeDasharray="3 2" />
        </g>
        {showGuides && spread.map((page) => {
          const { x, y, w, h } = safeArea(page);
          return <rect key={page} data-book-shade x={pageOffset(page) + x} y={y} width={w} height={h} fill="none" stroke="#397451" strokeWidth={0.35} strokeDasharray="2 1.5" pointerEvents="none" />;
        })}
      </g>
      {selected && (
        <g transform={elementTransform(selected)}>
          <rect width={selected.w} height={selected.h} fill="none" stroke="#3248be" strokeWidth={0.6} pointerEvents="none" />
          {CORNERS.map((corner) => (
            <g
              key={`${corner.sx}${corner.sy}`}
              data-testid={`handle-${corner.sx}-${corner.sy}`}
              transform={`translate(${corner.sx < 0 ? 0 : selected.w} ${corner.sy < 0 ? 0 : selected.h})`}
              style={{ touchAction: "none", cursor: corner.sx === corner.sy ? "nwse-resize" : "nesw-resize" }}
              onPointerDown={(event) => startDrag(event, selected, corner)}
              // Keep keyboard focus on the element so arrow keys still move it.
              onMouseDown={(event) => event.preventDefault()}
            >
              <circle r={6 * handleScale} fill="transparent" />
              <circle r={2.2 * handleScale} fill="#fff" stroke="#3248be" strokeWidth={0.6} />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
