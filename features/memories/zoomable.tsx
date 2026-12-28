"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const MOST = 4;
const ONE_TAP = 2.5;
const SWIPE_PX = 50;
type Point = { x: number; y: number };

/**
 * A photo to look closer at: two fingers, two taps, or the button. A finger moves the photo
 * while it is large and otherwise goes to the next one. Give it a new `key` for each photo.
 */
export function Zoomable({ onSwipe, className, children }: { onSwipe: (by: 1 | -1) => void; className?: string; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const view = useRef({ scale: 1, x: 0, y: 0 });
  const fingers = useRef(new Map<number, Point>());
  /** Where a single finger came down, until it turns out to be more than a tap or a swipe. */
  const start = useRef<Point | null>(null);
  const tapped = useRef<{ at: number } & Point>(null);
  const [large, setLarge] = useState(false);

  /** From the middle of the box, as the photo is scaled from there. */
  const place = (event: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = boxRef.current!.getBoundingClientRect();
    return { x: event.clientX - left - width / 2, y: event.clientY - top - height / 2 };
  };
  function show(scale: number, x: number, y: number, smooth = false) {
    const { clientWidth, clientHeight } = boxRef.current!;
    const s = Math.min(MOST, Math.max(1, scale));
    const within = (value: number, size: number) => Math.min((size * (s - 1)) / 2, Math.max((-size * (s - 1)) / 2, value));
    view.current = { scale: s, x: within(x, clientWidth), y: within(y, clientHeight) };
    const { style } = photoRef.current!;
    style.transition = smooth ? "transform 180ms ease-out" : "none";
    style.transform = `translate(${view.current.x}px, ${view.current.y}px) scale(${s})`;
    setLarge(s > 1);
  }
  /** What is at `from` goes to `to`. */
  function zoom(scale: number, from: Point, to: Point, smooth = false) {
    const { scale: before, x, y } = view.current;
    const s = Math.min(MOST, Math.max(1, scale));
    show(s, to.x - ((from.x - x) * s) / before, to.y - ((from.y - y) * s) / before, smooth);
  }
  const toggle = (at: Point) => zoom(view.current.scale > 1 ? 1 : ONE_TAP, at, at, true);

  function down(event: PointerEvent) {
    if (event.button || (event.target as Element).closest("button")) return;
    boxRef.current!.setPointerCapture(event.pointerId);
    const at = place(event);
    fingers.current.set(event.pointerId, at);
    start.current = fingers.current.size === 1 ? at : null;
  }
  function move(event: PointerEvent) {
    const before = fingers.current.get(event.pointerId);
    if (!before) return;
    const now = place(event);
    fingers.current.set(event.pointerId, now);
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const apart = (a: Point) => Math.max(1, Math.hypot(a.x - other.x, a.y - other.y));
      const middle = (a: Point) => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
      zoom((view.current.scale * apart(now)) / apart(before), middle(before), middle(now));
    } else if (view.current.scale > 1) show(view.current.scale, view.current.x + now.x - before.x, view.current.y + now.y - before.y);
  }
  function up(event: PointerEvent) {
    if (!fingers.current.delete(event.pointerId) || !start.current || event.type === "pointercancel") return;
    const now = place(event);
    const [x, y] = [now.x - start.current.x, now.y - start.current.y];
    start.current = null;
    if (Math.hypot(x, y) < 10) {
      const last = tapped.current;
      const twice = last && event.timeStamp - last.at < 320 && Math.hypot(now.x - last.x, now.y - last.y) < 40;
      tapped.current = twice ? null : { at: event.timeStamp, ...now };
      if (twice) toggle(now);
    } else if (view.current.scale === 1 && Math.abs(x) > SWIPE_PX && Math.abs(x) > Math.abs(y) * 1.5) onSwipe(x < 0 ? 1 : -1);
  }
  return (
    <div ref={boxRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={(event) => event.preventDefault()} className={cn("relative touch-none select-none [-webkit-touch-callout:none] overflow-hidden", large ? "cursor-grab" : "cursor-zoom-in", className)}>
      <div ref={photoRef} className="size-full">{children}</div>
      <button type="button" aria-label={large ? "원래 크기로" : "확대"} onClick={() => toggle({ x: 0, y: 0 })} className="absolute bottom-2 right-2 grid size-12 cursor-pointer place-items-center rounded-full bg-black/45 text-white hover:bg-black/70 focus-visible:outline-white [&>svg]:size-6">{large ? <ZoomOut /> : <ZoomIn />}</button>
    </div>
  );
}
