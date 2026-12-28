"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { SPREAD_WIDTH_MM, type Sides, bounds, pageOffset } from "@/lib/print/book";
import { BINDING_MARGIN_MM, safeArea } from "@/lib/print/booklet";
import { type Handle, angleTo, panPhoto, resizeFrame, roundMm, trimPhoto } from "@/lib/print/frame";
import {
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type ImageElement,
  type PageElement,
  type StrokeElement,
  paintOrder,
} from "@/lib/print/page-schema";
import { isBackground } from "./background";
import { DESIGNS } from "@/lib/print/materials";
import { type Box, type Lines, around, turnedAll, scaled, snap, snapLines, touches, withGroups } from "./arrange";
import { type Assets, KIND_LABEL, type Pen, type Point, type Tool, strokeFrom, touchesStroke, withFrame, withWordsInside } from "./element-ops";
import type { Guide } from "./use-kept";
import { ElementView, type PhotoUrl, elementTransform } from "./element-view";

/** What a press on something does while it lasts. "pan" and "trim" are for cutting a photo to size. */
type Grip = { do: "move" } | { do: "turn" } | { do: "pan" } | { do: "size" | "scale"; handle: Handle } | { do: "trim"; handle: Handle };
type Drag = {
  pointerId: number;
  key: string;
  start: Point;
  /** As they were when it began. */
  originals: PageElement[];
  grip: Grip;
  lines: Lines;
  /** Until it moves, it is a press: on a text that types, in a selection of several it picks one. */
  pressed: { x: number; y: number } | null;
  onPress: (now: number) => void;
  /** Where on the screen the finger is; null for a mouse or a pen. */
  touch: { x: number; y: number } | null;
};

const FOLD_SHADE_MM = 12;
/** Same reach under the finger on every screen size. */
const ERASER_PX = 6;
const STILL_PX = 4;
/** Safari tells of every wobble of a finger; Chrome waits for about as much by itself. */
const STILL_FINGER_PX = 10;
const SNAP_PX = 5;
const TWICE_MS = 400;
const TURN_AWAY_MM = 11;
/** The reach of a handle. Around words and small things it stands that far outside, so as not to cover them. */
const HOLD_AWAY_MM = 6;
/** Room two handles need beside each other. */
const HANDLES_MM = 24;
const CORNERS: Handle[] = [{ sx: -1, sy: -1 }, { sx: 1, sy: -1 }, { sx: 1, sy: 1 }, { sx: -1, sy: 1 }];
const SIDES: Handle[] = [{ sx: 0, sy: -1 }, { sx: 1, sy: 0 }, { sx: 0, sy: 1 }, { sx: -1, sy: 0 }];
const CURSORS = ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize"];
/** The arrows of a handle turn with what it belongs to. */
const cursorOf = ({ sx, sy }: Handle, rotation: number) =>
  CURSORS[(((Math.round((Math.atan2(sx, -sy) * 180) / Math.PI / 45) + Math.round(rotation / 45)) % 4) + 4) % 4];

/** Same size under the finger, however large the paper is drawn. */
const Hold = ({ x, y, name, cursor, scale, onPointerDown, children }: { x: number; y: number; name: string; cursor: string; scale: number; onPointerDown: (event: PointerEvent) => void; children: ReactNode }) => (
  <g data-testid={name} transform={`translate(${x} ${y})`} style={{ touchAction: "none", cursor }} onPointerDown={onPointerDown}>
    <circle r={HOLD_AWAY_MM * scale} fill="transparent" />
    {children}
  </g>
);

