"use client";

import { type ChangeEvent, type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { AssetInfo, SavedPage } from "@/lib/lab/store";
import { type Corner, resizeFrame, roundMm } from "@/lib/print/frame";
import { coverCrop, cropFromView, viewFromCrop } from "@/lib/print/image-fit";
import {
  BLEED_MM,
  FONT_VERSION,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  type PageDocument,
  type PageElement,
  type StrokeElement,
  paintOrder,
} from "@/lib/print/page-schema";
import { type PageWarning, imageWarnings, textWarnings } from "@/lib/print/warnings";
import { ElementView, elementTransform } from "./element-view";
import { ElementPanel } from "./element-panel";

type Assets = Record<string, AssetInfo>;
type Point = { x: number; y: number };
type Drag = { pointerId: number; start: Point; original: PageElement; corner?: Corner };
type Message = { tone: "info" | "error"; text: string };

const SAFE_MARGIN_MM = 8;
const CORNERS: Corner[] = [
  { sx: -1, sy: -1 },
  { sx: 1, sy: -1 },
  { sx: 1, sy: 1 },
  { sx: -1, sy: 1 },
];
const EMPTY_PAGE: PageDocument = {
  schemaVersion: 1,
  page: { widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM, bleedMm: BLEED_MM },
  fontVersion: FONT_VERSION,
  elements: [],
};
const UPLOAD_ERRORS: Record<string, string> = {
  "too-large": "사진이 너무 커요. 25MB 이하 사진을 골라 주세요.",
  heic: "HEIC 사진은 아직 지원하지 않아요. JPEG로 바꿔서 올려 주세요.",
  unsupported: "JPEG, PNG, WebP 사진만 올릴 수 있어요.",
  unreadable: "사진 파일이 손상되어 열 수 없어요.",
};
const WARNING_TEXT: Record<PageWarning["code"], string> = {
  "low-resolution": "인쇄하면 흐릴 수 있어요 (권장 300ppi)",
  "image-stretched": "사진 비율이 달라요",
  "text-overflow": "글이 상자를 넘쳐요",
  "missing-glyph": "인쇄할 수 없는 글자가 있어요",
};
const KIND_LABEL = { image: "사진", text: "글", stroke: "손글씨" };

/** Moves or resizes an element, keeping photos unstretched and ink in proportion. */
function withFrame(element: PageElement, frame: Partial<PageElement>, assets: Assets): PageElement {
  const next = { ...element, ...frame } as PageElement;
  if (next.type === "image" && element.type === "image") {
    const size = assets[next.assetId];
    if (size) next.crop = cropFromView(size, next, viewFromCrop(size, element, element.crop));
  }
  if (next.type === "stroke" && element.type === "stroke") {
    const kx = next.w / element.w;
    const ky = next.h / element.h;
    if (kx !== 1 || ky !== 1) {
      next.points = element.points.map(([x, y, p]) => [roundMm(x * kx), roundMm(y * ky), p]);
    }
  }
  return next;
}

/** Turns page-space pen points into a stroke whose frame hugs the ink. */
function strokeFrom(
  points: StrokeElement["points"],
  base: Pick<StrokeElement, "id" | "zIndex" | "pressureSource" | "widthMm" | "color">,
): StrokeElement {
  const pad = base.widthMm;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = roundMm(xs.reduce((a, b) => Math.min(a, b)) - pad);
  const y = roundMm(ys.reduce((a, b) => Math.min(a, b)) - pad);
  return {
    type: "stroke",
    ...base,
    x,
    y,
    w: roundMm(xs.reduce((a, b) => Math.max(a, b)) + pad - x),
    h: roundMm(ys.reduce((a, b) => Math.max(a, b)) + pad - y),
    rotation: 0,
    points: points.map(([px, py, p]) => [roundMm(px - x), roundMm(py - y), p]),
  };
}

export function PageEditor({
  initialPage,
  initialAssets,
}: {
  initialPage: SavedPage | null;
  initialAssets: Assets;
}) {
  const [page, setPage] = useState(initialPage?.document ?? EMPTY_PAGE);
  const [saved, setSaved] = useState({
    revision: initialPage?.revision ?? 0,
    document: initialPage?.document ?? EMPTY_PAGE,
  });
  const [assets, setAssets] = useState(initialAssets);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<"select" | "pen">("select");
  const [pen, setPen] = useState({ color: "#3248be", widthMm: 1 });
  const [showGuides, setShowGuides] = useState(true);
  const [draft, setDraft] = useState<StrokeElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const inkRef = useRef<{ pointerId: number; points: StrokeElement["points"] } | null>(null);
  const penSeenRef = useRef(false);

  const elements = paintOrder(page.elements);
  const selected = page.elements.find((el) => el.id === selectedId) ?? null;
  const dirty = page !== saved.document;
  const warnings = page.elements.flatMap((el) => {
    if (el.type === "text") return textWarnings(el);
    if (el.type === "image" && assets[el.assetId]) return imageWarnings(el, assets[el.assetId]);
    return [];
  });

  const setElements = (update: (elements: PageElement[]) => PageElement[]) =>
    setPage((current) => ({ ...current, elements: update(current.elements) }));
  const replace = (next: PageElement) =>
    setElements((all) => all.map((el) => (el.id === next.id ? next : el)));
  const remove = (id: string) => {
    setElements((all) => all.filter((el) => el.id !== id));
    setSelectedId(null);
  };
  const newBase = () => {
    // crypto.randomUUID is missing on plain-http LAN addresses used for device tests.
    const used = new Set(page.elements.map((el) => el.id));
    let n = page.elements.length + 1;
    while (used.has(`el-${n}`)) n++;
    return { id: `el-${n}`, zIndex: Math.max(0, ...page.elements.map((el) => el.zIndex)) + 1 };
  };
  const add = (element: PageElement) => {
    setElements((all) => [...all, element]);
    setSelectedId(element.id);
    setTool("select");
  };

  const toMm = (event: { clientX: number; clientY: number }): Point => {
    const matrix = svgRef.current!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return { x, y };
  };

  function startDrag(event: PointerEvent, element: PageElement, corner?: Corner) {
    if (tool !== "select" || event.button !== 0 || dragRef.current) return;
    event.stopPropagation();
    svgRef.current!.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, start: toMm(event), original: element, corner };
    setSelectedId(element.id);
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    if (event.pointerType === "pen") penSeenRef.current = true;
    // Once a stylus is used, treat touches as a resting palm.
    if (inkRef.current || (penSeenRef.current && event.pointerType === "touch")) return;
    svgRef.current!.setPointerCapture(event.pointerId);
    inkRef.current = { pointerId: event.pointerId, points: [] };
    addInk(event);
  }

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

  const inkStroke = (pointerType: string, points: StrokeElement["points"]) =>
    strokeFrom(points, {
      ...newBase(),
      ...pen,
      pressureSource: pointerType === "pen" ? "pen" : "simulated",
    });

  function onPointerMove(event: PointerEvent) {
    if (inkRef.current?.pointerId === event.pointerId) return addInk(event);
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const point = toMm(event);
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    const { original, corner } = drag;
    replace(
      withFrame(
        original,
        corner
          ? resizeFrame(original, corner, dx, dy)
          : { x: roundMm(original.x + dx), y: roundMm(original.y + dy) },
        assets,
      ),
    );
  }

  function onPointerEnd(event: PointerEvent) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
    const ink = inkRef.current;
    if (ink?.pointerId !== event.pointerId) return;
    inkRef.current = null;
    // Build from the ref: `draft` may lag behind the last pointer events.
    if (event.type === "pointerup") {
      const stroke = inkStroke(event.pointerType, ink.points);
      setElements((all) => [...all, stroke]);
    }
    setDraft(null);
  }

  function onElementKey(event: KeyboardEvent, element: PageElement) {
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      replace({ ...element, x: roundMm(element.x + move[0]), y: roundMm(element.y + move[1]) });
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(element.id);
    }
  }

  async function run(label: string, task: () => Promise<Message | null>) {
    setBusy(label);
    setMessage(null);
    try {
      setMessage(await task());
    } catch {
      setMessage({ tone: "error", text: "연결하지 못했어요. 잠시 후 다시 시도해 주세요." });
    } finally {
      setBusy(null);
    }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run("사진 올리는 중…", async () => {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/lab/assets", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) {
        return { tone: "error", text: UPLOAD_ERRORS[result.error] ?? "사진을 올리지 못했어요." };
      }
      const size: AssetInfo = { width: result.width, height: result.height };
      const scale = Math.min(100 / size.width, 100 / size.height);
      const frame = { w: roundMm(size.width * scale), h: roundMm(size.height * scale) };
      setAssets((current) => ({ ...current, [result.assetId]: size }));
      add({
        type: "image",
        ...newBase(),
        assetId: result.assetId,
        x: roundMm((PAGE_WIDTH_MM - frame.w) / 2),
        y: 20,
        ...frame,
        rotation: 0,
        crop: coverCrop(size, frame),
      });
      return null;
    });
  }

  const addText = () =>
    add({
      type: "text",
      ...newBase(),
      x: 12,
      y: 140,
      w: 124,
      h: 30,
      rotation: 0,
      text: "그때 어떤 일이 있었나요?",
      fontId: "pretendard-regular",
      sizePt: 12,
      lineHeight: 1.6,
      color: "#22241f",
      align: "left",
    });

  const save = () =>
    run("저장 중…", async () => {
      const document = page;
      const response = await fetch("/api/lab/page", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: saved.revision, document }),
      });
      if (response.status === 409) {
        return {
          tone: "error",
          text: "다른 창에서 먼저 저장했어요. 새로고침하면 그 내용을 불러오고, 지금 변경은 사라져요.",
        };
      }
      if (!response.ok) return { tone: "error", text: "저장하지 못했어요. 다시 시도해 주세요." };
      const { revision } = await response.json();
      setSaved({ revision, document });
      return null;
    });

  const download = (format: "digital" | "print") =>
    run("PDF 만드는 중…", async () => {
      const response = await fetch("/api/lab/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, document: page }),
      });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({ error: "" }));
        return {
          tone: "error",
          text:
            error === "missing-asset"
              ? "사진 파일을 찾을 수 없어요. 사진을 지우고 다시 올려 주세요."
              : "PDF를 만들지 못했어요. 다시 시도해 주세요.",
        };
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `page-${format}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return null;
    });

  const status = busy ?? (dirty ? "저장하지 않은 변경이 있어요" : saved.revision ? "저장됨" : "새 페이지");

  return (
    <div className="mx-auto grid max-w-6xl gap-4 overflow-x-clip p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <header className="flex flex-wrap items-center gap-2 lg:col-span-2">
        <h1 className="mr-auto text-lg font-bold">A5 편집 기술 검증</h1>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
        <Button className="h-11" onClick={save} disabled={!!busy || !dirty}>저장</Button>
        <p className="w-full text-xs text-muted-foreground">
          개발용 화면이에요. 사진과 페이지는 이 컴퓨터의 임시 폴더에만 저장돼요.
        </p>
      </header>

      <section aria-label="페이지" className="min-w-0">
        <div role="toolbar" aria-label="도구" className="mb-3 flex flex-wrap gap-2">
          <Button className="h-11" variant={tool === "select" ? "default" : "outline"} aria-pressed={tool === "select"} onClick={() => setTool("select")}>
            선택
          </Button>
          <Button className="h-11" variant={tool === "pen" ? "default" : "outline"} aria-pressed={tool === "pen"} onClick={() => { setTool("pen"); setSelectedId(null); }}>
            펜
          </Button>
          <Button className="h-11 focus-within:ring-2 focus-within:ring-ring" variant="outline" asChild>
            <label>
              사진 추가
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={!!busy} />
            </label>
          </Button>
          <Button className="h-11" variant="outline" onClick={addText}>글 추가</Button>
        </div>

        <svg
          ref={svgRef}
          data-testid="page-canvas"
          viewBox={`${-BLEED_MM} ${-BLEED_MM} ${PAGE_WIDTH_MM + BLEED_MM * 2} ${PAGE_HEIGHT_MM + BLEED_MM * 2}`}
          className="mx-auto block w-full max-w-[640px] overflow-visible bg-white shadow-md"
          style={{ touchAction: tool === "pen" ? "none" : "pan-y", cursor: tool === "pen" ? "crosshair" : "default" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          <clipPath id="page-area">
            <rect x={-BLEED_MM} y={-BLEED_MM} width={PAGE_WIDTH_MM + BLEED_MM * 2} height={PAGE_HEIGHT_MM + BLEED_MM * 2} />
          </clipPath>
          <g clipPath="url(#page-area)">
          {elements.map((element) => (
            <g
              key={element.id}
              data-element-id={element.id}
              role="button"
              tabIndex={0}
              aria-label={`${KIND_LABEL[element.type]} ${element.type === "text" ? element.text.slice(0, 20) : ""}`.trim()}
              aria-pressed={element.id === selectedId}
              transform={elementTransform(element)}
              style={{ touchAction: "none", outline: "none", cursor: tool === "pen" ? "crosshair" : "move" }}
              onPointerDown={(event) => startDrag(event, element)}
              onFocus={() => tool === "select" && setSelectedId(element.id)}
              onKeyDown={(event) => onElementKey(event, element)}
            >
              <rect width={element.w} height={element.h} fill="none" pointerEvents={element.type === "stroke" ? "none" : "all"} />
              <ElementView element={element} />
            </g>
          ))}
          {draft && (
            <g transform={elementTransform(draft)} pointerEvents="none">
              <ElementView element={draft} />
            </g>
          )}
          </g>
          {showGuides && (
            <g fill="none" strokeWidth={0.25} pointerEvents="none" data-testid="guides">
              <rect width={PAGE_WIDTH_MM} height={PAGE_HEIGHT_MM} stroke="#b42318" />
              <rect x={SAFE_MARGIN_MM} y={SAFE_MARGIN_MM} width={PAGE_WIDTH_MM - SAFE_MARGIN_MM * 2} height={PAGE_HEIGHT_MM - SAFE_MARGIN_MM * 2} stroke="#397451" strokeDasharray="2 1.5" />
            </g>
          )}
          {selected && tool === "select" && (
            <g transform={elementTransform(selected)}>
              <rect width={selected.w} height={selected.h} fill="none" stroke="#3248be" strokeWidth={0.5} pointerEvents="none" />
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
                  <circle r={5} fill="transparent" />
                  <circle r={1.8} fill="#fff" stroke="#3248be" strokeWidth={0.5} />
                </g>
              ))}
            </g>
          )}
        </svg>
      </section>

      <aside className="space-y-5 text-sm">
        {message && (
          <p role="alert" className={message.tone === "error" ? "font-medium text-destructive" : ""}>{message.text}</p>
        )}
        {tool === "pen" && (
          <fieldset className="space-y-3">
            <legend className="font-semibold">펜</legend>
            <label className="flex items-center gap-3">
              색
              <input type="color" className="h-11 w-16" value={pen.color} onChange={(e) => setPen({ ...pen, color: e.target.value })} />
            </label>
            <label className="block">
              굵기 {pen.widthMm}mm
              <input type="range" className="block h-11 w-full" min={0.3} max={5} step={0.1} value={pen.widthMm} onChange={(e) => setPen({ ...pen, widthMm: Number(e.target.value) })} />
            </label>
          </fieldset>
        )}
        {selected ? (
          <ElementPanel
            key={selected.id}
            element={selected}
            asset={selected.type === "image" ? assets[selected.assetId] : undefined}
            onChange={replace}
            onFrame={(frame) => replace(withFrame(selected, frame, assets))}
            onRemove={() => remove(selected.id)}
            onLayer={(direction) => {
              const levels = page.elements.map((el) => el.zIndex);
              replace({ ...selected, zIndex: direction > 0 ? Math.max(...levels) + 1 : Math.min(...levels) - 1 });
            }}
          />
        ) : (
          tool === "select" && <p className="text-muted-foreground">사진이나 글을 누르면 여기에서 바꿀 수 있어요.</p>
        )}

        <section aria-label="인쇄 확인" className="space-y-2">
          <h2 className="font-semibold">인쇄 확인</h2>
          {warnings.length === 0 && <p className="text-muted-foreground">확인할 문제가 없어요.</p>}
          <ul className="space-y-1">
            {warnings.map((warning) => (
              <li key={`${warning.elementId}-${warning.code}`}>
                <button type="button" className="min-h-11 text-left underline underline-offset-4" onClick={() => { setTool("select"); setSelectedId(warning.elementId); }}>
                  {KIND_LABEL[page.elements.find((el) => el.id === warning.elementId)!.type]}: {WARNING_TEXT[warning.code]} — {warning.detail}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="PDF" className="space-y-2">
          <h2 className="font-semibold">PDF</h2>
          <div className="flex flex-wrap gap-2">
            <Button className="h-11" variant="outline" disabled={!!busy} onClick={() => download("digital")}>디지털 PDF</Button>
            <Button className="h-11" variant="outline" disabled={!!busy} onClick={() => download("print")}>인쇄 후보 PDF</Button>
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
            안내선 보기 (빨강: 재단선, 초록: 안전 여백)
          </label>
        </section>
      </aside>
    </div>
  );
}