const Knob = ({ scale }: { scale: number }) => <circle r={2.2 * scale} fill="#fff" stroke="#3b51ce" strokeWidth={0.6} />;
const Handles = ({ box, rotation, scale, handles, onGrab }: { box: Box; rotation: number; scale: number; handles: Handle[]; onGrab: (event: PointerEvent, handle: Handle) => void }) =>
  handles.map((handle) => {
    const { sx, sy } = handle;
    return (
      <Hold
        key={`${sx}${sy}`} name={`handle-${sx}-${sy}`} scale={scale} cursor={cursorOf(handle, rotation)}
        x={box.left + ((sx + 1) / 2) * (box.right - box.left)} y={box.top + ((sy + 1) / 2) * (box.bottom - box.top)}
        onPointerDown={(event) => onGrab(event, handle)}
      >
        {sx && sy ? <Knob scale={scale} /> : <rect x={sx ? -0.9 : -3} y={sx ? -3 : -0.9} width={sx ? 1.8 : 6} height={sx ? 6 : 1.8} rx={0.9} fill="#fff" stroke="#3b51ce" strokeWidth={0.5} />}
      </Hold>
    );
  });

const TurnHandle = ({ x, y, scale, onPointerDown }: { x: number; y: number; scale: number; onPointerDown: (event: PointerEvent) => void }) => (
  <Hold name="handle-turn" scale={scale} cursor="grab" x={x} y={y - TURN_AWAY_MM * scale} onPointerDown={onPointerDown}>
    <path d={`M0 ${2 * scale}V${TURN_AWAY_MM * scale}`} stroke="#3b51ce" strokeWidth={0.4} />
    <Knob scale={scale} />
    <path transform={`scale(${scale})`} d="M1 -0.6A1.2 1.2 0 1 0 1.2 0.3M1.2 -1.3V-0.4H0.3" fill="none" stroke="#3b51ce" strokeWidth={0.35} />
  </Hold>
);

/** An open booklet you can edit; `onlyPage` zooms in on one side for phones. */
export function BookCanvas({
  spread,
  onlyPage,
  handleScale,
  elements,
  shown,
  assets,
  photoUrl,
  tool,
  pen,
  selectedIds,
  several,
  croppingId,
  hiddenId,
  scrolls,
  lines,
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
  /** The same, with the paper under them and what others are dragging where it is right now. */
  shown: PageElement[];
  assets: Assets;
  photoUrl: PhotoUrl;
  tool: Tool;
  pen: Pen;
  selectedIds: readonly string[];
  /** Every press adds to the selection or takes from it, for hands without a Shift key. */
  several: boolean;
  /** The photo that is being cut to size. */
  croppingId: string | null;
  /** Being typed on the paper itself, so not drawn here. */
  hiddenId: string | null;
  /** Drawn larger than its place, so a finger moves it both ways. */
  scrolls: boolean;
  /** Lines to keep clear of, only on the screen. */
  lines: readonly Guide[];
  nextElement: () => { id: string; zIndex: number };
  onSelect: (ids: string[]) => void;
  /** A text was pressed again, or a photo twice. */
  onEdit: (id: string) => void;
  onPage: (page: number) => void;
  onReplace: (elements: PageElement[], key: string) => void;
  onAdd: (element: PageElement) => void;
  onRemove: (id: string, key?: string) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const inkRef = useRef<{ pointerId: number; points: StrokeElement["points"] } | null>(null);
  const eraseRef = useRef<{ pointerId: number; key: string; last: Point } | null>(null);
  const penSeenRef = useRef(false);
  /** The first half of a double press. Any other press in between, such as on a handle, starts over. */
  const lastPress = useRef({ id: "", at: 0 });
  const actionRef = useRef(0);
  const [draft, setDraft] = useState<StrokeElement | null>(null);
  /** Lines that something being dragged holds on to right now. */
  const [guides, setGuides] = useState<{ x: number | null; y: number | null } | null>(null);
  /** Two fingers on what is selected make it larger or smaller. */
  const pinchRef = useRef<{ fingers: Map<number, Point>; apart: number; originals: PageElement[]; key: string } | null>(null);
  // Safari does not follow `touch-action` on parts of a drawing, and would scroll the page under a finger that moves a photo.
  useEffect(() => {
    const svg = svgRef.current!;
    const hold = (event: TouchEvent) => { if (event.cancelable && (dragRef.current || pinchRef.current || inkRef.current || eraseRef.current)) event.preventDefault(); };
    svg.addEventListener("touchmove", hold, { passive: false });
    return () => svg.removeEventListener("touchmove", hold);
  }, []);
  const netRef = useRef<{ pointerId: number; start: Point; before: readonly string[] } | null>(null);
  const [net, setNet] = useState<Box | null>(null);

  const viewX = onlyPage === null ? 0 : pageOffset(onlyPage);
  const viewWidth = onlyPage === null ? SPREAD_WIDTH_MM : PAGE_WIDTH_MM;
  const chosen = tool === "select" ? elements.filter((el) => selectedIds.includes(el.id)) : [];
  const single = chosen.length === 1 ? chosen[0] : null;
  const cropping = single?.type === "image" && single.id === croppingId ? single : null;

  const toMm = (event: { clientX: number; clientY: number }): Point => {
    const matrix = svgRef.current!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x, y };
  };
  const capture = (event: PointerEvent) => svgRef.current!.setPointerCapture(event.pointerId);

  function grip(event: PointerEvent, originals: PageElement[], how: Grip, onPress: Drag["onPress"] = () => {}) {
    capture(event);
    const ids = originals.map((el) => el.id);
    dragRef.current = {
      pointerId: event.pointerId, key: `drag-${++actionRef.current}`, start: toMm(event), originals, grip: how, onPress,
      lines: snapLines(elements.filter((el) => !ids.includes(el.id))), pressed: { x: event.clientX, y: event.clientY }, touch: event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null,
    };
  }

  function pressElement(event: PointerEvent, element: PageElement) {
    if (tool !== "select" || event.button !== 0 || dragRef.current) return;
    event.stopPropagation();
    // Typing elsewhere ends here; the focus itself stays off the paper, see onMouseDown.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    pickPage(toMm(event));
    if (cropping?.id === element.id) return grip(event, [cropping], { do: "pan" });
    const group = withGroups(elements, [element.id]);
    if (several || event.shiftKey || event.metaKey || event.ctrlKey) {
      return onSelect(selectedIds.includes(element.id) ? selectedIds.filter((id) => !group.includes(id)) : [...new Set([...selectedIds, ...group])]);
    }
    // Anywhere inside what is selected takes hold of it, so thin lines need no exact aim.
    if (!selectedIds.includes(element.id) && holdArea(event, () => onSelect(group))) return;
    const again = selectedIds.includes(element.id);
    const ids = again ? selectedIds : group;
    if (!again) onSelect(group);
    // What is locked stays, also when its neighbours in a selection move.
    const free = elements.filter((el) => ids.includes(el.id) && !el.locked);
    if (free.length) grip(event, free, { do: "move" }, (now) => pressAgain(element, again, group, now));
  }
  /** Several things, or a drawn line, can be held by the empty room between them. */
  const area = !cropping && chosen.some((el) => !el.locked) && (chosen.length > 1 || single?.type === "stroke") ? around(chosen) : null;
  function holdArea(event: PointerEvent, onPress: () => void) {
    const { x, y } = toMm(event);
    if (!area || x < area.left || x > area.right || y < area.top || y > area.bottom) return false;
    lastPress.current = { id: "", at: 0 };
    grip(event, chosen.filter((el) => !el.locked), { do: "move" }, onPress);
    return true;
  }
  function pressAgain(element: PageElement, again: boolean, group: string[], now: number) {
    // Counted here: a captured pointer sends its double click to the paper, not to what was pressed.
    const { id, at } = lastPress.current;
    lastPress.current = { id: element.id, at: now };
    const twice = id === element.id && now - at < TWICE_MS;
    const opens = again && selectedIds.length <= group.length && single?.type === "text";
    // A press that did something is not also the first half of the next pair.
    if (twice || opens) lastPress.current = { id: "", at: 0 };
    if (twice) pressTwice(element);
    else if (opens) onEdit(element.id);
    else if (again && selectedIds.length > group.length) onSelect(group);
  }
  function pressTwice(element: PageElement) {
    if (element.locked) return;
    // Out of a group, to the one thing itself.
    if (selectedIds.length !== 1) onSelect([element.id]);
    if (element.type === "image" || element.type === "text") onEdit(element.id);
  }
  /** The first finger holds something and a second one comes down, wherever that is. */
  function pinch(event: PointerEvent) {
    const drag = dragRef.current;
    if (pinchRef.current) return event.stopPropagation();
    if (event.pointerType !== "touch" || !drag || drag.touch === null || drag.pointerId === event.pointerId || cropping) return;
    event.stopPropagation();
    capture(event);
    const second = { x: event.clientX, y: event.clientY };
    const originals = elements.filter((el) => drag.originals.some(({ id }) => id === el.id));
    pinchRef.current = { fingers: new Map([[drag.pointerId, drag.touch], [event.pointerId, second]]), apart: Math.max(20, Math.hypot(second.x - drag.touch.x, second.y - drag.touch.y)), originals, key: drag.key };
    dragRef.current = null;
    lastPress.current = { id: "", at: 0 };
    setGuides(null);
  }
  const startHandle = (event: PointerEvent, how: Grip) => {
    if (event.button !== 0 || dragRef.current) return;
    event.stopPropagation();
    lastPress.current = { id: "", at: 0 };
    const [first] = chosen;
    // On a phone handles cover most of a small text, so a press on one still types.
    grip(event, chosen, how, () => single?.type === "text" && onEdit(first.id));
  };

  function pickPage(point: Point) {
    const page = spread[point.x < PAGE_WIDTH_MM ? 0 : 1];
    if (onlyPage === null) onPage(page);
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    if (event.pointerType === "pen") penSeenRef.current = true;
    pickPage(toMm(event));
    lastPress.current = { id: "", at: 0 };
    if (tool === "select") {
      if (cropping) return onSelect([cropping.id]);
      const adds = event.shiftKey || several;
      if (!adds && holdArea(event, () => onSelect([]))) return;
      if (!adds) onSelect([]);
      // A finger scrolls the page here; a mouse or pen draws a net around things.
      if (event.pointerType !== "touch") {
        capture(event);
        netRef.current = { pointerId: event.pointerId, start: toMm(event), before: adds ? selectedIds : [] };
      }
      return;
    }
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
      if (element.type === "stroke" && !element.locked && touchesStroke(element, eraser.last, point, radius)) {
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
    const two = pinchRef.current;
    if (two) {
      if (!two.fingers.has(event.pointerId)) return;
      two.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const [a, b] = [...two.fingers.values()];
      const { left, right, top, bottom } = around(two.originals);
      return onReplace(scaled(two.originals, Math.hypot(a.x - b.x, a.y - b.y) / two.apart, { x: (left + right) / 2, y: (top + bottom) / 2 }), two.key);
    }
    if (inkRef.current?.pointerId === event.pointerId) return addInk(event);
    if (eraseRef.current?.pointerId === event.pointerId) return erase(event);
    if (netRef.current?.pointerId === event.pointerId) {
      const { start, before } = netRef.current;
      const to = toMm(event);
      const box = { left: Math.min(start.x, to.x), right: Math.max(start.x, to.x), top: Math.min(start.y, to.y), bottom: Math.max(start.y, to.y) };
      setNet(box);
      const caught = elements.filter((el) => !el.locked && touches(box, bounds(el))).map((el) => el.id);
      const next = withGroups(elements, [...before, ...caught]);
      if (next.join() !== selectedIds.join()) onSelect(next);
      return;
    }
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.touch) drag.touch = { x: event.clientX, y: event.clientY };
    // A finger never stays perfectly still; small wobbles are not a move.
    if (drag.pressed && Math.hypot(event.clientX - drag.pressed.x, event.clientY - drag.pressed.y) < (event.pointerType === "touch" ? STILL_FINGER_PX : STILL_PX)) return;
    drag.pressed = null;
    onReplace(pulled(event, drag), drag.key);
  }

  function pulled(event: PointerEvent, { start, originals, grip: how, lines }: Drag): PageElement[] {
    const point = toMm(event);
    let dx = point.x - start.x;
    let dy = point.y - start.y;
    const [first] = originals;
    if (how.do === "turn") {
      if (originals.length === 1) return [{ ...first, rotation: angleTo(first, point, event.shiftKey) }];
      const { left, right, top, bottom } = around(originals);
      return turnedAll(originals, angleTo({ x: left, y: top, w: right - left, h: bottom - top, rotation: 0 }, point, event.shiftKey), { x: (left + right) / 2, y: (top + bottom) / 2 });
    }
    if (how.do === "pan" || how.do === "trim") {
      const photo = first as ImageElement;
      return [how.do === "pan" ? panPhoto(photo, dx, dy) : trimPhoto(photo, how.handle, dx, dy)];
    }
    // Alt lets go of the lines.
    const reach = event.altKey ? 0 : SNAP_PX / svgRef.current!.getScreenCTM()!.a;
    const box = around(originals);
    if (how.do === "move") {
      const x = snap([box.left + dx, (box.left + box.right) / 2 + dx, box.right + dx], lines.x, reach);
      const y = snap([box.top + dy, (box.top + box.bottom) / 2 + dy, box.bottom + dy], lines.y, reach);
      setGuides({ x: x.line, y: y.line });
      [dx, dy] = [dx + x.by, dy + y.by];
      return originals.map((el) => ({ ...el, x: roundMm(el.x + dx), y: roundMm(el.y + dy) }));
    }
    const { sx, sy } = how.handle;
    if (how.do === "scale") {
      const [w, h] = [box.right - box.left, box.bottom - box.top];
      const by = 1 + (sx * dx * w + sy * dy * h) / (w * w + h * h);
      return scaled(originals, by, { x: sx > 0 ? box.left : box.right, y: sy > 0 ? box.top : box.bottom });
    }
    // Photos and ink keep their shape at the corners; a side, or Shift, changes it.
    const keepShape = first.type !== "text" && !event.shiftKey;
    if (first.rotation % 360 === 0 && !(keepShape && sx && sy)) {
      const x = sx ? snap([(sx > 0 ? box.right : box.left) + dx], lines.x, reach) : { by: 0, line: null };
      const y = sy ? snap([(sy > 0 ? box.bottom : box.top) + dy], lines.y, reach) : { by: 0, line: null };
      setGuides({ x: x.line, y: y.line });
      [dx, dy] = [dx + x.by, dy + y.by];
    }
    return [withWordsInside(withFrame(first, resizeFrame(first, how.handle, dx, dy, keepShape), assets), sy < 0)];
  }

  function onPointerEnd(event: PointerEvent) {
    // The finger that stays does nothing more.
    if (pinchRef.current?.fingers.has(event.pointerId)) pinchRef.current = null;
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) {
      dragRef.current = null;
      setGuides(null);
      if (drag.pressed && event.type === "pointerup") drag.onPress(event.timeStamp);
    }
    if (netRef.current?.pointerId === event.pointerId) {
      netRef.current = null;
      setNet(null);
    }
    if (eraseRef.current?.pointerId === event.pointerId) eraseRef.current = null;
    const ink = inkRef.current;
    if (ink?.pointerId !== event.pointerId) return;
    inkRef.current = null;
    // Build from the ref: `draft` may lag behind the last pointer events.
    if (event.type === "pointerup") onAdd(inkStroke(event.pointerType, ink.points));
    setDraft(null);
  }

  const drawing = tool !== "select";
  const frame = chosen.length > 1 ? around(chosen) : null;
  const free = chosen.every((el) => !el.locked);
  const away = single && !cropping && (single.type === "text" || Math.min(single.w, single.h) < HANDLES_MM * handleScale) ? HOLD_AWAY_MM * handleScale : 0;
  /** A line of words is as high as it is: only its width is pulled. */
  const low = single?.type === "text" && single.h + away * 2 < HANDLES_MM * handleScale;
  /** Sides are for things with a shape of their own to change, and with room for more handles. */
  const sides = single && (cropping || single.type !== "stroke") ? SIDES.filter(({ sx }) => (low ? sx : (sx ? single.h : single.w) + away * 2 > HANDLES_MM * handleScale)) : [];
  return (
    <svg
      ref={svgRef}
      data-testid="book-canvas"
      viewBox={`${viewX} 0 ${viewWidth} ${PAGE_HEIGHT_MM}`}
      className="absolute inset-0 h-full w-full select-none overflow-visible [-webkit-touch-callout:none]"
      style={{ touchAction: drawing ? "none" : scrolls ? "pan-x pan-y" : "pan-y", cursor: drawing ? "crosshair" : "default" }}
      onPointerDownCapture={pinch}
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
        {area && <rect data-testid="area" x={area.left} y={area.top} width={area.right - area.left} height={area.bottom - area.top} fill="transparent" style={{ touchAction: "none", cursor: "move" }} />}
        {paintOrder(shown).map((element) => isBackground(element) ? (
          <g key={element.id} data-background transform={elementTransform(element)} pointerEvents="none"><ElementView element={element} photoUrl={photoUrl} /></g>
        ) : (
          <g
            key={element.id}
            data-element-id={element.id}
            data-element-type={element.type}
            role="button"
            tabIndex={drawing ? -1 : 0}
            aria-label={`${KIND_LABEL[element.type]} ${element.type === "text" ? element.text.slice(0, 20) : element.type === "shape" ? DESIGNS[element.design] : ""}`.trim() + (element.locked ? ", 잠김" : "")}
            aria-pressed={selectedIds.includes(element.id)}
            transform={elementTransform(element)}
            style={{ touchAction: "none", outline: "none", cursor: drawing ? "crosshair" : element.locked ? "default" : element.type === "text" && element.id === single?.id ? "text" : "move" }}
            onPointerDown={(event) => pressElement(event, element)}
            // Pressing does not focus it: the focus would select it alone. The editor takes the keys either way.
            onMouseDown={(event) => !drawing && event.preventDefault()}
            onFocus={() => !drawing && !selectedIds.includes(element.id) && onSelect(withGroups(elements, [element.id]))}
          >
            <rect width={element.w} height={element.h} fill="none" pointerEvents={element.type === "stroke" ? "none" : "all"} />
            {/* Room around thin ink, so that it can be caught. */}
            {element.type === "stroke" && !drawing && <polyline points={element.points.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="transparent" strokeWidth={Math.max(element.widthMm, 4 * handleScale)} strokeLinecap="round" strokeLinejoin="round" pointerEvents="stroke" />}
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
          {lines.includes("binding") && <rect data-guide="binding" x={PAGE_WIDTH_MM - BINDING_MARGIN_MM} width={BINDING_MARGIN_MM * 2} height={PAGE_HEIGHT_MM} fill="#3b51ce" fillOpacity={0.12} />}
          {/* White under dark, so the line shows on photos as well as on paper. */}
          {lines.includes("fold") && <path d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#fff" strokeWidth={0.9} />}
          {lines.includes("fold") && <path data-guide="fold" d={`M${PAGE_WIDTH_MM} 0V${PAGE_HEIGHT_MM}`} stroke="#3b51ce" strokeWidth={0.5} strokeDasharray="3 2" />}
          {lines.includes("safe") && spread.map((page) => {
            const { x, y, w, h } = safeArea(page);
            return <rect key={page} data-guide="safe" x={pageOffset(page) + x} y={y} width={w} height={h} fill="none" stroke="#397451" strokeWidth={0.35} strokeDasharray="2 1.5" />;
          })}
          {/* Twice as wide as it looks: its outer half is beyond the paper. */}
          {lines.includes("trim") && <rect data-guide="trim" width={SPREAD_WIDTH_MM} height={PAGE_HEIGHT_MM} fill="none" stroke="#b42318" strokeWidth={1} />}
        </g>
      </g>
      {cropping && (
        // All of the photo, with what is cut away shining through.
        <g transform={elementTransform(cropping)} data-testid="crop" onPointerDown={(event) => pressElement(event, cropping)} style={{ touchAction: "none", cursor: "move" }}>
          <image href={photoUrl(cropping.assetId)} preserveAspectRatio="none" opacity={0.35}
            x={(-cropping.crop.x * cropping.w) / cropping.crop.w} y={(-cropping.crop.y * cropping.h) / cropping.crop.h}
            width={cropping.w / cropping.crop.w} height={cropping.h / cropping.crop.h} />
          <ElementView element={cropping} photoUrl={photoUrl} />
          <path d={[1 / 3, 2 / 3].map((part) => `M${part * cropping.w} 0V${cropping.h}M0 ${part * cropping.h}H${cropping.w}`).join("")} stroke="#fff" strokeWidth={0.3} />
        </g>
      )}
      {single && (
        <g transform={elementTransform(single)}>
          <rect width={single.w} height={single.h} fill="none" stroke="#3b51ce" strokeWidth={cropping ? 1 : 0.6} strokeDasharray={single.locked ? "2 1.5" : undefined} pointerEvents="none" />
          {!single.locked && <Handles box={{ left: -away, right: single.w + away, top: -away, bottom: single.h + away }} rotation={single.rotation} scale={handleScale} handles={low ? sides : [...sides, ...CORNERS]} onGrab={(event, handle) => startHandle(event, { do: cropping ? "trim" : "size", handle })} />}
          {!single.locked && !cropping && (
            <TurnHandle x={single.w / 2} y={0} scale={handleScale} onPointerDown={(event) => startHandle(event, { do: "turn" })} />
          )}
        </g>
      )}
      {frame && (
        <g>
          {chosen.map((el) => <rect key={el.id} transform={elementTransform(el)} width={el.w} height={el.h} fill="none" stroke="#3b51ce" strokeWidth={0.35} pointerEvents="none" />)}
          <rect x={frame.left} y={frame.top} width={frame.right - frame.left} height={frame.bottom - frame.top} fill="none" stroke="#3b51ce" strokeWidth={0.6} strokeDasharray="2.5 1.5" pointerEvents="none" />
          {free && <Handles box={frame} rotation={0} scale={handleScale} handles={CORNERS} onGrab={(event, handle) => startHandle(event, { do: "scale", handle })} />}
          {free && <TurnHandle x={(frame.left + frame.right) / 2} y={frame.top} scale={handleScale} onPointerDown={(event) => startHandle(event, { do: "turn" })} />}
        </g>
      )}
      {guides && (
        <path data-testid="guides" d={`${guides.x === null ? "" : `M${guides.x} 0V${PAGE_HEIGHT_MM}`}${guides.y === null ? "" : `M0 ${guides.y}H${SPREAD_WIDTH_MM}`}`} stroke="#d6336c" strokeWidth={0.4} pointerEvents="none" />
      )}
      {net && <rect x={net.left} y={net.top} width={net.right - net.left} height={net.bottom - net.top} fill="#3b51ce" fillOpacity={0.08} stroke="#3b51ce" strokeWidth={0.3} pointerEvents="none" />}
    </svg>
  );
}
